import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Archive, Pencil, Trash2 } from "lucide-react";
import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { Badge, Button, ButtonLink, Card, ComingSoon } from "@/components/ui";
import { MediaUploader } from "@/components/media-uploader";
import { MediaGallery, type GalleryItem } from "@/components/media-gallery";
import { PhotoEnhancer, type EnhancedOutput } from "@/components/photo-enhancer";
import { StagingPanel, type StagedOutput } from "@/components/staging-panel";
import { decor8Configured } from "@/lib/decor8";
import { VideoMaker, type SavedVideo, type VideoSource } from "@/components/video-maker";
import { AiClips, type ClipOutput } from "@/components/ai-clips";
import { AiTour } from "@/components/ai-tour";
import { runwayConfigured } from "@/lib/runway";
import { ShareManager, type ShareItem, type ShareRow } from "@/components/share-manager";
import { autoenhanceConfigured, autoenhanceDevMode } from "@/lib/autoenhance";
import { ConfirmForm } from "@/components/confirm-form";
import {
  PROPERTY_STATUSES, PROPERTY_TYPES, addressLine, formatBytes, formatDate, formatPrice,
  type PropertyStatus, type PropertyType,
} from "@/lib/format";
import { archiveProperty, deleteProperty } from "../actions";

export const maxDuration = 60;

export default async function PropertyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireSession();
  const supabase = await createClient();

  const { data: p } = await supabase
    .from("properties")
    .select("*, owner:profiles!properties_owner_id_fkey(full_name)")
    .eq("id", id)
    .maybeSingle();
  if (!p) notFound();

  const { data: media } = await supabase
    .from("media_assets")
    .select("id, kind, file_name, size_bytes, storage_path, created_at")
    .eq("property_id", id)
    .order("created_at", { ascending: false });

  const [{ data: outs }, { data: jobs }, { data: bal }, { data: rule }, { data: shareRows }, { data: myProfile }, { data: clipJobs }] = await Promise.all([
    supabase
      .from("outputs")
      .select("id, kind, label_text, storage_path, base_storage_path, adjustments, source_asset_ids, created_at")
      .eq("property_id", id)
      .in("kind", ["edited_photo", "staged_photo", "promo_video", "ai_clip"])
      .order("created_at", { ascending: false }),
    supabase.from("jobs").select("id, input").eq("property_id", id).eq("type", "photo_enhance").eq("status", "running"),
    supabase.from("org_credit_balance").select("balance").eq("org_id", p.org_id).maybeSingle(),
    supabase.from("pricing_rules").select("credits").eq("action", "photo_enhance").maybeSingle(),
    supabase
      .from("shares")
      .select("id, token, expires_at, revoked_at, view_count, media_ids, output_ids, created_at")
      .eq("property_id", id)
      .order("created_at", { ascending: false }),
    supabase.from("profiles").select("full_name, phone").eq("id", session.userId).maybeSingle(),
    supabase.from("jobs").select("id").eq("property_id", id).eq("type", "ai_clip").eq("status", "running"),
  ]);

  const paths = [
    ...(media ?? []).map((m) => m.storage_path as string),
    ...(outs ?? []).flatMap((o) => [o.storage_path as string, o.base_storage_path as string | null]).filter((x): x is string => Boolean(x)),
  ];
  const signed = paths.length ? (await supabase.storage.from("media").createSignedUrls(paths, 3600)).data ?? [] : [];
  const urlByPath = new Map(signed.map((s) => [s.path, s.signedUrl]));

  const items: GalleryItem[] = (media ?? []).map((m) => ({
    id: m.id,
    kind: m.kind,
    file_name: m.file_name,
    size_bytes: m.size_bytes,
    url: urlByPath.get(m.storage_path) ?? null,
  }));
  const photoItems = items.filter((i) => i.kind === "photo");
  const photos = photoItems.length;
  const urlById = new Map(photoItems.map((i) => [i.id, i.url]));
  const nameById = new Map(photoItems.map((i) => [i.id, i.file_name]));
  const enhanced: EnhancedOutput[] = (outs ?? []).filter((o) => o.kind === "edited_photo").map((o) => {
    const sourceId = ((o.source_asset_ids as string[] | null) ?? [])[0] ?? null;
    const base = (sourceId && nameById.get(sourceId)) || "foto";
    return {
      id: o.id,
      sourceId,
      url: urlByPath.get(o.storage_path) ?? null,
      beforeUrl: sourceId ? urlById.get(sourceId) ?? null : null,
      baseUrl: urlByPath.get(o.base_storage_path ?? o.storage_path) ?? null,
      adjustments: o.adjustments ?? null,
      fileName: base.replace(/\.[^.]+$/, "") + "-upraveno.jpg",
    };
  });
  const staged: StagedOutput[] = (outs ?? []).filter((o) => o.kind === "staged_photo").map((o) => {
    const sourceId = ((o.source_asset_ids as string[] | null) ?? [])[0] ?? null;
    const base = (sourceId && nameById.get(sourceId)) || "foto";
    return {
      id: o.id,
      url: urlByPath.get(o.storage_path) ?? null,
      beforeUrl: sourceId ? urlById.get(sourceId) ?? null : null,
      label: o.label_text ?? "Vizualizace",
      fileName: base.replace(/\.[^.]+$/, "") + "-vizualizace.jpg",
    };
  });
  const stagingPrice = 2;
  const clips: ClipOutput[] = (outs ?? []).filter((o) => o.kind === "ai_clip").map((o) => ({
    id: o.id, url: urlByPath.get(o.storage_path) ?? null, label: o.label_text ?? "Vizualizace",
  }));
  const enhancedBySource = new Map(enhanced.map((e) => [e.sourceId, e]));
  const videoSources: VideoSource[] = [
    ...[...photoItems].reverse().flatMap((i) => {
      const e = enhancedBySource.get(i.id);
      const url = e?.url ?? i.url;
      return url ? [{ key: `m-${i.id}`, url, label: e ? `${i.file_name} (upraveno)` : i.file_name, mediaId: i.id, visualization: null, defaultOn: true }] : [];
    }),
    ...staged.flatMap((o) => (o.url ? [{ key: `s-${o.id}`, url: o.url, label: o.fileName, mediaId: null, visualization: o.label, defaultOn: false }] : [])),
  ];
  const savedVideos: SavedVideo[] = (outs ?? []).filter((o) => o.kind === "promo_video").map((o) => ({
    id: o.id, url: urlByPath.get(o.storage_path) ?? null, visualization: Boolean(o.label_text), fileName: "prohlidka" + (o.storage_path.endsWith(".mp4") ? ".mp4" : ".webm"),
  }));
  const shareItems: ShareItem[] = [
    ...clips.filter((c) => c.url).map((c) => ({ id: c.id, kind: "output" as const, url: null, label: c.label, isVideo: true, enhanced: false })),
    ...savedVideos.filter((v) => v.url).map((v) => ({ id: v.id, kind: "output" as const, url: null, label: "Video prohlídka", isVideo: true, enhanced: false })),
    ...staged.map((o) => ({ id: o.id, kind: "output" as const, url: o.url, label: o.label, isVideo: false, enhanced: false })),
    ...enhanced.map((o) => ({ id: o.id, kind: "output" as const, url: o.url, label: o.fileName, isVideo: false, enhanced: true })),
    ...items
      .filter((i) => i.kind === "photo" || i.kind === "video")
      .map((i) => ({ id: i.id, kind: "media" as const, url: i.url, label: i.file_name, isVideo: i.kind === "video", enhanced: false })),
  ];
  const shares: ShareRow[] = (shareRows ?? []).map((r) => ({
    id: r.id,
    token: r.token,
    expiresAt: r.expires_at,
    revoked: Boolean(r.revoked_at),
    views: r.view_count,
    count: (r.media_ids?.length ?? 0) + (r.output_ids?.length ?? 0),
    createdAt: r.created_at,
  }));
  const runningJobs = (jobs ?? []).map((j) => ({ id: j.id as string, mediaId: (j.input as { media_id: string }).media_id }));
  const videos = items.filter((i) => i.kind === "video").length;
  const totalSize = items.reduce((s, i) => s + Number(i.size_bytes), 0);

  const canDelete = p.owner_id === session.userId || session.role === "owner";
  const status = p.status as PropertyStatus;

  const facts: [string, string][] = [
    ["Typ", PROPERTY_TYPES[p.type as PropertyType]],
    ["Dispozice", p.disposition ?? "—"],
    ["Plocha", p.area_m2 ? `${Number(p.area_m2).toLocaleString("cs-CZ")} m²` : "—"],
    ["Cena", formatPrice(p.price, p.currency)],
    ["Založil", (p.owner as { full_name: string | null } | null)?.full_name ?? "—"],
    ["Upraveno", formatDate(p.updated_at)],
  ];

  return (
    <>
      <Link href="/properties" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Moje nemovitosti
      </Link>

      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{p.title}</h1>
            <Badge tone={status === "active" ? "accent" : status === "sold" ? "ok" : "neutral"}>{PROPERTY_STATUSES[status]}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted">
            {addressLine(p)}{p.postal_code ? `, ${p.postal_code}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`/properties/${id}/edit`} variant="secondary"><Pencil className="size-4" /> Upravit</ButtonLink>
          {status !== "archived" && (
            <form action={archiveProperty.bind(null, id)}>
              <Button variant="secondary"><Archive className="size-4" /> Archivovat</Button>
            </form>
          )}
          {canDelete && (
            <ConfirmForm
              action={deleteProperty.bind(null, id)}
              message="Opravdu smazat nemovitost včetně všech fotek a videí? Tuto akci nelze vrátit."
            >
              <Button variant="danger"><Trash2 className="size-4" /> Smazat</Button>
            </ConfirmForm>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-medium">Fotky a videa</h2>
              <span className="text-sm text-muted">
                {photos} fotek · {videos} videí · {formatBytes(totalSize)}
              </span>
            </div>
            <MediaUploader orgId={p.org_id} propertyId={id} />
            {items.length > 0 && <div className="mt-6"><MediaGallery items={items} propertyId={id} coverId={p.cover_media_id} /></div>}
          </Card>

          <Card>
            <PhotoEnhancer
              propertyId={id}
              orgId={p.org_id}
              photos={photoItems.map((i) => ({ id: i.id, file_name: i.file_name, url: i.url }))}
              outputs={enhanced}
              runningJobs={runningJobs}
              balance={bal?.balance ?? 0}
              price={rule?.credits ?? 1}
              configured={autoenhanceConfigured()}
              devMode={autoenhanceDevMode()}
            />
          </Card>

          <Card>
            <StagingPanel
              propertyId={id}
              photos={photoItems.map((i) => ({ id: i.id, file_name: i.file_name, url: i.url }))}
              outputs={staged}
              balance={bal?.balance ?? 0}
              price={stagingPrice}
              configured={decor8Configured()}
            />
          </Card>

          <Card>
            <AiTour
              propertyId={id}
              orgId={p.org_id}
              photos={[...photoItems].reverse().map((i) => ({ id: i.id, file_name: i.file_name, url: i.url }))}
              clips={clips}
              balance={bal?.balance ?? 0}
              price={5}
              configured={runwayConfigured()}
              defaults={{
                title: p.title.slice(0, 60),
                subtitle: [addressLine(p).replace("Adresa neuvedena", ""), p.price ? formatPrice(p.price, p.currency) : ""].filter(Boolean).join(" · ").slice(0, 80),
                name: myProfile?.full_name ?? session.fullName ?? "",
                phone: myProfile?.phone ?? "",
                org: session.orgName,
              }}
            />
          </Card>

          <Card>
            <AiClips
              propertyId={id}
              photos={photoItems.map((i) => ({ id: i.id, file_name: i.file_name, url: i.url }))}
              outputs={clips}
              runningJobs={clipJobs ?? []}
              balance={bal?.balance ?? 0}
              price={5}
              configured={runwayConfigured()}
            />
          </Card>

          <Card>
            <VideoMaker
              propertyId={id}
              orgId={p.org_id}
              sources={videoSources}
              saved={savedVideos}
              defaults={{
                title: p.title.slice(0, 60),
                subtitle: [addressLine(p).replace("Adresa neuvedena", ""), p.price ? formatPrice(p.price, p.currency) : ""].filter(Boolean).join(" · ").slice(0, 60),
                price: "",
                name: myProfile?.full_name ?? session.fullName ?? "",
                phone: myProfile?.phone ?? "",
                org: session.orgName,
              }}
            />
          </Card>

          <div className="grid gap-4 sm:grid-cols-2">
            <ComingSoon title="Půdorys" stage={2} description="2D a 3D půdorys ze skenu LiDAR nebo z videa, s editorem a exportem do PDF." />
          </div>
        </div>

        <div className="space-y-6">
          <Card>
            <h2 className="mb-4 font-medium">Parametry</h2>
            <dl className="space-y-3 text-sm">
              {facts.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="text-muted">{k}</dt>
                  <dd className="text-right font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>
          {p.description && (
            <Card>
              <h2 className="mb-2 font-medium">Popis</h2>
              <p className="whitespace-pre-line text-sm text-muted">{p.description}</p>
            </Card>
          )}
          <Card>
            <ShareManager propertyId={id} items={shareItems} shares={shares} />
          </Card>
        </div>
      </div>
    </>
  );
}
