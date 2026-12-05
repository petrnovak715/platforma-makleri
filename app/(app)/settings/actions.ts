"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export type SettingsState = { error?: string; ok?: string } | undefined;

export async function updateProfile(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const session = await requireSession();
  const parsed = z
    .object({
      full_name: z.string().trim().min(2, "Zadejte jméno.").max(120),
      phone: z.string().trim().max(30).transform((v) => (v === "" ? null : v)),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", session.userId);
  if (error) return { error: "Profil se nepodařilo uložit." };
  revalidatePath("/", "layout");
  return { ok: "Profil uložen." };
}

export async function updateOrganization(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const session = await requireSession();
  if (session.role !== "owner") return { error: "Údaje organizace může měnit jen vlastník účtu." };
  const name = z.string().trim().min(1, "Zadejte název.").max(120).safeParse(formData.get("name"));
  if (!name.success) return { error: name.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.from("organizations").update({ name: name.data }).eq("id", session.orgId);
  if (error) return { error: "Změnu se nepodařilo uložit." };
  revalidatePath("/", "layout");
  return { ok: "Uloženo." };
}

export async function changePassword(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireSession();
  const parsed = z
    .object({
      password: z.string().min(8, "Heslo musí mít aspoň 8 znaků."),
      confirm: z.string(),
    })
    .refine((d) => d.password === d.confirm, { message: "Hesla se neshodují." })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: "Heslo se nepodařilo změnit." };
  return { ok: "Heslo změněno." };
}
