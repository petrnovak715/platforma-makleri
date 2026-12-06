"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Download, Loader2, Route } from "lucide-react";
import { Badge, Button, Input, Select } from "@/components/ui";
import { CLIP_MODES } from "@/lib/runway";
import { checkClip, startClip } from "@/app/(app)/properties/clip-actions";
import { saveVideo } from "@/app/(app)/properties/video-actions";
import { createClient } from "@/lib/supabase/client";
import type { ClipOutput } from "@/components/ai-clips";

interface Defaults { title: string; subtitle: string; name: string; phone: string; org: string }
interface Tour { jobs: { jobId: string; photoId: string; outputId?: string }[]; vertical: boolean }

const FADE = 0.6;
const END_CARD = 3;
const MIN = 3;
const MAX = 10;

export function AiTour({
  propertyId, orgId, photos, clips, balance, price, configured, defaults,
}: {
  propertyId: string; orgId: string;
  photos: { id: string; file_name: string; url: string | null }[];
  clips: ClipOutput[];
  balance: number; price: number; configured: boolean; defaults: Defaults;
}) {
  const router = useRouter();
  const storeKey = `tour-${propertyId}`;
  const [rows, setRows] = useState(() => photos.slice(0, 6).map((p) => ({ id: p.id, mode: "room", on: true })));
  const [vertical, setVertical] = useState(false);
  const [texts, setTexts] = useState(defaults);
  const [tour, setTour] = useState<Tour | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [phase, setPhase] = useState<"idle" | "loading" | "recording" | "ready" | "saving">("idle");
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ blob: Blob; url: string; ext: string } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [, startTransition] = useTransition();
  const tourRef = useRef<Tour | null>(null);
  tourRef.current = tour;

  useEffect(() => {
    try { const raw = localStorage.getItem(storeKey); if (raw) setTour(JSON.parse(raw)); } catch {}
  }, [storeKey]);
  const persist = (t: Tour | null) => {
    setTour(t);
    try { t ? localStorage.setItem(storeKey, JSON.stringify(t)) : localStorage.removeItem(storeKey); } catch {}
  };

  // Průběžná kontrola záběrů
  const pending = tour?.jobs.filter((j) => !j.outputId).length ?? 0;
  useEffect(() => {
    if (pending === 0) return;
    const t = setInterval(async () => {
      const cur = tourRef.current;
      if (!cur) return;
      let changed = false;
      const jobs = [...cur.jobs];
      for (let i = 0; i < jobs.length; i++) {
        if (jobs[i].outputId) continue;
        const r = await checkClip(jobs[i].jobId);
        if (r.status === "succeeded" && r.outputId) { jobs[i] = { ...jobs[i], outputId: r.outputId }; changed = true; }
        if (r.status === "failed") {
          setMessage("Některý záběr se nepovedl (kredity za něj se vrátily). Zkuste prohlídku vytvořit znovu s menším počtem fotek.");
          persist(null);
          startTransition(() => router.refresh());
          return;
        }
      }
      if (changed) { persist({ ...cur, jobs }); startTransition(() => router.refresh()); }
    }, 6000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);

  const chosen = rows.filter((r) => r.on);
  const cost = chosen.length * price;
  const photoById = new Map(photos.map((p) => [p.id, p]));

  function move(i: number, d: number) {
    setRows((l) => { const j = i + d; if (j < 0 || j >= l.length) return l; const c = [...l]; [c[i], c[j]] = [c[j], c[i]]; return c; });
  }

  async function start() {
    setMessage(null);
    if (chosen.length < MIN || chosen.length > MAX) { setMessage(`Vyberte ${MIN} až ${MAX} fotek.`); return; }
    setStarting(true);
    const jobs: Tour["jobs"] = [];
    for (const r of chosen) {
      const res = await startClip(r.id, r.mode, vertical);
      if (res.error || !res.jobId) { setMessage(res.error ?? "Záběr se nepodařilo spustit."); break; }
      jobs.push({ jobId: res.jobId, photoId: r.id });
    }
    setStarting(false);
    if (jobs.length === chosen.length) persist({ jobs, vertical });
    else if (jobs.length) setMessage("Spustily se jen některé záběry. Dokončené najdete v kartě „AI záběry z fotek“ a jejich kredity se strhly.");
    startTransition(() => router.refresh());
  }

  const clipById = new Map(clips.map((c) => [c.id, c]));
  const tourClips = tour?.jobs.map((j) => (j.outputId ? clipById.get(j.outputId) : undefined)) ?? [];
  const allReady = Boolean(tour) && tourClips.length > 0 && tourClips.every((c) => c?.url);
  const total = tourClips.length * 5 + END_CARD;

  async function build() {
    if (!tour || !allReady) return;
    if (typeof MediaRecorder === "undefined") { setMessage("Tento prohlížeč neumí nahrávat video. Použijte Chrome, Edge nebo Safari."); return; }
    setMessage(null); setPhase("loading");
    const list = tourClips as ClipOutput[];
    let vids: HTMLVideoElement[];
    try {
      vids = await Promise.all(list.map((c) => new Promise<HTMLVideoElement>((res, rej) => {
        const v = document.createElement("video");
        v.crossOrigin = "anonymous"; v.muted = true; v.playsInline = true; v.preload = "auto";
        v.oncanplaythrough = () => res(v); v.onerror = () => rej(new Error("video"));
        v.src = c.url!; v.load();
      })));
    } catch { setMessage("Záběr se nepodařilo načíst."); setPhase("idle"); return; }

    const W = tour.vertical ? 720 : 1280, H = tour.vertical ? 1280 : 720;
    const canvas = canvasRef.current!;
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d")!;
    const unit = H / 36;
    const dur = vids.map((v) => (Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 5));
    const start: number[] = [];
    dur.forEach((d, i) => start.push(i === 0 ? 0 : start[i - 1] + dur[i - 1] - FADE));
    const photoEnd = start[start.length - 1] + dur[dur.length - 1];
    const totalSec = photoEnd + END_CARD;
    const started = vids.map(() => false);

    const chip = (text: string, y: number) => {
      ctx.font = `600 ${unit * 0.9}px sans-serif`;
      const w = ctx.measureText(text).width + unit * 1.1;
      ctx.fillStyle = "#7c3aed"; ctx.fillRect(unit, y - unit * 1.2, w, unit * 1.7);
      ctx.fillStyle = "#fff"; ctx.fillText(text, unit * 1.55, y);
    };

    const draw = (t: number) => {
      ctx.globalAlpha = 1; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
      if (t < photoEnd) {
        vids.forEach((v, i) => {
          if (t < start[i] || t > start[i] + dur[i]) return;
          if (!started[i]) { started[i] = true; v.currentTime = 0; void v.play(); }
          const a = i > 0 ? Math.min(1, (t - start[i]) / FADE) : 1;
          const sc = Math.max(W / v.videoWidth, H / v.videoHeight);
          ctx.globalAlpha = a;
          ctx.drawImage(v, (W - v.videoWidth * sc) / 2, (H - v.videoHeight * sc) / 2, v.videoWidth * sc, v.videoHeight * sc);
          chip(list[i].label, H - unit);
          ctx.globalAlpha = 1;
        });
        if (t < 3.5) {
          const g = ctx.createLinearGradient(0, H * 0.5, 0, H);
          g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.7)");
          ctx.fillStyle = g; ctx.fillRect(0, H * 0.5, W, H * 0.5);
          ctx.globalAlpha = Math.max(0, Math.min(1, t / 0.6, (3.5 - t) / 0.6));
          ctx.fillStyle = "#fff";
          ctx.font = `700 ${unit * 1.6}px sans-serif`; ctx.fillText(texts.title.slice(0, 60), unit, H - unit * 5.2);
          ctx.font = `400 ${unit}px sans-serif`; ctx.fillText(texts.subtitle.slice(0, 80), unit, H - unit * 3.4);
          ctx.globalAlpha = 1;
        }
      } else {
        const k = t - photoEnd;
        ctx.fillStyle = "#0f766e"; ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = Math.min(1, k / 0.5); ctx.fillStyle = "#fff"; ctx.textAlign = "center";
        ctx.font = `700 ${unit * 1.7}px sans-serif`; ctx.fillText(texts.title.slice(0, 40), W / 2, H / 2 - unit * 3);
        ctx.font = `600 ${unit * 1.3}px sans-serif`; ctx.fillText(texts.name, W / 2, H / 2 + unit);
        ctx.font = `400 ${unit * 1.2}px sans-serif`; ctx.fillText(texts.phone, W / 2, H / 2 + unit * 3);
        if (texts.org) { ctx.font = `400 ${unit}px sans-serif`; ctx.fillText(texts.org, W / 2, H / 2 + unit * 5); }
        ctx.font = `400 ${unit * 0.75}px sans-serif`; ctx.globalAlpha *= 0.85;
        ctx.fillText("Vizualizace vytvořená pomocí AI. Skutečný stav nemovitosti se může lišit.", W / 2, H - unit * 1.5);
        ctx.textAlign = "left"; ctx.globalAlpha = 1;
      }
    };

    const mime = ["video/mp4;codecs=avc1.42E01E", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
    draw(0);
    const rec = new MediaRecorder(canvas.captureStream(30), { mimeType: mime || undefined, videoBitsPerSecond: 5_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise<void>((r) => (rec.onstop = () => r()));
    setPhase("recording"); rec.start(500);
    const t0 = performance.now();
    await new Promise<void>((resolve) => {
      const tick = () => {
        const t = (performance.now() - t0) / 1000;
        if (t >= totalSec) return resolve();
        draw(t); setProgress(t / totalSec); requestAnimationFrame(tick);
      };
      tick();
    });
    vids.forEach((v) => v.pause());
    rec.stop(); await done;
    const type = rec.mimeType || mime || "video/webm";
    const blob = new Blob(chunks, { type });
    setResult({ blob, url: URL.createObjectURL(blob), ext: type.includes("mp4") ? "mp4" : "webm" });
    setPhase("ready");
  }

  async function save() {
    if (!result || !tour) return;
    setPhase("saving");
    try {
      const path = `${orgId}/${propertyId}/${crypto.randomUUID()}-ai-prohlidka.${result.ext}`;
      const { error } = await createClient().storage.from("media").upload(path, result.blob, { contentType: result.blob.type.split(";")[0] });
      if (error) throw new Error(error.message);
      const r = await saveVideo({ propertyId, path, sources: tour.jobs.map((j) => j.photoId), hasVisualization: true });
      if (r.error) throw new Error(r.error);
      URL.revokeObjectURL(result.url); setResult(null); persist(null); setPhase("idle");
      startTransition(() => router.refresh());
    } catch (e) {
      console.error(e); setMessage("Video se nepodařilo uložit. Zkuste to znovu."); setPhase("ready");
    }
  }

  const busy = starting || phase === "loading" || phase === "recording" || phase === "saving";

  return (
    <div>
      <h2 className="flex items-center gap-2 font-medium"><Route className="size-4 text-visual" /> AI videoprohlídka z 5–10 fotek</h2>
      <p className="mb-4 mt-1 max-w-prose text-sm text-muted">
        Vyberete fotky v pořadí prohlídky, AI z každé vytvoří záběr a web je spojí do jednoho filmu (asi 30 s) s titulkem a vaším kontaktem.
        Je to <b>vizualizace</b>, proto je film viditelně označený.
      </p>

      {!configured ? (
        <div className="rounded-[var(--radius-control)] border border-dashed border-line p-4 text-sm text-muted">Služba se právě připojuje.</div>
      ) : photos.length < MIN ? (
        <p className="text-sm text-muted">Nahrajte alespoň {MIN} fotky.</p>
      ) : !tour ? (
        <>
          <p className="mb-2 text-sm font-medium">Fotky v pořadí prohlídky (zaškrtněte {MIN}–{MAX})</p>
          <ul className="mb-4 max-h-80 space-y-1 overflow-y-auto">
            {rows.map((r, i) => {
              const p = photoById.get(r.id)!;
              return (
                <li key={r.id} className="flex items-center gap-2 rounded-md border border-line p-1.5 text-sm">
                  <input type="checkbox" checked={r.on} disabled={busy} onChange={(e) => setRows((l) => l.map((x) => x.id === r.id ? { ...x, on: e.target.checked } : x))} className="size-4 accent-[var(--color-accent)]" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.url && <img src={p.url} alt="" loading="lazy" className="h-10 w-14 rounded object-cover" />}
                  <span className="min-w-0 flex-1 truncate">{p.file_name}</span>
                  <Select value={r.mode} disabled={busy || !r.on} onChange={(e) => setRows((l) => l.map((x) => x.id === r.id ? { ...x, mode: e.target.value } : x))} className="!h-8 !w-40 !text-xs">
                    {Object.entries(CLIP_MODES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </Select>
                  <button disabled={busy || i === 0} onClick={() => move(i, -1)} className="p-1 text-muted hover:text-ink disabled:opacity-30" aria-label="Nahoru"><ArrowUp className="size-4" /></button>
                  <button disabled={busy || i === rows.length - 1} onClick={() => move(i, 1)} className="p-1 text-muted hover:text-ink disabled:opacity-30" aria-label="Dolů"><ArrowDown className="size-4" /></button>
                </li>
              );
            })}
          </ul>
          {photos.length > rows.length && <p className="mb-3 text-xs text-muted">Zobrazeno prvních {rows.length} fotek z {photos.length}.</p>}
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm"><span className="mb-1 block font-medium">Titulek</span><Input value={texts.title} maxLength={60} onChange={(e) => setTexts({ ...texts, title: e.target.value })} disabled={busy} /></label>
            <label className="text-sm"><span className="mb-1 block font-medium">Podtitulek</span><Input value={texts.subtitle} maxLength={80} onChange={(e) => setTexts({ ...texts, subtitle: e.target.value })} disabled={busy} /></label>
            <label className="text-sm"><span className="mb-1 block font-medium">Jméno na závěr</span><Input value={texts.name} onChange={(e) => setTexts({ ...texts, name: e.target.value })} disabled={busy} /></label>
            <label className="text-sm"><span className="mb-1 block font-medium">Telefon na závěr</span><Input value={texts.phone} onChange={(e) => setTexts({ ...texts, phone: e.target.value })} disabled={busy} /></label>
            <label className="text-sm"><span className="mb-1 block font-medium">Formát</span>
              <Select value={vertical ? "v" : "h"} onChange={(e) => setVertical(e.target.value === "v")} disabled={busy}>
                <option value="h">Na šířku</option><option value="v">Na výšku</option>
              </Select></label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={start} disabled={busy || chosen.length < MIN || chosen.length > MAX || balance < cost}>
              {starting ? <><Loader2 className="size-4 animate-spin" /> Odesílám záběry…</> : <><Route className="size-4" /> Vytvořit prohlídku ({cost} kreditů)</>}
            </Button>
            <span className="text-sm text-muted">{chosen.length} záběrů ≈ {chosen.length * 5 + END_CARD} s · zůstatek {balance}</span>
            {balance < cost && <span className="text-sm text-danger">Nemáte dost kreditů.</span>}
          </div>
        </>
      ) : !allReady ? (
        <div className="space-y-3">
          <p className="flex items-center gap-2 text-sm"><Loader2 className="size-4 animate-spin" /> AI vytváří záběry: {tour.jobs.filter((j) => j.outputId).length} z {tour.jobs.length} hotovo. Obvykle 2–4 minuty, stránku můžete nechat otevřenou.</p>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm">Všech {tourClips.length} záběrů je hotových. Teď se spojí do jednoho filmu ({total} s).</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={build} disabled={busy}>
              {phase === "loading" ? <><Loader2 className="size-4 animate-spin" /> Načítám záběry…</>
                : phase === "recording" ? <><Loader2 className="size-4 animate-spin" /> Skládám film {Math.round(progress * 100)} %</>
                : "Sestavit film"}
            </Button>
            {phase === "recording" && <span className="text-sm text-warn">Nechte tuto kartu otevřenou a viditelnou.</span>}
            {phase === "idle" && <Button variant="ghost" onClick={() => persist(null)}>Zrušit</Button>}
          </div>
        </div>
      )}

      {message && <p className="mt-3 text-sm text-danger">{message}</p>}
      <canvas ref={canvasRef} className={phase === "recording" ? "mt-4 w-full max-w-md rounded-md" : "hidden"} />

      {result && (
        <div className="mt-4 space-y-3">
          <video src={result.url} controls className="w-full max-w-md rounded-md bg-black" />
          <div className="flex flex-wrap gap-2">
            <Button onClick={save} disabled={phase === "saving"}>{phase === "saving" ? "Ukládám…" : "Uložit k nemovitosti"}</Button>
            <a href={result.url} download={`ai-prohlidka.${result.ext}`} className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-line px-4 text-sm font-medium hover:bg-canvas"><Download className="size-4" /> Stáhnout</a>
            <Badge tone="visual">Vizualizace</Badge>
          </div>
        </div>
      )}
    </div>
  );
}
