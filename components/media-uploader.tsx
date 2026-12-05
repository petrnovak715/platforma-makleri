"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { CheckCircle2, UploadCloud, XCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { registerMedia } from "@/app/(app)/properties/actions";
import { formatBytes } from "@/lib/format";

const MAX_PHOTO = 50 * 1024 * 1024; // 50 MB
const MAX_VIDEO = 50 * 1024 * 1024; // 50 MB – limit bezplatného tarifu Supabase
const PARALLEL = 3;

type Item = { id: string; name: string; size: number; status: "waiting" | "uploading" | "done" | "error"; error?: string };

function safeName(name: string) {
  const dot = name.lastIndexOf(".");
  const base = (dot > 0 ? name.slice(0, dot) : name)
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9-_]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "soubor";
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "") : "";
  return ext ? `${base}.${ext}` : base;
}

function readImageSize(file: File): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { resolve({ width: img.naturalWidth, height: img.naturalHeight }); URL.revokeObjectURL(url); };
    img.onerror = () => { resolve(null); URL.revokeObjectURL(url); };
    img.src = url;
  });
}

function readVideoMeta(file: File): Promise<{ width: number; height: number; duration: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      resolve({ width: v.videoWidth, height: v.videoHeight, duration: v.duration });
      URL.revokeObjectURL(url);
    };
    v.onerror = () => { resolve(null); URL.revokeObjectURL(url); };
    v.src = url;
  });
}

export function MediaUploader({ orgId, propertyId }: { orgId: string; propertyId: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [dragging, setDragging] = useState(false);

  const update = (id: string, patch: Partial<Item>) =>
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const uploadOne = useCallback(
    async (file: File, id: string) => {
      const isPhoto = file.type.startsWith("image/");
      const isVideo = file.type.startsWith("video/");
      if (!isPhoto && !isVideo) return update(id, { status: "error", error: "Jen fotky a videa" });
      if (isPhoto && file.size > MAX_PHOTO) return update(id, { status: "error", error: "Fotka nad 50 MB" });
      if (isVideo && file.size > MAX_VIDEO) return update(id, { status: "error", error: "Video nad 50 MB" });

      update(id, { status: "uploading" });
      const supabase = createClient();
      const path = `${orgId}/${propertyId}/${crypto.randomUUID()}-${safeName(file.name)}`;

      const { error: upErr } = await supabase.storage.from("media").upload(path, file, {
        contentType: file.type,
        cacheControl: "3600",
        upsert: false,
      });
      if (upErr) return update(id, { status: "error", error: "Nahrání selhalo" });

      const photoMeta = isPhoto ? await readImageSize(file) : null;
      const videoMeta = isVideo ? await readVideoMeta(file) : null;
      const meta = photoMeta ?? videoMeta;

      const res = await registerMedia({
        propertyId,
        storagePath: path,
        fileName: file.name.slice(0, 255),
        mimeType: file.type,
        sizeBytes: file.size,
        width: meta?.width || null,
        height: meta?.height || null,
        durationS: videoMeta && Number.isFinite(videoMeta.duration) ? videoMeta.duration : null,
      });
      update(id, res.error ? { status: "error", error: res.error } : { status: "done" });
    },
    [orgId, propertyId],
  );

  const handleFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (!list.length) return;
      const queued = list.map((f) => ({ file: f, id: crypto.randomUUID() }));
      setItems((prev) => [...queued.map(({ file, id }) => ({ id, name: file.name, size: file.size, status: "waiting" as const })), ...prev]);

      // Nahrávání po několika souborech najednou
      let next = 0;
      const worker = async () => {
        while (next < queued.length) {
          const { file, id } = queued[next++];
          await uploadOne(file, id);
        }
      };
      await Promise.all(Array.from({ length: Math.min(PARALLEL, queued.length) }, worker));
      router.refresh();
    },
    [router, uploadOne],
  );

  const active = items.some((i) => i.status === "uploading" || i.status === "waiting");

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files); }}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        className={clsx(
          "flex cursor-pointer flex-col items-center justify-center rounded-[var(--radius-card)] border-2 border-dashed px-6 py-10 text-center transition-colors",
          dragging ? "border-accent bg-accent-soft" : "border-line hover:border-accent/60",
        )}
      >
        <UploadCloud className="size-8 text-accent" aria-hidden />
        <p className="mt-3 font-medium">Přetáhněte fotky a videa sem</p>
        <p className="mt-1 text-sm text-muted">nebo klikněte a vyberte soubory · fotky i videa do 50 MB</p>
        <input
          ref={inputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          hidden
          onChange={(e) => { if (e.target.files) handleFiles(e.target.files); e.target.value = ""; }}
        />
      </div>

      {items.length > 0 && (
        <ul className="mt-4 divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface text-sm">
          {items.slice(0, 20).map((i) => (
            <li key={i.id} className="flex items-center gap-3 px-4 py-2.5">
              {i.status === "done" && <CheckCircle2 className="size-4 shrink-0 text-ok" />}
              {i.status === "error" && <XCircle className="size-4 shrink-0 text-danger" />}
              {(i.status === "uploading" || i.status === "waiting") && (
                <span className={clsx("size-4 shrink-0 rounded-full border-2 border-line", i.status === "uploading" && "animate-spin border-t-accent")} />
              )}
              <span className="min-w-0 flex-1 truncate">{i.name}</span>
              <span className="shrink-0 text-muted">
                {i.status === "error" ? i.error : i.status === "waiting" ? "Ve frontě" : i.status === "uploading" ? "Nahrávám…" : formatBytes(i.size)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {active && <p className="mt-2 text-xs text-muted">Nezavírejte prosím stránku, dokud nahrávání neskončí.</p>}
    </div>
  );
}
