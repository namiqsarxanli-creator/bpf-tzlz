import { eq } from "drizzle-orm";
import Link from "next/link";
import { connectByCardAction } from "@/app/actions";
import { Initials } from "@/components/ui";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isCardToken } from "@/lib/ids";
import { getDict } from "@/lib/i18n";
import { label, ROLES } from "@/lib/taxonomy";

/** What a phone camera opens after scanning someone's QR card. */
export default async function ScannedCardPage({ params }: PageProps<"/c/[token]">) {
  const { token } = await params;
  const { t, locale } = await getDict();
  const db = await getDb();
  const [owner] = isCardToken(token)
    ? await db
        .select({ id: users.id, fullName: users.fullName, company: users.company, position: users.position, role: users.role })
        .from(users)
        .where(eq(users.cardToken, token))
    : [];
  if (!owner) return <p className="card text-center text-sm text-muted">{t.card.invalid}</p>;
  const me = await getCurrentUser();

  return (
    <div className="mx-auto max-w-sm space-y-4">
      <h1 className="text-xl font-bold text-navy">{t.card.scanTitle}</h1>
      <section className="card flex gap-3">
        <Initials name={owner.fullName} />
        <div>
          <p className="font-semibold">{owner.fullName}</p>
          <p className="text-sm text-muted">{[owner.position, owner.company].filter(Boolean).join(" · ")}</p>
          <span className="chip mt-1 bg-navy/5 text-navy">{label(ROLES, owner.role, locale)}</span>
        </div>
      </section>
      {me?.id === owner.id ? (
        <p className="card text-center text-sm text-muted">{t.card.self}</p>
      ) : me ? (
        <form action={connectByCardAction}>
          <input type="hidden" name="token" value={token} />
          <button className="btn-primary w-full">{t.card.connect}</button>
        </form>
      ) : (
        <Link href={`/login?next=${encodeURIComponent(`/c/${token}`)}`} className="btn-primary w-full">
          {t.signIn}
        </Link>
      )}
    </div>
  );
}
