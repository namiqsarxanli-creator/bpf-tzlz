import type { Speaker } from "@/db/schema";
import type { Option } from "@/lib/taxonomy";
import type { Locale } from "@/lib/locale";
import { speakerTitle } from "@/lib/speakers";

export function CheckboxGroup({ name, options, selected, locale }: { name: string; options: Option[]; selected: string[]; locale: Locale }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <label key={o.code} className="cursor-pointer">
          <input type="checkbox" name={name} value={o.code} defaultChecked={selected.includes(o.code)} className="peer sr-only" />
          <span className="inline-block rounded-full border border-line bg-white px-3 py-1.5 text-sm text-ink transition peer-checked:border-navy peer-checked:bg-navy peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-orange">
            {o[locale]}
          </span>
        </label>
      ))}
    </div>
  );
}

export function Initials({ name }: { name: string }) {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toLocaleUpperCase("az"))
    .join("");
  return (
    <span className="brand-gradient flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white">
      {letters || "?"}
    </span>
  );
}

export function SpeakerList({ speakers, moderatorLabel, locale }: { speakers: Speaker[]; moderatorLabel: string; locale: Locale }) {
  if (speakers.length === 0) return null;
  return (
    <ul className="mt-3 space-y-1.5 border-t border-line pt-3">
      {speakers.map((s, i) => {
        // A speaker not yet announced is stored under its role ("Moderator"): don't print the word twice.
        const named = ![moderatorLabel.toLowerCase(), "moderator"].includes(s.name.trim().toLowerCase());
        const title = speakerTitle(s, locale);
        return (
          <li key={i} className="text-sm">
            {s.role === "moderator" && <span className="mr-1 text-xs font-semibold uppercase text-orange">{moderatorLabel}:</span>}
            {named && <span className="font-medium text-ink">{s.name}</span>}
            {title && <span className="text-muted">{named ? " · " : ""}{title}</span>}
          </li>
        );
      })}
    </ul>
  );
}

export function hallLabel(hall: string, t: { program: { auditorium: string; b3b4: string } }): string {
  return hall === "auditorium" ? t.program.auditorium : hall === "b3b4" ? t.program.b3b4 : "";
}
