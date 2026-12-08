import { toggleAgendaAction } from "@/app/actions";
import { Icon } from "@/components/Icon";
import { hallLabel, SpeakerList } from "@/components/ui";
import type { ProgramItem } from "@/db/schema";
import { qmeterFor } from "@/lib/event";
import type { Dict } from "@/lib/i18n";
import { itemDescription, itemTitle, type Locale } from "@/lib/locale";

export function ProgramCard({
  item,
  t,
  locale,
  picked,
  canPick,
  overlap = false,
}: {
  item: ProgramItem;
  t: Dict;
  locale: Locale;
  picked: boolean;
  canPick: boolean;
  overlap?: boolean;
}) {
  const title = itemTitle(item, locale);
  const hall = hallLabel(item.hall, t);
  if (item.kind !== "session") {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-white/60 px-4 py-3 text-sm">
        <span className="text-xs font-semibold tabular-nums text-muted">
          {item.startsAt}–{item.endsAt}
        </span>
        <span className="font-medium text-ink">{title}</span>
        {hall && <span className="ml-auto text-xs text-muted">{hall}</span>}
      </div>
    );
  }
  return (
    <article className={`card ${picked ? "border-orange ring-1 ring-orange/40" : ""}`}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-navy px-2.5 py-1 font-semibold tabular-nums text-white">
          {item.startsAt}–{item.endsAt}
        </span>
        {hall && <span className={`chip ${item.hall === "b3b4" ? "bg-sky-50 text-sky-800" : "bg-orange/10 text-orange-2"}`}>{hall}</span>}
        {item.code && item.code !== "opening" && <span className="chip">{item.code} panel</span>}
      </div>
      <h2 className="mt-2 text-base font-bold leading-snug text-navy">{title}</h2>
      {item.description && <p className="mt-1 text-sm text-muted">{itemDescription(item, locale)}</p>}
      <SpeakerList speakers={item.speakers} moderatorLabel={t.program.moderator} locale={locale} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {canPick && (
          <form action={toggleAgendaAction}>
            <input type="hidden" name="id" value={item.id} />
            <input type="hidden" name="on" value={picked ? "0" : "1"} />
            <button className={`${picked ? "btn-ghost" : "btn-navy"} gap-1.5`}>
              <Icon name={picked ? "check" : "plus"} />
              {picked ? t.program.remove : t.program.add}
            </button>
          </form>
        )}
        <a href={qmeterFor(item)} target="_blank" rel="noopener noreferrer" className="btn-primary gap-1.5">
          <Icon name="ask" />
          {t.program.ask}
        </a>
      </div>
      {overlap && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-700">
          <Icon name="alert" className="size-3.5" />
          {t.program.overlap}
        </p>
      )}
    </article>
  );
}
