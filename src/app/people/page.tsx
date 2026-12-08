import Link from "next/link";
import { PersonCard, reasonText } from "@/components/PersonCard";
import { requireProfile } from "@/lib/auth";
import { listProgram, relations, searchPeople, suggestions } from "@/lib/data";
import { getDict } from "@/lib/i18n";
import { ROLES } from "@/lib/taxonomy";
import { itemTitle } from "@/lib/locale";
import { PageBanner } from "@/components/EventArt";

export default async function PeoplePage({ searchParams }: PageProps<"/people">) {
  const user = await requireProfile("/people");
  const { t, locale } = await getDict();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const role = typeof sp.role === "string" && ROLES.some((r) => r.code === sp.role) ? sp.role : "";
  const searching = !!(q || role);
  const page = Math.max(1, Math.min(50, Number(typeof sp.page === "string" ? sp.page : 1) || 1));
  const after = typeof sp.after === "string" ? sp.after : undefined;
  const found = searching ? await searchPeople(user, q, role, page, after) : null;
  const rel = await relations(user.id);
  const program = await listProgram();
  const titles = new Map(program.map((p) => [p.id, itemTitle(p, locale)]));

  return (
    <div className="space-y-4">
      <PageBanner title={t.people.title} subtitle={t.people.lead} />
      <form className="card flex flex-col gap-2" role="search">
        <input name="q" defaultValue={q} placeholder={t.people.search} className="input flex-1" aria-label={t.people.search} />
        <select name="role" defaultValue={role} className="input" aria-label={t.profile.role}>
          <option value="">{t.people.allRoles}</option>
          {ROLES.map((r) => (
            <option key={r.code} value={r.code}>
              {r[locale]}
            </option>
          ))}
        </select>
        <button className="btn-navy">{t.people.filter}</button>
      </form>

      {searching ? (
        <>
          <Results title={t.people.results}>
            {found!.people.map((p) => (
              <PersonCard key={p.id} person={p} t={t} locale={locale} relation={rel.get(p.id)} />
            ))}
          </Results>
          {found!.hasMore && (
            <Link
              href={`/people?${new URLSearchParams({ ...(q ? { q } : {}), ...(role ? { role } : {}), after: found!.nextCursor! })}`}
              className="btn-ghost w-full"
              scroll={false}
            >
              {t.people.more}
            </Link>
          )}
          {after && (
            <Link href={`/people?${new URLSearchParams({ ...(q ? { q } : {}), ...(role ? { role } : {}) })}`} className="btn-ghost w-full">
              {t.people.firstPage}
            </Link>
          )}
        </>
      ) : (
        <Results title={t.people.suggested} empty={t.people.none}>
          {(await suggestions(user)).map((m) => (
            <PersonCard
              key={m.person.id}
              person={m.person}
              t={t}
              locale={locale}
              score={m.score}
              reasons={m.reasons.map((r) => reasonText(r, t, locale, titles))}
              relation={rel.get(m.person.id)}
            />
          ))}
        </Results>
      )}
    </div>
  );
}

function Results({ title, empty, children }: { title: string; empty?: string; children: React.ReactNode[] }) {
  return (
    <section className="space-y-2">
      <h2 className="font-bold text-navy">{title}</h2>
      {children.length === 0 ? <p className="card text-sm text-muted">{empty ?? "—"}</p> : children}
    </section>
  );
}
