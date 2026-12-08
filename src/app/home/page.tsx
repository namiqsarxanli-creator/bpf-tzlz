import Link from "next/link";
import { Icon } from "@/components/Icon";
import { ChainSkyline, Claw, LogoBand } from "@/components/EventArt";
import { PersonCard, reasonText } from "@/components/PersonCard";
import { SponsorLogo } from "@/components/SponsorLogo";
import { requireProfile } from "@/lib/auth";
import { listSponsors } from "@/lib/content";
import { agendaIds, listProgram, myMeetings, relations, suggestions } from "@/lib/data";
import { EVENT_QMETER_URL } from "@/lib/event";
import { getDict } from "@/lib/i18n";
import { currentGame } from "@/lib/quiz";
import { QuizMark } from "@/components/quiz/QuizMark";
import { itemTitle } from "@/lib/locale";

export default async function HomePage() {
  const user = await requireProfile("/home");
  const { t, locale } = await getDict();
  const [program, mine, meetings, matches, rel, sponsors, game] = await Promise.all([
    listProgram(),
    agendaIds(user.id),
    myMeetings(user),
    suggestions(user, 3),
    relations(user.id),
    listSponsors(),
    currentGame(),
  ]);
  const quizLive = !!game && game.status !== "finished";
  const titles = new Map(program.map((p) => [p.id, itemTitle(p, locale)]));
  const picked = program.filter((p) => mine.has(p.id));
  const incoming = meetings.filter((m) => m.status === "pending" && m.direction === "in").length;
  const firstName = user.fullName.split(" ")[0];

  return (
    <div className="space-y-5">
      <section className="poster-bg relative -mx-4 -mt-5 overflow-hidden rounded-b-[28px] text-white shadow-[0_10px_24px_rgba(15,37,87,0.18)]">
        <LogoBand locale={locale} className="relative z-10" />
        <div className="relative h-[220px]">
          <ChainSkyline className="absolute inset-0" />
          <div className="absolute inset-0 bg-gradient-to-b from-[#1C3796] via-transparent to-[#1E2A66]/90" aria-hidden />
          <div className="absolute inset-x-0 top-1 px-5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#FFB48A] drop-shadow">{t.tagline}</p>
            <h1 className="mt-1 text-2xl font-extrabold drop-shadow">{t.welcome.replace("{name}", firstName)}</h1>
          </div>
        </div>
        <div className="relative grid grid-cols-3 gap-2 bg-[#1E2A66] px-4 pb-4 text-center">
          <Stat href="/my-program" n={picked.length} label={t.nav.my} />
          <Stat href="/meetings" n={incoming} label={t.meetings.incoming} highlight={incoming > 0} />
          <Stat href="/meetings" n={meetings.filter((m) => m.status === "accepted").length} label={t.meetings.accepted} />
        </div>
      </section>

      <Link href="/quiz" className="card flex items-center gap-3 border-orange/40">
        <QuizMark className="size-11" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 font-bold text-navy">
            {t.quiz.title}
            {quizLive && <span className="chip bg-orange text-white">{t.quiz.live}</span>}
          </span>
          <span className="block text-sm text-muted">{t.quiz.homeLead}</span>
        </span>
        <Icon name="arrowRight" className="size-4 shrink-0 text-orange" />
      </Link>

      <a href={EVENT_QMETER_URL} target="_blank" rel="noopener noreferrer" className="btn-primary w-full gap-2">
        <Icon name="ask" />
        {t.home.ask}
      </a>

      <section className="space-y-2">
        <Link href="/people" className="poster-bg relative block h-[170px] overflow-hidden rounded-3xl px-5 pt-5 text-white shadow-[0_8px_20px_rgba(15,37,87,0.15)]">
          <Claw className="right-2" />
          <h2 className="relative text-lg font-extrabold drop-shadow">{t.people.suggested}</h2>
          <p className="relative mt-1 max-w-[58%] text-sm text-white/85">{t.people.lead}</p>
          <span className="relative mt-2 inline-flex items-center gap-1 text-sm font-semibold text-[#FFB48A]">
            {t.nav.people}
            <Icon name="arrowRight" className="size-3.5" />
          </span>
        </Link>
        {matches.length === 0 ? (
          <p className="card text-sm text-muted">{t.people.none}</p>
        ) : (
          matches.map((m) => (
            <PersonCard
              key={m.person.id}
              person={m.person}
              t={t}
              locale={locale}
              score={m.score}
              reasons={m.reasons.map((r) => reasonText(r, t, locale, titles))}
              relation={rel.get(m.person.id)}
            />
          ))
        )}
      </section>

      <section className="space-y-2">
        <div className="flex items-baseline justify-between">
          <h2 className="font-bold text-navy">{t.my.title}</h2>
          <Link href="/program" className="inline-flex items-center gap-1 text-sm font-medium text-orange">
            {t.nav.program}
            <Icon name="arrowRight" className="size-3.5" />
          </Link>
        </div>
        {picked.length === 0 ? (
          <p className="card text-sm text-muted">{t.my.empty}</p>
        ) : (
          <ul className="card divide-y divide-line p-0">
            {picked.map((p) => (
              <li key={p.id} className="flex items-baseline gap-3 px-4 py-3 text-sm">
                <span className="text-xs font-semibold tabular-nums text-muted">{p.startsAt}</span>
                <span className="font-medium">{titles.get(p.id)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {sponsors.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-baseline justify-between">
            <h2 className="font-bold text-navy">{t.sponsors.title}</h2>
            <Link href="/sponsors" className="inline-flex items-center gap-1 text-sm font-medium text-orange">
              {t.sponsors.all}
              <Icon name="arrowRight" className="size-3.5" />
            </Link>
          </div>
          <Link href="/sponsors" className="card grid grid-cols-3 gap-2 p-3">
            {sponsors.slice(0, 6).map((s) => (
              <SponsorLogo key={s.id} s={s} className="h-14 border border-line p-2" />
            ))}
          </Link>
        </section>
      )}

      <Link href="/feedback" className="card flex items-center gap-3 transition hover:border-navy/40">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-orange/10 text-orange-2">
          <Icon name="feedback" className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-navy">{t.feedback.cta}</span>
          <span className="block text-sm text-muted">{t.feedback.ctaLead}</span>
        </span>
        <Icon name="arrowRight" className="size-4 text-muted" />
      </Link>

      <p className="text-center text-sm">
        <Link href="/profile" className="text-navy underline">
          {t.nav.profile}
        </Link>
      </p>
    </div>
  );
}

function Stat({ href, n, label, highlight = false }: { href: string; n: number; label: string; highlight?: boolean }) {
  return (
    <Link href={href} className={`rounded-2xl px-2 py-3 ${highlight ? "bg-[#C2410C]" : "border border-white/15 bg-white/10"}`}>
      <span className="block text-2xl font-bold">{n}</span>
      <span className="block text-[11px] leading-tight opacity-90">{label}</span>
    </Link>
  );
}
