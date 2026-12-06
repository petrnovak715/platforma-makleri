"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  propertyId: z.string().uuid(),
  path: z.string().min(1),
  sources: z.array(z.string().uuid()),
  hasVisualization: z.boolean(),
});

/** Uloží video, které prohlížeč právě nahrál do úložiště. */
export async function saveVideo(input: z.infer<typeof schema>): Promise<{ error?: string }> {
  await requireSession();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: "Neplatná data." };
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_promo_video", {
    p_property: d.propertyId, p_path: d.path, p_sources: d.sources, p_has_visualization: d.hasVisualization,
  });
  if (error) {
    await supabase.storage.from("media").remove([d.path]);
    return { error: "Video se nepodařilo uložit." };
  }
  revalidatePath(`/properties/${d.propertyId}`);
  return {};
}
