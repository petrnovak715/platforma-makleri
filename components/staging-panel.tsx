"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, Loader2, Sofa, Trash2 } from "lucide-react";
import { Badge, Button, Select } from "@/components/ui";
import { DESIGN_STYLES, ROOM_TYPES } from "@/lib/decor8";
import { runStaging } from "@/app/(app)/properties/staging-actions";
import { deleteOutput } from "@/app/(app)/properties/enhance-actions";
import { BeforeAfter } from "@/components/photo-enhancer";

export interface StagedOutput {
  id: string;
  url: string | null;
  beforeUrl: string | null;
  label: string;
  fileName: string;
}

/** Stáhne obrázek s vypáleným štítkem „Vizualizace“, aby zůstal označený i mimo aplikaci. */
async function downloadLabelled(url: string, label: string, fileName: string) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  const size = Math.max(16, Math.round(c.width / 45));
  ctx.font = `600 ${size}px sans-serif`;
  const w = ctx.measureText(label).width + size * 1.2;
  ctx.fillStyle = "#7c3aed";
  ctx.fillRect(size * 0.6, c.height - size * 2.6, w, size * 1.9);
  ctx.fillStyle = "#fff";
  ctx.fillText(label, size * 1.2, c.height - size * 1.2);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.92));
  if (!blob) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export function StagingPanel({
  propertyId, photos, outputs, balance, price, configured,
}: {
  propertyId: string;
  photos: { id: string; file_name: string; url: string | null }[];
  outputs: StagedOutput[];
  balance: number;
  price: number;
  configured: boolean;
}) {
  const router = useRouter();
  const [photoId, setPhotoId] = useState("");
  const [room, setRoom] = useState("livingroom");
  const [style, setStyle] = useState("modern");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const selected = photos.find((p) => p.id === photoId);

  async function run() {
    if (!photoId) return;
    setBusy(true);
    setMessage(null);
    const r = await runStaging(photoId, room, style);
    setBusy(false);
    if (r.error) setMessage(r.error);
    else setPhotoId("");
    startTransition(() => router.refresh());
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-medium"><Sofa className="size-4 text-visual" /> Virtual staging</h2>
          <p className="mt-1 max-w-prose text-sm text-muted">
            Vybaví prázdnou místnost nábytkem. Jde o <b>vizualizaci</b>, ne o skutečný stav, proto je každý výsledek
            viditelně označený. Používejte jen u opravdu prázdných místností.
          </p>
        </div>
        <div className="text-right text-sm"><div className="text-muted">{price} kredity za obrázek · zůstatek {balance}</div></div>
      </div>

      {!configured ? (
        <div className="rounded-[var(--radius-control)] border border-dashed border-line p-4 text-sm text-muted">
          Služba se právě připojuje. Ovládání se zde objeví, jakmile bude spuštěná.
        </div>
      ) : photos.length === 0 ? (
        <p className="text-sm text-muted">Nejdřív nahrajte fotku prázdné místnosti.</p>
      ) : (
        <>
          <p className="mb-2 text-sm font-medium">1. Vyberte fotku prázdné místnosti</p>
          <div className="mb-4 grid max-h-48 grid-cols-4 gap-2 overflow-y-auto sm:grid-cols-6">
            {photos.map((p) => (
              <button
                key={p.id}
                onClick={() => setPhotoId(p.id)}
                disabled={busy}
                className={"aspect-[4/3] overflow-hidden rounded-md bg-line/50 ring-2 " + (photoId === p.id ? "ring-visual" : "ring-transparent")}
                title={p.file_name}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.url && <img src={p.url} alt={p.file_name} loading="lazy" className="size-full object-cover" />}
              </button>
            ))}
          </div>
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm"><span className="mb-1 block font-medium">2. Typ místnosti</span>
              <Select value={room} onChange={(e) => setRoom(e.target.value)} disabled={busy}>
                {Object.entries(ROOM_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </label>
            <label className="text-sm"><span className="mb-1 block font-medium">3. Styl</span>
              <Select value={style} onChange={(e) => setStyle(e.target.value)} disabled={busy}>
                {Object.entries(DESIGN_STYLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={run} disabled={!selected || busy || balance < price}>
              {busy ? <><Loader2 className="size-4 animate-spin" /> Vybavuji… až minuta</> : <><Sofa className="size-4" /> Vybavit místnost</>}
            </Button>
            {balance < price && <span className="text-sm text-danger">Nemáte dost kreditů.</span>}
          </div>
          {message && <p className="mt-3 text-sm text-danger">{message}</p>}
        </>
      )}

      {outputs.length > 0 && (
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          {outputs.map((o) => (
            <div key={o.id}>
              <div className="relative">
                <BeforeAfter before={o.beforeUrl} after={o.url} />
                <span className="pointer-events-none absolute bottom-2 left-2 rounded bg-visual px-2 py-0.5 text-xs font-medium text-white">{o.label}</span>
              </div>
              <div className="mt-2 flex items-center justify-between">
                <Badge tone="visual">Vizualizace</Badge>
                <div className="flex gap-1">
                  {o.url && (
                    <button onClick={() => downloadLabelled(o.url!, o.label, o.fileName)} className="rounded-md p-1.5 text-muted hover:bg-line/60 hover:text-ink" title="Stáhnout se štítkem">
                      <Download className="size-4" />
                    </button>
                  )}
                  <button
                    onClick={() => confirm("Smazat vizualizaci? Originál zůstane.") && startTransition(() => deleteOutput(o.id, propertyId))}
                    className="rounded-md p-1.5 text-danger hover:bg-line/60" title="Smazat"
                  ><Trash2 className="size-4" /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
