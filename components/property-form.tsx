"use client";

import { useActionState } from "react";
import { Card, Field, FormError, Input, Select, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { PROPERTY_STATUSES, PROPERTY_TYPES } from "@/lib/format";
import type { FormState } from "@/app/(app)/properties/actions";

export interface PropertyValues {
  title: string;
  street: string | null;
  city: string | null;
  postal_code: string | null;
  type: string;
  disposition: string | null;
  area_m2: number | null;
  price: number | null;
  status: string;
  description: string | null;
}

export function PropertyForm({
  action,
  initial,
  submitLabel,
}: {
  action: (prev: FormState, data: FormData) => Promise<FormState>;
  initial?: PropertyValues;
  submitLabel: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const v = initial;

  return (
    <form action={formAction} className="space-y-6">
      <FormError message={state?.error} />

      <Card className="space-y-4">
        <h2 className="font-medium">Základní informace</h2>
        <Field label="Název" hint="Např. Byt 3+kk, Lannova třída">
          <Input name="title" defaultValue={v?.title} required maxLength={200} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Typ">
            <Select name="type" defaultValue={v?.type ?? "flat"}>
              {Object.entries(PROPERTY_TYPES).map(([k, label]) => (
                <option key={k} value={k}>{label}</option>
              ))}
            </Select>
          </Field>
          <Field label="Dispozice">
            <Input name="disposition" defaultValue={v?.disposition ?? ""} placeholder="3+kk" />
          </Field>
          <Field label="Plocha (m²)">
            <Input name="area_m2" inputMode="decimal" defaultValue={v?.area_m2 ?? ""} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Cena (Kč)">
            <Input name="price" inputMode="numeric" defaultValue={v?.price ?? ""} />
          </Field>
          <Field label="Stav">
            <Select name="status" defaultValue={v?.status ?? "draft"}>
              {Object.entries(PROPERTY_STATUSES).map(([k, label]) => (
                <option key={k} value={k}>{label}</option>
              ))}
            </Select>
          </Field>
        </div>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-medium">Adresa</h2>
        <Field label="Ulice a číslo">
          <Input name="street" defaultValue={v?.street ?? ""} autoComplete="address-line1" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Field label="Město">
              <Input name="city" defaultValue={v?.city ?? ""} autoComplete="address-level2" />
            </Field>
          </div>
          <Field label="PSČ">
            <Input name="postal_code" defaultValue={v?.postal_code ?? ""} autoComplete="postal-code" />
          </Field>
        </div>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-medium">Popis</h2>
        <Textarea name="description" defaultValue={v?.description ?? ""} rows={6} maxLength={5000} />
      </Card>

      <div className="flex justify-end">
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
