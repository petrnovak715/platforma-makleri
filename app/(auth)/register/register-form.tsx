"use client";

import { useActionState } from "react";
import { register } from "../actions";
import { Field, FormError, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function RegisterForm() {
  const [state, action] = useActionState(register, undefined);

  if (state?.info) {
    return <p className="mt-6 rounded-[var(--radius-control)] bg-accent-soft p-4 text-sm text-accent">{state.info}</p>;
  }

  return (
    <form action={action} className="mt-6 space-y-4">
      <FormError message={state?.error} />

      <Field label="Jméno a příjmení">
        <Input name="fullName" autoComplete="name" required />
      </Field>
      <Field label="E-mail">
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Heslo" hint="Aspoň 8 znaků.">
        <Input name="password" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <Field label="Název firmy nebo kanceláře" hint="Nepovinné – vyplňte, pokud budete platformu používat s kolegy.">
        <Input name="orgName" autoComplete="organization" maxLength={120} />
      </Field>

      <label className="flex items-start gap-2 text-sm text-muted">
        <input type="checkbox" name="terms" className="mt-0.5 accent-[var(--color-accent)]" required />
        Souhlasím s obchodními podmínkami a zpracováním osobních údajů.
      </label>

      <SubmitButton className="w-full" pendingText="Zakládám účet…">Vytvořit účet</SubmitButton>
    </form>
  );
}
