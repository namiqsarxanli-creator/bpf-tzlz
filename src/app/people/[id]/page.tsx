import Link from "next/link";
import { blockAction, sendRequestAction } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { Icon } from "@/components/Icon";
import { ReasonList, reasonText, relationBadge } from "@/components/PersonCard";
import { Initials } from "@/components/ui";
import { requireProfile } from "@/lib/auth";
import { agendaIds, getPerson, listProgram, relations } from "@/lib/data";
import { getDict } from "@/lib/i18n";
import { score } from "@/lib/matching";
import { INTERESTS, label, NEEDS, ROLES } from "@/lib/taxonomy";
import { itemTitle, type Locale } from "@/lib/locale";

export default async function PersonPage({ params }: PageProps<"/people/[id]">) {
  const { id } = await params;
  const user = await requireProfile(`/people/${id}`);
  const { t, locale } = await getDict();
  const person = await getPerson(user, id);
  if (!person || person.id === user.id) {
    return (
      <div className="card text-center text-sm text-muted">
        {person ? t.card.self : t.people.notFound}{" "}
        <Link href="/people" className="text-navy underline">
          {t.back}
        </Link>
      </div>
    );
  }
  const [rel, myAgenda, theirAgenda, program] = await Promise.all([
    relations(user.id),
    agendaIds(user.id),
    agendaIds(person.id),
    listProgram(),
  ]);
  const titles = new Map(program.map((p) => [p.id, itemTitle(p, locale)]));
  const match = score(
    { ...user, agenda: [...myAgenda] },
    { ...person, email: "", agenda: [...theirAgenda] },
  );
  const relation = rel.get(person.id);

  return (
    <div className="space-y-4">
      <Link href="/people" className="inline-flex items-center gap-1 text-sm text-navy">
        <Icon name="arrowLeft" className="size-3.5" />
        {t.back}
      </Link>
      <section className="card">
        <div className="flex gap-3">
          <Initials name={person.fullName} />
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-bold text-ink">{person.fullName}</h1>
            <p className="text-sm text-muted">{[person.position, person.company].filter(Boolean).join(" · ")}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="chip bg-navy/5 text-navy">{label(ROLES, person.role, locale)}</span>
              {match.score > 0 && <span className="chip bg-orange/10 text-orange-2">{match.score}% {t.people.match}</span>}
              {relationBadge(relation, t)}
            </div>
          </div>
        </div>
        {person.bio && <p className="mt-3 text-sm">{person.bio}</p>}
      </section>

      {match.reasons.length > 0 && (
        <section className="card">
          <h2 className="font-semibold text-navy">{t.people.why}</h2>
          <ReasonList reasons={match.reasons.map((r) => reasonText(r, t, locale, titles))} className="mt-2 text-sm" />
        </section>
      )}

      <section className="card space-y-3 text-sm">
        <Tags title={t.people.theySeek} codes={person.seeking} list={NEEDS} locale={locale} />
        <Tags title={t.people.theyOffer} codes={person.offering} list={NEEDS} locale={locale} />
        <Tags title={t.people.theirInterests} codes={person.interests} list={INTERESTS} locale={locale} />
      </section>

      {!relation && (
        <section className="card">
          <h2 className="mb-2 font-semibold text-navy">{t.people.request}</h2>
          <ActionForm action={sendRequestAction} submitLabel={t.people.send} className="space-y-3">
            <input type="hidden" name="to" value={person.id} />
            <textarea name="message" maxLength={300} rows={3} placeholder={t.people.message} className="input" aria-label={t.people.message} />
          </ActionForm>
        </section>
      )}
      {relation && (
        <Link href="/meetings" className="btn-navy w-full">
          {t.nav.meetings}
        </Link>
      )}

      <form action={blockAction} className="text-center">
        <input type="hidden" name="id" value={person.id} />
        <button className="text-xs text-muted underline">{t.people.block}</button>
      </form>
    </div>
  );
}

function Tags({ title, codes, list, locale }: { title: string; codes: string[]; list: typeof NEEDS; locale: Locale }) {
  if (codes.length === 0) return null;
  return (
    <div>
      <h3 className="mb-1.5 font-medium text-ink">{title}</h3>
      <div className="flex flex-wrap gap-1.5">
        {codes.map((c) => (
          <span key={c} className="chip">
            {label(list, c, locale)}
          </span>
        ))}
      </div>
    </div>
  );
}
