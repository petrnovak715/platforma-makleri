"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { autoenhanceConfigured, createAndUpload, downloadEnhanced, getStatus } from "@/lib/autoenhance";

export type StartResult = { jobId: string } | { error: string };
export type CheckResult = { status: "running" | "succeeded" | "failed"; error?: string };

const MAX_PROCESSING_MS = 15 * 60 * 1000;

function friendly(message: string) {
  if (message.includes("insufficient_credits")) return "Nemáte dost kreditů.";
  if (message.includes("not_photo")) return "Upravit jde jen fotka.";
  if (message.includes("not_found")) return "Fotka nebyla nalezena.";
  return "Úpravu se nepodařilo spustit. Kredit vám vrátíme.";
}

/** Spustí AI úpravu jedné fotky: odečte kredit, pošle originál do Autoenhance. */
export async function startEnhance(mediaId: string): Promise<StartResult> {
  await requireSession();
  if (!autoenhanceConfigured()) return { error: "Služba pro úpravu fotek zatím není připojená." };
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("start_photo_enhance", { p_media: mediaId });
  if (error || !data) return { error: friendly(error?.message ?? "") };
  const job = data as { job_id: string; property_id: string; storage_path: string; file_name: string };

  try {
    const { data: blob, error: dlError } = await supabase.storage.from("media").download(job.storage_path);
    if (dlError || !blob) throw new Error("Originál se nepodařilo načíst.");
    const type = blob.type && blob.type.startsWith("image/") ? blob.type : "image/jpeg";
    const providerId = await createAndUpload(job.file_name, await blob.arrayBuffer(), type);
    await supabase.rpc("job_set_provider_ref", { p_job: job.job_id, p_ref: providerId });
  } catch (e) {
    console.error("startEnhance", e);
    await supabase.rpc("fail_job", { p_job: job.job_id, p_error: e instanceof Error ? e.message : "upload" });
    revalidatePath(`/properties/${job.property_id}`);
    return { error: "Fotku se nepodařilo odeslat ke zpracování. Kredit jsme vrátili." };
  }

  revalidatePath(`/properties/${job.property_id}`);
  return { jobId: job.job_id };
}

/** Zkontroluje běžící úlohu; když je hotová, uloží upravenou fotku k nemovitosti. */
export async function checkEnhance(jobId: string): Promise<CheckResult> {
  await requireSession();
  const supabase = await createClient();
  const { data: job } = await supabase
    .from("jobs")
    .select("id, org_id, property_id, status, result, error, started_at, input")
    .eq("id", jobId)
    .maybeSingle();
  if (!job) return { status: "failed", error: "Úloha nenalezena." };
  if (job.status === "succeeded") return { status: "succeeded" };
  if (job.status !== "running") return { status: "failed", error: job.error ?? undefined };

  const fail = async (msg: string) => {
    await supabase.rpc("fail_job", { p_job: jobId, p_error: msg });
    revalidatePath(`/properties/${job.property_id}`);
    return { status: "failed" as const, error: "Úprava se nepovedla, kredit jsme vrátili." };
  };

  const providerId = (job.result as { provider_image_id?: string } | null)?.provider_image_id;
  const age = Date.now() - new Date(job.started_at ?? Date.now()).getTime();
  if (!providerId) return age > 2 * 60 * 1000 ? fail("Chybí ID u poskytovatele") : { status: "running" };
  if (age > MAX_PROCESSING_MS) return fail("Vypršel čas zpracování");

  try {
    const st = await getStatus(providerId);
    if (st.state === "error") return fail(st.message);
    if (st.state === "processing") return { status: "running" };

    const bytes = await downloadEnhanced(providerId);
    if (!bytes) return { status: "running" };

    const mediaId = (job.input as { media_id?: string }).media_id;
    const { data: media } = await supabase.from("media_assets").select("file_name").eq("id", mediaId ?? "").maybeSingle();
    const base = (media?.file_name ?? "foto").replace(/\.[^.]+$/, "").replace(/[^\w.-]+/g, "-").slice(0, 80);
    const path = `${job.org_id}/${job.property_id}/${crypto.randomUUID()}-${base}-upraveno.jpg`;

    const { error: upError } = await supabase.storage.from("media").upload(path, bytes, { contentType: "image/jpeg" });
    if (upError) throw new Error(upError.message);

    const { error: finError } = await supabase.rpc("finish_photo_enhance", { p_job: jobId, p_path: path });
    if (finError) {
      // Jiná kontrola už úlohu dokončila – smažeme duplicitní soubor.
      await supabase.storage.from("media").remove([path]);
      return { status: finError.message.includes("job_not_running") ? "succeeded" : "running" };
    }
    revalidatePath(`/properties/${job.property_id}`);
    return { status: "succeeded" };
  } catch (e) {
    console.error("checkEnhance", e);
    return { status: "running" };
  }
}

export async function deleteOutput(outputId: string, propertyId: string) {
  await requireSession();
  const supabase = await createClient();
  const { data: out } = await supabase.from("outputs").select("storage_path, base_storage_path").eq("id", outputId).maybeSingle();
  const paths = [out?.storage_path, out?.base_storage_path].filter((p): p is string => Boolean(p));
  if (paths.length) await supabase.storage.from("media").remove([...new Set(paths)]);
  await supabase.from("outputs").delete().eq("id", outputId);
  revalidatePath(`/properties/${propertyId}`);
}

export interface Adjustments {
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  rotate: number;
}

/** Uloží ručně doladěnou verzi, kterou prohlížeč právě nahrál do úložiště. */
export async function saveAdjustment(
  outputId: string,
  propertyId: string,
  path: string,
  adj: Adjustments,
): Promise<{ error?: string }> {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_output_adjustment", { p_output: outputId, p_path: path, p_adj: adj });
  if (error) {
    await supabase.storage.from("media").remove([path]);
    return { error: "Úpravu se nepodařilo uložit." };
  }
  if (data) await supabase.storage.from("media").remove([data as string]);
  revalidatePath(`/properties/${propertyId}`);
  return {};
}

/** Vrátí fotku na čistý výsledek AI úpravy. */
export async function resetAdjustment(outputId: string, propertyId: string) {
  await requireSession();
  const supabase = await createClient();
  const { data } = await supabase.rpc("reset_output_adjustment", { p_output: outputId });
  if (data) await supabase.storage.from("media").remove([data as string]);
  revalidatePath(`/properties/${propertyId}`);
}
