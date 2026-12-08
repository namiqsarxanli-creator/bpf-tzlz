import Link from "next/link";
import { ProgramCard } from "@/components/ProgramCard";
import { getCurrentUser } from "@/lib/auth";
import { agendaIds, listProgram } from "@/lib/data";
import { getDict } from "@/lib/i18n";
import { clashesWithPicked } from "@/lib/schedule";
import { PageBanner } from "@/components/EventArt";

export default async function ProgramPage() {
  const { t, locale } = await getDict();
  const user = await getCurrentUser();
  const items = await listProgram();
  const mine = user ? await agendaIds(user.id) : new Set<string>();
  const canPick = !!user?.profileComplete;
  return (
    <div className="space-y-4">
      <PageBanner title={t.program.title} subtitle={t.eventWhen} />
      {!user && (
        <p className="card text-sm">
          <Link href="/login?next=/program" className="font-semibold text-orange underline">
            {t.signIn}
          </Link>{" "}
          · {t.program.signInToAdd}
        </p>
      )}
      <ol className="space-y-3">
        {items.map((item) => (
          <li key={item.id}>
            <ProgramCard item={item} t={t} locale={locale} picked={mine.has(item.id)} canPick={canPick} overlap={clashesWithPicked(item, items, mine)} />
          </li>
        ))}
      </ol>
    </div>
  );
}
