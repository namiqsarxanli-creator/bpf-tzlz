import Link from "next/link";
import { redirect } from "next/navigation";
import { passwordLoginAction } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { getCurrentUser, safeNext } from "@/lib/auth";
import { getDict } from "@/lib/i18n";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const next = safeNext((await searchParams).next, "");
  if (await getCurrentUser()) redirect(next || "/home");
  const { t } = await getDict();
  const codeHref = next ? `/login/code?next=${encodeURIComponent(next)}` : "/login/code";
  return (
    <div className="mx-auto max-w-sm space-y-5">
      <div>
        <h1 className="text-xl font-bold text-navy">{t.login.title}</h1>
        <p className="mt-1 text-sm text-muted">{t.login.lead}</p>
      </div>
      <div className="card">
        <ActionForm action={passwordLoginAction} submitLabel={t.login.submit}>
          <input type="hidden" name="next" value={next} />
          <div>
            <label className="label" htmlFor="email">
              {t.login.email}
            </label>
            <input id="email" name="email" type="email" autoComplete="username" required className="input" />
          </div>
          <div>
            <label className="label" htmlFor="password">
              {t.login.password}
            </label>
            <input id="password" name="password" type="password" autoComplete="current-password" required className="input" />
          </div>
        </ActionForm>
      </div>
      <div className="card bg-navy/5 text-center">
        <p className="text-sm text-ink">{t.login.firstTime}</p>
        <Link href={codeHref} className="btn-navy mt-3 w-full">
          {t.login.getCode}
        </Link>
      </div>
    </div>
  );
}
