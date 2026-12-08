"use server";

import { and, eq, isNotNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { programItems, sponsors } from "@/db/schema";
import { parseSpeakers } from "@/lib/speakers";
import { redirect } from "next/navigation";
import { safeNext } from "@/lib/auth";
import { allow, clientIp, IP_LIMITS } from "@/lib/ratelimit";
import { createStaffSession, destroyStaffSession, loginStaff, requireStaff } from "@/lib/staff";
import { LOGO_MAX_BYTES, markFeedback, sniffImage } from "@/lib/content";
import { isUuid } from "@/lib/ids";
import type { FormState } from "@/app/actions";

function s(fd: FormData, k: string, max: number): string {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function saveProgramItemAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireStaff();
  const id = s(fd, "id", 40);
  if (id && !isUuid(id)) return { error: "Bu proqram bəndi tapılmadı. Səhifəni yeniləyin." };
  const startsAt = s(fd, "startsAt", 5);
  const endsAt = s(fd, "endsAt", 5);
  const title = s(fd, "title", 200);
  if (!title) return { error: "Başlıq boş ola bilməz." };
  if (!TIME.test(startsAt) || !TIME.test(endsAt) || endsAt <= startsAt) return { error: "Saatlar HH:MM formatında olmalı, bitmə başlamadan sonra olmalıdır." };
  const qmeterUrl = s(fd, "qmeterUrl", 500);
  if (qmeterUrl && !/^https:\/\/[^\s]+$/i.test(qmeterUrl)) return { error: "Qmeter linki https:// ilə başlamalıdır." };
  const hall = s(fd, "hall", 20);
  const values = {
    kind: fd.get("kind") === "other" ? "other" : "session",
    code: s(fd, "code", 20),
    title,
    titleEn: s(fd, "titleEn", 200),
    titleRu: s(fd, "titleRu", 200),
    description: s(fd, "description", 1000),
    descriptionEn: s(fd, "descriptionEn", 1000),
    descriptionRu: s(fd, "descriptionRu", 1000),
    hall: hall === "auditorium" || hall === "b3b4" ? hall : "",
    startsAt,
    endsAt,
    speakers: parseSpeakers(s(fd, "speakers", 8000)),
    qmeterUrl,
    published: fd.get("published") === "on",
    updatedAt: new Date(),
  };
  const db = await getDb();
  if (id) await db.update(programItems).set(values).where(eq(programItems.id, id));
  else await db.insert(programItems).values(values);
  revalidatePath("/", "layout");
  return { ok: "Yadda saxlanıldı." };
}

/**
 * "Sil" moves an item to the trash: hidden from attendees, their picks kept, restorable.
 * Deleting for good is a separate step, only from the trash and only with the box ticked.
 */
export async function deleteProgramItemAction(fd: FormData): Promise<void> {
  await requireStaff();
  const id = s(fd, "id", 40);
  if (!isUuid(id)) return;
  const db = await getDb();
  await db.update(programItems).set({ deletedAt: new Date(), updatedAt: new Date() }).where(eq(programItems.id, id));
  revalidatePath("/", "layout");
}

export async function restoreProgramItemAction(fd: FormData): Promise<void> {
  await requireStaff();
  const id = s(fd, "id", 40);
  if (!isUuid(id)) return;
  const db = await getDb();
  await db.update(programItems).set({ deletedAt: null, updatedAt: new Date() }).where(eq(programItems.id, id));
  revalidatePath("/", "layout");
}

export async function purgeProgramItemAction(fd: FormData): Promise<void> {
  await requireStaff();
  const id = s(fd, "id", 40);
  if (!isUuid(id) || fd.get("confirm") !== "on") return;
  const db = await getDb();
  // only from the trash; attendees' picks of it go with it
  await db.delete(programItems).where(and(eq(programItems.id, id), isNotNull(programItems.deletedAt)));
  revalidatePath("/", "layout");
}

// ---------- sponsors and partners ----------

export async function saveSponsorAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireStaff("/facemark/sponsors");
  const id = s(fd, "id", 40);
  if (id && !isUuid(id)) return { error: "Bu şirkət tapılmadı. Səhifəni yeniləyin." };
  const name = s(fd, "name", 160);
  if (!name) return { error: "Şirkətin adı boş ola bilməz." };
  const website = s(fd, "website", 300);
  if (website && !/^https?:\/\/[^\s]+$/i.test(website)) return { error: "Sayt linki https:// ilə başlamalıdır." };
  const order = Number(s(fd, "sortOrder", 6) || "100");
  const values = {
    name,
    category: s(fd, "category", 80),
    categoryEn: s(fd, "categoryEn", 80),
    categoryRu: s(fd, "categoryRu", 80),
    description: s(fd, "description", 600),
    descriptionEn: s(fd, "descriptionEn", 600),
    descriptionRu: s(fd, "descriptionRu", 600),
    website,
    sortOrder: Number.isInteger(order) ? Math.max(0, Math.min(9999, order)) : 100,
    published: fd.get("published") === "on",
    updatedAt: new Date(),
  };

  // A new logo replaces the old one; an empty file input keeps it.
  let logo: { logo: Buffer; logoType: string } | null = null;
  const file = fd.get("logo");
  if (file instanceof File && file.size > 0) {
    if (file.size > LOGO_MAX_BYTES) return { error: "Logo 1 MB-dan böyük olmamalıdır." };
    const bytes = Buffer.from(await file.arrayBuffer());
    const type = sniffImage(bytes);
    if (!type) return { error: "Logo PNG, JPG və ya WebP olmalıdır (SVG qəbul edilmir)." };
    logo = { logo: bytes, logoType: type };
  }

  const db = await getDb();
  if (id) {
    await db
      .update(sponsors)
      .set(logo ? { ...values, ...logo, logoVersion: sql`${sponsors.logoVersion} + 1` } : values)
      .where(eq(sponsors.id, id));
  } else {
    await db.insert(sponsors).values({ ...values, ...(logo ? { ...logo, logoVersion: 1 } : {}) });
  }
  revalidatePath("/", "layout");
  return { ok: "Yadda saxlanıldı." };
}

export async function removeSponsorLogoAction(fd: FormData): Promise<void> {
  await requireStaff("/facemark/sponsors");
  const id = s(fd, "id", 40);
  if (!isUuid(id)) return;
  const db = await getDb();
  await db
    .update(sponsors)
    .set({ logo: null, logoType: "", logoVersion: sql`${sponsors.logoVersion} + 1`, updatedAt: new Date() })
    .where(eq(sponsors.id, id));
  revalidatePath("/", "layout");
}

export async function deleteSponsorAction(fd: FormData): Promise<void> {
  await requireStaff("/facemark/sponsors");
  const id = s(fd, "id", 40);
  if (!isUuid(id)) return;
  const db = await getDb();
  await db.delete(sponsors).where(eq(sponsors.id, id));
  revalidatePath("/", "layout");
}

// ---------- suggestions and complaints ----------

export async function markFeedbackAction(fd: FormData): Promise<void> {
  await requireStaff("/facemark/feedback");
  await markFeedback(s(fd, "id", 40), fd.get("status") === "new" ? "new" : "read");
  revalidatePath("/facemark/feedback");
  revalidatePath("/facemark");
}

// ---------- the panel's own sign-in ----------

export async function staffLoginAction(_: FormState, fd: FormData): Promise<FormState> {
  if (!(await allow("staff-login", IP_LIMITS.login, 600))) return { error: "Çox sayda cəhd. Bir az sonra yenidən yoxlayın." };
  const login = s(fd, "login", 120);
  const password = typeof fd.get("password") === "string" ? (fd.get("password") as string).slice(0, 200) : "";
  if (!login || !password) return { error: "Giriş adı və ya şifrə yanlışdır." };
  const res = await loginStaff(login, password, await clientIp());
  if (!res.ok) {
    return { error: res.reason === "locked" ? "5 səhv cəhddən sonra giriş 15 dəqiqəlik bağlandı." : "Giriş adı və ya şifrə yanlışdır." };
  }
  if (!(await createStaffSession(res.staffId, res.passwordHash))) return { error: "Giriş adı və ya şifrə yanlışdır." };
  const next = safeNext(fd.get("next"), "/facemark");
  redirect(next.startsWith("/facemark") && !next.startsWith("/facemark/login") ? next : "/facemark");
}

export async function staffLogoutAction(): Promise<void> {
  await destroyStaffSession();
  redirect("/facemark/login");
}
