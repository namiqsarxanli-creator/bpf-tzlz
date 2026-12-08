// Regression tests for the 1 Dec 2026 audit (F01-F12). Each test shows the safe behaviour
// the audit asked for; before the fixes they failed the way the audit reproduced.
import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined),
    set: (k: string, v: string, o?: { maxAge?: number }) => (o?.maxAge === 0 || v === "" ? jar.delete(k) : jar.set(k, v)),
    delete: (k: string) => jar.delete(k),
  }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));

import { getDb } from "@/db";
import { agendaItems, feedback, programItems, sessions, staffAccounts, staffSessions, users, type User } from "@/db/schema";
import { createSession, hashPassword, loginWithPassword, requestOtp, setPassword, verifyOtp, withNext } from "@/lib/auth";
import { feedbackCounts, listFeedback } from "@/lib/content";
import { blockPerson, listProgram, renewCardToken, searchPeople, SEARCH_PAGE } from "@/lib/data";
import { itemDescription } from "@/lib/locale";
import { IP_LIMITS } from "@/lib/ratelimit";
import { createStaffSession, loginStaff } from "@/lib/staff";

async function person(email: string, name = "T"): Promise<User> {
  const r = await requestOtp(email);
  if (!r.ok) throw new Error();
  const v = await verifyOtp(email, r.code);
  if (!v.ok) throw new Error();
  const db = await getDb();
  const [u] = await db
    .update(users)
    .set({ fullName: name, company: email, role: "retail", profileComplete: true })
    .where(eq(users.id, v.userId))
    .returning();
  return u;
}

beforeAll(async () => {
  await getDb();
});

describe("F01: a sign-in that started before a password reset cannot leave a session after it", () => {
  it("attendee: the old password's check finishes after the reset -> no session", async () => {
    const u = await person("race@f01.az");
    await setPassword(u.id, "Old-password-1");
    const login = await loginWithPassword(u.email, "Old-password-1"); // checked against the old hash...
    if (!login.ok) throw new Error();
    await setPassword(u.id, "New-password-2"); // ...then the owner resets it
    jar.clear();
    expect(await createSession(login.userId, { passwordHash: login.passwordHash })).toBe(false);
    const db = await getDb();
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(sessions).where(eq(sessions.userId, u.id));
    expect(n).toBe(0);
    expect(jar.size).toBe(0);
    // the new password signs in normally
    const fresh = await loginWithPassword(u.email, "New-password-2");
    if (!fresh.ok) throw new Error();
    expect(await createSession(fresh.userId, { passwordHash: fresh.passwordHash })).toBe(true);
  });

  it("FACEMARK panel: same rule", async () => {
    const db = await getDb();
    const [s] = await db.insert(staffAccounts).values({ login: "f01staff", name: "F", passwordHash: await hashPassword("Old-panel-pass-1") }).returning();
    const login = await loginStaff("f01staff", "Old-panel-pass-1");
    if (!login.ok) throw new Error();
    await db.update(staffAccounts).set({ passwordHash: await hashPassword("New-panel-pass-2") }).where(eq(staffAccounts.id, s.id));
    expect(await createStaffSession(login.staffId, login.passwordHash)).toBe(false);
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(staffSessions).where(eq(staffSessions.staffId, s.id));
    expect(n).toBe(0);
  });
});

describe("F03: one venue IP fits the whole morning's first sign-ins", () => {
  it("at least 1000 code requests per 10 minutes (500+ attendees, some twice)", () => {
    expect(IP_LIMITS.otp).toBeGreaterThanOrEqual(1000);
    expect(IP_LIMITS.verify).toBeGreaterThanOrEqual(IP_LIMITS.otp);
  });
});

describe("F05: search is not emptied by blocked people", () => {
  it("51 matches, the first 50 blocked -> the 51st is still found", async () => {
    const me = await person("me@f05.az", "Searcher");
    for (let i = 0; i < 50; i++) {
      const b = await person(`b${i}@f05.az`, `Aaa Blocked ${String(i).padStart(2, "0")}`);
      await blockPerson(me, b.id);
    }
    const free = await person("free@f05.az", "Zzz Findable");
    const { people } = await searchPeople(me, "f05.az", "");
    expect(people.map((p) => p.id)).toEqual([free.id]);
  });

  it("'show more' pages through everyone", async () => {
    const me = await person("me@f05b.az", "Pager");
    for (let i = 0; i < SEARCH_PAGE + 5; i++) await person(`p${i}@f05b.az`, `Page Person ${String(i).padStart(2, "0")}`);
    const one = await searchPeople(me, "f05b.az", "", 1);
    expect(one.people).toHaveLength(SEARCH_PAGE);
    expect(one.hasMore).toBe(true);
    const two = await searchPeople(me, "f05b.az", "", 2);
    expect(two.people).toHaveLength(SEARCH_PAGE + 5);
    expect(two.hasMore).toBe(false);
  });
});

describe("F06: an old unread message is never cut off", () => {
  it("the unread filter finds it behind many newer read ones, and the counts agree", async () => {
    const db = await getDb();
    const u = await person("fb@f06.az");
    await db.insert(feedback).values({ userId: u.id, kind: "complaint", message: "old unread complaint", status: "new", createdAt: new Date("2026-11-01T08:00:00Z") });
    await db.insert(feedback).values(
      Array.from({ length: 150 }, (_, i) => ({ userId: u.id, kind: "suggestion" as const, message: `newer ${i}`, status: "read" as const, createdAt: new Date(Date.parse("2026-11-20T08:00:00Z") + i * 1000) })),
    );
    const unread = await listFeedback("new", 100);
    expect(unread.items.some((m) => m.message === "old unread complaint")).toBe(true);
    const counts = await feedbackCounts();
    const allNew = await listFeedback("new", 5000);
    expect(allNew.items).toHaveLength(counts.unread);
    const first = await listFeedback("all", 100);
    expect(first.items).toHaveLength(100);
    expect(first.hasMore).toBe(true);
  });
});

describe("F07: a QR card can be renewed so an old picture stops working", () => {
  it("the old token no longer belongs to anyone", async () => {
    const u = await person("card@f07.az");
    const db = await getDb();
    const old = u.cardToken;
    const fresh = await renewCardToken(u.id);
    expect(fresh).not.toBe(old);
    expect(await db.select({ id: users.id }).from(users).where(eq(users.cardToken, old))).toHaveLength(0);
    expect((await db.select({ id: users.id }).from(users).where(eq(users.cardToken, fresh)))[0].id).toBe(u.id);
  });
});

describe("F08: every sign-in link keeps where the person was going", () => {
  it("adds a safe ?next= only when there is one", () => {
    expect(withNext("/login", "/c/abc")).toBe("/login?next=%2Fc%2Fabc");
    expect(withNext("/login/code", "")).toBe("/login/code");
  });
});

describe("F11: 'Sil' in the panel can be undone", () => {
  it("delete hides the item but keeps attendees' picks; restore brings both back; for good only with the box ticked", async () => {
    vi.doMock("@/lib/staff", async (orig) => ({ ...(await orig<typeof import("@/lib/staff")>()), requireStaff: async () => ({ id: "x", login: "t", name: "T", role: "organiser" }) }));
    const { deleteProgramItemAction, restoreProgramItemAction, purgeProgramItemAction } = await import("@/app/facemark/actions");
    const db = await getDb();
    const u = await person("pick@f11.az");
    const [item] = await db.insert(programItems).values({ kind: "session", title: "F11 panel", startsAt: "17:00", endsAt: "17:30" }).returning();
    await db.insert(agendaItems).values({ userId: u.id, programItemId: item.id });
    const fd = (extra: Record<string, string> = {}) => {
      const f = new FormData();
      f.set("id", item.id);
      for (const [k, v] of Object.entries(extra)) f.set(k, v);
      return f;
    };

    await deleteProgramItemAction(fd());
    expect((await listProgram()).some((p) => p.id === item.id)).toBe(false);
    expect((await listProgram({ includeUnpublished: true, deleted: true })).some((p) => p.id === item.id)).toBe(true);
    expect(await db.select().from(agendaItems).where(eq(agendaItems.programItemId, item.id))).toHaveLength(1);

    await purgeProgramItemAction(fd()); // box not ticked: nothing happens
    expect(await db.select().from(programItems).where(eq(programItems.id, item.id))).toHaveLength(1);

    await restoreProgramItemAction(fd());
    expect((await listProgram()).some((p) => p.id === item.id)).toBe(true);
    expect(await db.select().from(agendaItems).where(eq(agendaItems.programItemId, item.id))).toHaveLength(1);

    await purgeProgramItemAction(fd({ confirm: "on" })); // not in the trash: refused
    expect(await db.select().from(programItems).where(eq(programItems.id, item.id))).toHaveLength(1);
    await deleteProgramItemAction(fd());
    await purgeProgramItemAction(fd({ confirm: "on" }));
    expect(await db.select().from(programItems).where(eq(programItems.id, item.id))).toHaveLength(0);
  });
});

describe("F12: descriptions follow the language", () => {
  it("EN/RU when filled, Azerbaijani otherwise; the starting programme comes translated", async () => {
    const item = { description: "Az mətn", descriptionEn: "English text", descriptionRu: "" };
    expect(itemDescription(item, "en")).toBe("English text");
    expect(itemDescription(item, "ru")).toBe("Az mətn");
    expect(itemDescription(item, "az")).toBe("Az mətn");
    const opening = (await listProgram()).find((p) => p.description === "Təşkilatçının salamlama nitqi.");
    expect(opening?.descriptionEn).toBe("Welcome address by the organisers.");
  });
});
