"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { agendaItems, programItems, users } from "@/db/schema";
import {
  createSession,
  changeSessionPassword,
  destroySession,
  getCurrentSession,
  getCurrentUser,
  loginWithPassword,
  mayResetPassword,
  normaliseEmail,
  passwordProblem,
  passwordDestination,
  requestOtp,
  requireUser,
  safeNext,
  withNext,
  verifyOtp,
} from "@/lib/auth";
import { sendFeedback } from "@/lib/content";
import { blockPerson, renewCardToken, respondMeeting, sendMeetingRequest } from "@/lib/data";
import { otpMail, sendMail } from "@/lib/email";
import { dict, getLocale, LANG_COOKIE } from "@/lib/i18n";
import { isCardToken, isUuid } from "@/lib/ids";
import { asLocale } from "@/lib/locale";
import { allow, clientIp, IP_LIMITS } from "@/lib/ratelimit";
import { logError } from "@/lib/log";
import { INTEREST_CODES, NEED_CODES, ROLE_CODES } from "@/lib/taxonomy";

export type FormState = { error?: string; ok?: string } | undefined;

const PENDING_EMAIL = "bpf_pending_email";

function str(fd: FormData, k: string, max = 200): string {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

// ---------- sign-in ----------

export async function passwordLoginAction(_: FormState, fd: FormData): Promise<FormState> {
  const t = dict(await getLocale());
  if (!(await allow("login", IP_LIMITS.login, 600))) return { error: t.login.loginLocked };
  const email = normaliseEmail(str(fd, "email", 254));
  const password = typeof fd.get("password") === "string" ? (fd.get("password") as string) : "";
  if (!email || !password) return { error: t.login.wrongPassword };
  const res = await loginWithPassword(email, password.slice(0, 200), await clientIp());
  if (!res.ok) return { error: res.reason === "locked" ? t.login.loginLocked : t.login.wrongPassword };
  // false: the password was changed while this sign-in was being checked
  if (!(await createSession(res.userId, { passwordHash: res.passwordHash }))) return { error: t.login.wrongPassword };
  revalidatePath("/", "layout");
  redirect(safeNext(fd.get("next"), "/home"));
}

export async function requestCodeAction(_: FormState, fd: FormData): Promise<FormState> {
  const locale = await getLocale();
  const t = dict(locale);
  if (!(await allow("otp", IP_LIMITS.otp, 600))) return { error: t.login.rateLimited };
  const email = normaliseEmail(str(fd, "email", 254));
  if (!email) return { error: t.login.badEmail };
  const res = await requestOtp(email);
  if (!res.ok) return { error: t.login.rateLimited };
  try {
    await sendMail({ to: email, ...otpMail(res.code, locale) });
  } catch (e) {
    logError("otp mail", e);
    return { error: t.login.mailFailed };
  }
  // The e-mail waits in a short-lived httpOnly cookie, never in the URL.
  (await cookies()).set(PENDING_EMAIL, email, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 15 * 60,
  });
  const next = safeNext(fd.get("next"), "");
  redirect(next ? `/login/verify?next=${encodeURIComponent(next)}` : "/login/verify");
}

export async function verifyCodeAction(_: FormState, fd: FormData): Promise<FormState> {
  const t = dict(await getLocale());
  if (!(await allow("verify", IP_LIMITS.verify, 600))) return { error: t.login.locked };
  const jar = await cookies();
  const email = jar.get(PENDING_EMAIL)?.value;
  if (!email) redirect(withNext("/login/code", safeNext(fd.get("next"), "")));
  const res = await verifyOtp(email, str(fd, "code", 12));
  if (!res.ok) return { error: t.login[res.reason] };
  jar.delete(PENDING_EMAIL);
  await createSession(res.userId, { viaCode: true });
  revalidatePath("/", "layout");
  // A code is used for the first sign-in or a forgotten password: both end in setting one.
  const next = passwordDestination(fd.get("next"));
  redirect(`/set-password?next=${encodeURIComponent(next)}`);
}

export async function setPasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const t = dict(await getLocale());
  const session = await getCurrentSession();
  if (!session) redirect(withNext("/login", withNext("/set-password", safeNext(fd.get("next"), ""))));
  const user = session.user;
  let verifiedPasswordHash: string | undefined;
  if (!mayResetPassword(session)) {
    // Changing a password later needs the current one (same lockout as sign-in), or a fresh e-mail code.
    const current = typeof fd.get("current") === "string" ? (fd.get("current") as string).slice(0, 200) : "";
    if (!(await allow("login", IP_LIMITS.login, 600))) return { error: t.login.loginLocked };
    const check = current ? await loginWithPassword(user.email, current, await clientIp()) : { ok: false as const, reason: "invalid" as const };
    if (!check.ok) return { error: check.reason === "locked" ? t.login.loginLocked : t.login.wrongCurrent };
    verifiedPasswordHash = check.passwordHash;
  }
  const password = typeof fd.get("password") === "string" ? (fd.get("password") as string) : "";
  const repeat = typeof fd.get("repeat") === "string" ? (fd.get("repeat") as string) : "";
  const problem = passwordProblem(password);
  if (problem) return { error: t.login.tooShort };
  if (password !== repeat) return { error: t.login.mismatch };
  if (!(await changeSessionPassword(session, password, verifiedPasswordHash))) return { error: t.login.wrongCurrent };
  revalidatePath("/", "layout");
  const next = passwordDestination(fd.get("next"));
  redirect(user.profileComplete ? next : `/profile?next=${encodeURIComponent(next)}`);
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  revalidatePath("/", "layout");
  redirect("/");
}

export async function setLanguageAction(fd: FormData): Promise<void> {
  const lang = asLocale(fd.get("lang"));
  (await cookies()).set(LANG_COOKIE, lang, { path: "/", maxAge: 365 * 86_400, sameSite: "lax" });
  const user = await getCurrentUser();
  if (user) {
    const db = await getDb();
    await db.update(users).set({ locale: lang }).where(eq(users.id, user.id));
  }
  revalidatePath("/", "layout");
}

// ---------- profile ----------

function pickCodes(fd: FormData, key: string, allowed: string[]): string[] {
  const set = new Set(allowed);
  return [...new Set(fd.getAll(key).filter((v): v is string => typeof v === "string" && set.has(v)))];
}

export async function saveProfileAction(_: FormState, fd: FormData): Promise<FormState> {
  const t = dict(await getLocale());
  const user = await requireUser("/profile");
  const fullName = str(fd, "fullName", 120);
  const company = str(fd, "company", 160);
  const role = str(fd, "role", 40);
  if (!fullName || !company || !ROLE_CODES.includes(role)) return { error: t.profile.required };
  const linkedinRaw = str(fd, "linkedin", 200);
  const linkedin = linkedinRaw && !/^https?:\/\//i.test(linkedinRaw) ? `https://${linkedinRaw}` : linkedinRaw;
  const db = await getDb();
  await db
    .update(users)
    .set({
      fullName,
      company,
      role,
      position: str(fd, "position", 160),
      phone: str(fd, "phone", 40).replace(/[^\d+()\-\s]/g, ""),
      linkedin: /^https?:\/\/([a-z0-9-]+\.)*linkedin\.com\//i.test(linkedin) ? linkedin : "",
      bio: str(fd, "bio", 400),
      seeking: pickCodes(fd, "seeking", NEED_CODES),
      offering: pickCodes(fd, "offering", NEED_CODES),
      interests: pickCodes(fd, "interests", INTEREST_CODES),
      discoverable: fd.get("discoverable") === "on",
      profileComplete: true,
    })
    .where(eq(users.id, user.id));
  revalidatePath("/", "layout");
  const next = safeNext(fd.get("next"), "");
  if (next) redirect(next);
  return { ok: t.profile.saved };
}

// ---------- my programme ----------

export async function toggleAgendaAction(fd: FormData): Promise<void> {
  const user = await requireUser("/program");
  const id = str(fd, "id", 40);
  if (!isUuid(id)) return;
  const db = await getDb();
  const [item] = await db
    .select({ id: programItems.id, kind: programItems.kind, published: programItems.published, deletedAt: programItems.deletedAt })
    .from(programItems)
    .where(eq(programItems.id, id));
  // only a live session can be added; removing works for any, so a pick is never stuck
  if (!item || (fd.get("on") === "1" && (item.kind !== "session" || !item.published || item.deletedAt))) return;
  if (fd.get("on") === "1") {
    await db.insert(agendaItems).values({ userId: user.id, programItemId: id }).onConflictDoNothing();
  } else {
    await db.delete(agendaItems).where(and(eq(agendaItems.userId, user.id), eq(agendaItems.programItemId, id)));
  }
  revalidatePath("/program");
  revalidatePath("/my-program");
}

// ---------- networking ----------

export async function sendRequestAction(_: FormState, fd: FormData): Promise<FormState> {
  const t = dict(await getLocale());
  const user = await requireUser("/people");
  if (!user.profileComplete) redirect("/profile");
  const res = await sendMeetingRequest(user, str(fd, "to", 40), str(fd, "message", 300));
  revalidatePath("/people");
  revalidatePath("/meetings");
  if (res.ok) return { ok: t.people.pending };
  return { error: res.reason === "limit" ? t.people.limit : res.reason === "exists" ? t.people.pending : t.people.notFound };
}

export async function respondAction(fd: FormData): Promise<void> {
  const user = await requireUser("/meetings");
  const action = str(fd, "action", 10);
  if (action !== "accept" && action !== "decline" && action !== "cancel") return;
  await respondMeeting(user, str(fd, "id", 40), action);
  revalidatePath("/meetings");
  revalidatePath("/people");
}

export async function blockAction(fd: FormData): Promise<void> {
  const user = await requireUser("/people");
  await blockPerson(user, str(fd, "id", 40));
  revalidatePath("/people");
  revalidatePath("/meetings");
  redirect("/people");
}

export async function connectByCardAction(fd: FormData): Promise<void> {
  const token = str(fd, "token", 64);
  if (!isCardToken(token)) redirect("/meetings?connected=0");
  const user = await requireUser(`/c/${token}`);
  if (!user.profileComplete) redirect(`/profile?next=${encodeURIComponent(`/c/${token}`)}`);
  const db = await getDb();
  const [owner] = await db.select({ id: users.id }).from(users).where(eq(users.cardToken, token));
  if (!owner || owner.id === user.id) redirect("/meetings");
  const res = await sendMeetingRequest(user, owner.id, "", "qr");
  revalidatePath("/meetings");
  revalidatePath("/people");
  redirect(res.ok ? "/meetings?connected=1" : "/meetings?connected=0");
}

export async function renewCardAction(): Promise<void> {
  const user = await requireUser("/card");
  await renewCardToken(user.id);
  revalidatePath("/card");
  redirect("/card?renewed=1");
}

// ---------- suggestions and complaints ----------

export async function sendFeedbackAction(_: FormState, fd: FormData): Promise<FormState> {
  const t = dict(await getLocale());
  const user = await requireUser("/feedback");
  if (!(await allow("feedback", IP_LIMITS.feedback, 3600))) return { error: t.feedback.limit };
  const kind = fd.get("kind") === "complaint" ? "complaint" : "suggestion";
  const message = typeof fd.get("message") === "string" ? (fd.get("message") as string) : "";
  const res = await sendFeedback(user.id, kind, message, fd.get("anonymous") !== "on");
  if (!res.ok) return { error: res.reason === "limit" ? t.feedback.limit : t.feedback.tooShort };
  return { ok: t.feedback.thanks };
}
