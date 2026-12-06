"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { CLIP_MODES, createClip, getClip, runwayConfigured, type ClipMode } from "@/lib/runway";

const MAX_MS = 15 * 60 * 1000;

export async function startClip(mediaId: string, mode: string, vertical: boolean): Promise<{ jobId?: string; error?: string }> {
  await requireSession();
  if (!runwayConfigured()) return { error: "Služba pro AI videa zatím není připojená." };
  if (!(mode in CLIP_MODES)) return { error: "Vyberte typ záběru." };
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("start_clip", { p_media: mediaId, p_mode: mode });
  if (error || !data) {
    return { error: error?.message.includes("insufficient_credits") ? "Nemáte dost kreditů." : "Klip se nepodařilo spustit." };
  }
  const job = data as { job_id: string; property_id: string; storage_path: string };

  try {
    const { data: signed } = await supabase.storage.from("media").createSignedUrl(job.storage_path, 900);
    if (!signed?.signedUrl) throw new Error("Originál se nepodařilo zpřístupnit.");
    const taskId = await createClip(signed.signedUrl, mode as ClipMode, vertical);
    await supabase.rpc("job_set_provider_ref", { p_job: job.job_id, p_ref: taskId });
  } catch (e) {
    console.error("startClip", e);
    await supabase.rpc("fail_job", { p_job: job.job_id, p_error: e instanceof Error ? e.message : "runway" });
    revalidatePath(`/properties/${job.property_id}`);
    return { error: "Klip se nepodařilo odeslat ke zpracování. Kredity jsme vrátili." };
  }
  revalidatePath(`/properties/${job.property_id}`);
  return { jobId: job.job_id };
}

export async function checkClip(jobId: string): Promise<{ status: "running" | "succeeded" | "failed"; error?: string; outputId?: string }> {
  await requireSession();
  const supabase = await createClient();
  const { data: job } = await supabase
    .from("jobs")
    .select("id, org_id, property_id, status, result, started_at, error")
    .eq("id", jobId)
    .maybeSingle();
  if (!job) return { status: "failed", error: "Úloha nenalezena." };
  if (job.status === "succeeded") {
    return { status: "succeeded", outputId: (job.result as { output_id?: string } | null)?.output_id };
  }
  if (job.status !== "running") return { status: "failed", error: job.error ?? undefined };

  const fail = async (msg: string) => {
    await supabase.rpc("fail_job", { p_job: jobId, p_error: msg });
    revalidatePath(`/properties/${job.property_id}`);
    return { status: "failed" as const, error: "Klip se nepovedl, kredity jsme vrátili." };
  };

  const taskId = (job.result as { provider_image_id?: string } | null)?.provider_image_id;
  const age = Date.now() - new Date(job.started_at ?? Date.now()).getTime();
  if (!taskId) return age > 2 * 60 * 1000 ? fail("Chybí ID úlohy") : { status: "running" };
  if (age > MAX_MS) return fail("Vypršel čas zpracování");

  try {
    const st = await getClip(taskId);
    if (st.state === "error") return fail(st.message);
    if (st.state === "running") return { status: "running" };

    const res = await fetch(st.url, { cache: "no-store" });
    if (!res.ok) throw new Error(`Stažení klipu ${res.status}`);
    const path = `${job.org_id}/${job.property_id}/${crypto.randomUUID()}-ai-klip.mp4`;
    const { error: upErr } = await supabase.storage.from("media").upload(path, await res.arrayBuffer(), { contentType: "video/mp4" });
    if (upErr) throw new Error(upErr.message);
    const { data: outId, error: finErr } = await supabase.rpc("finish_clip", { p_job: jobId, p_path: path });
    if (finErr) {
      await supabase.storage.from("media").remove([path]);
      return { status: "running" };
    }
    revalidatePath(`/properties/${job.property_id}`);
    return { status: "succeeded", outputId: outId as string };
  } catch (e) {
    console.error("checkClip", e);
    return { status: "running" };
  }
}
