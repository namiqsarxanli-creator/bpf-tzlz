import Link from "next/link";
import { requestCodeAction } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { safeNext, withNext } from "@/lib/auth";
import { getDict } from "@/lib/i18n";

export default async function CodeRequestPage({ searchParams }: PageProps<"/login/code">) {
  const next = safeNext((await searchParams).next, "");
  const { t } = await getDict();
  return (
    <div className="mx-auto max-w-sm space-y-5">
      <div>
        <h1 className="text-xl font-bold text-navy">{t.login.codeRequestTitle}</h1>
        <p className="mt-1 text-sm text-muted">{t.login.codeRequestLead}</p>
      </div>
      <div className="card">
        <ActionForm action={requestCodeAction} submitLabel={t.login.send}>
          <input type="hidden" name="next" value={next} />
          <div>
            <label className="label" htmlFor="email">
              {t.login.email}
            </label>
            <input id="email" name="email" type="email" autoComplete="email" required className="input" />
          </div>
        </ActionForm>
      </div>
      <p className="text-center text-sm">
        <Link href={withNext("/login", next)} className="font-medium text-navy underline">
          {t.login.backToPassword}
        </Link>
      </p>
    </div>
  );
}
