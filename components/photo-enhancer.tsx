"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Download, Loader2, RotateCcw, SlidersHorizontal, Sparkles, Trash2, Wand2 } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import {
  checkEnhance, deleteOutput, resetAdjustment, startEnhance, type Adjustments,
} from "@/app/(app)/properties/enhance-actions";
import { PhotoTuner } from "@/components/photo-tuner";

export interface EnhancePhoto {
  id: string;
  file_name: string;
  url: string | null;
}

export interface EnhancedOutput {
  id: string;
  sourceId: string | null;
  url: string | null;
  beforeUrl: string | null;
  /** Čistý výsledek AI (podklad pro doladění) */
  baseUrl: string | null;
  adjustments: Adjustments | null;
  fileName: string;
}

export function PhotoEnhancer({
  propertyId,
  orgId,
  photos,
  outputs,
  runningJobs,
  balance,
  price,
  configured,
  devMode,
}: {
  propertyId: string;
  orgId: string;
  photos: EnhancePhoto[];
  outputs: EnhancedOutput[];
  runningJobs: { id: string; mediaId: string }[];
  balance: number;
  price: number;
  configured: boolean;
  devMode: boolean;
}) {
  const router = useRouter();
  const [running, setRunning] = useState(runningJobs);
  const [starting, setStarting] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [tuning, setTuning] = useState<EnhancedOutput | null>(null);

  useEffect(() => setRunning(runningJobs), [runningJobs]);

  // Pravidelná kontrola běžících úloh
  const runningRef = useRef(running);
  runningRef.current = running;
  useEffect(() => {
    if (running.length === 0) return;
    const t = setInterval(async () => {
      for (const job of runningRef.current) {
        const r = await checkEnhance(job.id);
        if (r.status !== "running") {
          setRunning((cur) => cur.filter((j) => j.id !== job.id));
          if (r.status === "failed") setMessage(r.error ?? "Úprava se nepovedla, kredit jsme vrátili.");
          startTransition(() => router.refresh());
        }
      }
    }, 5000);
    return () => clearInterval(t);
  }, [running.length, router]);

  const enhancedSources = new Set(outputs.map((o) => o.sourceId));
  const busy = new Set([...running.map((j) => j.mediaId), ...starting]);
  const todo = photos.filter((p) => !enhancedSources.has(p.id) && !busy.has(p.id));

  async function start(ids: string[]) {
    setMessage(null);
    let left = balance;
    for (const id of ids) {
      if (left < price) {
        setMessage("Došly kredity – zbylé fotky se neupravily.");
        break;
      }
      setStarting((s) => [...s, id]);
      const r = await startEnhance(id);
      setStarting((s) => s.filter((x) => x !== id));
      if ("error" in r) {
        setMessage(r.error);
        break;
      }
      left -= price;
      setRunning((cur) => [...cur, { id: r.jobId, mediaId: id }]);
    }
    startTransition(() => router.refresh());
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-medium">
            <Wand2 className="size-4 text-accent" /> AI úprava fotek
          </h2>
          <p className="mt-1 max-w-prose text-sm text-muted">
            Srovná světlo, barvy, vyvážení bílé, svislé linie a zkreslení objektivu. Nic nepřidává ani neodstraňuje –
            nemovitost zůstane taková, jaká je.
          </p>
        </div>
        <div className="text-right text-sm">
          <div className="font-medium">{balance} kreditů</div>
          <div className="text-muted">{price} kredit za fotku</div>
        </div>
      </div>

      {!configured ? (
        <div className="rounded-[var(--radius-control)] border border-dashed border-line p-4 text-sm text-muted">
          Služba pro úpravu fotek se právě připojuje. Tlačítka se zde objeví, jakmile bude spuštěná.
        </div>
      ) : photos.length === 0 ? (
        <p className="text-sm text-muted">Nejdřív nahrajte fotky nahoře.</p>
      ) : (
        <>
          {devMode && (
            <p className="mb-3 text-xs text-warn">Testovací režim: upravené fotky mají vodoznak poskytovatele.</p>
          )}
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Button onClick={() => start(todo.map((p) => p.id))} disabled={todo.length === 0 || starting.length > 0}>
              <Sparkles className="size-4" />
              {todo.length === 0 ? "Vše upraveno" : `Upravit neupravené (${todo.length})`}
            </Button>
            {busy.size > 0 && (
              <span className="flex items-center gap-2 text-sm text-muted">
                <Loader2 className="size-4 animate-spin" /> Zpracovává se {busy.size}… obvykle do minuty
              </span>
            )}
          </div>
          {message && <p className="mb-4 text-sm text-danger">{message}</p>}

          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {photos.map((p) => {
              const done = enhancedSources.has(p.id);
              const isBusy = busy.has(p.id);
              return (
                <button
                  key={p.id}
                  disabled={done || isBusy || starting.length > 0}
                  onClick={() => start([p.id])}
                  title={done ? "Upraveno" : isBusy ? "Zpracovává se" : `Upravit ${p.file_name}`}
                  className="group relative aspect-[4/3] overflow-hidden rounded-[var(--radius-control)] bg-line/50 disabled:cursor-default"
                >
                  {p.url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.url} alt={p.file_name} loading="lazy" className="size-full object-cover" />
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-ink/0 transition-colors group-enabled:group-hover:bg-ink/40">
                    {done ? (
                      <span className="absolute right-1 top-1 rounded-full bg-ok p-0.5 text-white"><Check className="size-3" /></span>
                    ) : isBusy ? (
                      <Loader2 className="size-5 animate-spin text-white drop-shadow" />
                    ) : (
                      <Wand2 className="size-5 text-white opacity-0 drop-shadow group-hover:opacity-100" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {outputs.length > 0 && (
        <div className="mt-6 space-y-6">
          <h3 className="text-sm font-medium">Upravené fotky · {outputs.length}</h3>
          <div className="grid gap-6 sm:grid-cols-2">
            {outputs.map((o) => (
              <div key={o.id}>
                <BeforeAfter before={o.beforeUrl} after={o.url} />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <Badge tone="accent">{o.adjustments ? "Upraveno AI · doladěno" : "Upraveno AI"}</Badge>
                  <div className="flex gap-1">
                    {o.baseUrl && (
                      <button
                        onClick={() => setTuning(o)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-sm text-ink hover:bg-line/60"
                        title="Doladit jas, barvy a narovnání"
                      >
                        <SlidersHorizontal className="size-4" /> Doladit
                      </button>
                    )}
                    {o.adjustments && (
                      <button
                        onClick={() => {
                          if (confirm("Vrátit fotku na verzi z AI úpravy bez doladění?")) {
                            startTransition(() => resetAdjustment(o.id, propertyId));
                          }
                        }}
                        className="rounded-md p-1.5 text-muted hover:bg-line/60 hover:text-ink"
                        title="Zpět na verzi z AI"
                      >
                        <RotateCcw className="size-4" />
                      </button>
                    )}
                    {o.url && (
                      <a
                        href={`${o.url}&download=${encodeURIComponent(o.fileName)}`}
                        className="rounded-md p-1.5 text-muted hover:bg-line/60 hover:text-ink"
                        title="Stáhnout"
                      >
                        <Download className="size-4" />
                      </a>
                    )}
                    <button
                      onClick={() => {
                        if (confirm("Smazat upravenou fotku? Originál zůstane.")) {
                          startTransition(() => deleteOutput(o.id, propertyId));
                        }
                      }}
                      className="rounded-md p-1.5 text-danger hover:bg-line/60"
                      title="Smazat upravenou verzi"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {tuning?.baseUrl && (
        <PhotoTuner
          key={tuning.id}
          outputId={tuning.id}
          propertyId={propertyId}
          orgId={orgId}
          baseUrl={tuning.baseUrl}
          initial={tuning.adjustments}
          fileName={tuning.fileName}
          onClose={() => setTuning(null)}
          onSaved={() => {
            setTuning(null);
            startTransition(() => router.refresh());
          }}
        />
      )}
    </div>
  );
}

/** Porovnání před/po – posuvník odkrývá originál zleva. */
export function BeforeAfter({ before, after }: { before: string | null; after: string | null }) {
  const [pos, setPos] = useState(50);
  if (!after) return <div className="aspect-[4/3] rounded-[var(--radius-control)] bg-line/50" />;
  return (
    <div className="relative select-none overflow-hidden rounded-[var(--radius-control)] bg-line/50">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={after} alt="Po úpravě" className="block w-full" draggable={false} />
      {before && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={before}
          alt="Před úpravou"
          draggable={false}
          className="absolute inset-0 size-full object-cover"
          style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
        />
      )}
      {before && (
        <>
          <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow" style={{ left: `${pos}%` }} />
          <span className="pointer-events-none absolute left-2 top-2 rounded bg-ink/70 px-1.5 py-0.5 text-xs text-white">Před</span>
          <span className="pointer-events-none absolute right-2 top-2 rounded bg-ink/70 px-1.5 py-0.5 text-xs text-white">Po</span>
          <input
            type="range"
            min={0}
            max={100}
            value={pos}
            onChange={(e) => setPos(Number(e.target.value))}
            aria-label="Porovnat před a po"
            className="absolute inset-0 size-full cursor-ew-resize opacity-0"
          />
        </>
      )}
    </div>
  );
}
