import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { getCurrentStaff } from "@/lib/staff";
import { safeNext } from "@/lib/auth";
import { staffLoginAction } from "../actions";

/** FACEMARK's own sign-in: username and password given by AIWorks (no e-mail code). */
export default async function FacemarkLoginPage({ searchParams }: PageProps<"/facemark/login">) {
  const next = safeNext((await searchParams).next, "/facemark");
  if (await getCurrentStaff()) redirect(next.startsWith("/facemark") ? next : "/facemark");
  return (
    <div className="mx-auto max-w-sm space-y-5 pt-4">
      <div>
        <h1 className="text-xl font-bold text-navy">Panelə giriş</h1>
        <p className="mt-1 text-sm text-muted">FACEMARK təşkilatçıları üçün. Giriş adı və şifrəni AIWorks verir.</p>
      </div>
      <div className="card">
        <ActionForm action={staffLoginAction} submitLabel="Daxil ol">
          <input type="hidden" name="next" value={next} />
          <div>
            <label className="label" htmlFor="login">
              Giriş adı
            </label>
            <input id="login" name="login" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={120} className="input" />
          </div>
          <div>
            <label className="label" htmlFor="password">
              Şifrə
            </label>
            <input id="password" name="password" type="password" autoComplete="current-password" required maxLength={200} className="input" />
          </div>
        </ActionForm>
      </div>
    </div>
  );
}
