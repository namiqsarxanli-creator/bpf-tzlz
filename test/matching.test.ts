import { describe, expect, it } from "vitest";
import { rank, sameOrganisation, score, type MatchProfile } from "@/lib/matching";
import { parseSpeakers, speakersToText } from "@/lib/speakers";

const base: MatchProfile = { id: "a", role: "", company: "", email: "a@x.az", seeking: [], offering: [], interests: [], agenda: [] };
const p = (o: Partial<MatchProfile>): MatchProfile => ({ ...base, ...o });

describe("score", () => {
  it("rewards a producer meeting a retail chain that offers what the producer seeks", () => {
    const producer = p({ id: "p", role: "producer", seeking: ["sales_channel"], offering: ["products"] });
    const retail = p({ id: "r", role: "retail", seeking: ["products"], offering: ["sales_channel"] });
    const m = score(producer, retail);
    expect(m.score).toBe(30 + 35);
    expect(m.reasons.map((r) => r.kind)).toEqual(["role", "offers", "seeks"]);
  });

  it("is capped per part and at 100", () => {
    const all = ["products", "sales_channel", "logistics", "technology"];
    const a = p({ role: "retail", seeking: all, offering: all, interests: ["a", "b", "c", "d", "e", "f"], agenda: ["1", "2", "3"] });
    const b = p({ id: "b", role: "producer", seeking: all, offering: all, interests: ["a", "b", "c", "d", "e", "f"], agenda: ["1", "2", "3"] });
    expect(score(a, b).score).toBe(30 + 40 + 20 + 10);
  });

  it("is zero for unrelated people", () => {
    expect(score(p({ role: "other" }), p({ id: "b", role: "other" })).score).toBe(0);
  });
});

describe("rank", () => {
  const me = p({ id: "me", role: "producer", company: "Aqro MMC", email: "me@aqro.az", seeking: ["sales_channel"] });
  it("drops self, colleagues, blocked people and weak matches; best first", () => {
    const list = [
      me,
      p({ id: "colleague", role: "retail", company: "“Aqro” MMC", email: "x@gmail.com", offering: ["sales_channel"] }),
      p({ id: "blocked", role: "retail", email: "b@b.az", offering: ["sales_channel"] }),
      p({ id: "weak", role: "other", email: "w@w.az" }),
      p({ id: "ok", role: "logistics", email: "o@o.az" }),
      p({ id: "best", role: "retail", email: "r@r.az", offering: ["sales_channel"] }),
    ];
    expect(rank(me, list, new Set(["blocked"])).map((m) => m.id)).toEqual(["best", "ok"]);
  });

  it("treats a shared company e-mail domain as the same organisation, but not gmail", () => {
    expect(sameOrganisation(p({ email: "a@oba.az" }), p({ email: "b@oba.az" }))).toBe(true);
    expect(sameOrganisation(p({ email: "a@gmail.com" }), p({ email: "b@gmail.com" }))).toBe(false);
    // Personal mailboxes common in Azerbaijan do not make two people colleagues.
    for (const d of ["mail.az", "list.ru", "inbox.ru", "bk.ru", "yandex.com", "icloud.com"]) {
      expect(sameOrganisation(p({ email: `a@${d}` }), p({ email: `b@${d}` }))).toBe(false);
    }
  });
});

describe("speakers text", () => {
  it("round-trips moderators and titles", () => {
    const text = "M: Araz İmanov | İdarə Heyətinin sədri\nNatəvan İbrahimova | OBA Market\n\nTək Ad";
    const parsed = parseSpeakers(text);
    expect(parsed).toEqual([
      { name: "Araz İmanov", title: "İdarə Heyətinin sədri", role: "moderator" },
      { name: "Natəvan İbrahimova", title: "OBA Market", role: "speaker" },
      { name: "Tək Ad", title: "", role: "speaker" },
    ]);
    expect(parseSpeakers(speakersToText(parsed))).toEqual(parsed);
  });
});

describe("audience groups", () => {
  it("weights retail ↔ producer highest and is symmetric", async () => {
    const { roleAffinity, ROLE_CODES } = await import("@/lib/taxonomy");
    expect(roleAffinity("retail", "producer")).toBe(30);
    for (const a of ROLE_CODES) for (const b of ROLE_CODES) expect(roleAffinity(a, b)).toBe(roleAffinity(b, a));
  });
});
