"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export type ShareState = { error?: string; token?: string } | undefined;

const schema = z.object({
  days: z.coerce.number().int().min(1).max(365),
  message: z.string().max(2000).optional().default(""),
  showPrice: z.boolean(),
  media: z.array(z.string().uuid()),
  outputs: z.array(z.string().uuid()),
});

export async function createShare(propertyId: string, _prev: ShareState, formData: FormData): Promise<ShareState> {
  await requireSession();
  const parsed = schema.safeParse({
    days: formData.get("days"),
    message: formData.get("message") ?? "",
    showPrice: formData.get("show_price") === "on",
    media: formData.getAll("media"),
    outputs: formData.getAll("outputs"),
  });
  if (!parsed.success) return { error: "Zkontrolujte formulář." };
  const d = parsed.data;
  if (d.media.length + d.outputs.length === 0) return { error: "Vyberte aspoň jednu fotku nebo video." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_share", {
    p_property: propertyId,
    p_media: d.media,
    p_outputs: d.outputs,
    p_days: d.days,
    p_message: d.message,
    p_show_price: d.showPrice,
  });
  if (error || !data) return { error: "Odkaz se nepodařilo vytvořit." };

  revalidatePath(`/properties/${propertyId}`);
  return { token: data as string };
}

export async function revokeShare(shareId: string, propertyId: string) {
  await requireSession();
  const supabase = await createClient();
  await supabase.rpc("revoke_share", { p_share: shareId });
  revalidatePath(`/properties/${propertyId}`);
}

export async function deleteShare(shareId: string, propertyId: string) {
  await requireSession();
  const supabase = await createClient();
  await supabase.from("shares").delete().eq("id", shareId);
  revalidatePath(`/properties/${propertyId}`);
}
