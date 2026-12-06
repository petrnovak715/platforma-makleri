"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Clapperboard, Download, Loader2, Trash2 } from "lucide-react";
import { Badge, Button, Input, Select } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { saveVideo } from "@/app/(app)/properties/video-actions";
import { deleteOutput } from "@/app/(app)/properties/enhance-actions";

export interface VideoSource {
  key: string;
  url: string;
  label: string;
  mediaId: string | null;
  /** Vizualizace (staging) – ve videu zůstane viditelný štítek */
  visualization: string | null;
  defaultOn: boolean;
}

export interface SavedVideo { id: string; url: string | null; visualization: boolean; fileName: string }

interface Opts {
  title: string; subtitle: string; price: string; name: string; phone: string; org: string;
  secondsPerPhoto: number; vertical: boolean;
}

const FADE = 0.7;
const END_CARD = 3;

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.onload = () => res(i);
    i.onerror = () => rej(new Error("img"));
    i.src = url;
  });
}

function pickMime() {
  const list = ["video/mp4;codecs=avc1.42E01E", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  return list.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) ?? "";
}

function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, W: number, H: number, zoom: number, panX: number) {
  const s = Math.max(W / img.naturalWidth, H / img.naturalHeight) * zoom;
  const w = img.naturalWidth * s, h = img.naturalHeight * s;
  const x = (W - w) / 2 + panX * (w - W) / 2;
  ctx.drawImage(img, x, (H - h) / 2, w, h);
}

function chip(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, bg: string) {
  ctx.font = `600 ${size}px sans-serif`;
  const w = ctx.measureText(text).width + size * 1.2;
  ctx.fillStyle = bg;
  ctx.fillRect(x, y - size * 1.4, w, size * 1.9);
  ctx.fillStyle = "#fff";
  ctx.fillText(text, x + size * 0.6, y);
}

export function VideoMaker({
  propertyId, orgId, sources, saved, defaults,
}: {
  propertyId: string; orgId: string; sources: VideoSource[]; saved: SavedVideo[];
  defaults: Omit<Opts, "secondsPerPhoto" | "vertical">;
}) {
  const router = useRouter();
  const [items, setItems] = useState(sources.map((s) => ({ ...s, on: s.defaultOn })));
  const [opts, setOpts] = useState<Opts>({ ...defaults, secondsPerPhoto: 4, vertical: false });
  const [phase, setPhase] = useState<"idle" | "loading" | "recording" | "ready" | "saving">("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; url: string; ext: string } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [, startTransition] = useTransition();

  const chosen = items.filter((i) => i.on);
  const total = chosen.length * opts.secondsPerPhoto + END_CARD;
  const set = <K extends keyof Opts>(k: K, v: Opts[K]) => setOpts((o) => ({ ...o, [k]: v }));

  function move(idx: number, d: number) {
    setItems((list) => {
      const j = idx + d;
      if (j < 0 || j >= list.length) return list;
      const c = [...list];
      [c[idx], c[j]] = [c[j], c[idx]];
      return c;
    });
  }

  async function make() {
    setError(null);
    if (typeof MediaRecorder === "undefined") { setError("Tento prohlížeč neumí nahrávat video. Použijte Chrome, Edge nebo Safari."); return; }
    const mime = pickMime();
    setPhase("loading");
    let imgs: HTMLImageElement[];
    try {
      imgs = await Promise.all(chosen.map((c) => loadImage(c.url)));
    } catch {
      setError("Některou fotku se nepodařilo načíst."); setPhase("idle"); return;
    }
    const W = opts.vertical ? 720 : 1280, H = opts.vertical ? 1280 : 720;
    const canvas = canvasRef.current!;
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d")!;
    const per = opts.secondsPerPhoto;
    const photoEnd = chosen.length * per;
    const unit = H / 36;

    const draw = (t: number) => {
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
      const idx = Math.min(chosen.length - 1, Math.floor(t / per));
      const local = t - idx * per;
      const drawPhoto = (i: number, lt: number, alpha: number) => {
        ctx.globalAlpha = alpha;
        cover(ctx, imgs[i], W, H, 1 + 0.08 * (lt / per), (i % 2 ? 1 : -1) * 0.5 * (lt / per));
        if (chosen[i].visualization) { ctx.globalAlpha = alpha; chip(ctx, chosen[i].visualization!, unit, H - unit * 1.2, unit * 0.9, "#7c3aed"); }
        ctx.globalAlpha = 1;
      };
      if (t < photoEnd) {
        if (idx > 0 && local < FADE) drawPhoto(idx - 1, per + local, 1);
        drawPhoto(idx, local, idx > 0 && local < FADE ? local / FADE : 1);
        if (t < per) { // úvodní titulek
          const g = ctx.createLinearGradient(0, H * 0.55, 0, H);
          g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.75)");
          ctx.fillStyle = g; ctx.fillRect(0, H * 0.55, W, H * 0.45);
          ctx.globalAlpha = Math.min(1, t / 0.6, (per - t) / 0.6 + 0.0);
          ctx.fillStyle = "#fff"; ctx.textBaseline = "alphabetic";
          ctx.font = `700 ${unit * 1.6}px sans-serif`; ctx.fillText(opts.title.slice(0, 60), unit, H - unit * 4.2);
          ctx.font = `400 ${unit}px sans-serif`;
          ctx.fillText([opts.subtitle, opts.price].filter(Boolean).join("  ·  ").slice(0, 80), unit, H - unit * 2.4);
          ctx.globalAlpha = 1;
        }
      } else { // závěrečná karta s kontaktem
        const k = t - photoEnd;
        ctx.fillStyle = "#0f766e"; ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = Math.min(1, k / 0.5);
        ctx.fillStyle = "#fff"; ctx.textAlign = "center";
        ctx.font = `700 ${unit * 1.7}px sans-serif`; ctx.fillText(opts.title.slice(0, 40), W / 2, H / 2 - unit * 3);
        ctx.font = `600 ${unit * 1.3}px sans-serif`; ctx.fillText(opts.name, W / 2, H / 2 + unit);
        ctx.font = `400 ${unit * 1.2}px sans-serif`; ctx.fillText(opts.phone, W / 2, H / 2 + unit * 3);
        if (opts.org) { ctx.font = `400 ${unit}px sans-serif`; ctx.fillText(opts.org, W / 2, H / 2 + unit * 5); }
        ctx.textAlign = "left"; ctx.globalAlpha = 1;
      }
    };

    draw(0);
    const stream = canvas.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: 4_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise<void>((r) => (rec.onstop = () => r()));
    setPhase("recording");
    rec.start(500);
    const t0 = performance.now();
    await new Promise<void>((resolve) => {
      const tick = () => {
        const t = (performance.now() - t0) / 1000;
        if (t >= total) return resolve();
        draw(t); setProgress(t / total);
        requestAnimationFrame(tick);
      };
      tick();
    });
    rec.stop();
    await done;
    const type = rec.mimeType || mime || "video/webm";
    const blob = new Blob(chunks, { type });
    setResult({ blob, url: URL.createObjectURL(blob), ext: type.includes("mp4") ? "mp4" : "webm" });
    setPhase("ready");
  }

  async function save() {
    if (!result) return;
    setPhase("saving"); setError(null);
    try {
      const path = `${orgId}/${propertyId}/${crypto.randomUUID()}-prohlidka.${result.ext}`;
      const { error: upErr } = await createClient().storage.from("media").upload(path, result.blob, { contentType: result.blob.type.split(";")[0] });
      if (upErr) throw new Error(upErr.message);
      const r = await saveVideo({
        propertyId, path,
        sources: chosen.map((c) => c.mediaId).filter((x): x is string => Boolean(x)),
        hasVisualization: chosen.some((c) => c.visualization),
      });
      if (r.error) throw new Error(r.error);
      URL.revokeObjectURL(result.url); setResult(null); setPhase("idle");
      startTransition(() => router.refresh());
    } catch (e) {
      console.error(e); setError("Video se nepodařilo uložit. Zkuste to znovu."); setPhase("ready");
    }
  }

  const busy = phase === "loading" || phase === "recording" || phase === "saving";

  return (
    <div>
      <h2 className="flex items-center gap-2 font-medium"><Clapperboard className="size-4 text-accent" /> Video prohlídka z fotek</h2>
      <p className="mb-4 mt-1 max-w-prose text-sm text-muted">
        Z vybraných fotek sestaví krátké video s titulkem a kontaktem na závěr. Vytváří se přímo ve vašem prohlížeči, takže
        <b> je zdarma</b>. Hudbu zatím nepřidává.
      </p>

      {items.length === 0 ? <p className="text-sm text-muted">Nejdřív nahrajte fotky.</p> : (
        <>
          <p className="mb-2 text-sm font-medium">Fotky ve videu (pořadí měníte šipkami)</p>
          <ul className="mb-4 max-h-64 space-y-1 overflow-y-auto">
            {items.map((it, i) => (
              <li key={it.key} className="flex items-center gap-2 rounded-md border border-line p-1.5 text-sm">
                <input type="checkbox" checked={it.on} disabled={busy} onChange={(e) => setItems((l) => l.map((x) => x.key === it.key ? { ...x, on: e.target.checked } : x))} className="size-4 accent-[var(--color-accent)]" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={it.url} alt="" loading="lazy" className="h-10 w-14 rounded object-cover" />
                <span className="min-w-0 flex-1 truncate">{it.label}</span>
                {it.visualization && <Badge tone="visual">Vizualizace</Badge>}
                <button disabled={busy || i === 0} onClick={() => move(i, -1)} className="p-1 text-muted hover:text-ink disabled:opacity-30" aria-label="Nahoru"><ArrowUp className="size-4" /></button>
                <button disabled={busy || i === items.length - 1} onClick={() => move(i, 1)} className="p-1 text-muted hover:text-ink disabled:opacity-30" aria-label="Dolů"><ArrowDown className="size-4" /></button>
              </li>
            ))}
          </ul>

          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm"><span className="mb-1 block font-medium">Titulek</span><Input value={opts.title} maxLength={60} onChange={(e) => set("title", e.target.value)} disabled={busy} /></label>
            <label className="text-sm"><span className="mb-1 block font-medium">Podtitulek (např. adresa, cena)</span><Input value={opts.subtitle} maxLength={60} onChange={(e) => set("subtitle", e.target.value)} disabled={busy} /></label>
            <label className="text-sm"><span className="mb-1 block font-medium">Jméno na závěr</span><Input value={opts.name} onChange={(e) => set("name", e.target.value)} disabled={busy} /></label>
            <label className="text-sm"><span className="mb-1 block font-medium">Telefon na závěr</span><Input value={opts.phone} onChange={(e) => set("phone", e.target.value)} disabled={busy} /></label>
            <label className="text-sm"><span className="mb-1 block font-medium">Délka jedné fotky</span>
              <Select value={opts.secondsPerPhoto} onChange={(e) => set("secondsPerPhoto", Number(e.target.value))} disabled={busy}>
                <option value={3}>3 s</option><option value={4}>4 s</option><option value={5}>5 s</option><option value={6}>6 s</option>
              </Select></label>
            <label className="text-sm"><span className="mb-1 block font-medium">Formát</span>
              <Select value={opts.vertical ? "v" : "h"} onChange={(e) => set("vertical", e.target.value === "v")} disabled={busy}>
                <option value="h">Na šířku (web, YouTube)</option><option value="v">Na výšku (Instagram, TikTok)</option>
              </Select></label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={make} disabled={busy || chosen.length === 0}>
              {phase === "loading" ? <><Loader2 className="size-4 animate-spin" /> Načítám fotky…</>
                : phase === "recording" ? <><Loader2 className="size-4 animate-spin" /> Natáčím {Math.round(progress * 100)} %</>
                : <><Clapperboard className="size-4" /> Vytvořit video ({total} s)</>}
            </Button>
            {phase === "recording" && <span className="text-sm text-warn">Nechte tuto kartu otevřenou a viditelnou, jinak se video přeruší.</span>}
          </div>
          {error && <p className="mt-3 text-sm text-danger">{error}</p>}
        </>
      )}

      <canvas ref={canvasRef} className={phase === "recording" ? "mt-4 w-full max-w-md rounded-md" : "hidden"} />

      {result && (
        <div className="mt-4 space-y-3">
          <video src={result.url} controls className="w-full max-w-md rounded-md bg-black" />
          <div className="flex gap-2">
            <Button onClick={save} disabled={phase === "saving"}>{phase === "saving" ? "Ukládám…" : "Uložit k nemovitosti"}</Button>
            <a href={result.url} download={`prohlidka.${result.ext}`} className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-line px-4 text-sm font-medium hover:bg-canvas"><Download className="size-4" /> Stáhnout</a>
            <Button variant="ghost" disabled={phase === "saving"} onClick={() => { URL.revokeObjectURL(result.url); setResult(null); setPhase("idle"); }}>Zahodit</Button>
          </div>
        </div>
      )}

      {saved.length > 0 && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {saved.map((v) => (
            <div key={v.id}>
              {v.url && <video src={v.url} controls preload="metadata" className="w-full rounded-md bg-black" />}
              <div className="mt-2 flex items-center justify-between">
                {v.visualization ? <Badge tone="visual">Obsahuje vizualizace</Badge> : <Badge tone="accent">Video prohlídka</Badge>}
                <div className="flex gap-1">
                  {v.url && <a href={`${v.url}&download=${encodeURIComponent(v.fileName)}`} className="rounded-md p-1.5 text-muted hover:bg-line/60 hover:text-ink" title="Stáhnout"><Download className="size-4" /></a>}
                  <button onClick={() => confirm("Smazat video?") && startTransition(() => deleteOutput(v.id, propertyId))} className="rounded-md p-1.5 text-danger hover:bg-line/60" title="Smazat"><Trash2 className="size-4" /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
