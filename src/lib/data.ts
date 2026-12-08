import "server-only";
import { randomBytes } from "node:crypto";
import { and, asc, eq, inArray, isNotNull, isNull, ne, notInArray, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { agendaItems, blocks, meetingRequests, programItems, users, type MeetingRequest, type User } from "@/db/schema";
import { isUuid } from "./ids";
import { decodeCursor, encodeCursor } from "./pagination";
import { rank, type Match, type MatchProfile } from "./matching";

export const DAILY_REQUEST_LIMIT = 20;

// ---------- programme ----------

/** The live programme. `deleted`: the panel's trash instead (items removed with "Sil", restorable). */
export async function listProgram(opts: { includeUnpublished?: boolean; deleted?: boolean } = {}) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(programItems)
    .where(
      and(
        opts.deleted ? isNotNull(programItems.deletedAt) : isNull(programItems.deletedAt),
        opts.includeUnpublished ? undefined : eq(programItems.published, true),
      ),
    )
    .orderBy(asc(programItems.startsAt), asc(programItems.hall));
  return rows;
}

export async function agendaIds(userId: string): Promise<Set<string>> {
  const db = await getDb();
  const rows = await db.select({ id: agendaItems.programItemId }).from(agendaItems).where(eq(agendaItems.userId, userId));
  return new Set(rows.map((r) => r.id));
}

/** How many people put each session in their programme (organiser view and programme page). */
export async function agendaCounts(): Promise<Map<string, number>> {
  const db = await getDb();
  const rows = await db
    .select({ id: agendaItems.programItemId, n: sql<number>`count(*)::int` })
    .from(agendaItems)
    .groupBy(agendaItems.programItemId);
  return new Map(rows.map((r) => [r.id, r.n]));
}

// ---------- people ----------

export type PublicPerson = Pick<User, "id" | "fullName" | "company" | "position" | "role" | "bio" | "seeking" | "offering" | "interests">;

const publicCols = {
  id: users.id,
  fullName: users.fullName,
  company: users.company,
  position: users.position,
  role: users.role,
  bio: users.bio,
  seeking: users.seeking,
  offering: users.offering,
  interests: users.interests,
};

async function blockedEitherWay(userId: string): Promise<Set<string>> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(blocks)
    .where(or(eq(blocks.blockerId, userId), eq(blocks.blockedId, userId)));
  return new Set(rows.map((b) => (b.blockerId === userId ? b.blockedId : b.blockerId)));
}

export type Relation = { status: "none" | "outgoing" | "incoming" | "connected"; requestId?: string };

export async function relations(userId: string): Promise<Map<string, Relation>> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(meetingRequests)
    .where(
      and(
        or(eq(meetingRequests.fromUserId, userId), eq(meetingRequests.toUserId, userId)),
        inArray(meetingRequests.status, ["pending", "accepted"]),
      ),
    );
  const map = new Map<string, Relation>();
  for (const r of rows) {
    const other = r.fromUserId === userId ? r.toUserId : r.fromUserId;
    const status = r.status === "accepted" ? "connected" : r.fromUserId === userId ? "outgoing" : "incoming";
    map.set(other, { status, requestId: r.id });
  }
  return map;
}

/**
 * Everyone who can be suggested, with their picked panels. Home and Networking need it on
 * every visit; under event load re-reading it each time was the most expensive part of those
 * pages, so each app process keeps one copy for POOL_TTL_MS (a new attendee shows up in
 * suggestions within that time). The person asking is always read fresh.
 */
const POOL_TTL_MS = 15_000;
type Pool = { candidates: Array<PublicPerson & { email: string }>; agendaBy: Map<string, string[]> };
let pool: { at: number; value: Promise<Pool> } | null = null;

function candidatePool(): Promise<Pool> {
  if (pool && Date.now() - pool.at < POOL_TTL_MS) return pool.value;
  const value = (async () => {
    const db = await getDb();
    const [candidates, agendaRows] = await Promise.all([
      db
        .select({ ...publicCols, email: users.email })
        .from(users)
        .where(and(eq(users.profileComplete, true), eq(users.discoverable, true))),
      db.select().from(agendaItems),
    ]);
    const agendaBy = new Map<string, string[]>();
    for (const a of agendaRows) {
      const list = agendaBy.get(a.userId) ?? [];
      list.push(a.programItemId);
      agendaBy.set(a.userId, list);
    }
    return { candidates, agendaBy };
  })();
  pool = { at: Date.now(), value };
  value.catch(() => {
    if (pool?.value === value) pool = null; // a failed read must not stick
  });
  return value;
}

/** For tests that change profiles between calls. */
export function resetCandidatePool() {
  pool = null;
}

export async function suggestions(me: User, limit = 20): Promise<Array<{ person: PublicPerson } & Match>> {
  const [{ candidates, agendaBy }, myAgenda, excluded] = await Promise.all([candidatePool(), agendaIds(me.id), blockedEitherWay(me.id)]);
  const toProfile = (u: { id: string; role: string; company: string; email: string; seeking: string[]; offering: string[]; interests: string[] }): MatchProfile => ({
    id: u.id,
    role: u.role,
    company: u.company,
    email: u.email,
    seeking: u.seeking,
    offering: u.offering,
    interests: u.interests,
    agenda: u.id === me.id ? [...myAgenda] : (agendaBy.get(u.id) ?? []),
  });
  const ranked = rank(toProfile(me), candidates.map(toProfile), excluded, limit);
  const byId = new Map(candidates.map((c) => [c.id, c]));
  return ranked.map((m) => {
    const c = byId.get(m.id)!;
    const { email: _email, ...person } = c;
    void _email;
    return { person, score: m.score, reasons: m.reasons };
  });
}

export const SEARCH_PAGE = 30;

/**
 * Search the directory. The person themself and anyone blocked either way are left out IN the
 * query, before the limit, so a page is never emptied by people who were filtered afterwards.
 * Legacy `page` links grow a bounded prefix; `after` continues past it with a bounded next page.
 */
export async function searchPeople(me: User, q: string, role: string, page = 1, after?: string): Promise<{ people: PublicPerson[]; hasMore: boolean; nextCursor: string | null }> {
  const db = await getDb();
  const excluded = [...(await blockedEitherWay(me.id))];
  const term = q.trim().slice(0, 80);
  const like = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const cursor = decodeCursor(after);
  const want = cursor ? SEARCH_PAGE : Math.min(Math.max(1, Math.floor(page) || 1), 50) * SEARCH_PAGE;
  const rows = await db
    .select(publicCols)
    .from(users)
    .where(
      and(
        eq(users.profileComplete, true),
        eq(users.discoverable, true),
        ne(users.id, me.id),
        cursor ? sql`(${users.fullName}, ${users.id}) > (${cursor[0]}, ${cursor[1]}::uuid)` : undefined,
        excluded.length ? notInArray(users.id, excluded) : undefined,
        role ? eq(users.role, role) : undefined,
        term
          ? or(sql`${users.fullName} ilike ${like}`, sql`${users.company} ilike ${like}`, sql`${users.position} ilike ${like}`)
          : undefined,
      ),
    )
    .orderBy(asc(users.fullName), asc(users.id))
    .limit(want + 1);
  const people = rows.slice(0, want);
  const last = people.at(-1);
  const hasMore = rows.length > want;
  return { people, hasMore, nextCursor: hasMore && last ? encodeCursor(last.fullName, last.id) : null };
}

export async function getPerson(me: User, id: string): Promise<PublicPerson | null> {
  if (!isUuid(id)) return null;
  const db = await getDb();
  const excluded = await blockedEitherWay(me.id);
  if (excluded.has(id)) return null;
  const [row] = await db
    .select({ ...publicCols, profileComplete: users.profileComplete })
    .from(users)
    .where(eq(users.id, id));
  if (!row || !row.profileComplete) return null;
  const { profileComplete: _p, ...person } = row;
  void _p;
  return person;
}

// ---------- meetings ----------

export type MeetingView = MeetingRequest & {
  other: PublicPerson & { email?: string; phone?: string; linkedin?: string };
  direction: "in" | "out";
};

export async function myMeetings(me: User): Promise<MeetingView[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(meetingRequests)
    .where(
      and(
        or(eq(meetingRequests.fromUserId, me.id), eq(meetingRequests.toUserId, me.id)),
        inArray(meetingRequests.status, ["pending", "accepted"]),
      ),
    )
    .orderBy(sql`${meetingRequests.createdAt} desc`);
  if (rows.length === 0) return [];
  const otherIds = rows.map((r) => (r.fromUserId === me.id ? r.toUserId : r.fromUserId));
  const people = await db
    .select({ ...publicCols, email: users.email, phone: users.phone, linkedin: users.linkedin })
    .from(users)
    .where(inArray(users.id, otherIds));
  const byId = new Map(people.map((p) => [p.id, p]));
  const excluded = await blockedEitherWay(me.id);
  return rows
    .filter((r) => !excluded.has(r.fromUserId === me.id ? r.toUserId : r.fromUserId))
    .map((r) => {
      const otherId = r.fromUserId === me.id ? r.toUserId : r.fromUserId;
      const p = byId.get(otherId)!;
      // Contact details only once both sides agreed.
      const other =
        r.status === "accepted"
          ? p
          : { ...p, email: undefined, phone: undefined, linkedin: undefined };
      return { ...r, other, direction: r.fromUserId === me.id ? ("out" as const) : ("in" as const) };
    });
}

export type RequestResult = { ok: true } | { ok: false; reason: "self" | "not_found" | "exists" | "limit" | "blocked" };

export async function sendMeetingRequest(me: User, toId: string, message: string, via: "request" | "qr" = "request"): Promise<RequestResult> {
  if (!isUuid(toId)) return { ok: false, reason: "not_found" };
  if (toId === me.id) return { ok: false, reason: "self" };
  const db = await getDb();
  const [target] = await db.select({ id: users.id, complete: users.profileComplete }).from(users).where(eq(users.id, toId));
  if (!target || (via === "request" && !target.complete)) return { ok: false, reason: "not_found" };
  if ((await blockedEitherWay(me.id)).has(toId)) return { ok: false, reason: "blocked" };

  const rel = (await relations(me.id)).get(toId);
  if (via === "qr") {
    // Met in person: accept whatever is pending between the two, or connect directly.
    if (rel?.status === "connected") return { ok: true };
    if (rel?.requestId) {
      await db
        .update(meetingRequests)
        .set({ status: "accepted", respondedAt: new Date() })
        .where(and(eq(meetingRequests.id, rel.requestId), eq(meetingRequests.status, "pending")));
      return { ok: true };
    }
    await db
      .insert(meetingRequests)
      .values({ fromUserId: me.id, toUserId: toId, status: "accepted", via: "qr", respondedAt: new Date() })
      .onConflictDoNothing();
    return { ok: true };
  }

  if (rel) return { ok: false, reason: "exists" };
  return db.transaction(async (tx): Promise<RequestResult> => {
    // One request at a time per sender, so parallel sends cannot pass the daily count together.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`meet:${me.id}`}))`);
    const since = new Date(Date.now() - 86_400_000);
    const [{ n }] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(meetingRequests)
      .where(and(eq(meetingRequests.fromUserId, me.id), eq(meetingRequests.via, "request"), sql`${meetingRequests.createdAt} > ${since}`));
    if (n >= DAILY_REQUEST_LIMIT) return { ok: false, reason: "limit" };

    const inserted = await tx
      .insert(meetingRequests)
      .values({ fromUserId: me.id, toUserId: toId, message: message.trim().slice(0, 300) })
      .onConflictDoNothing()
      .returning({ id: meetingRequests.id });
    return inserted.length ? { ok: true } : { ok: false, reason: "exists" };
  });
}

/** accept/decline: only the recipient; cancel: either side. */
export async function respondMeeting(me: User, requestId: string, action: "accept" | "decline" | "cancel"): Promise<boolean> {
  if (!isUuid(requestId)) return false;
  const db = await getDb();
  const status = action === "accept" ? "accepted" : action === "decline" ? "declined" : "cancelled";
  const who =
    action === "cancel"
      ? or(eq(meetingRequests.fromUserId, me.id), eq(meetingRequests.toUserId, me.id))
      : eq(meetingRequests.toUserId, me.id);
  const from = action === "cancel" ? inArray(meetingRequests.status, ["pending", "accepted"]) : eq(meetingRequests.status, "pending");
  const res = await db
    .update(meetingRequests)
    .set({ status, respondedAt: new Date() })
    .where(and(eq(meetingRequests.id, requestId), who, from))
    .returning({ id: meetingRequests.id });
  return res.length > 0;
}

export async function blockPerson(me: User, otherId: string): Promise<void> {
  if (!isUuid(otherId) || otherId === me.id) return;
  const db = await getDb();
  await db.insert(blocks).values({ blockerId: me.id, blockedId: otherId }).onConflictDoNothing();
  await db
    .update(meetingRequests)
    .set({ status: "cancelled", respondedAt: new Date() })
    .where(
      and(
        inArray(meetingRequests.status, ["pending", "accepted"]),
        or(
          and(eq(meetingRequests.fromUserId, me.id), eq(meetingRequests.toUserId, otherId)),
          and(eq(meetingRequests.fromUserId, otherId), eq(meetingRequests.toUserId, me.id)),
        ),
      ),
    );
}

// ---------- organiser stats ----------

export async function organiserStats() {
  const db = await getDb();
  const [totals] = await db
    .select({
      registered: sql<number>`count(*)::int`,
      complete: sql<number>`count(*) filter (where ${users.profileComplete})::int`,
    })
    .from(users);
  const byRole = await db
    .select({ role: users.role, n: sql<number>`count(*)::int` })
    .from(users)
    .where(eq(users.profileComplete, true))
    .groupBy(users.role);
  const [meet] = await db
    .select({
      requests: sql<number>`count(*) filter (where ${meetingRequests.via} = 'request')::int`,
      accepted: sql<number>`count(*) filter (where ${meetingRequests.status} = 'accepted')::int`,
      pending: sql<number>`count(*) filter (where ${meetingRequests.status} = 'pending')::int`,
      viaQr: sql<number>`count(*) filter (where ${meetingRequests.via} = 'qr' and ${meetingRequests.status} = 'accepted')::int`,
    })
    .from(meetingRequests);
  const interestRows = await db.execute<{ code: string; n: number }>(
    sql`select unnest(interests) as code, count(*)::int as n from users where profile_complete group by 1 order by 2 desc`,
  );
  const interests = (Array.isArray(interestRows) ? interestRows : (interestRows as { rows: { code: string; n: number }[] }).rows) as {
    code: string;
    n: number;
  }[];
  return { totals, byRole, meetings: meet, interests, sessions: await agendaCounts() };
}

/**
 * A new QR card token: the old picture of the code stops connecting anyone (audit F07).
 * People already connected stay connected; blocking is how someone is removed.
 */
export async function renewCardToken(userId: string): Promise<string> {
  const db = await getDb();
  const token = randomBytes(16).toString("base64url");
  await db.update(users).set({ cardToken: token }).where(eq(users.id, userId));
  return token;
}
