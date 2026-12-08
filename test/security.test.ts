import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

import { getDb } from "@/db";
import { otpCodes, sessions, users, type User } from "@/db/schema";
import { loginWithPassword, mayResetPassword, requestOtp, setPassword, verifyOtp } from "@/lib/auth";
import { sendMeetingRequest } from "@/lib/data";
import { clashesWithPicked } from "@/lib/schedule";

async function signUp(email: string): Promise<string> {
  const r = await requestOtp(email);
  if (!r.ok) throw new Error("rate limited");
  const v = await verifyOtp(email, r.code);
  if (!v.ok) throw new Error(v.reason);
  return v.userId;
}

async function profile(id: string, role: string): Promise<User> {
  const db = await getDb();
  const [u] = await db.update(users).set({ fullName: "T", company: `Co ${id}`, role, profileComplete: true }).where(eq(users.id, id)).returning();
  return u;
}

async function addSession(userId: string, reauthUntil: Date | null = null): Promise<string> {
  const db = await getDb();
  const [s] = await db
    .insert(sessions)
    .values({ tokenHash: `t-${Math.random()}`, userId, expiresAt: new Date(Date.now() + 86_400_000), reauthUntil })
    .returning({ id: sessions.id });
  return s.id;
}

beforeAll(async () => {
  await getDb();
});

describe("e-mail codes", () => {
  it("a new code makes the earlier one useless, also after the new one is used", async () => {
    const email = "two-codes@example.az";
    const first = await requestOtp(email);
    const second = await requestOtp(email);
    if (!first.ok || !second.ok) throw new Error();
    if (first.code === second.code) return; // 1 in a million: nothing to compare
    expect(await verifyOtp(email, first.code)).toEqual({ ok: false, reason: "invalid" });
    expect((await verifyOtp(email, second.code)).ok).toBe(true);
    expect((await verifyOtp(email, first.code)).ok).toBe(false);
    const db = await getDb();
    const live = (await db.select().from(otpCodes).where(eq(otpCodes.email, email))).filter((r) => !r.consumedAt);
    expect(live).toHaveLength(0);
  });

  it("parallel guesses cannot go past 5 attempts", async () => {
    const email = "guess@example.az";
    const r = await requestOtp(email);
    if (!r.ok) throw new Error();
    const wrong = r.code === "000000" ? "111111" : "000000";
    await Promise.all(Array.from({ length: 12 }, () => verifyOtp(email, wrong)));
    const db = await getDb();
    const [row] = await db.select().from(otpCodes).where(eq(otpCodes.email, email));
    expect(row.attempts).toBe(5);
    expect(await verifyOtp(email, r.code)).toEqual({ ok: false, reason: "locked" });
  });

  it("parallel code requests still stop at 3 per 10 minutes", async () => {
    const email = "burst@example.az";
    const res = await Promise.all(Array.from({ length: 8 }, () => requestOtp(email)));
    expect(res.filter((r) => r.ok)).toHaveLength(3);
  });
});

describe("passwords and sessions", () => {
  it("setting a password signs the account out everywhere else and uses up the code window", async () => {
    const id = await signUp("owner@example.az");
    const mine = await addSession(id, new Date(Date.now() + 60_000));
    await addSession(id); // e.g. a stolen cookie
    await addSession(id);
    await setPassword(id, "a-new-password", mine);
    const db = await getDb();
    const left = await db.select().from(sessions).where(eq(sessions.userId, id));
    expect(left.map((s) => s.id)).toEqual([mine]);
    expect(left[0].reauthUntil).toBeNull();
  });

  it("only a fresh code sign-in (or no password yet) allows setting a password without the old one", () => {
    const base = { sessionId: "s" };
    const withPw = { passwordHash: "scrypt$x" } as User;
    const noPw = { passwordHash: null } as User;
    expect(mayResetPassword({ ...base, user: noPw, reauthUntil: null })).toBe(true);
    expect(mayResetPassword({ ...base, user: withPw, reauthUntil: null })).toBe(false);
    expect(mayResetPassword({ ...base, user: withPw, reauthUntil: new Date(Date.now() - 1000) })).toBe(false);
    expect(mayResetPassword({ ...base, user: withPw, reauthUntil: new Date(Date.now() + 60_000) })).toBe(true);
  });

  it("parallel wrong passwords are all counted and lock that address", async () => {
    const email = "race@example.az";
    const id = await signUp(email);
    await setPassword(id, "right-password");
    await Promise.all(Array.from({ length: 5 }, () => loginWithPassword(email, "nope")));
    expect(await loginWithPassword(email, "right-password")).toEqual({ ok: false, reason: "locked" });
  });
});

describe("meeting requests", () => {
  it("parallel sends stop at 20 per day", async () => {
    const sender = await profile(await signUp("burst@sender.az"), "retail");
    const targets = [];
    for (let i = 0; i < 25; i++) targets.push(await profile(await signUp(`p${i}@burst${i}.az`), "producer"));
    const res = await Promise.all(targets.map((t) => sendMeetingRequest(sender, t.id, "")));
    expect(res.filter((r) => r.ok)).toHaveLength(20);
    expect(res.filter((r) => !r.ok && r.reason === "limit")).toHaveLength(5);
  });
});

describe("programme clashes", () => {
  const s = (id: string, startsAt: string, endsAt: string) => ({ id, kind: "session" as const, startsAt, endsAt });
  const all = [s("a", "11:00", "12:30"), s("b", "12:00", "13:00"), s("c", "14:00", "15:30"), { ...s("lunch", "12:30", "14:00"), kind: "other" as const }];

  it("flags two picked panels at the same time, both ways", () => {
    const picked = new Set(["a", "b"]);
    expect(clashesWithPicked(all[0], all, picked)).toBe(true);
    expect(clashesWithPicked(all[1], all, picked)).toBe(true);
    expect(clashesWithPicked(all[2], all, picked)).toBe(false);
  });

  it("flags an unpicked panel that clashes with a picked one, and ignores breaks", () => {
    expect(clashesWithPicked(all[1], all, new Set(["a"]))).toBe(true);
    expect(clashesWithPicked(all[2], all, new Set(["a"]))).toBe(false);
    expect(clashesWithPicked(all[3], all, new Set(["a", "c"]))).toBe(false);
  });
});
