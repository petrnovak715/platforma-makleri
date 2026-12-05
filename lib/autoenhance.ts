/**
 * Autoenhance.ai – úpravy realitních fotek.
 * Používáme jen pravdivé úpravy: expozice, barvy, vyvážení bílé, svislé linie a zkreslení objektivu.
 * Obloha a další "restaging" úpravy zůstávají vypnuté (výchozí AS_SHOT), aby se neměnila realita.
 */
const API = "https://api.autoenhance.ai/v3";

export function autoenhanceConfigured() {
  return Boolean(process.env.AUTOENHANCE_API_KEY);
}

/** Testovací režim: obrázky s vodoznakem, nespotřebovávají kredity u Autoenhance. */
export function autoenhanceDevMode() {
  return process.env.AUTOENHANCE_DEV_MODE === "true";
}

function headers(extra: Record<string, string> = {}) {
  const h: Record<string, string> = { "x-api-key": process.env.AUTOENHANCE_API_KEY ?? "", ...extra };
  if (autoenhanceDevMode()) h["x-dev-mode"] = "true";
  return h;
}

async function errorText(res: Response) {
  const body = await res.text().catch(() => "");
  return `Autoenhance ${res.status}: ${body.slice(0, 300)}`;
}

/** Založí obrázek u Autoenhance, nahraje data a vrátí jeho ID. Zpracování se spustí samo po nahrání. */
export async function createAndUpload(imageName: string, bytes: ArrayBuffer, contentType: string): Promise<string> {
  const res = await fetch(`${API}/images/`, {
    method: "POST",
    headers: headers({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      image_name: imageName,
      // Adresa pro nahrání je podepsaná pro tento typ – PUT musí poslat stejný Content-Type.
      content_type: contentType,
      enhancement_style: "natural",
      vertical_correction: true,
      lens_correction: true,
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(await errorText(res));
  const data = (await res.json()) as { image_id?: string; upload_url?: string; s3PutObjectUrl?: string };
  const uploadUrl = data.upload_url ?? data.s3PutObjectUrl;
  if (!data.image_id || !uploadUrl) throw new Error("Autoenhance nevrátil adresu pro nahrání.");

  const put = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: bytes,
    cache: "no-store",
  });
  if (!put.ok) throw new Error(await errorText(put));
  return data.image_id;
}

export type ProviderStatus = { state: "processing" } | { state: "done" } | { state: "error"; message: string };

export async function getStatus(imageId: string): Promise<ProviderStatus> {
  const res = await fetch(`${API}/images/${encodeURIComponent(imageId)}`, { headers: headers(), cache: "no-store" });
  if (res.status === 404) return { state: "processing" };
  if (!res.ok) throw new Error(await errorText(res));
  const d = (await res.json()) as { enhanced?: boolean; error?: unknown; status?: string };
  if (d.error) return { state: "error", message: typeof d.error === "string" ? d.error : "Zpracování selhalo." };
  if (d.enhanced || d.status === "processed") return { state: "done" };
  return { state: "processing" };
}

/** Stáhne hotovou fotku v plné kvalitě. Vrací null, pokud se ještě zpracovává (202). */
export async function downloadEnhanced(imageId: string): Promise<ArrayBuffer | null> {
  const params = new URLSearchParams({ preview: "false", format: "jpeg", quality: "90" });
  const res = await fetch(`${API}/images/${encodeURIComponent(imageId)}/enhanced?${params}`, {
    headers: headers(),
    cache: "no-store",
  });
  if (res.status === 202 || res.status === 404) return null;
  if (!res.ok) throw new Error(await errorText(res));
  return res.arrayBuffer();
}
