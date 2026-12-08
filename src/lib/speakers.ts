import type { Speaker } from "@/db/schema";
import type { Locale } from "@/lib/locale";

/** One speaker per line: "Name | Title | English title", a moderator as "M: Name | ...". */
export function parseSpeakers(text: string): Speaker[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 30)
    .map((line) => {
      const moderator = /^m\s*:/i.test(line);
      const [name, title = "", titleEn = ""] = line.replace(/^m\s*:\s*/i, "").split("|");
      const sp: Speaker = { name: name.trim().slice(0, 160), title: title.trim().slice(0, 300), role: moderator ? "moderator" : "speaker" };
      if (titleEn.trim()) sp.titleEn = titleEn.trim().slice(0, 300);
      return sp;
    })
    .filter((sp) => sp.name);
}

export function speakersToText(speakers: Speaker[]): string {
  return speakers
    .map((sp) => {
      const parts = [sp.name, sp.title, sp.titleEn ?? ""];
      while (parts.length > 1 && !parts[parts.length - 1]) parts.pop();
      return `${sp.role === "moderator" ? "M: " : ""}${parts.join(" | ")}`;
    })
    .join("\n");
}

/** English title in English and Russian when there is one, otherwise the Azerbaijani one. */
export function speakerTitle(sp: Speaker, locale: Locale): string {
  return locale !== "az" && sp.titleEn ? sp.titleEn : sp.title;
}
