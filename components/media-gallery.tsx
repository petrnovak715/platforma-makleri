"use client";

import { useState, useTransition } from "react";
import { Download, Play, Star, Trash2, X } from "lucide-react";
import { Badge } from "@/components/ui";
import { deleteMedia, setCover } from "@/app/(app)/properties/actions";
import { formatBytes } from "@/lib/format";

export interface GalleryItem {
  id: string;
  kind: "photo" | "video" | "scan" | "document";
  file_name: string;
  size_bytes: number;
  url: string | null;
}

export function MediaGallery({ items, propertyId, coverId }: { items: GalleryItem[]; propertyId: string; coverId: string | null }) {
  const [open, setOpen] = useState<GalleryItem | null>(null);
  const [pending, startTransition] = useTransition();

  if (items.length === 0) return null;

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((m) => (
          <div key={m.id} className="group relative aspect-[4/3] overflow-hidden rounded-[var(--radius-control)] bg-line/50">
            <button className="size-full" onClick={() => setOpen(m)} aria-label={`Otevřít ${m.file_name}`}>
              {m.kind === "photo" && m.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={m.url} alt={m.file_name} loading="lazy" className="size-full object-cover" />
              ) : (
                <div className="flex size-full flex-col items-center justify-center gap-2 bg-ink/90 text-canvas">
                  <Play className="size-8" />
                  <span className="max-w-[90%] truncate text-xs">{m.file_name}</span>
                </div>
              )}
            </button>
            {coverId === m.id && (
              <div className="absolute left-2 top-2"><Badge tone="accent">Titulní</Badge></div>
            )}
            <div className="absolute right-2 top-2 flex gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
              {m.kind === "photo" && coverId !== m.id && (
                <button
                  disabled={pending}
                  onClick={() => startTransition(() => setCover(m.id, propertyId))}
                  className="rounded-md bg-surface/90 p-1.5 shadow-sm hover:bg-surface"
                  title="Nastavit jako titulní"
                >
                  <Star className="size-4" />
                </button>
              )}
              <button
                disabled={pending}
                onClick={() => {
                  if (confirm(`Smazat soubor ${m.file_name}?`)) startTransition(() => deleteMedia(m.id, propertyId));
                }}
                className="rounded-md bg-surface/90 p-1.5 text-danger shadow-sm hover:bg-surface"
                title="Smazat"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/90 p-4" role="dialog" aria-modal="true" onClick={() => setOpen(null)}>
          <div className="flex items-center justify-between text-sm text-white" onClick={(e) => e.stopPropagation()}>
            <span className="truncate">{open.file_name} · {formatBytes(open.size_bytes)}</span>
            <div className="flex gap-2">
              {open.url && (
                <a href={open.url} download={open.file_name} className="rounded-md p-2 hover:bg-white/10" title="Stáhnout">
                  <Download className="size-5" />
                </a>
              )}
              <button onClick={() => setOpen(null)} className="rounded-md p-2 hover:bg-white/10" aria-label="Zavřít">
                <X className="size-5" />
              </button>
            </div>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center" onClick={(e) => e.stopPropagation()}>
            {open.url && open.kind === "photo" && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={open.url} alt={open.file_name} className="max-h-full max-w-full object-contain" />
            )}
            {open.url && open.kind === "video" && (
              <video src={open.url} controls autoPlay className="max-h-full max-w-full" />
            )}
          </div>
        </div>
      )}
    </>
  );
}
