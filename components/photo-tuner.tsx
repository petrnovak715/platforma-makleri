"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { saveAdjustment, type Adjustments } from "@/app/(app)/properties/enhance-actions";

export const NEUTRAL: Adjustments = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, rotate: 0 };

const SLIDERS: { key: keyof Adjustments; label: string; min: number; max: number; step: number; unit?: string }[] = [
  { key: "brightness", label: "Jas", min: -40, max: 40, step: 1 },
  { key: "contrast", label: "Kontrast", min: -40, max: 40, step: 1 },
  { key: "saturation", label: "Sytost barev", min: -50, max: 50, step: 1 },
  { key: "warmth", label: "Teplota (studenější ↔ teplejší)", min: -40, max: 40, step: 1 },
  { key: "rotate", label: "Narovnání", min: -5, max: 5, step: 0.1, unit: "°" },
];

const PREVIEW_MAX = 1400;

/** Vykreslí obrázek s úpravami. Jen celkové úpravy – nic se nepřidává ani neodstraňuje. */
function render(img: HTMLImageElement, canvas: HTMLCanvasElement, adj: Adjustments, maxSide?: number) {
  const scale = maxSide ? Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight)) : 1;
  const w = Math.round(img.naturalWidth * scale);
  const h = Math.round(img.naturalHeight * scale);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;

  // Narovnání: otočení a přiblížení tak, aby v rozích nezůstaly prázdné plochy
  const t = (Math.abs(adj.rotate) * Math.PI) / 180;
  const cover = Math.max((w * Math.cos(t) + h * Math.sin(t)) / w, (w * Math.sin(t) + h * Math.cos(t)) / h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate((adj.rotate * Math.PI) / 180);
  ctx.scale(cover, cover);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();

  if (!adj.brightness && !adj.contrast && !adj.saturation && !adj.warmth) return;

  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;
  const b = 1 + adj.brightness / 100;
  const c = 1 + adj.contrast / 100;
  const s = 1 + adj.saturation / 100;
  const warm = adj.warmth * 0.6;
  for (let i = 0; i < px.length; i += 4) {
    let r = px[i] * b, g = px[i + 1] * b, bl = px[i + 2] * b;
    r = (r - 128) * c + 128; g = (g - 128) * c + 128; bl = (bl - 128) * c + 128;
    const gray = 0.299 * r + 0.587 * g + 0.114 * bl;
    r = gray + (r - gray) * s; g = gray + (g - gray) * s; bl = gray + (bl - gray) * s;
    px[i] = r + warm;
    px[i + 1] = g;
    px[i + 2] = bl - warm;
  }
  ctx.putImageData(data, 0, 0);
}

export function PhotoTuner({
  outputId,
  propertyId,
  orgId,
  baseUrl,
  initial,
  fileName,
  onClose,
  onSaved,
}: {
  outputId: string;
  propertyId: string;
  orgId: string;
  baseUrl: string;
  initial: Adjustments | null;
  fileName: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [adj, setAdj] = useState<Adjustments>({ ...NEUTRAL, ...(initial ?? {}) });
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.onload = () => setImg(i);
    i.onerror = () => setLoadError(true);
    i.src = baseUrl;
  }, [baseUrl]);

  useEffect(() => {
    if (!img || !canvasRef.current) return;
    const id = requestAnimationFrame(() => render(img, canvasRef.current!, showOriginal ? NEUTRAL : adj, PREVIEW_MAX));
    return () => cancelAnimationFrame(id);
  }, [img, adj, showOriginal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !saving && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  const save = useCallback(async () => {
    if (!img) return;
    setSaving(true);
    setError(null);
    try {
      const full = document.createElement("canvas");
      render(img, full, adj);
      const blob = await new Promise<Blob | null>((res) => full.toBlob(res, "image/jpeg", 0.92));
      if (!blob) throw new Error("export");
      const base = fileName.replace(/\.[^.]+$/, "").replace(/[^\w.-]+/g, "-").slice(0, 80);
      const path = `${orgId}/${propertyId}/${crypto.randomUUID()}-${base}-doladeno.jpg`;
      const supabase = createClient();
      const { error: upErr } = await supabase.storage.from("media").upload(path, blob, { contentType: "image/jpeg" });
      if (upErr) throw new Error(upErr.message);
      const r = await saveAdjustment(outputId, propertyId, path, adj);
      if (r.error) throw new Error(r.error);
      onSaved();
    } catch (e) {
      console.error(e);
      setError("Uložení se nepovedlo. Zkuste to prosím znovu.");
      setSaving(false);
    }
  }, [img, adj, fileName, orgId, propertyId, outputId, onSaved]);

  const changed = SLIDERS.some(({ key }) => adj[key] !== NEUTRAL[key]);

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/80 p-0 sm:items-center sm:p-6" role="dialog" aria-modal>
      <div className="flex max-h-dvh w-full max-w-6xl flex-col overflow-hidden bg-surface sm:rounded-[var(--radius-card)] lg:flex-row">
        <div
          className="relative flex min-h-0 flex-1 items-center justify-center bg-ink/95 p-3"
          onPointerDown={() => setShowOriginal(true)}
          onPointerUp={() => setShowOriginal(false)}
          onPointerLeave={() => setShowOriginal(false)}
        >
          {loadError ? (
            <p className="text-sm text-canvas">Fotku se nepodařilo načíst.</p>
          ) : !img ? (
            <Loader2 className="size-6 animate-spin text-canvas" />
          ) : (
            <canvas ref={canvasRef} className="max-h-[50dvh] max-w-full object-contain lg:max-h-[80dvh]" />
          )}
          {img && (
            <span className="pointer-events-none absolute left-3 top-3 rounded bg-black/60 px-2 py-0.5 text-xs text-white">
              {showOriginal ? "Výsledek AI bez doladění" : "Podržte pro porovnání"}
            </span>
          )}
        </div>

        <div className="w-full shrink-0 space-y-4 overflow-y-auto p-5 lg:w-80">
          <div className="flex items-center justify-between">
            <h2 className="font-medium">Doladit fotku</h2>
            <button onClick={onClose} disabled={saving} className="rounded-md p-1 text-muted hover:text-ink" aria-label="Zavřít">
              <X className="size-5" />
            </button>
          </div>

          {SLIDERS.map(({ key, label, min, max, step, unit }) => (
            <label key={key} className="block text-sm">
              <span className="mb-1 flex justify-between">
                <span>{label}</span>
                <span className="tabular-nums text-muted">
                  {adj[key] > 0 ? "+" : ""}{key === "rotate" ? adj[key].toFixed(1) : adj[key]}{unit ?? ""}
                </span>
              </span>
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={adj[key]}
                onChange={(e) => setAdj((a) => ({ ...a, [key]: Number(e.target.value) }))}
                onDoubleClick={() => setAdj((a) => ({ ...a, [key]: 0 }))}
                className="w-full accent-[var(--color-accent)]"
              />
            </label>
          ))}

          <p className="text-xs text-muted">Jen celkové úpravy obrazu – nic se nepřidává ani neodstraňuje. Dvojklik na posuvník ho vrátí na nulu.</p>

          {error && <p className="text-sm text-danger">{error}</p>}

          <div className="flex flex-wrap gap-2">
            <Button onClick={save} disabled={!img || saving}>
              {saving ? <><Loader2 className="size-4 animate-spin" /> Ukládám…</> : "Uložit"}
            </Button>
            <Button variant="secondary" onClick={() => setAdj(NEUTRAL)} disabled={!changed || saving}>
              <RotateCcw className="size-4" /> Vynulovat
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
