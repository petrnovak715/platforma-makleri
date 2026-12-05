"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/** Adresa webu, na které uživatel právě je (localhost i produkce bez nastavování). */
async function siteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export type AuthState = { error?: string; info?: string } | undefined;

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, "Zadejte jméno a příjmení."),
    email: z.string().trim().email("Zadejte platný e-mail."),
    password: z.string().min(8, "Heslo musí mít aspoň 8 znaků."),
    accountType: z.enum(["solo", "agency"]),
    orgName: z.string().trim().max(120).optional(),
    terms: z.literal("on", { errorMap: () => ({ message: "Je potřeba souhlasit s podmínkami." }) }),
  })
  .refine((d) => d.accountType === "solo" || (d.orgName && d.orgName.length > 0), {
    message: "Zadejte název realitní kanceláře.",
    path: ["orgName"],
  });

export async function register(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = registerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { fullName, email, password, accountType, orgName } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${await siteUrl()}/auth/callback`,
      // Trigger handle_new_user z metadat založí profil, organizaci a členství.
      data: { full_name: fullName, account_type: accountType, org_name: orgName ?? "" },
    },
  });

  if (error) {
    if (error.message.toLowerCase().includes("already")) return { error: "Účet s tímto e-mailem už existuje." };
    return { error: "Registrace se nepovedla. Zkuste to prosím znovu." };
  }

  // Pokud je zapnuté potvrzení e-mailu, session ještě neexistuje.
  if (!data.session) {
    return { info: "Poslali jsme vám e-mail s odkazem pro potvrzení účtu." };
  }
  redirect("/dashboard");
}

const loginSchema = z.object({
  email: z.string().trim().email("Zadejte platný e-mail."),
  password: z.string().min(1, "Zadejte heslo."),
  next: z.string().optional(),
});

export async function login(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) {
    if (error.message.toLowerCase().includes("not confirmed")) return { error: "Nejdřív potvrďte e-mail – odkaz je ve vaší schránce." };
    return { error: "Nesprávný e-mail nebo heslo." };
  }

  const next = parsed.data.next;
  redirect(next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
}

export async function requestPasswordReset(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = z.string().trim().email().safeParse(formData.get("email"));
  if (!email.success) return { error: "Zadejte platný e-mail." };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${await siteUrl()}/auth/callback?next=/settings`,
  });
  // Stejná odpověď vždy – neprozrazujeme, zda účet existuje.
  return { info: "Pokud účet existuje, poslali jsme odkaz pro nastavení nového hesla." };
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
