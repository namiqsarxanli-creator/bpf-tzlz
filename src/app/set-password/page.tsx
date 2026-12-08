import Link from "next/link";
import { redirect } from "next/navigation";
import { setPasswordAction } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { getCurrentSession, mayResetPassword, passwordDestination, withNext } from "@/lib/auth";
import { getDict } from "@/lib/i18n";

export default async function SetPasswordPage({ searchParams }: PageProps<"/set-password">) {
  const next = passwordDestination((await searchParams).next);
  const session = await getCurrentSession();
  if (!session) redirect(withNext("/login", withNext("/set-password", next)));
  const user = session.user;
  // Right after an e-mail code the old password is not asked; any other time it is.
  const needsCurrent = !mayResetPassword(session);
  const { t } = await getDict();
  return (
    <div className="mx-auto max-w-sm space-y-5">
      <div>
        <h1 className="text-xl font-bold text-navy">{t.login.setTitle}</h1>
        <p className="mt-1 text-sm text-muted">{t.login.setLead}</p>
      </div>
      <div className="card">
        <ActionForm action={setPasswordAction} submitLabel={t.login.setSave}>
          <input type="hidden" name="next" value={next} />
          {/* Lets password managers store the pair under the right account. */}
          <input type="email" name="username" value={user.email} autoComplete="username" readOnly hidden />
          {needsCurrent && (
            <div>
              <label className="label" htmlFor="current">
                {t.login.currentPassword}
              </label>
              <input id="current" name="current" type="password" autoComplete="current-password" required className="input" />
              <p className="mt-1 text-xs text-muted">
                {t.login.forgot}{" "}
                <Link href={withNext("/login/code", next)} className="font-medium text-orange underline">
                  {t.login.getCode}
                </Link>
              </p>
            </div>
          )}
          <div>
            <label className="label" htmlFor="password">
              {t.login.newPassword}
            </label>
            <input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required className="input" />
          </div>
          <div>
            <label className="label" htmlFor="repeat">
              {t.login.repeatPassword}
            </label>
            <input id="repeat" name="repeat" type="password" autoComplete="new-password" minLength={8} required className="input" />
          </div>
        </ActionForm>
      </div>
    </div>
  );
}
