import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { HostPanel } from "@/components/quiz/HostPanel";
import type { QuizQuestion } from "@/db/schema";
import { listQuizQuestions, QUIZ_MAX, QUIZ_SECONDS } from "@/lib/quiz";
import { requireStaff } from "@/lib/staff";
import { deleteQuizQuestionAction, saveQuizQuestionAction } from "./actions";

const COLOURS = ["Qırmızı ▲", "Göy ◆", "Sarı ●", "Yaşıl ■"];

export default async function QuizEditorPage() {
  await requireStaff("/facemark/quiz");
  const questions = await listQuizQuestions();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-navy">Viktorina (Kahoot kimi)</h1>

      <section className="card space-y-3">
        <h2 className="text-sm font-bold text-navy">Canlı oyun</h2>
        <HostPanel />
        <Link href="/facemark/quiz/screen" target="_blank" className="btn-navy inline-flex w-full justify-center">
          Böyük ekranı aç (proyektor / TV)
        </Link>
        <details className="text-xs text-muted">
          <summary className="cursor-pointer font-semibold">Necə oynanır?</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-4">
            <li>Aşağıda sualları yazın (ən çoxu {QUIZ_MAX}). Oyun onları “Sıra” nömrəsinə görə verir.</li>
            <li>Böyük ekranı proyektora açın, “Yeni oyun aç” basın: ekranda QR kod çıxır, iştirakçılar telefonla /quiz səhifəsinə daxil olur.</li>
            <li>Hamı qoşulanda “Başla” basın. Vaxt bitəndə düzgün cavab özü göstərilir; “Növbəti sual” ilə davam edin.</li>
            <li>Düzgün cavab 500–1000 xal qazandırır: nə qədər tez, o qədər çox. Sonda ilk 3 yer ekranda göstərilir.</li>
            <li>Böyük ekranda klaviaturanın → düyməsi və ya boşluq (presentation clicker) əsas düyməni basır.</li>
            <li>Oyun başlayandan sonra sualları dəyişmək gedən oyuna təsir etmir (növbəti oyunda görünür).</li>
          </ol>
        </details>
      </section>

      <h2 className="text-base font-bold text-navy">
        Suallar ({questions.length}/{QUIZ_MAX})
      </h2>
      {questions.length === 0 && <p className="card text-sm text-muted">Hələ sual yoxdur. Birinci sualı aşağıda yazın.</p>}
      {questions.map((q, i) => (
        <details key={q.id} className="card">
          <summary className="cursor-pointer text-sm font-semibold">
            <span className="text-xs tabular-nums text-muted">{i + 1}.</span> {q.text.az}{" "}
            <span className="chip ml-1">{q.seconds} san</span>
          </summary>
          <div className="mt-3">
            <QuestionForm q={q} />
            <form action={deleteQuizQuestionAction} className="mt-2 flex items-center justify-end gap-2 text-xs">
              <input type="hidden" name="id" value={q.id} />
              <label className="flex items-center gap-1">
                <input type="checkbox" name="confirm" required className="h-4 w-4" /> Bəli, sil
              </label>
              <button className="text-red-700 underline">Sualı sil</button>
            </form>
          </div>
        </details>
      ))}
      {questions.length < QUIZ_MAX && (
        <section className="card">
          <h2 className="mb-3 text-sm font-bold text-navy">Yeni sual</h2>
          <QuestionForm position={(questions.at(-1)?.position ?? 0) + 1} />
        </section>
      )}
    </div>
  );
}

function QuestionForm({ q, position }: { q?: QuizQuestion; position?: number }) {
  return (
    <ActionForm action={saveQuizQuestionAction} submitLabel={q ? "Yadda saxla" : "Sualı əlavə et"} className="grid gap-3" buttonClass="btn-primary" resetOnSuccess={!q}>
      {q && <input type="hidden" name="id" value={q.id} />}
      <div className="grid grid-cols-2 gap-3">
        <L label="Sıra">
          <input name="position" type="number" min={1} max={99} defaultValue={q?.position ?? position ?? 1} className="input" />
        </L>
        <L label="Vaxt">
          <select name="seconds" defaultValue={q?.seconds ?? 20} className="input">
            {QUIZ_SECONDS.map((s) => (
              <option key={s} value={s}>
                {s} saniyə
              </option>
            ))}
          </select>
        </L>
      </div>
      <L label="Sual (AZ)">
        <textarea name="textAz" rows={2} required maxLength={300} defaultValue={q?.text.az ?? ""} className="input" />
      </L>
      <L label="Sual (EN, boş = AZ göstərilir)">
        <input name="textEn" maxLength={300} defaultValue={q?.text.en ?? ""} className="input" />
      </L>
      <L label="Sual (RU, boş = AZ göstərilir)">
        <input name="textRu" maxLength={300} defaultValue={q?.text.ru ?? ""} className="input" />
      </L>
      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold text-muted">Cavablar (2–4; düzgün olanı seçin, boş AZ variant göstərilmir)</legend>
        {[0, 1, 2, 3].map((i) => {
          const o = q?.options[i];
          return (
            <div key={i} className="rounded-xl border border-line p-2">
              <label className="mb-1 flex items-center gap-2 text-xs font-semibold">
                <input type="radio" name="correct" value={i} defaultChecked={(q?.correct ?? 0) === i} required className="h-4 w-4" />
                {COLOURS[i]} · düzgün cavab
              </label>
              <div className="grid gap-1.5">
                <input name={`opt${i}Az`} maxLength={120} placeholder="AZ" defaultValue={o?.az ?? ""} className="input" required={i < 2} />
                <div className="grid grid-cols-2 gap-1.5">
                  <input name={`opt${i}En`} maxLength={120} placeholder="EN" defaultValue={o?.en ?? ""} className="input" />
                  <input name={`opt${i}Ru`} maxLength={120} placeholder="RU" defaultValue={o?.ru ?? ""} className="input" />
                </div>
              </div>
            </div>
          );
        })}
      </fieldset>
    </ActionForm>
  );
}

function L({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1 text-xs font-semibold text-muted">
      {label}
      {children}
    </label>
  );
}
