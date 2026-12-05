"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Play, X } from "lucide-react";

export interface PublicFile {
  url: string | null;
  isVideo: boolean;
  /** Text štítku, pokud jde o vizualizaci (virtual staging apod.) */
  visualization: string | null;
}

function VisualLabel({ text }: { text: string }) {
  return <span className="absolute bottom-2 left-2 rounded bg-visual px-2 py-0.5 text-xs font-medium text-white">{text}</span>;
}

export function ShareGallery({ files }: { files: PublicFile[] }) {
  const [index, setIndex] = useState<number | null>(null);
  const close = useCallback(() => setIndex(null), []);
  const move = useCallback(
    (d: number) => setIndex((i) => (i === null ? i : (i + d + files.length) % files.length)),
    [files.length],
  );

  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") move(1);
      if (e.key === "ArrowLeft") move(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, close, move]);

  if (files.length === 0) return <p className="text-sm text-muted">Zatím zde nejsou žádné fotky.</p>;

  const [first, ...rest] = files;
  const current = index === null ? null : files[index];

  return (
    <>
      <div className="grid gap-2 sm:grid-cols-4">
        {[first, ...rest].map((f, i) => (
          <button
            key={i}
            onClick={() => setIndex(i)}
            className={
              "relative overflow-hidden rounded-[var(--radius-control)] bg-line/50 " +
              (i === 0 ? "aspect-[4/3] sm:col-span-4 sm:aspect-[16/8]" : "aspect-[4/3] sm:col-span-1")
            }
            aria-label={`Otevřít ${i + 1}. soubor`}
          >
            {f.isVideo ? (
              <div className="flex size-full items-center justify-center bg-ink text-canvas"><Play className="size-10" /></div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={f.url ?? ""} alt="" loading={i < 5 ? "eager" : "lazy"} className="size-full object-cover" />
            )}
            {f.visualization && <VisualLabel text={f.visualization} />}
          </button>
        ))}
      </div>

      {current && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90" onClick={close} role="dialog" aria-modal>
          <button onClick={close} className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20" aria-label="Zavřít">
            <X className="size-5" />
          </button>
          {files.length > 1 && (
            <>
              <button
                onClick={(e) => { e.stopPropagation(); move(-1); }}
                className="absolute left-2 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 sm:left-4"
                aria-label="Předchozí"
              >
                <ChevronLeft className="size-6" />
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); move(1); }}
                className="absolute right-2 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 sm:right-4"
                aria-label="Další"
              >
                <ChevronRight className="size-6" />
              </button>
            </>
          )}
          <div className="relative max-h-[90dvh] max-w-[92vw]" onClick={(e) => e.stopPropagation()}>
            {current.isVideo ? (
              <video src={current.url ?? ""} controls autoPlay className="max-h-[90dvh] max-w-[92vw]" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={current.url ?? ""} alt="" className="max-h-[90dvh] max-w-[92vw] object-contain" />
            )}
            {current.visualization && <VisualLabel text={current.visualization} />}
          </div>
          <div className="absolute bottom-4 text-sm text-white/70">{(index ?? 0) + 1} / {files.length}</div>
        </div>
      )}
    </>
  );
}
