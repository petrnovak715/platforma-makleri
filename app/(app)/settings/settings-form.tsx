"use client";

import { useActionState, useEffect, useRef } from "react";
import { Card, Field, FormError, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import type { SettingsState } from "./actions";

interface FieldDef {
  name: string;
  label: string;
  defaultValue?: string;
  type?: string;
  autoComplete?: string;
  required?: boolean;
}

export function SettingsForm({
  title, description, action, submitLabel, fields, disabled, resetOnSuccess,
}: {
  title: string;
  description?: string;
  action: (prev: SettingsState, data: FormData) => Promise<SettingsState>;
  submitLabel: string;
  fields: FieldDef[];
  disabled?: boolean;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <Card>
      <form ref={ref} action={formAction} className="space-y-4">
        <div>
          <h2 className="font-medium">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
        <FormError message={state?.error} />
        <fieldset disabled={disabled} className="grid gap-4 sm:grid-cols-2">
          {fields.map((f) => (
            <Field key={f.name} label={f.label}>
              <Input name={f.name} type={f.type ?? "text"} defaultValue={f.defaultValue} autoComplete={f.autoComplete} required={f.required} />
            </Field>
          ))}
        </fieldset>
        {!disabled && (
          <div className="flex items-center justify-end gap-3">
            {state?.ok && <span className="text-sm text-ok">{state.ok}</span>}
            <SubmitButton variant="secondary">{submitLabel}</SubmitButton>
          </div>
        )}
      </form>
    </Card>
  );
}
