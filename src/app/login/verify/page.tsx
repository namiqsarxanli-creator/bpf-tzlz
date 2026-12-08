import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyCodeAction } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { safeNext, withNext } from "@/lib/auth";
import { getDict } from "@/lib/i18n";

export default async function VerifyPage({ searchParams }: PageProps<"/login/verify">) {
  const next = safeNext((await searchParams).next, "");
  const email = (await cookies()).get("bpf_pending_email")?.value;
  if (!email) redirect(withNext("/login/code", next));
  const { t } = await getDict();
  // "BPF & TZLZ <no-reply@…>" -> the bare address, so people can search their mailbox for it
  const sender = process.env.MAIL_FROM?.match(/<([^>]+)>/)?.[1] ?? null;
  return (
    <div className="mx-auto max-w-sm space-y-5">
      <div>
        <h1 className="text-xl font-bold text-navy">{t.login.codeTitle}</h1>
        <p className="mt-1 text-sm text-muted">
          {t.login.codeLead} <strong className="text-ink">{email}</strong>
        </p>
      </div>
      <div className="card">
        <ActionForm action={verifyCodeAction} submitLabel={t.login.verify}>
          <input type="hidden" name="next" value={next} />
          <div>
            <label className="label" htmlFor="code">
              {t.login.code}
            </label>
            <input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 ]{6,7}"
              maxLength={7}
              required
              autoFocus
              className="input text-center text-2xl tracking-[0.4em]"
            />
          </div>
        </ActionForm>
      </div>
      <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
        {t.login.noCode}
        {sender && (
          <>
            {" "}
            {t.login.sender} <span className="font-medium break-all">{sender}</span>
          </>
        )}
      </p>
      <p className="flex justify-between text-sm">
        <Link href={withNext("/login/code", next)} className="font-medium text-navy underline">
          {t.login.otherEmail}
        </Link>
        <Link href={withNext("/login/code", next)} className="font-medium text-navy underline">
          {t.login.resend}
        </Link>
      </p>
    </div>
  );
}
