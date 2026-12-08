import { describe, expect, it } from "vitest";
import { SEED_PROGRAM } from "@/db/seed";
import { parseSpeakers, speakersToText, speakerTitle } from "@/lib/speakers";

describe("speaker titles in English", () => {
  it("the panel's text keeps the English title and reads it back", () => {
    const text = "M: Ayxan İsmayılov | Ekspert | Expert\nTülin Tarlan | Üzv\nNamə";
    const list = parseSpeakers(text);
    expect(list).toEqual([
      { name: "Ayxan İsmayılov", title: "Ekspert", titleEn: "Expert", role: "moderator" },
      { name: "Tülin Tarlan", title: "Üzv", role: "speaker" },
      { name: "Namə", title: "", role: "speaker" },
    ]);
    expect(speakersToText(list)).toBe(text);
  });

  it("English and Russian show the English title when there is one", () => {
    const s = { name: "A", title: "Direktor", titleEn: "Director" };
    expect(speakerTitle(s, "az")).toBe("Direktor");
    expect(speakerTitle(s, "en")).toBe("Director");
    expect(speakerTitle(s, "ru")).toBe("Director");
    expect(speakerTitle({ name: "B", title: "Direktor" }, "en")).toBe("Direktor");
  });

  it("the starting programme has every panel, ends with panel V (final PDF: no closing ceremony), and no overlaps in one hall", () => {
    expect(SEED_PROGRAM.filter((i) => i.kind === "session").map((i) => i.code)).toEqual(["opening", "I", "II", "III", "IV", "V"]);
    expect(SEED_PROGRAM.at(-1)?.code).toBe("V");
    for (const i of SEED_PROGRAM) expect(i.endsAt > i.startsAt).toBe(true);
    const sessions = SEED_PROGRAM.filter((i) => i.kind === "session" && i.hall);
    for (const a of sessions)
      for (const b of sessions)
        if (a !== b && a.hall === b.hall) expect(a.startsAt < b.endsAt && b.startsAt < a.endsAt).toBe(false);
  });
});
