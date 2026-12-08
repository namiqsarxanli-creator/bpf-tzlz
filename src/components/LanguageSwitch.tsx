import { setLanguageAction } from "@/app/actions";
import { LOCALES, type Locale } from "@/lib/locale";

/** AZ · EN · RU; the current one is marked, the others switch the interface. */
export function LanguageSwitch({ current, className = "", compact = false }: { current: Locale; className?: string; compact?: boolean }) {
  const size = compact ? "min-h-9 min-w-8 px-1.5 text-[11px]" : "min-h-11 min-w-10 px-2 text-xs";
  return (
    <form action={setLanguageAction} className={`flex overflow-hidden rounded-xl border border-white/30 bg-[#0F1950]/35 ${className}`} aria-label="Dil / Language / Язык">
      {LOCALES.map((l) => (
        <button
          key={l}
          name="lang"
          value={l}
          aria-pressed={l === current}
          className={`${size} font-bold uppercase ${l === current ? "bg-white text-[#1B2A6B]" : "text-white hover:bg-white/15"}`}
        >
          {l}
        </button>
      ))}
    </form>
  );
}
