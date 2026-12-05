"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset } from "../actions";
import { Field, FormError, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export default function ForgotPasswordPage() {
  const [state, action] = useActionState(requestPasswordReset, undefined);
  return (
    <>
      <h1 className="text-xl font-semibold">Zapomenuté heslo</h1>
      <p className="mt-1 text-sm text-muted">Pošleme vám odkaz pro nastavení nového hesla.</p>
      {state?.info ? (
        <p className="mt-6 rounded-[var(--radius-control)] bg-accent-soft p-4 text-sm text-accent">{state.info}</p>
      ) : (
        <form action={action} className="mt-6 space-y-4">
          <FormError message={state?.error} />
          <Field label="E-mail">
            <Input name="email" type="email" autoComplete="email" required />
          </Field>
          <SubmitButton className="w-full" pendingText="Odesílám…">Poslat odkaz</SubmitButton>
        </form>
      )}
      <p className="mt-6 text-center text-sm">
        <Link href="/login" className="text-muted hover:text-ink">Zpět na přihlášení</Link>
      </p>
    </>
  );
}
