import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
import { getDb } from "@/db";
import { feedback, sessions, users } from "@/db/schema";
import { changeSessionPassword, checkPassword, hashPassword, passwordDestination, safeNext, setPassword, withNext, type CurrentSession } from "@/lib/auth";
import { listFeedback } from "@/lib/content";
import { searchPeople } from "@/lib/data";
import { encodeCursor } from "@/lib/pagination";

it("password recovery unwraps setup destinations without losing the original QR target", () => {
  const target = "/c/original-card?from=scan";
  expect(passwordDestination(withNext("/set-password", target))).toBe(target);
  expect(passwordDestination(withNext("/set-password", withNext("/set-password", target)))).toBe(target);
  expect(passwordDestination("/set-password?next=https%3A%2F%2Fevil.invalid")).toBe("/home");
  let deep = target;
  for (let i = 0; i < 10; i++) deep = withNext("/set-password", deep);
  expect(passwordDestination(deep)).toBe("/home");
  // URL parsers strip ASCII tabs/newlines; accepting these would turn an in-app path into //host.
  for (const control of ["\n", "\r", "\t"]) {
    expect(safeNext(`/${control}/evil.invalid`, "/home")).toBe("/home");
  }
});

async function account(): Promise<CurrentSession> {
  const db = await getDb();
  const [user] = await db.insert(users).values({ email: `${randomUUID()}@followup.invalid`, cardToken: randomUUID(), passwordHash: await hashPassword("OriginalPassword123!"), fullName: "Followup", company: "Followup", role: "other", profileComplete: true }).returning();
  const [session] = await db.insert(sessions).values({ userId: user.id, tokenHash: randomUUID(), expiresAt: new Date(Date.now() + 3600000), reauthUntil: new Date(Date.now() + 60000) }).returning();
  return { user, sessionId: session.id, reauthUntil: session.reauthUntil };
}

describe("password changes revalidate the proof at the write", () => {
  it("a reset that keeps this session invalidates its old password proof", async () => {
    const session = await account();
    await setPassword(session.user.id, "OwnersNewPassword123!", session.sessionId);
    expect(await changeSessionPassword(session, "StaleRequestPassword123!", session.user.passwordHash!)).toBe(false);
    const [row] = await (await getDb()).select().from(users).where(eq(users.id, session.user.id));
    expect(await checkPassword("OwnersNewPassword123!", row.passwordHash!)).toBe(true);
  });
  it("an expired code window is refused even when the request started earlier", async () => {
    const session = await account();
    await (await getDb()).update(sessions).set({ reauthUntil: new Date(Date.now() - 1000) }).where(eq(sessions.id, session.sessionId));
    expect(await changeSessionPassword(session, "AttemptedPassword123!")).toBe(false);
  });
  it("a removed session cannot change a password using its cached code window", async () => {
    const session = await account();
    await (await getDb()).delete(sessions).where(eq(sessions.id, session.sessionId));
    expect(await changeSessionPassword(session, "AttemptedPassword123!")).toBe(false);
  });
  it("a fresh code allows one change, then the current password proof is needed", async () => {
    const session = await account();
    expect(await changeSessionPassword(session, "FirstChangedPassword123!")).toBe(true);
    expect(await changeSessionPassword(session, "SecondChangedPassword123!")).toBe(false);
    const db = await getDb();
    const [row] = await db.select().from(users).where(eq(users.id, session.user.id));
    expect(await changeSessionPassword(session, "SecondChangedPassword123!", row.passwordHash!)).toBe(true);
  });
  it("concurrent changes using one password proof succeed at most once", async () => {
    const session = await account();
    await (await getDb()).update(sessions).set({ reauthUntil: null }).where(eq(sessions.id, session.sessionId));
    const results = await Promise.all([
      changeSessionPassword(session, "ParallelPasswordOne123!", session.user.passwordHash!),
      changeSessionPassword(session, "ParallelPasswordTwo123!", session.user.passwordHash!),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });
});

describe("pagination reaches rows beyond the old caps", () => {
  it("the directory cursor reaches participant 1501 without repeating the first page", async () => {
    const me = (await account()).user;
    const db = await getDb();
    await db.insert(users).values(Array.from({ length: 1501 }, (_, i) => ({ email: `cursor-${i}@directory-followup.invalid`, cardToken: randomUUID(), fullName: `Cursor ${String(i).padStart(4, "0")}`, company: "Directory cursor test", role: "other", profileComplete: true })));
    const prefix = await searchPeople(me, "Directory cursor test", "", 50);
    expect(prefix.people).toHaveLength(1500);
    expect(prefix.nextCursor).toBeTruthy();
    const last = await searchPeople(me, "Directory cursor test", "", 1, prefix.nextCursor!);
    expect(last.people).toHaveLength(1);
    expect(last.people[0].fullName).toBe("Cursor 1500");
    expect(last.hasMore).toBe(false);
    expect(last.nextCursor).toBeNull();
    await expect(searchPeople(me, "Directory cursor test", "", 1, encodeCursor("bad\0text", me.id))).resolves.toMatchObject({ hasMore: true });
  });
  it("the feedback cursor reaches message 5001", async () => {
    const db = await getDb();
    await db.insert(feedback).values(Array.from({ length: 5001 }, (_, i) => ({ kind: "complaint" as const, message: `Cursor message ${i}`, createdAt: new Date(Date.parse("2026-01-01T00:00:00Z") + i) })));
    const first = await listFeedback("complaint", 5000);
    expect(first.items).toHaveLength(5000);
    const last = await listFeedback("complaint", 100, first.nextCursor!);
    expect(last.items).toHaveLength(1);
    expect(last.items[0].message).toBe("Cursor message 0");
    expect(last.hasMore).toBe(false);
  });
  it("feedback cursors keep microseconds so adjacent rows are not skipped", async () => {
    const db = await getDb();
    await db.execute(sql`insert into feedback(kind, message, created_at) values
      ('suggestion', 'micro-one', '2026-02-01T00:00:00.123456Z'),
      ('suggestion', 'micro-two', '2026-02-01T00:00:00.123455Z'),
      ('suggestion', 'micro-three', '2026-02-01T00:00:00.123454Z')`);
    const a = await listFeedback("suggestion", 1);
    const b = await listFeedback("suggestion", 1, a.nextCursor!);
    const c = await listFeedback("suggestion", 1, b.nextCursor!);
    expect([a.items[0].message, b.items[0].message, c.items[0].message]).toEqual(["micro-one", "micro-two", "micro-three"]);
    await expect(listFeedback("suggestion", 1, encodeCursor("2026-02-31T00:00:00.123456Z", a.items[0].id))).resolves.toMatchObject({ hasMore: true });
  });
});
