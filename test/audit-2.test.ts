import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

import { getDb } from "@/db";
import { programItems, users, type User } from "@/db/schema";
import { SEED_PROGRAM, seedProgramIfEmpty } from "@/db/seed";
import { requestOtp, verifyOtp } from "@/lib/auth";
import { blockPerson, getPerson, respondMeeting, sendMeetingRequest } from "@/lib/data";
import { isCardToken, isUuid } from "@/lib/ids";
import { ipFromForwarded } from "@/lib/ratelimit";

async function person(email: string): Promise<User> {
  const r = await requestOtp(email);
  if (!r.ok) throw new Error();
  const v = await verifyOtp(email, r.code);
  if (!v.ok) throw new Error();
  const db = await getDb();
  const [u] = await db.update(users).set({ fullName: "T", company: email, role: "retail", profileComplete: true }).where(eq(users.id, v.userId)).returning();
  return u;
}

const BAD_IDS = ["", "abc", "------------------------------------", "1234567890123456789012345678901234ab", "'; drop table users; --", "00000000-0000-0000-0000-00000000000g"];

beforeAll(async () => {
  await getDb();
});

describe("malformed ids are refused before the database", () => {
  it("recognises real UUIDs only", () => {
    expect(isUuid("6985192a-9736-4436-9977-3f9f0ed20809")).toBe(true);
    for (const v of BAD_IDS) expect(isUuid(v)).toBe(false);
    expect(isCardToken("aB3_-xYz0123456789AbCd")).toBe(true);
    expect(isCardToken("short")).toBe(false);
    expect(isCardToken("has space in it here")).toBe(false);
  });

  it("every data entry point answers 'not found' instead of throwing", async () => {
    const me = await person("me@ids.az");
    for (const id of BAD_IDS) {
      await expect(getPerson(me, id)).resolves.toBeNull();
      await expect(sendMeetingRequest(me, id, "hi")).resolves.toEqual({ ok: false, reason: "not_found" });
      await expect(sendMeetingRequest(me, id, "", "qr")).resolves.toEqual({ ok: false, reason: "not_found" });
      await expect(respondMeeting(me, id, "accept")).resolves.toBe(false);
      await expect(blockPerson(me, id)).resolves.toBeUndefined();
    }
  });

  it("a well-formed id keeps working as before", async () => {
    const a = await person("a@ids.az");
    const b = await person("b@ids.az");
    expect((await getPerson(a, b.id))?.id).toBe(b.id);
    expect(await sendMeetingRequest(a, b.id, "hi")).toEqual({ ok: true });
    // A valid UUID that does not exist is simply not found.
    expect(await getPerson(a, "00000000-0000-4000-8000-000000000000")).toBeNull();
  });
});

describe("client IP for rate limits", () => {
  it("reads the entry written by our own proxy, not the client's", () => {
    // Caddy (1 hop) appends what it saw; anything before it came from the client.
    expect(ipFromForwarded("203.0.113.7", 1)).toBe("203.0.113.7");
    expect(ipFromForwarded("6.6.6.6, 203.0.113.7", 1)).toBe("203.0.113.7");
    expect(ipFromForwarded("1.1.1.1, 2.2.2.2, 203.0.113.7", 1)).toBe("203.0.113.7");
    // Two proxies (e.g. a CDN in front of Caddy): the client is second from the right.
    expect(ipFromForwarded("6.6.6.6, 198.51.100.9, 104.16.0.1", 2)).toBe("198.51.100.9");
  });

  it("a forged header cannot spread one client over many buckets", () => {
    const seen = new Set(Array.from({ length: 50 }, (_, i) => ipFromForwarded(`10.0.0.${i}, 203.0.113.7`, 1)));
    expect([...seen]).toEqual(["203.0.113.7"]);
  });

  it("without a proxy header, or with hops 0, it does not trust headers at all", () => {
    expect(ipFromForwarded(null, 1)).toBe("direct");
    expect(ipFromForwarded("6.6.6.6", 0)).toBe("direct");
    expect(ipFromForwarded(" , ", 1)).toBe("direct");
  });
});

describe("programme seed", () => {
  it("running it again, even several at once, adds nothing to a filled programme", async () => {
    const db = await getDb();
    const count = async () => (await db.select({ n: sql<number>`count(*)::int` }).from(programItems))[0].n;
    const before = await count();
    expect(before).toBe(SEED_PROGRAM.length);
    await Promise.all([seedProgramIfEmpty(db), seedProgramIfEmpty(db), seedProgramIfEmpty(db)]);
    expect(await count()).toBe(before);
  });

  it("on an empty programme, parallel starts seed it exactly once", async () => {
    const db = await getDb();
    await db.delete(programItems);
    await Promise.all([seedProgramIfEmpty(db), seedProgramIfEmpty(db), seedProgramIfEmpty(db)]);
    const rows = await db.select({ title: programItems.title }).from(programItems);
    expect(rows).toHaveLength(SEED_PROGRAM.length);
    expect(new Set(rows.map((r) => r.title)).size).toBe(new Set(SEED_PROGRAM.map((i) => i.title)).size);
  });

  it("leaves an edited programme alone", async () => {
    const db = await getDb();
    const [first] = await db.select().from(programItems).limit(1);
    await db.update(programItems).set({ title: "FACEMARK edit" }).where(eq(programItems.id, first.id));
    await seedProgramIfEmpty(db);
    const [after] = await db.select().from(programItems).where(eq(programItems.id, first.id));
    expect(after.title).toBe("FACEMARK edit");
    expect((await db.select().from(programItems)).length).toBe(SEED_PROGRAM.length);
  });
});
