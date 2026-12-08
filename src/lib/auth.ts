import "server-only";
import { createHash, createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gt, isNull, lt, ne, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db";
import { otpCodes, sessions, users, type User } from "@/db/schema";
import { guessKey, reserveGuess, settleGuess } from "./ratelimit";

export const SESSION_COOKIE = "bpf_session";
const SESSION_DAYS = 30;
const OTP_TTL_MIN = 10;
const OTP_MAX_ATTEMPTS = 5;
const OTP_PER_WINDOW = 3;
const OTP_WINDOW_MIN = 10;
/** How long after an e-mail code sign-in the password may be set without the old one. */
const REAUTH_MIN = 15;

function secret(): string {
  const s = process.env.APP_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") throw new Error("APP_SECRET must be at least 32 characters");
  return "dev-only-secret-dev-only-secret-dev-only";
}

/**
 * A plain mailbox address only: letters, digits and . _ % + ' - before the @ (no quotes,
 * brackets or leading/trailing/double dots), and a real host name after it. Anything a mail
 * provider might refuse is turned away here, before it can share a batch with other people's
 * codes (security audit, 5 Dec 2026).
 */
const LOCAL = /^[a-z0-9_%+'-]+(?:\.[a-z0-9_%+'-]+)*$/;
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const TLD = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;

export function normaliseEmail(raw: string): string | null {
  const e = raw.trim().toLowerCase();
  if (e.length > 254) return null;
  const at = e.lastIndexOf("@");
  if (at < 1 || e.indexOf("@") !== at) return null;
  const local = e.slice(0, at);
  const labels = e.slice(at + 1).split(".");
  if (local.length > 64 || !LOCAL.test(local)) return null;
  if (labels.length < 2 || !labels.every((l) => LABEL.test(l)) || !TLD.test(labels[labels.length - 1])) return null;
  return e;
}

function hashCode(email: string, code: string): string {
  return createHmac("sha256", secret()).update(`${email}:${code}`).digest("hex");
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export type RequestOtpResult = { ok: true; code: string } | { ok: false; reason: "rate_limited" };

/** Creates a code for `email`. The caller mails it; the code is never stored in clear. */
export async function requestOtp(email: string): Promise<RequestOtpResult> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    // One request per e-mail at a time, so parallel requests cannot pass the count together.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`otp:${email}`}))`);
    const since = new Date(Date.now() - OTP_WINDOW_MIN * 60_000);
    const [{ n }] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(otpCodes)
      .where(and(eq(otpCodes.email, email), gt(otpCodes.createdAt, since)));
    if (n >= OTP_PER_WINDOW) return { ok: false, reason: "rate_limited" } as const;

    // A new code replaces any earlier one still waiting: only the latest e-mail works.
    await tx.update(otpCodes).set({ consumedAt: new Date() }).where(and(eq(otpCodes.email, email), isNull(otpCodes.consumedAt)));
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    await tx.insert(otpCodes).values({
      email,
      codeHash: hashCode(email, code),
      expiresAt: new Date(Date.now() + OTP_TTL_MIN * 60_000),
    });
    return { ok: true, code } as const;
  });
}

export type VerifyResult = { ok: true; userId: string; isNew: boolean } | { ok: false; reason: "invalid" | "expired" | "locked" };

/** Checks the newest live code for `email`; on success signs the person up if needed. */
export async function verifyOtp(email: string, code: string): Promise<VerifyResult> {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(otpCodes)
    .where(and(eq(otpCodes.email, email), isNull(otpCodes.consumedAt)))
    .orderBy(desc(otpCodes.createdAt))
    .limit(1);
  if (!row) return { ok: false, reason: "invalid" };
  if (row.expiresAt.getTime() < Date.now()) return { ok: false, reason: "expired" };

  // Count the attempt before comparing, in one statement: parallel guesses cannot go past the limit.
  const [reserved] = await db
    .update(otpCodes)
    .set({ attempts: sql`${otpCodes.attempts} + 1` })
    .where(and(eq(otpCodes.id, row.id), isNull(otpCodes.consumedAt), lt(otpCodes.attempts, OTP_MAX_ATTEMPTS)))
    .returning({ attempts: otpCodes.attempts });
  if (!reserved) return { ok: false, reason: "locked" };

  const expected = Buffer.from(row.codeHash, "hex");
  const given = Buffer.from(hashCode(email, code.replace(/\D/g, "")), "hex");
  if (!timingSafeEqual(expected, given)) {
    return { ok: false, reason: reserved.attempts >= OTP_MAX_ATTEMPTS ? "locked" : "invalid" };
  }

  // Consume exactly once, even under a double submit.
  const consumed = await db
    .update(otpCodes)
    .set({ consumedAt: new Date() })
    .where(and(eq(otpCodes.id, row.id), isNull(otpCodes.consumedAt)))
    .returning({ id: otpCodes.id });
  if (consumed.length === 0) return { ok: false, reason: "invalid" };
  // Any other code still out for this e-mail stops working as well.
  await db.update(otpCodes).set({ consumedAt: new Date() }).where(and(eq(otpCodes.email, email), isNull(otpCodes.consumedAt)));

  const inserted = await db
    .insert(users)
    .values({ email, cardToken: randomBytes(16).toString("base64url") })
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id });
  if (inserted.length > 0) return { ok: true, userId: inserted[0].id, isNew: true };
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  return { ok: true, userId: existing.id, isNew: false };
}

// ---------- passwords (set after the first OTP sign-in) ----------

export const PASSWORD_MIN = 8;
const SCRYPT_N = 16384;

function scryptAsync(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password.normalize("NFKC"), salt, 32, { N: SCRYPT_N, r: 8, p: 1 }, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt);
  return `scrypt$${SCRYPT_N}$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [alg, , salt, key] = stored.split("$");
  if (alg !== "scrypt" || !salt || !key) return false;
  const derived = await scryptAsync(password, Buffer.from(salt, "base64url"));
  const expected = Buffer.from(key, "base64url");
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}

export function passwordProblem(password: string): "short" | "long" | null {
  if (password.length < PASSWORD_MIN) return "short";
  if (password.length > 200) return "long";
  return null;
}

/**
 * Sets the password and signs the account out everywhere else: a session someone else holds
 * does not survive the owner resetting the password. `keepSessionId` is the session making the change.
 */
export async function setPassword(userId: string, password: string, keepSessionId?: string): Promise<void> {
  const db = await getDb();
  const passwordHash = await hashPassword(password);
  await db.transaction(async (tx) => {
    // The UPDATE takes the row lock createSession waits on; sessions are deleted before it is released.
    await tx.update(users).set({ passwordHash, failedLogins: 0, lockedUntil: null }).where(eq(users.id, userId));
    await tx
      .delete(sessions)
      .where(keepSessionId ? and(eq(sessions.userId, userId), ne(sessions.id, keepSessionId)) : eq(sessions.userId, userId));
    // The code sign-in that allowed this change is used up.
    if (keepSessionId) await tx.update(sessions).set({ reauthUntil: null }).where(eq(sessions.id, keepSessionId));
  });
}

/** `passwordHash` is the hash the password was checked against; createSession refuses if it has changed since. */
export type PasswordLoginResult = { ok: true; userId: string; passwordHash: string } | { ok: false; reason: "invalid" | "locked" };

/**
 * E-mail + password. The answer is the same for an unknown e-mail, an account
 * without a password yet and a wrong password, so the form reveals nothing.
 * Guesses are limited per e-mail + client IP (reserveGuess), the same way for unknown e-mails,
 * so "locked" reveals nothing either, and a lock from one address never blocks the owner on another.
 * The old account-wide columns (failed_logins, locked_until) are no longer read.
 */
export async function loginWithPassword(email: string, password: string, ip = "direct"): Promise<PasswordLoginResult> {
  const key = guessKey("user", email, ip);
  if (!reserveGuess(key)) return { ok: false, reason: "locked" };
  const db = await getDb();
  const [u] = await db.select({ id: users.id, hash: users.passwordHash }).from(users).where(eq(users.email, email));
  let ok = false;
  if (!u || !u.hash) await hashPassword(password); // same cost either way
  else ok = await checkPassword(password, u.hash);
  const locked = settleGuess(key, ok);
  if (ok && u?.hash) return { ok: true, userId: u.id, passwordHash: u.hash };
  return { ok: false, reason: locked ? "locked" : "invalid" };
}

/**
 * `viaCode`: the person just proved the e-mail with a code, so they may set a password for a short while.
 * `passwordHash`: the hash a password sign-in was checked against. The account row is locked and the
 * hash compared again before the session is written, so a sign-in that started before a password
 * reset cannot end with a session after it (setPassword deletes sessions under the same row lock).
 * Returns false, and sets no cookie, when the password changed in between.
 */
export async function createSession(
  userId: string,
  { viaCode = false, passwordHash }: { viaCode?: boolean; passwordHash?: string } = {},
): Promise<boolean> {
  const db = await getDb();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  const reauthUntil = viaCode ? new Date(Date.now() + REAUTH_MIN * 60_000) : null;
  const created = await db.transaction(async (tx) => {
    if (passwordHash !== undefined) {
      const [row] = await tx.select({ hash: users.passwordHash }).from(users).where(eq(users.id, userId)).for("update");
      if (!row || row.hash !== passwordHash) return false;
    }
    await tx.insert(sessions).values({ tokenHash: hashToken(token), userId, expiresAt, reauthUntil });
    return true;
  });
  if (!created) return false;
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return true;
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  }
  jar.delete(SESSION_COOKIE);
}

export type CurrentSession = { user: User; sessionId: string; reauthUntil: Date | null };

/** Recheck the session and its proof under the same account lock as password resets. */
export async function changeSessionPassword(
  session: Pick<CurrentSession, "user" | "sessionId">,
  password: string,
  verifiedPasswordHash?: string,
): Promise<boolean> {
  const db = await getDb();
  const passwordHash = await hashPassword(password);
  return db.transaction(async (tx) => {
    const [account] = await tx.select({ hash: users.passwordHash }).from(users).where(eq(users.id, session.user.id)).for("update");
    if (!account) return false;
    const [live] = await tx.select().from(sessions).where(and(
      eq(sessions.id, session.sessionId), eq(sessions.userId, session.user.id), gt(sessions.expiresAt, new Date()),
    )).for("update");
    if (!live) return false;
    const recentCode = !!live.reauthUntil && live.reauthUntil.getTime() > Date.now();
    if (account.hash && !recentCode && account.hash !== verifiedPasswordHash) return false;
    await tx.update(users).set({ passwordHash, failedLogins: 0, lockedUntil: null }).where(eq(users.id, session.user.id));
    await tx.delete(sessions).where(and(eq(sessions.userId, session.user.id), ne(sessions.id, session.sessionId)));
    await tx.update(sessions).set({ reauthUntil: null }).where(eq(sessions.id, session.sessionId));
    return true;
  });
}

/** The signed-in person and their session, or null. Read once per request. */
export const getCurrentSession = cache(async (): Promise<CurrentSession | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const [row] = await db
    .select({ user: users, sessionId: sessions.id, reauthUntil: sessions.reauthUntil })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  return row ?? null;
});

/** The signed-in person, or null. */
export async function getCurrentUser(): Promise<User | null> {
  return (await getCurrentSession())?.user ?? null;
}

/**
 * A password may be set without the current one only right after an e-mail code sign-in,
 * or when the account has none yet. Otherwise a stolen session could take the account over.
 */
export function mayResetPassword(s: CurrentSession): boolean {
  return !s.user.passwordHash || (!!s.reauthUntil && s.reauthUntil.getTime() > Date.now());
}

export async function requireUser(next = "/"): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

/** Signed in, password set AND profile filled in (networking needs a profile). */
export async function requireProfile(next = "/"): Promise<User> {
  const user = await requireUser(next);
  if (!user.passwordHash) redirect(`/set-password?next=${encodeURIComponent(next)}`);
  if (!user.profileComplete) redirect(`/profile?next=${encodeURIComponent(next)}`);
  return user;
}

/** A safe in-app path for ?next=, never another origin. */
export function safeNext(raw: unknown, fallback = "/"): string {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || /[\u0000-\u001f\u007f]/.test(raw)) return fallback;
  return raw;
}

/** `path` carrying a (safe) ?next=, so every back / resend / other-way link keeps where the person was going. */
export function withNext(path: string, next: string): string {
  return next ? `${path}?next=${encodeURIComponent(next)}` : path;
}

/** OTP already leads through password setup; do not send the person through it a second time. */
export function passwordDestination(raw: unknown): string {
  let next = safeNext(raw, "/home");
  for (let depth = 0; depth < 5; depth++) {
    const url = new URL(next, "https://bpf.invalid");
    if (url.pathname !== "/set-password") return next;
    next = safeNext(url.searchParams.get("next"), "/home");
  }
  return "/home";
}
