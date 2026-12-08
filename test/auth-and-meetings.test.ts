import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

// next/headers is only available inside a request; these tests call the data layer directly.
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

import { getDb } from "@/db";
import { otpCodes, programItems, users, type User } from "@/db/schema";
import { loginWithPassword, requestOtp, setPassword, verifyOtp } from "@/lib/auth";
import { blockPerson, myMeetings, relations, resetCandidatePool, respondMeeting, sendMeetingRequest, suggestions } from "@/lib/data";

async function signUp(email: string): Promise<string> {
  const r = await requestOtp(email);
  if (!r.ok) throw new Error("rate limited");
  const v = await verifyOtp(email, r.code);
  if (!v.ok) throw new Error(v.reason);
  return v.userId;
}

async function completeProfile(id: string, o: Partial<User>): Promise<User> {
  const db = await getDb();
  const [u] = await db
    .update(users)
    .set({ fullName: "Test", company: "Co", role: "other", profileComplete: true, ...o })
    .where(eq(users.id, id))
    .returning();
  return u;
}

beforeAll(async () => {
  await getDb();
});

describe("programme seed", () => {
  it("loads the 5 panels + opening on first start", async () => {
    const db = await getDb();
    const rows = await db.select().from(programItems).where(eq(programItems.kind, "session"));
    expect(rows.map((r) => r.code).sort()).toEqual(["I", "II", "III", "IV", "V", "opening"]);
  });
});

describe("OTP once, then password", () => {
  it("first sign-in by code creates the account; afterwards the password works and the code is single-use", async () => {
    const email = "first@example.az";
    const r = await requestOtp(email);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const v = await verifyOtp(email, r.code);
    expect(v).toMatchObject({ ok: true, isNew: true });
    expect(await verifyOtp(email, r.code)).toMatchObject({ ok: false });
    if (!v.ok) return;

    // No password yet: password login refuses, same answer as an unknown e-mail.
    expect(await loginWithPassword(email, "whatever1")).toEqual({ ok: false, reason: "invalid" });
    expect(await loginWithPassword("nobody@example.az", "whatever1")).toEqual({ ok: false, reason: "invalid" });

    await setPassword(v.userId, "Correct horse 1");
    expect(await loginWithPassword(email, "Correct horse 1")).toMatchObject({ ok: true, userId: v.userId });
    expect(await loginWithPassword(email, "wrong")).toEqual({ ok: false, reason: "invalid" });

    const db = await getDb();
    const [u] = await db.select().from(users).where(eq(users.id, v.userId));
    expect(u.passwordHash).toMatch(/^scrypt\$/);
    expect(u.passwordHash).not.toContain("Correct horse");
  });

  it("5 wrong passwords lock that e-mail for that address only, the same for unknown e-mails", async () => {
    const email = "lock@example.az";
    const id = await signUp(email);
    await setPassword(id, "right-password");
    const ip = "203.0.113.7";
    for (let i = 0; i < 4; i++) {
      expect(await loginWithPassword(email, "nope", ip)).toEqual({ ok: false, reason: "invalid" });
      expect(await loginWithPassword("nobody-here@example.az", "nope", ip)).toEqual({ ok: false, reason: "invalid" });
    }
    // The 5th wrong password locks: identical answers for a real and an unknown e-mail (no oracle).
    expect(await loginWithPassword(email, "nope", ip)).toEqual({ ok: false, reason: "locked" });
    expect(await loginWithPassword("nobody-here@example.az", "nope", ip)).toEqual({ ok: false, reason: "locked" });
    expect(await loginWithPassword(email, "right-password", ip)).toEqual({ ok: false, reason: "locked" });
    // The owner on another address (phone, home) is not locked out by someone else's guesses.
    expect((await loginWithPassword(email, "right-password", "198.51.100.9")).ok).toBe(true);
    // The lock is not stored on the account.
    const db = await getDb();
    const [u] = await db.select().from(users).where(eq(users.id, id));
    expect(u.lockedUntil).toBeNull();
  });

  it("a right password clears that address's count", async () => {
    const email = "clear@example.az";
    const id = await signUp(email);
    await setPassword(id, "right-password");
    const ip = "203.0.113.8";
    for (let i = 0; i < 4; i++) await loginWithPassword(email, "nope", ip);
    expect((await loginWithPassword(email, "right-password", ip)).ok).toBe(true);
    for (let i = 0; i < 4; i++) expect(await loginWithPassword(email, "nope", ip)).toEqual({ ok: false, reason: "invalid" });
  });

  it("locks a code after 5 wrong tries and limits code requests to 3 per 10 minutes", async () => {
    const email = "otp@example.az";
    const r = await requestOtp(email);
    if (!r.ok) throw new Error();
    const wrong = r.code === "000000" ? "111111" : "000000";
    for (let i = 0; i < 4; i++) expect(await verifyOtp(email, wrong)).toEqual({ ok: false, reason: "invalid" });
    expect(await verifyOtp(email, wrong)).toEqual({ ok: false, reason: "locked" });
    expect(await verifyOtp(email, r.code)).toEqual({ ok: false, reason: "locked" });
    expect((await requestOtp(email)).ok).toBe(true);
    expect((await requestOtp(email)).ok).toBe(true);
    expect(await requestOtp(email)).toEqual({ ok: false, reason: "rate_limited" });
  });

  it("an expired code is refused", async () => {
    const email = "old@example.az";
    const r = await requestOtp(email);
    if (!r.ok) throw new Error();
    const db = await getDb();
    await db.update(otpCodes).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(otpCodes.email, email));
    expect(await verifyOtp(email, r.code)).toEqual({ ok: false, reason: "expired" });
  });
});

describe("networking", () => {
  it("suggests the complementary person, and contacts open only after accept", async () => {
    const producer = await completeProfile(await signUp("prod@aqro.az"), {
      fullName: "İstehsalçı",
      company: "Aqro",
      role: "producer",
      seeking: ["sales_channel"],
      phone: "+994 50 000 00 01",
    });
    const retail = await completeProfile(await signUp("buyer@market.az"), {
      fullName: "Alıcı",
      company: "Market",
      role: "retail",
      offering: ["sales_channel"],
      phone: "+994 50 000 00 02",
    });

    resetCandidatePool(); // the pool is cached for 15 s; these people were just created
    const s = await suggestions(producer);
    expect(s[0].person.id).toBe(retail.id);
    expect(s[0].person).not.toHaveProperty("email");

    expect(await sendMeetingRequest(producer, retail.id, "Salam")).toEqual({ ok: true });
    expect(await sendMeetingRequest(producer, retail.id, "again")).toEqual({ ok: false, reason: "exists" });
    expect(await sendMeetingRequest(retail, producer.id, "reverse")).toEqual({ ok: false, reason: "exists" });

    const pending = (await myMeetings(producer))[0];
    expect(pending.other.phone).toBeUndefined();
    expect(pending.other.email).toBeUndefined();

    // Only the recipient can accept.
    expect(await respondMeeting(producer, pending.id, "accept")).toBe(false);
    expect(await respondMeeting(retail, pending.id, "accept")).toBe(true);
    const accepted = (await myMeetings(producer))[0];
    expect(accepted.status).toBe("accepted");
    expect(accepted.other.phone).toBe("+994 50 000 00 02");
    expect(accepted.other.email).toBe("buyer@market.az");
    expect((await relations(producer.id)).get(retail.id)?.status).toBe("connected");
  });

  it("a QR scan connects at once, and a block hides both ways", async () => {
    const a = await completeProfile(await signUp("a@one.az"), { role: "producer" });
    const b = await completeProfile(await signUp("b@two.az"), { role: "logistics" });
    expect(await sendMeetingRequest(a, b.id, "", "qr")).toEqual({ ok: true });
    expect((await relations(b.id)).get(a.id)?.status).toBe("connected");

    await blockPerson(b, a.id);
    expect((await relations(a.id)).get(b.id)).toBeUndefined();
    expect((await suggestions(a)).some((m) => m.person.id === b.id)).toBe(false);
    expect(await sendMeetingRequest(a, b.id, "hi")).toEqual({ ok: false, reason: "blocked" });
  });

  it("caps requests at 20 per day", async () => {
    const sender = await completeProfile(await signUp("busy@sender.az"), { role: "retail" });
    for (let i = 0; i < 20; i++) {
      const to = await completeProfile(await signUp(`t${i}@target${i}.az`), { role: "producer" });
      expect(await sendMeetingRequest(sender, to.id, "")).toEqual({ ok: true });
    }
    const last = await completeProfile(await signUp("last@target.az"), { role: "producer" });
    expect(await sendMeetingRequest(sender, last.id, "")).toEqual({ ok: false, reason: "limit" });
  });
});
