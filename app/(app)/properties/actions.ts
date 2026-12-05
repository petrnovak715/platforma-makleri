"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { PROPERTY_STATUSES, PROPERTY_TYPES } from "@/lib/format";

export type FormState = { error?: string } | undefined;

const optionalText = z.string().trim().max(500).transform((v) => (v === "" ? null : v)).nullable().optional();
const optionalNumber = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : Number(v.replace(/\s/g, "").replace(",", "."))))
  .refine((v) => v === null || (Number.isFinite(v) && v >= 0), "Zadejte kladné číslo.")
  .nullable()
  .optional();

const propertySchema = z.object({
  title: z.string().trim().min(1, "Zadejte název nemovitosti.").max(200),
  street: optionalText,
  city: optionalText,
  postal_code: optionalText,
  type: z.enum(Object.keys(PROPERTY_TYPES) as [keyof typeof PROPERTY_TYPES]),
  disposition: optionalText,
  area_m2: optionalNumber,
  price: optionalNumber,
  status: z.enum(Object.keys(PROPERTY_STATUSES) as [keyof typeof PROPERTY_STATUSES]),
  description: z.string().trim().max(5000).transform((v) => (v === "" ? null : v)).optional(),
});

function parse(formData: FormData) {
  return propertySchema.safeParse(Object.fromEntries(formData));
}

export async function createProperty(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession();
  const parsed = parse(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("properties")
    .insert({ ...parsed.data, org_id: session.orgId, owner_id: session.userId })
    .select("id")
    .single();

  if (error || !data) return { error: "Nemovitost se nepodařilo uložit." };
  revalidatePath("/properties");
  revalidatePath("/dashboard");
  redirect(`/properties/${data.id}`);
}

export async function updateProperty(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireSession();
  const parsed = parse(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  // RLS zaručí, že lze upravit jen nemovitost, ke které má uživatel přístup.
  const { error, count } = await supabase
    .from("properties")
    .update(parsed.data, { count: "exact" })
    .eq("id", id);

  if (error) return { error: "Změny se nepodařilo uložit." };
  if (!count) return { error: "Nemovitost nebyla nalezena nebo k ní nemáte oprávnění." };
  revalidatePath(`/properties/${id}`);
  revalidatePath("/properties");
  redirect(`/properties/${id}`);
}

export async function archiveProperty(id: string) {
  await requireSession();
  const supabase = await createClient();
  await supabase.from("properties").update({ status: "archived" }).eq("id", id);
  revalidatePath("/properties");
  revalidatePath("/dashboard");
  redirect("/properties");
}

export async function deleteProperty(id: string) {
  await requireSession();
  const supabase = await createClient();

  // Nejdřív soubory v úložišti, pak záznam (média se smažou kaskádou).
  const { data: media } = await supabase.from("media_assets").select("storage_path").eq("property_id", id);
  const { data: outs } = await supabase.from("outputs").select("storage_path, base_storage_path").eq("property_id", id);
  const paths = [
    ...(media ?? []).map((m) => m.storage_path),
    ...(outs ?? []).flatMap((o) => [o.storage_path, o.base_storage_path]),
  ].filter((p): p is string => Boolean(p));
  if (paths.length) {
    await supabase.storage.from("media").remove(paths);
  }
  const { error } = await supabase.from("properties").delete().eq("id", id);
  if (error) throw new Error("Nemovitost se nepodařilo smazat.");

  revalidatePath("/properties");
  revalidatePath("/dashboard");
  redirect("/properties");
}

/* ---------- Média ---------- */

const mediaSchema = z.object({
  propertyId: z.string().uuid(),
  storagePath: z.string().min(1),
  fileName: z.string().min(1).max(255),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
  durationS: z.number().nonnegative().nullable(),
});

/** Zapíše záznam o souboru, který prohlížeč právě nahrál do úložiště. */
export async function registerMedia(input: z.infer<typeof mediaSchema>): Promise<{ error?: string }> {
  const session = await requireSession();
  const parsed = mediaSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatná data souboru." };
  const m = parsed.data;

  const kind = m.mimeType.startsWith("image/") ? "photo" : m.mimeType.startsWith("video/") ? "video" : null;
  if (!kind) return { error: "Podporované jsou jen fotky a videa." };

  const supabase = await createClient();
  const { data: property } = await supabase
    .from("properties")
    .select("id, org_id, cover_media_id")
    .eq("id", m.propertyId)
    .single();
  if (!property) return { error: "Nemovitost nebyla nalezena." };

  const { data: asset, error } = await supabase
    .from("media_assets")
    .insert({
      org_id: property.org_id,
      property_id: property.id,
      uploaded_by: session.userId,
      kind,
      storage_path: m.storagePath,
      file_name: m.fileName,
      mime_type: m.mimeType,
      size_bytes: m.sizeBytes,
      width: m.width,
      height: m.height,
      duration_s: m.durationS,
    })
    .select("id")
    .single();

  if (error || !asset) {
    // Soubor bez záznamu by zůstal v úložišti navždy – uklidíme ho.
    await supabase.storage.from("media").remove([m.storagePath]);
    return { error: "Soubor se nepodařilo uložit." };
  }

  // První fotka se stane titulní
  if (kind === "photo" && !property.cover_media_id) {
    await supabase.from("properties").update({ cover_media_id: asset.id }).eq("id", property.id);
  }

  revalidatePath(`/properties/${property.id}`);
  return {};
}

export async function deleteMedia(mediaId: string, propertyId: string) {
  await requireSession();
  const supabase = await createClient();
  const { data: asset } = await supabase.from("media_assets").select("storage_path").eq("id", mediaId).single();
  if (!asset) return;
  await supabase.storage.from("media").remove([asset.storage_path]);
  await supabase.from("media_assets").delete().eq("id", mediaId);
  revalidatePath(`/properties/${propertyId}`);
}

export async function setCover(mediaId: string, propertyId: string) {
  await requireSession();
  const supabase = await createClient();
  await supabase.from("properties").update({ cover_media_id: mediaId }).eq("id", propertyId);
  revalidatePath(`/properties/${propertyId}`);
  revalidatePath("/properties");
}
