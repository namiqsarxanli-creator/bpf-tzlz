import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { SponsorLogo } from "@/components/SponsorLogo";
import { requireStaff } from "@/lib/staff";
import { listSponsors, type PublicSponsor } from "@/lib/content";
import { deleteSponsorAction, removeSponsorLogoAction, saveSponsorAction } from "../actions";

/** FACEMARK: add and edit sponsors and partners (Azerbaijani only; organiser-facing). */
export default async function SponsorsEditorPage() {
  await requireStaff("/facemark/sponsors");
  const list = await listSponsors({ includeHidden: true });
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-navy">Sponsor və tərəfdaşlar</h1>
      <p className="text-sm text-muted">
        Eyni “Qrup” adını yazdığınız şirkətlər bir başlıq altında görünür (məs. “Baş sponsor”, “Rəsmi tərəfdaş”). Sıra nömrəsi kiçik olan yuxarıda
        çıxır. Logo PNG, JPG və ya WebP, ən çoxu 1 MB; ağ fonda yaxşı görünən versiyasını yükləyin.{" "}
        <Link href="/sponsors" className="font-medium text-orange underline">
          İştirakçılar necə görür
        </Link>
      </p>
      {list.map((s) => (
        <details key={s.id} className="card">
          <summary className="flex cursor-pointer items-center gap-3 text-sm font-semibold">
            <SponsorLogo s={s} className="h-10 w-16 shrink-0 border border-line p-1.5" />
            <span className="min-w-0 flex-1">
              {s.name}
              <span className="block text-xs font-normal text-muted">
                {s.category || "qrupsuz"} · sıra {s.sortOrder}
              </span>
            </span>
            {!s.published && <span className="chip">gizli</span>}
          </summary>
          <div className="mt-3 space-y-2">
            <SponsorForm s={s} />
            <div className="flex justify-end gap-4 text-xs">
              {s.hasLogo && (
                <form action={removeSponsorLogoAction}>
                  <input type="hidden" name="id" value={s.id} />
                  <button className="text-navy underline">Logonu sil</button>
                </form>
              )}
              <form action={deleteSponsorAction}>
                <input type="hidden" name="id" value={s.id} />
                <button className="text-red-700 underline">Şirkəti sil</button>
              </form>
            </div>
          </div>
        </details>
      ))}
      <details className="card" open={list.length === 0}>
        <summary className="cursor-pointer text-sm font-semibold text-orange">+ Yeni şirkət əlavə et</summary>
        <div className="mt-3">
          <SponsorForm />
        </div>
      </details>
    </div>
  );
}

function SponsorForm({ s }: { s?: PublicSponsor }) {
  return (
    <ActionForm action={saveSponsorAction} submitLabel="Yadda saxla" className="grid gap-3" buttonClass="btn-primary">
      <input type="hidden" name="id" value={s?.id ?? ""} />
      <F label="Şirkətin adı *">
        <input name="name" defaultValue={s?.name} required maxLength={160} className="input" />
      </F>
      <F label="Logo (PNG, JPG, WebP · ≤ 1 MB)">
        <input name="logo" type="file" accept="image/png,image/jpeg,image/webp" className="input py-2 text-sm" />
      </F>
      <div className="grid grid-cols-3 gap-2">
        <F label="Qrup (AZ)">
          <input name="category" defaultValue={s?.category} maxLength={80} placeholder="Baş sponsor" className="input" />
        </F>
        <F label="Qrup (EN)">
          <input name="categoryEn" defaultValue={s?.categoryEn} maxLength={80} placeholder="General sponsor" className="input" />
        </F>
        <F label="Qrup (RU)">
          <input name="categoryRu" defaultValue={s?.categoryRu} maxLength={80} placeholder="Генеральный спонсор" className="input" />
        </F>
      </div>
      <F label="Qısa məlumat (AZ)">
        <textarea name="description" defaultValue={s?.description} rows={2} maxLength={600} className="input" />
      </F>
      <F label="Qısa məlumat (EN)">
        <textarea name="descriptionEn" defaultValue={s?.descriptionEn} rows={2} maxLength={600} className="input" />
      </F>
      <F label="Qısa məlumat (RU)">
        <textarea name="descriptionRu" defaultValue={s?.descriptionRu} rows={2} maxLength={600} className="input" />
      </F>
      <div className="grid grid-cols-[1fr_6rem] gap-2">
        <F label="Sayt">
          <input name="website" type="url" defaultValue={s?.website} maxLength={300} placeholder="https://" className="input" />
        </F>
        <F label="Sıra">
          <input name="sortOrder" type="number" min={0} max={9999} defaultValue={s?.sortOrder ?? 100} className="input" />
        </F>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="published" defaultChecked={s?.published ?? true} className="size-4" />
        Tətbiqdə göstər
      </label>
    </ActionForm>
  );
}

function F({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
    </label>
  );
}
