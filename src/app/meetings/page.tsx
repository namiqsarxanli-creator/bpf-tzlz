import Link from "next/link";
import { respondAction } from "@/app/actions";
import { Initials } from "@/components/ui";
import { requireProfile } from "@/lib/auth";
import { myMeetings, type MeetingView } from "@/lib/data";
import { getDict, type Dict } from "@/lib/i18n";
import { label, ROLES } from "@/lib/taxonomy";
import type { Locale } from "@/lib/locale";
import { PageBanner } from "@/components/EventArt";

export default async function MeetingsPage({ searchParams }: PageProps<"/meetings">) {
  const user = await requireProfile("/meetings");
  const { t, locale } = await getDict();
  const connected = (await searchParams).connected;
  const all = await myMeetings(user);
  const incoming = all.filter((m) => m.status === "pending" && m.direction === "in");
  const outgoing = all.filter((m) => m.status === "pending" && m.direction === "out");
  const accepted = all.filter((m) => m.status === "accepted");

  return (
    <div className="space-y-5">
      <PageBanner title={t.meetings.title} />
      {connected === "1" && <p className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-700">{t.card.done}</p>}
      {connected === "0" && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{t.card.failed}</p>}
      <Section title={t.meetings.incoming} items={incoming} t={t} locale={locale} />
      <Section title={t.meetings.accepted} items={accepted} t={t} locale={locale} />
      <Section title={t.meetings.outgoing} items={outgoing} t={t} locale={locale} />
    </div>
  );
}

function Section({ title, items, t, locale }: { title: string; items: MeetingView[]; t: Dict; locale: Locale }) {
  return (
    <section className="space-y-2">
      <h2 className="font-bold text-navy">
        {title} <span className="text-sm font-normal text-muted">({items.length})</span>
      </h2>
      {items.length === 0 ? (
        <p className="card text-sm text-muted">{t.meetings.none}</p>
      ) : (
        items.map((m) => <MeetingCard key={m.id} m={m} t={t} locale={locale} />)
      )}
    </section>
  );
}

function MeetingCard({ m, t, locale }: { m: MeetingView; t: Dict; locale: Locale }) {
  const o = m.other;
  return (
    <article className="card space-y-3">
      <Link href={`/people/${o.id}`} className="flex gap-3">
        <Initials name={o.fullName} />
        <div className="min-w-0">
          <p className="font-semibold">{o.fullName}</p>
          <p className="text-sm text-muted">{[o.position, o.company].filter(Boolean).join(" · ")}</p>
          <span className="chip mt-1 bg-navy/5 text-navy">{label(ROLES, o.role, locale)}</span>
          {m.via === "qr" && <span className="chip ml-1">{t.meetings.viaQr}</span>}
        </div>
      </Link>
      {m.message && <p className="rounded-xl bg-bg px-3 py-2 text-sm italic">“{m.message}”</p>}
      {m.status === "accepted" && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          {o.email && (
            <>
              <dt className="text-muted">{t.meetings.email}</dt>
              <dd>
                <a href={`mailto:${o.email}`} className="text-navy underline">
                  {o.email}
                </a>
              </dd>
            </>
          )}
          {o.phone && (
            <>
              <dt className="text-muted">{t.meetings.phone}</dt>
              <dd>
                <a href={`tel:${o.phone.replace(/\s/g, "")}`} className="text-navy underline">
                  {o.phone}
                </a>
              </dd>
            </>
          )}
          {o.linkedin && (
            <>
              <dt className="text-muted">LinkedIn</dt>
              <dd className="truncate">
                <a href={o.linkedin} target="_blank" rel="noopener noreferrer" className="text-navy underline">
                  {o.linkedin.replace(/^https?:\/\/(www\.)?/, "")}
                </a>
              </dd>
            </>
          )}
        </dl>
      )}
      <form action={respondAction} className="flex gap-2">
        <input type="hidden" name="id" value={m.id} />
        {m.status === "pending" && m.direction === "in" ? (
          <>
            <button name="action" value="accept" className="btn-primary flex-1">
              {t.meetings.accept}
            </button>
            <button name="action" value="decline" className="btn-ghost flex-1">
              {t.meetings.decline}
            </button>
          </>
        ) : (
          m.status === "pending" && (
            <button name="action" value="cancel" className="btn-ghost">
              {t.meetings.cancel}
            </button>
          )
        )}
      </form>
    </article>
  );
}
