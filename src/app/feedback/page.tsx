import { sendFeedbackAction } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { PageBanner } from "@/components/EventArt";
import { requireUser } from "@/lib/auth";
import { FEEDBACK_MAX } from "@/lib/content";
import { getDict } from "@/lib/i18n";

export default async function FeedbackPage() {
  await requireUser("/feedback");
  const { t } = await getDict();
  const f = t.feedback;
  return (
    <div className="space-y-4">
      <PageBanner title={f.title} subtitle={f.lead} />
      <div className="card">
        <ActionForm action={sendFeedbackAction} submitLabel={f.send} resetOnSuccess>
          <fieldset>
            <legend className="label">{f.kind}</legend>
            <div className="grid grid-cols-2 gap-2">
              {(["suggestion", "complaint"] as const).map((k) => (
                <label
                  key={k}
                  className="flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-line text-sm font-semibold text-navy has-[:checked]:border-navy has-[:checked]:bg-navy has-[:checked]:text-white"
                >
                  <input type="radio" name="kind" value={k} defaultChecked={k === "suggestion"} className="sr-only" />
                  {f[k]}
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label className="label" htmlFor="message">
              {f.message}
            </label>
            <textarea id="message" name="message" rows={6} maxLength={FEEDBACK_MAX} required minLength={5} placeholder={f.placeholder} className="input" />
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="anonymous" className="mt-1 size-4 accent-[var(--navy)]" />
            <span>
              <span className="font-medium">{f.anonymous}</span>
              <span className="block text-xs text-muted">{f.anonHint}</span>
            </span>
          </label>
        </ActionForm>
      </div>
    </div>
  );
}
