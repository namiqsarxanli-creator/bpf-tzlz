import { publicBaseUrl } from "@/lib/public-url";
import QRCode from "qrcode";
import { renewCardAction } from "@/app/actions";
import { requireProfile } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { label, ROLES } from "@/lib/taxonomy";
import { PageBanner } from "@/components/EventArt";

const baseUrl = publicBaseUrl;

export default async function CardPage({ searchParams }: PageProps<"/card">) {
  const user = await requireProfile("/card");
  const renewed = (await searchParams).renewed === "1";
  const { t, locale } = await getDict();
  const url = `${await baseUrl()}/c/${user.cardToken}`;
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0f2557", light: "#ffffff" } });
  return (
    <div className="space-y-4 text-center">
      <PageBanner title={t.card.title} />
      <div className="card relative z-10 mx-auto -mt-10 max-w-sm">
        <div className="mx-auto w-64" aria-label="QR" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="mt-3 text-lg font-bold">{user.fullName}</p>
        <p className="text-sm text-muted">{[user.position, user.company].filter(Boolean).join(" · ")}</p>
        <span className="chip mt-2 bg-navy/5 text-navy">{label(ROLES, user.role, locale)}</span>
      </div>
      <p className="text-balance text-sm text-muted">{t.card.lead}</p>
      {renewed && (
        <p role="status" className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-700">
          {t.card.renewed}
        </p>
      )}
      <form action={renewCardAction} className="card mx-auto max-w-sm space-y-2 text-left">
        <p className="text-xs text-muted">{t.card.renewHint}</p>
        <button className="btn-ghost w-full">{t.card.renew}</button>
      </form>
    </div>
  );
}
