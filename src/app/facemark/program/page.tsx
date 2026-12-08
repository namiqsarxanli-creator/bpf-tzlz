import { ActionForm } from "@/components/ActionForm";
import type { ProgramItem } from "@/db/schema";
import { requireStaff } from "@/lib/staff";
import { listProgram } from "@/lib/data";
import { EVENT_QMETER_URL } from "@/lib/event";
import { speakersToText } from "@/lib/speakers";
import { deleteProgramItemAction, purgeProgramItemAction, restoreProgramItemAction, saveProgramItemAction } from "../actions";

export default async function ProgramEditorPage() {
  await requireStaff("/facemark/program");
  const [items, trash] = await Promise.all([listProgram({ includeUnpublished: true }), listProgram({ includeUnpublished: true, deleted: true })]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-navy">Proqramın redaktəsi</h1>
      <p className="text-sm text-muted">
        Spikerlər: hər sətirdə bir nəfər, <code>Ad Soyad | Vəzifə, şirkət</code>. Moderator üçün sətrin əvvəlinə <code>M:</code> yazın.
        Dəyişikliklər tətbiqdə dərhal görünür. “Sual ver” düyməsi hər paneldə ümumi Qmeter linkini ({EVENT_QMETER_URL}) açır; panelə ayrıca link yazsanız, o işləyir.
      </p>
      {items.map((item) => (
        <details key={item.id} className="card">
          <summary className="cursor-pointer text-sm font-semibold">
            <span className="text-xs font-semibold tabular-nums text-muted">
              {item.startsAt}–{item.endsAt}
            </span>{" "}
            {item.title} {!item.published && <span className="chip ml-1">gizli</span>}
            {item.kind === "session" && item.qmeterUrl && <span className="chip ml-1">öz Qmeter linki</span>}
          </summary>
          <div className="mt-3">
            <ItemForm item={item} />
            <form action={deleteProgramItemAction} className="mt-2 text-right">
              <input type="hidden" name="id" value={item.id} />
              <button className="text-xs text-red-700 underline">Sil (silinənlərə köçür, bərpa etmək olar)</button>
            </form>
          </div>
        </details>
      ))}
      {trash.length > 0 && (
        <section className="card space-y-3">
          <h2 className="text-sm font-bold text-navy">Silinənlər ({trash.length})</h2>
          <p className="text-xs text-muted">
            Bu bəndlər iştirakçılara görünmür. İştirakçıların seçimləri saxlanılır: bərpa etsəniz, onların proqramına qayıdır.
          </p>
          <ul className="space-y-3">
            {trash.map((item) => (
              <li key={item.id} className="rounded-xl border border-line p-3 text-sm">
                <p>
                  <span className="text-xs tabular-nums text-muted">
                    {item.startsAt}–{item.endsAt}
                  </span>{" "}
                  {item.title}
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <form action={restoreProgramItemAction}>
                    <input type="hidden" name="id" value={item.id} />
                    <button className="btn-ghost px-3 py-1.5 text-xs">Bərpa et</button>
                  </form>
                  <form action={purgeProgramItemAction} className="flex items-center gap-2 text-xs">
                    <input type="hidden" name="id" value={item.id} />
                    <label className="flex items-center gap-1">
                      <input type="checkbox" name="confirm" required className="h-4 w-4" /> Bəli, həmişəlik
                    </label>
                    <button className="text-red-700 underline">Həmişəlik sil</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <details className="card" open={items.length === 0}>
        <summary className="cursor-pointer text-sm font-semibold text-orange">+ Yeni bənd əlavə et</summary>
        <div className="mt-3">
          <ItemForm />
        </div>
      </details>
    </div>
  );
}

function ItemForm({ item }: { item?: ProgramItem }) {
  return (
    <ActionForm action={saveProgramItemAction} submitLabel="Yadda saxla" className="grid gap-3" buttonClass="btn-primary">
      <input type="hidden" name="id" value={item?.id ?? ""} />
      <L label="Növ">
        <select name="kind" defaultValue={item?.kind ?? "session"} className="input">
          <option value="session">Panel / sessiya (seçilə bilər)</option>
          <option value="other">Digər (qeydiyyat, fasilə)</option>
        </select>
      </L>
      <L label="Zal">
        <select name="hall" defaultValue={item?.hall ?? ""} className="input">
          <option value="">—</option>
          <option value="auditorium">Auditorium</option>
          <option value="b3b4">B3–B4</option>
        </select>
      </L>
      <L label="Başlayır (HH:MM)">
        <input name="startsAt" defaultValue={item?.startsAt ?? ""} placeholder="14:00" required className="input" />
      </L>
      <L label="Bitir (HH:MM)">
        <input name="endsAt" defaultValue={item?.endsAt ?? ""} placeholder="15:30" required className="input" />
      </L>
      <L label="Başlıq (AZ)" wide>
        <input name="title" defaultValue={item?.title ?? ""} required className="input" />
      </L>
      <L label="Başlıq (EN)" wide>
        <input name="titleEn" defaultValue={item?.titleEn ?? ""} className="input" />
      </L>
      <L label="Başlıq (RU)" wide>
        <input name="titleRu" defaultValue={item?.titleRu ?? ""} className="input" />
      </L>
      <L label="Panel kodu (I, II, …)">
        <input name="code" defaultValue={item?.code ?? ""} className="input" />
      </L>
      <L label="Qmeter linki (boş = ümumi link)">
        <input name="qmeterUrl" type="url" defaultValue={item?.qmeterUrl ?? ""} placeholder={EVENT_QMETER_URL} className="input" />
      </L>
      <L label="Təsvir (AZ)" wide>
        <textarea name="description" rows={2} defaultValue={item?.description ?? ""} className="input" />
      </L>
      <L label="Təsvir (EN, boş = AZ göstərilir)" wide>
        <textarea name="descriptionEn" rows={2} defaultValue={item?.descriptionEn ?? ""} className="input" />
      </L>
      <L label="Təsvir (RU, boş = AZ göstərilir)" wide>
        <textarea name="descriptionRu" rows={2} defaultValue={item?.descriptionRu ?? ""} className="input" />
      </L>
      <L label="Moderator və spikerlər (sətir başına: Ad | Vəzifə | Vəzifə EN; moderator: M: Ad | …)" wide>
        <textarea name="speakers" rows={5} defaultValue={item ? speakersToText(item.speakers) : ""} className="input font-mono text-sm" />
      </L>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="published" defaultChecked={item?.published ?? true} className="h-4 w-4" /> Tətbiqdə göstər
      </label>
    </ActionForm>
  );
}

function L({ label, wide = false, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <label className={`block ${wide ? "" : ""}`}>
      <span className="label">{label}</span>
      {children}
    </label>
  );
}
