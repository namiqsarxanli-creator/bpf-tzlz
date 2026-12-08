import "server-only";
import { and, asc, desc, eq, gt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { feedback, sponsors, users, type Sponsor } from "@/db/schema";
import { isUuid } from "./ids";
import { decodeCursor, encodeCursor } from "./pagination";
import type { Locale } from "./locale";

// ---------- sponsors and partners ----------

export type PublicSponsor = Omit<Sponsor, "logo"> & { hasLogo: boolean };

const sponsorCols = {
  id: sponsors.id,
  name: sponsors.name,
  category: sponsors.category,
  categoryEn: sponsors.categoryEn,
  categoryRu: sponsors.categoryRu,
  description: sponsors.description,
  descriptionEn: sponsors.descriptionEn,
  descriptionRu: sponsors.descriptionRu,
  website: sponsors.website,
  logoType: sponsors.logoType,
  logoVersion: sponsors.logoVersion,
  sortOrder: sponsors.sortOrder,
  published: sponsors.published,
  createdAt: sponsors.createdAt,
  updatedAt: sponsors.updatedAt,
  hasLogo: sql<boolean>`${sponsors.logo} is not null`,
};

/** Sponsors without the logo bytes (those come from /sponsors/<id>/logo). */
export async function listSponsors({ includeHidden = false } = {}): Promise<PublicSponsor[]> {
  const db = await getDb();
  return db
    .select(sponsorCols)
    .from(sponsors)
    .where(includeHidden ? undefined : eq(sponsors.published, true))
    .orderBy(asc(sponsors.sortOrder), asc(sponsors.createdAt));
}

export function sponsorText(s: PublicSponsor, field: "category" | "description", locale: Locale): string {
  const en = field === "category" ? s.categoryEn : s.descriptionEn;
  const ru = field === "category" ? s.categoryRu : s.descriptionRu;
  if (locale === "ru") return ru || en || s[field];
  if (locale === "en") return en || s[field];
  return s[field];
}

/** Groups in the order of their first sponsor; a sponsor without a group goes under "". */
export function groupSponsors(list: PublicSponsor[], locale: Locale): { title: string; items: PublicSponsor[] }[] {
  const groups = new Map<string, { title: string; items: PublicSponsor[] }>();
  for (const s of list) {
    const key = s.category.trim().toLowerCase();
    if (!groups.has(key)) groups.set(key, { title: sponsorText(s, "category", locale), items: [] });
    groups.get(key)!.items.push(s);
  }
  return [...groups.values()];
}

export function logoUrl(s: Pick<PublicSponsor, "id" | "logoVersion">): string {
  return `/sponsors/${s.id}/logo?v=${s.logoVersion}`;
}

export async function sponsorLogo(id: string): Promise<{ bytes: Buffer; type: string } | null> {
  if (!isUuid(id)) return null;
  const db = await getDb();
  const [row] = await db
    .select({ logo: sponsors.logo, type: sponsors.logoType, published: sponsors.published })
    .from(sponsors)
    .where(eq(sponsors.id, id));
  if (!row?.logo || !row.published) return null;
  return { bytes: row.logo, type: row.type };
}

export const LOGO_MAX_BYTES = 1_000_000;

/** The real type from the first bytes; the browser-sent type and file name are not trusted. SVG is refused (it can carry scripts). */
export function sniffImage(b: Buffer): "image/png" | "image/jpeg" | "image/webp" | null {
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 12 && b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

// ---------- suggestions and complaints ----------

export const FEEDBACK_MAX = 1000;
const FEEDBACK_PER_HOUR = 5;

export type FeedbackResult = { ok: true } | { ok: false; reason: "too_short" | "limit" };

export async function sendFeedback(
  userId: string,
  kind: "suggestion" | "complaint",
  message: string,
  showName: boolean,
): Promise<FeedbackResult> {
  const text = message.trim().slice(0, FEEDBACK_MAX);
  if (text.length < 5) return { ok: false, reason: "too_short" };
  const db = await getDb();
  return db.transaction(async (tx): Promise<FeedbackResult> => {
    // One at a time per person, so parallel sends cannot pass the hourly count together.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`feedback:${userId}`}))`);
    const since = new Date(Date.now() - 3_600_000);
    const [{ n }] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(feedback)
      .where(and(eq(feedback.userId, userId), gt(feedback.createdAt, since)));
    if (n >= FEEDBACK_PER_HOUR) return { ok: false, reason: "limit" };
    await tx.insert(feedback).values({ userId, kind, message: text, showName });
    return { ok: true };
  });
}

export type FeedbackView = {
  id: string;
  kind: "suggestion" | "complaint";
  message: string;
  status: "new" | "read";
  createdAt: Date;
  /** null when sent anonymously. */
  from: { fullName: string; company: string; email: string } | null;
};

/** For FACEMARK. An anonymous message never carries the sender, even to organisers. */
export type FeedbackFilter = "all" | "new" | "suggestion" | "complaint";
export const FEEDBACK_PAGE = 100;

/**
 * The inbox, newest first. The filter runs in the database, before the limit, so an old unread
 * complaint is never cut off by newer messages. `after` continues beyond any bounded page.
 */
export async function listFeedback(filter: FeedbackFilter = "all", limit = FEEDBACK_PAGE, after?: string): Promise<{ items: FeedbackView[]; hasMore: boolean; nextCursor: string | null }> {
  const db = await getDb();
  const n = Math.min(Math.max(1, Math.floor(limit) || FEEDBACK_PAGE), 5000);
  const decoded = decodeCursor(after);
  const cursor = decoded && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(decoded[0]) &&
    decoded[0].slice(0, 4) !== "0000" && Number.isFinite(Date.parse(decoded[0])) &&
    new Date(decoded[0]).toISOString().slice(0, 23) === decoded[0].slice(0, 23) ? decoded : null;
  const where =
    filter === "new" ? eq(feedback.status, "new") : filter === "suggestion" || filter === "complaint" ? eq(feedback.kind, filter) : undefined;
  const rows = await db
    .select({
      id: feedback.id,
      kind: feedback.kind,
      message: feedback.message,
      status: feedback.status,
      createdAt: feedback.createdAt,
      // Preserve PostgreSQL microseconds; JS Date truncation can skip rows at page boundaries.
      cursorTime: sql<string>`to_char(${feedback.createdAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
      showName: feedback.showName,
      fullName: users.fullName,
      company: users.company,
      email: users.email,
    })
    .from(feedback)
    .leftJoin(users, eq(users.id, feedback.userId))
    .where(and(where, cursor ? sql`(${feedback.createdAt}, ${feedback.id}) < (${cursor[0]}::timestamptz, ${cursor[1]}::uuid)` : undefined))
    .orderBy(desc(feedback.createdAt), desc(feedback.id))
    .limit(n + 1);
  const items = rows.slice(0, n).map((r) => ({
    id: r.id,
    kind: r.kind,
    message: r.message,
    status: r.status,
    createdAt: r.createdAt,
    from: r.showName && r.email ? { fullName: r.fullName ?? "", company: r.company ?? "", email: r.email } : null,
  }));
  const hasMore = rows.length > n;
  const last = rows.slice(0, n).at(-1);
  return { items, hasMore, nextCursor: hasMore && last ? encodeCursor(last.cursorTime, last.id) : null };
}

/** Counts over the whole table, for the tabs and the unread badge. */
export async function feedbackCounts(): Promise<{ total: number; unread: number; suggestion: number; complaint: number }> {
  const db = await getDb();
  const [r] = await db
    .select({
      total: sql<number>`count(*)::int`,
      unread: sql<number>`count(*) filter (where ${feedback.status} = 'new')::int`,
      suggestion: sql<number>`count(*) filter (where ${feedback.kind} = 'suggestion')::int`,
      complaint: sql<number>`count(*) filter (where ${feedback.kind} = 'complaint')::int`,
    })
    .from(feedback);
  return r;
}

export async function markFeedback(id: string, status: "new" | "read"): Promise<void> {
  if (!isUuid(id)) return;
  const db = await getDb();
  await db.update(feedback).set({ status }).where(eq(feedback.id, id));
}
