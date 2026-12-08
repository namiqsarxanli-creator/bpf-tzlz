import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

import { getDb } from "@/db";
import { sponsors, users } from "@/db/schema";
import { requestOtp, verifyOtp } from "@/lib/auth";
import { feedbackCounts, groupSponsors, listFeedback, listSponsors, markFeedback, sendFeedback, sniffImage, sponsorLogo, sponsorText } from "@/lib/content";

async function signUp(email: string, name: string): Promise<string> {
  const r = await requestOtp(email);
  if (!r.ok) throw new Error();
  const v = await verifyOtp(email, r.code);
  if (!v.ok) throw new Error();
  const db = await getDb();
  await db.update(users).set({ fullName: name, company: "Co", role: "retail", profileComplete: true }).where(eq(users.id, v.userId));
  return v.userId;
}

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);

beforeAll(async () => {
  await getDb();
});

describe("sponsor logos", () => {
  it("accepts PNG, JPEG and WebP by their bytes, refuses SVG and disguised files", () => {
    expect(sniffImage(PNG)).toBe("image/png");
    expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]))).toBe("image/jpeg");
    expect(sniffImage(Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBPVP8 ")]))).toBe("image/webp");
    expect(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).toBeNull();
    expect(sniffImage(Buffer.from("<html>not an image</html>"))).toBeNull();
    expect(sniffImage(Buffer.alloc(0))).toBeNull();
  });

  it("serves a logo only for a published sponsor and a valid id", async () => {
    const db = await getDb();
    const [shown] = await db.insert(sponsors).values({ name: "Shown", logo: PNG, logoType: "image/png", logoVersion: 1 }).returning();
    const [hidden] = await db.insert(sponsors).values({ name: "Hidden", logo: PNG, logoType: "image/png", published: false }).returning();
    const got = await sponsorLogo(shown.id);
    expect(got?.type).toBe("image/png");
    expect(got?.bytes.equals(PNG)).toBe(true);
    expect(await sponsorLogo(hidden.id)).toBeNull();
    expect(await sponsorLogo("not-a-uuid")).toBeNull();
    // The public list leaves hidden ones out and never carries the logo bytes.
    const list = await listSponsors();
    expect(list.map((s) => s.name)).toContain("Shown");
    expect(list.map((s) => s.name)).not.toContain("Hidden");
    expect(list[0]).not.toHaveProperty("logo");
    expect(list.find((s) => s.name === "Shown")?.hasLogo).toBe(true);
    await db.delete(sponsors);
  });

  it("groups by category in sponsor order, with the visitor's language", async () => {
    const db = await getDb();
    await db.insert(sponsors).values([
      { name: "A", category: "Baş sponsor", categoryEn: "General sponsor", sortOrder: 1 },
      { name: "B", category: "Tərəfdaş", sortOrder: 5 },
      { name: "C", category: "baş sponsor ", sortOrder: 9 },
    ]);
    const list = await listSponsors();
    const az = groupSponsors(list, "az");
    expect(az.map((g) => [g.title, g.items.map((s) => s.name)])).toEqual([
      ["Baş sponsor", ["A", "C"]],
      ["Tərəfdaş", ["B"]],
    ]);
    expect(groupSponsors(list, "en")[0].title).toBe("General sponsor");
    // No Russian text: English, then Azerbaijani.
    expect(sponsorText(list[0], "category", "ru")).toBe("General sponsor");
    expect(sponsorText(list[1], "category", "ru")).toBe("Tərəfdaş");
    await db.delete(sponsors);
  });
});

describe("suggestions and complaints", () => {
  it("stores a message, keeps anonymous ones anonymous even for FACEMARK", async () => {
    const id = await signUp("fb@one.az", "Aysel Kərimova");
    expect(await sendFeedback(id, "suggestion", "Qeydiyyat masası daha çox olsun.", true)).toEqual({ ok: true });
    expect(await sendFeedback(id, "complaint", "Zalda səs zəif idi.", false)).toEqual({ ok: true });
    const list = (await listFeedback()).items;
    const named = list.find((m) => m.kind === "suggestion")!;
    const anon = list.find((m) => m.kind === "complaint")!;
    expect(named.from).toEqual({ fullName: "Aysel Kərimova", company: "Co", email: "fb@one.az" });
    expect(anon.from).toBeNull();
    expect(anon.status).toBe("new");
    expect(await feedbackCounts()).toMatchObject({ total: 2, unread: 2 });
    await markFeedback(anon.id, "read");
    await markFeedback("bad-id", "read");
    expect(await feedbackCounts()).toMatchObject({ total: 2, unread: 1 });
  });

  it("refuses empty messages and caps 5 per hour, also when sent in parallel", async () => {
    const id = await signUp("fb@two.az", "T");
    expect(await sendFeedback(id, "suggestion", "   ", true)).toEqual({ ok: false, reason: "too_short" });
    const res = await Promise.all(Array.from({ length: 8 }, (_, i) => sendFeedback(id, "suggestion", `Fikir nömrə ${i}`, true)));
    expect(res.filter((r) => r.ok)).toHaveLength(5);
    expect(res.filter((r) => !r.ok && r.reason === "limit")).toHaveLength(3);
  });

  it("cuts a very long message at 1000 characters", async () => {
    const id = await signUp("fb@three.az", "T");
    await sendFeedback(id, "complaint", "x".repeat(5000), true);
    const mine = (await listFeedback()).items.find((m) => m.from?.email === "fb@three.az")!;
    expect(mine.message).toHaveLength(1000);
  });
});
