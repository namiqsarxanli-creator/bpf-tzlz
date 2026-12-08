"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import type { FormState } from "@/app/actions";

type Props = {
  action: (state: FormState, fd: FormData) => Promise<FormState>;
  submitLabel: string;
  children: ReactNode;
  className?: string;
  buttonClass?: string;
  /** Empty the form after a success (e.g. a sent message), so it is not sent twice. */
  resetOnSuccess?: boolean;
};

/**
 * A form bound to a server action that returns { error } or { ok }.
 * React empties a form after every action, which made people retype their e-mail or
 * username after a wrong password. The submit is run here instead, so the fields stay
 * as typed; only `resetOnSuccess` forms are emptied, and only after a success.
 * Without JavaScript the plain `action` still posts the form.
 */
export function ActionForm({ action, submitLabel, children, className = "space-y-4", buttonClass = "btn-primary w-full", resetOnSuccess = false }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (resetOnSuccess && state?.ok) ref.current?.reset();
  }, [state, resetOnSuccess]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => formAction(fd));
  }

  return (
    <form ref={ref} action={formAction} onSubmit={onSubmit} className={className}>
      {children}
      {state?.error && (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-700">
          {state.ok}
        </p>
      )}
      <button type="submit" className={buttonClass} disabled={pending}>
        {pending ? "…" : submitLabel}
      </button>
    </form>
  );
}
