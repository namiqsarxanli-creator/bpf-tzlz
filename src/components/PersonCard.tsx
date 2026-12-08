import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Initials } from "@/components/ui";
import type { PublicPerson, Relation } from "@/lib/data";
import type { Dict } from "@/lib/i18n";
import type { Reason } from "@/lib/matching";
import { INTERESTS, label, NEEDS, ROLES } from "@/lib/taxonomy";
import type { Locale } from "@/lib/locale";

/**
 * Puts a label into a sentence ("{x} təklif edir", "Offers {x}"). Inside a sentence the label starts
 * lower-case, except acronyms (IT, FMCG) and after a colon.
 */
function fill(template: string, x: string): string {
  const inside = !template.startsWith("{x}") && !template.includes(": {x}");
  const word = inside && x.length > 1 && x[1] === x[1].toLowerCase() ? x[0].toLowerCase() + x.slice(1) : x;
  return template.replace("{x}", word);
}

export function reasonText(r: Reason, t: Dict, locale: Locale, sessionTitles: Map<string, string>): string {
  switch (r.kind) {
    case "role":
      return t.people.roleFit;
    case "offers":
      return fill(t.people.offers, label(NEEDS, r.code, locale));
    case "seeks":
      return fill(t.people.seeks, label(NEEDS, r.code, locale));
    case "interest":
      return fill(t.people.sharedInterest, label(INTERESTS, r.code, locale));
    case "session":
      return t.people.sharedSession.replace("{x}", sessionTitles.get(r.id) ?? "");
  }
}

export function ReasonList({ reasons, className = "" }: { reasons: string[]; className?: string }) {
  return (
    <ul className={`space-y-1 ${className}`}>
      {reasons.map((r, i) => (
        <li key={i} className="flex items-start gap-1.5">
          <Icon name="check" className="mt-px size-3.5 text-orange" />
          <span>{r}</span>
        </li>
      ))}
    </ul>
  );
}

export function relationBadge(rel: Relation | undefined, t: Dict) {
  if (!rel || rel.status === "none") return null;
  const text = rel.status === "connected" ? t.people.connected : rel.status === "incoming" ? t.people.incoming : t.people.pending;
  const cls = rel.status === "connected" ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-800";
  return <span className={`chip ${cls}`}>{text}</span>;
}

export function PersonCard({
  person,
  t,
  locale,
  score,
  reasons = [],
  relation,
}: {
  person: PublicPerson;
  t: Dict;
  locale: Locale;
  score?: number;
  reasons?: string[];
  relation?: Relation;
}) {
  return (
    <Link href={`/people/${person.id}`} className="card flex gap-3 transition hover:border-navy/40">
      <Initials name={person.fullName} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-ink">{person.fullName}</p>
            <p className="truncate text-sm text-muted">
              {[person.position, person.company].filter(Boolean).join(" · ")}
            </p>
          </div>
          {score !== undefined && (
            <span className="shrink-0 rounded-full bg-orange/10 px-2 py-0.5 text-xs font-bold text-orange-2">{score}%</span>
          )}
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <span className="chip bg-navy/5 text-navy">{label(ROLES, person.role, locale)}</span>
          {relationBadge(relation, t)}
        </div>
        {reasons.length > 0 && (
          <ReasonList reasons={reasons.slice(0, 3)} className="mt-2 text-xs text-muted" />
        )}
      </div>
    </Link>
  );
}
