import Link from "next/link";
import { ProgramCard } from "@/components/ProgramCard";
import { requireProfile } from "@/lib/auth";
import { agendaIds, listProgram } from "@/lib/data";
import { getDict } from "@/lib/i18n";
import { clashesWithPicked } from "@/lib/schedule";
import { PageBanner } from "@/components/EventArt";

export default async function MyProgramPage() {
  const user = await requireProfile("/my-program");
  const { t, locale } = await getDict();
  const mine = await agendaIds(user.id);
  // The day's fixed points (registration, breaks) stay in view between the picked panels.
  const items = (await listProgram()).filter((i) => mine.has(i.id) || i.kind !== "session");
  const picked = items.filter((i) => mine.has(i.id));
  return (
    <div className="space-y-4">
      <PageBanner title={t.my.title} subtitle={t.eventWhen} />
      {picked.length === 0 ? (
        <div className="card text-center">
          <p className="text-sm text-muted">{t.my.empty}</p>
          <Link href="/program" className="btn-primary mt-3">
            {t.my.browse}
          </Link>
        </div>
      ) : (
        <ol className="space-y-3">
          {items.map((item) => (
            <li key={item.id}>
              <ProgramCard item={item} t={t} locale={locale} picked={mine.has(item.id)} canPick overlap={clashesWithPicked(item, items, mine)} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
