"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, Film, Loader2, Trash2 } from "lucide-react";
import { Badge, Button, Select } from "@/components/ui";
import { CLIP_MODES } from "@/lib/runway";
import { checkClip, startClip } from "@/app/(app)/properties/clip-actions";
import { deleteOutput } from "@/app/(app)/properties/enhance-actions";

export interface ClipOutput { id: string; url: string | null; label: string; mode?: string }

/** Přehraje klip do plátna se štítkem a nahraje ho, aby byla vizualizace označená i ve staženém souboru. */
async function downloadLabelled(url: string, label: string) {
  const v = document.createElement("video");
  v.crossOrigin = "anonymous"; v.muted = true; v.playsInline = true; v.src = url;
  await new Promise<void>((res, rej) => { v.onloadedmetadata = () => res(); v.onerror = () => rej(new Error("video")); });
  const c = document.createElement("canvas");
  c.width = v.videoWidth; c.height = v.videoHeight;
  const ctx = c.getContext("2d")!;
  const size = Math.max(16, Math.round(c.height / 28));
  const mime = ["video/mp4;codecs=avc1.42E01E", "video/webm;codecs=vp9", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
  const rec = new MediaRecorder(c.captureStream(30), { mimeType: mime || undefined, videoBitsPerSecond: 6_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise<void>((r) => (rec.onstop = () => r()));
  const frame = () => {
    ctx.drawImage(v, 0, 0, c.width, c.height);
    ctx.font = `600 ${size}px sans-serif`;
    const w = ctx.measureText(label).width + size * 1.2;
    ctx.fillStyle = "#7c3aed"; ctx.fillRect(size * 0.6, c.height - size * 2.6, w, size * 1.9);
    ctx.fillStyle = "#fff"; ctx.fillText(label, size * 1.2, c.height - size * 1.2);
    if (!v.ended) requestAnimationFrame(frame);
  };
  v.onended = () => rec.stop();
  rec.start(500);
  await v.play();
  frame();
  await stopped;
  const type = rec.mimeType || "video/webm";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(chunks, { type }));
  a.download = `ai-klip.${type.includes("mp4") ? "mp4" : "webm"}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export function AiClips({
  propertyId, photos, outputs, runningJobs, balance, price, configured,
}: {
  propertyId: string;
  photos: { id: string; file_name: string; url: string | null }[];
  outputs: ClipOutput[];
  runningJobs: { id: string }[];
  balance: number;
  price: number;
  configured: boolean;
}) {
  const router = useRouter();
  const [photoId, setPhotoId] = useState("");
  const [mode, setMode] = useState<string>("drone");
  const [vertical, setVertical] = useState(false);
  const [running, setRunning] = useState(runningJobs.map((j) => j.id));
  const [starting, setStarting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const ref = useRef(running);
  ref.current = running;

  useEffect(() => setRunning(runningJobs.map((j) => j.id)), [runningJobs]);
  useEffect(() => {
    if (running.length === 0) return;
    const t = setInterval(async () => {
      for (const id of ref.current) {
        const r = await checkClip(id);
        if (r.status !== "running") {
          setRunning((cur) => cur.filter((x) => x !== id));
          if (r.status === "failed") setMessage(r.error ?? "Klip se nepovedl, kredity jsme vrátili.");
          startTransition(() => router.refresh());
        }
      }
    }, 6000);
    return () => clearInterval(t);
  }, [running.length, router]);

  async function go() {
    if (!photoId) return;
    setStarting(true); setMessage(null);
    const r = await startClip(photoId, mode, vertical);
    setStarting(false);
    if (r.error) setMessage(r.error);
    else if (r.jobId) setRunning((c) => [...c, r.jobId!]);
    startTransition(() => router.refresh());
  }

  const info = CLIP_MODES[mode as keyof typeof CLIP_MODES];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-medium"><Film className="size-4 text-visual" /> AI záběry z fotek</h2>
          <p className="mt-1 max-w-prose text-sm text-muted">
            AI promění jednu fotku v 5s pohyblivý záběr. Je to <b>vizualizace</b>: AI si domýšlí, co na fotce není vidět,
            proto je každý záběr viditelně označený. Pro nejlepší výsledek volte kvalitní, jasné fotky.
          </p>
        </div>
        <div className="text-right text-sm text-muted">{price} kreditů za záběr · zůstatek {balance}</div>
      </div>

      {!configured ? (
        <div className="rounded-[var(--radius-control)] border border-dashed border-line p-4 text-sm text-muted">Služba se právě připojuje.</div>
      ) : photos.length === 0 ? (
        <p className="text-sm text-muted">Nejdřív nahrajte fotky.</p>
      ) : (
        <>
          <p className="mb-2 text-sm font-medium">1. Vyberte fotku</p>
          <div className="mb-4 grid max-h-44 grid-cols-4 gap-2 overflow-y-auto sm:grid-cols-6">
            {photos.map((p) => (
              <button key={p.id} onClick={() => setPhotoId(p.id)} disabled={starting} title={p.file_name}
                className={"aspect-[4/3] overflow-hidden rounded-md bg-line/50 ring-2 " + (photoId === p.id ? "ring-visual" : "ring-transparent")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.url && <img src={p.url} alt={p.file_name} loading="lazy" className="size-full object-cover" />}
              </button>
            ))}
          </div>
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm"><span className="mb-1 block font-medium">2. Typ záběru</span>
              <Select value={mode} onChange={(e) => setMode(e.target.value)} disabled={starting}>
                {Object.entries(CLIP_MODES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </Select>
              <span className="mt-1 block text-xs text-muted">{info.hint}</span>
            </label>
            <label className="text-sm"><span className="mb-1 block font-medium">3. Formát</span>
              <Select value={vertical ? "v" : "h"} onChange={(e) => setVertical(e.target.value === "v")} disabled={starting}>
                <option value="h">Na šířku</option><option value="v">Na výšku</option>
              </Select>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={go} disabled={!photoId || starting || balance < price}>
              {starting ? <><Loader2 className="size-4 animate-spin" /> Odesílám…</> : <><Film className="size-4" /> Vytvořit záběr</>}
            </Button>
            {running.length > 0 && <span className="flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin" /> Vytváří se {running.length}… obvykle 1–2 minuty</span>}
            {balance < price && <span className="text-sm text-danger">Nemáte dost kreditů.</span>}
          </div>
          {message && <p className="mt-3 text-sm text-danger">{message}</p>}
        </>
      )}

      {outputs.length > 0 && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {outputs.map((o) => (
            <div key={o.id}>
              <div className="relative">
                {o.url && <video src={o.url} controls loop muted playsInline preload="metadata" className="w-full rounded-md bg-black" />}
                <span className="pointer-events-none absolute left-2 top-2 rounded bg-visual px-2 py-0.5 text-xs font-medium text-white">{o.label}</span>
              </div>
              <div className="mt-2 flex items-center justify-between">
                <Badge tone="visual">Vizualizace</Badge>
                <div className="flex gap-1">
                  {o.url && (
                    <button
                      disabled={downloading === o.id}
                      onClick={async () => { setDownloading(o.id); try { await downloadLabelled(o.url!, o.label); } finally { setDownloading(null); } }}
                      className="rounded-md p-1.5 text-muted hover:bg-line/60 hover:text-ink disabled:opacity-50"
                      title="Stáhnout se štítkem (trvá 5 s)"
                    >{downloading === o.id ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}</button>
                  )}
                  <button onClick={() => confirm("Smazat záběr?") && startTransition(() => deleteOutput(o.id, propertyId))}
                    className="rounded-md p-1.5 text-danger hover:bg-line/60" title="Smazat"><Trash2 className="size-4" /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
