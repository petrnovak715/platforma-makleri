"use client";

import { useActionState, useState } from "react";
import clsx from "clsx";
import { register } from "../actions";
import { Field, FormError, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function RegisterForm() {
  const [state, action] = useActionState(register, undefined);
  const [type, setType] = useState<"solo" | "agency">("solo");

  if (state?.info) {
    return <p className="mt-6 rounded-[var(--radius-control)] bg-accent-soft p-4 text-sm text-accent">{state.info}</p>;
  }

  return (
    <form action={action} className="mt-6 space-y-4">
      <FormError message={state?.error} />

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Typ účtu</legend>
        <div className="grid grid-cols-2 gap-2">
          {([
            ["solo", "Samostatný makléř"],
            ["agency", "Realitní kancelář"],
          ] as const).map(([value, label]) => (
            <label
              key={value}
              className={clsx(
                "cursor-pointer rounded-[var(--radius-control)] border px-3 py-2.5 text-sm transition-colors",
                type === value ? "border-accent bg-accent-soft font-medium text-accent" : "border-line hover:bg-canvas",
              )}
            >
              <input
                type="radio"
                name="accountType"
                value={value}
                checked={type === value}
                onChange={() => setType(value)}
                className="sr-only"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <Field label="Jméno a příjmení">
        <Input name="fullName" autoComplete="name" required />
      </Field>
      {type === "agency" && (
        <Field label="Název kanceláře">
          <Input name="orgName" autoComplete="organization" required />
        </Field>
      )}
      <Field label="E-mail">
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Heslo" hint="Aspoň 8 znaků.">
        <Input name="password" type="password" autoComplete="new-password" minLength={8} required />
      </Field>

      <label className="flex items-start gap-2 text-sm text-muted">
        <input type="checkbox" name="terms" className="mt-0.5 accent-[var(--color-accent)]" required />
        Souhlasím s obchodními podmínkami a zpracováním osobních údajů.
      </label>

      <SubmitButton className="w-full" pendingText="Zakládám účet…">Vytvořit účet</SubmitButton>
    </form>
  );
}
