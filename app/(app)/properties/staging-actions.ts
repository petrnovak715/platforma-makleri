"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { DESIGN_STYLES, ROOM_TYPES, decor8Configured, stageRoom, type DesignStyle, type RoomType } from "@/lib/decor8";

/** Vybaví prázdnou místnost na fotce. Výsledek se uloží jako vizualizace. */
export async function runStaging(mediaId: string, room: string, style: string): Promise<{ error?: string }> {
  await requireSession();
  if (!decor8Configured()) return { error: "Služba pro virtual staging zatím není připojená." };
  if (!(room in ROOM_TYPES) || !(style in DESIGN_STYLES)) return { error: "Vyberte typ místnosti a styl." };
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("start_staging", { p_media: mediaId, p_room: room, p_style: style });
  if (error || !data) {
    const msg = error?.message ?? "";
    if (msg.includes("insufficient_credits")) return { error: "Nemáte dost kreditů." };
    return { error: "Vybavení se nepodařilo spustit." };
  }
  const job = data as { job_id: string; org_id: string; property_id: string; storage_path: string; file_name: string };

  let uploadedPath: string | null = null;
  try {
    const { data: signed } = await supabase.storage.from("media").createSignedUrl(job.storage_path, 600);
    if (!signed?.signedUrl) throw new Error("Originál se nepodařilo zpřístupnit.");

    const resultUrl = await stageRoom(signed.signedUrl, room as RoomType, style as DesignStyle);
    const img = await fetch(resultUrl, { cache: "no-store" });
    if (!img.ok) throw new Error(`Stažení výsledku ${img.status}`);
    const type = img.headers.get("content-type")?.startsWith("image/") ? img.headers.get("content-type")! : "image/jpeg";
    const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";

    const base = job.file_name.replace(/\.[^.]+$/, "").replace(/[^\w.-]+/g, "-").slice(0, 80);
    uploadedPath = `${job.org_id}/${job.property_id}/${crypto.randomUUID()}-${base}-vizualizace.${ext}`;
    const { error: upErr } = await supabase.storage.from("media").upload(uploadedPath, await img.arrayBuffer(), { contentType: type });
    if (upErr) throw new Error(upErr.message);

    const { error: finErr } = await supabase.rpc("finish_staging", { p_job: job.job_id, p_path: uploadedPath });
    if (finErr) throw new Error(finErr.message);
  } catch (e) {
    console.error("runStaging", e);
    if (uploadedPath) await supabase.storage.from("media").remove([uploadedPath]);
    await supabase.rpc("fail_job", { p_job: job.job_id, p_error: e instanceof Error ? e.message : "staging" });
    revalidatePath(`/properties/${job.property_id}`);
    return { error: "Vybavení se nepovedlo. Kredity jsme vrátili." };
  }

  revalidatePath(`/properties/${job.property_id}`);
  return {};
}
