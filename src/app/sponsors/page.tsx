import { PageBanner } from "@/components/EventArt";
import { Icon } from "@/components/Icon";
import { SponsorLogo } from "@/components/SponsorLogo";
import { groupSponsors, listSponsors, sponsorText, type PublicSponsor } from "@/lib/content";
import { getDict } from "@/lib/i18n";
import type { Locale } from "@/lib/locale";

/** Sponsors and partners: open to everyone, signed in or not. */
export default async function SponsorsPage() {
  const { t, locale } = await getDict();
  const groups = groupSponsors(await listSponsors(), locale);
  return (
    <div className="space-y-5">
      <PageBanner title={t.sponsors.title} subtitle={t.sponsors.lead} />
      {groups.length === 0 && <p className="card text-center text-sm text-muted">{t.sponsors.empty}</p>}
      {groups.map((g, gi) => (
        <section key={gi} className="space-y-2">
          {g.title && <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-orange">{g.title}</h2>}
          <ul className="grid gap-3">
            {g.items.filter((s) => hasDetails(s, locale)).map((s) => {
              const about = sponsorText(s, "description", locale);
              return (
                <li key={s.id} className="card flex gap-4">
                  <SponsorLogo s={s} className="h-20 w-28 shrink-0 border border-line" />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold text-ink">{s.name}</h3>
                    {about && <p className="mt-1 text-sm text-muted">{about}</p>}
                    {s.website && (
                      <a
                        href={s.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-orange"
                      >
                        {t.sponsors.website}
                        <Icon name="arrowRight" className="size-3.5" />
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {/* Logo only (no text, no link): a compact grid, so a long partner list stays short. */}
          {g.items.some((s) => !hasDetails(s, locale)) && (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {g.items
                .filter((s) => !hasDetails(s, locale))
                .map((s) => (
                  <li key={s.id} className="flex flex-col items-center gap-1">
                    <SponsorLogo s={s} className="h-20 w-full border border-line" />
                    {s.hasLogo && <span className="line-clamp-2 text-center text-xs text-muted">{s.name}</span>}
                  </li>
                ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

function hasDetails(s: PublicSponsor, locale: Locale): boolean {
  return !!(s.website || sponsorText(s, "description", locale));
}
