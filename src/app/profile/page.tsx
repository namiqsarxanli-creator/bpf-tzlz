import { redirect } from "next/navigation";
import { saveProfileAction } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { CheckboxGroup } from "@/components/ui";
import { requireUser, safeNext } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { INTERESTS, NEEDS, ROLES } from "@/lib/taxonomy";
import { PageBanner } from "@/components/EventArt";

export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  const next = safeNext((await searchParams).next, "");
  const user = await requireUser("/profile");
  if (!user.passwordHash) redirect(`/set-password?next=${encodeURIComponent(next || "/profile")}`);
  const { t, locale } = await getDict();
  const p = t.profile;
  return (
    <div className="space-y-4">
      <PageBanner title={p.title} subtitle={p.lead} art="claw" />
      <ActionForm action={saveProfileAction} submitLabel={p.save} className="space-y-4" buttonClass="btn-primary w-full">
        <input type="hidden" name="next" value={next || (user.profileComplete ? "" : "/home")} />
        <section className="card space-y-3">
          <Field id="fullName" label={`${p.fullName} *`} defaultValue={user.fullName} required autoComplete="name" />
          <Field id="company" label={`${p.company} *`} defaultValue={user.company} required autoComplete="organization" />
          <Field id="position" label={p.position} defaultValue={user.position} autoComplete="organization-title" />
          <fieldset>
            <legend className="label">{p.role} *</legend>
            <div className="grid gap-2">
              {ROLES.map((r) => (
                <label key={r.code} className="cursor-pointer">
                  <input type="radio" name="role" value={r.code} defaultChecked={user.role === r.code} required className="peer sr-only" />
                  <span className="block h-full rounded-xl border border-line bg-white px-3 py-2 transition peer-checked:border-navy peer-checked:bg-navy/5 peer-checked:ring-1 peer-checked:ring-navy peer-focus-visible:ring-2 peer-focus-visible:ring-orange">
                    <span className="block text-sm font-semibold text-ink">{r[locale]}</span>
                    {r.hint && <span className="mt-0.5 block text-xs text-muted">{r.hint[locale]}</span>}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label className="label" htmlFor="bio">
              {p.bio}
            </label>
            <textarea id="bio" name="bio" maxLength={400} rows={3} defaultValue={user.bio} className="input" />
          </div>
        </section>

        <section className="card space-y-2">
          <h2 className="font-semibold text-navy">{p.seeking}</h2>
          <CheckboxGroup name="seeking" options={NEEDS} selected={user.seeking} locale={locale} />
        </section>
        <section className="card space-y-2">
          <h2 className="font-semibold text-navy">{p.offering}</h2>
          <CheckboxGroup name="offering" options={NEEDS} selected={user.offering} locale={locale} />
        </section>
        <section className="card space-y-2">
          <h2 className="font-semibold text-navy">{p.interests}</h2>
          <CheckboxGroup name="interests" options={INTERESTS} selected={user.interests} locale={locale} />
        </section>

        <section className="card space-y-3">
          <p className="text-xs text-muted">{p.contactNote}</p>
          <Field id="phone" label={p.phone} defaultValue={user.phone} type="tel" autoComplete="tel" />
          <Field id="linkedin" label={p.linkedin} defaultValue={user.linkedin} placeholder="linkedin.com/in/…" />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="discoverable" defaultChecked={user.discoverable} className="h-4 w-4 accent-[var(--navy)]" />
            {p.discoverable}
          </label>
        </section>
      </ActionForm>
    </div>
  );
}

function Field({ id, label, ...rest }: { id: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <input id={id} name={id} className="input" {...rest} />
    </div>
  );
}
