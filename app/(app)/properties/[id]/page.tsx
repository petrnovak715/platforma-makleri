import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Archive, Pencil, Trash2 } from "lucide-react";
import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { Badge, Button, ButtonLink, Card, ComingSoon } from "@/components/ui";
import { MediaUploader } from "@/components/media-uploader";
import { MediaGallery, type GalleryItem } from "@/components/media-gallery";
import { ConfirmForm } from "@/components/confirm-form";
import {
  PROPERTY_STATUSES, PROPERTY_TYPES, addressLine, formatBytes, formatDate, formatPrice,
  type PropertyStatus, type PropertyType,
} from "@/lib/format";
import { archiveProperty, deleteProperty } from "../actions";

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

  const paths = (media ?? []).map((m) => m.storage_path);
  const signed = paths.length ? (await supabase.storage.from("media").createSignedUrls(paths, 3600)).data ?? [] : [];
  const urlByPath = new Map(signed.map((s) => [s.path, s.signedUrl]));

  const items: GalleryItem[] = (media ?? []).map((m) => ({
    id: m.id,
    kind: m.kind,
    file_name: m.file_name,
    size_bytes: m.size_bytes,
    url: urlByPath.get(m.storage_path) ?? null,
  }));
  const photos = items.filter((i) => i.kind === "photo").length;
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

          <div className="grid gap-4 sm:grid-cols-2">
            <ComingSoon title="Půdorys" stage={2} description="2D a 3D půdorys ze skenu LiDAR nebo z videa, s editorem a exportem do PDF." />
            <ComingSoon title="AI úprava fotek" stage={3} description="Světlo, barvy a perspektiva připravené pro inzerci, s porovnáním před a po." />
            <ComingSoon title="Virtual staging" stage={3} description="Vybavení prázdných místností, vždy viditelně označené jako vizualizace." />
            <ComingSoon title="Video z fotografií" stage={4} description="Reklamní video s logem kanceláře a vašimi kontakty." />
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
          <ComingSoon title="Sdílení s klientem" stage={1} description="Odkaz s omezenou platností, přes který klient uvidí vybrané fotky a výstupy." />
        </div>
      </div>
    </>
  );
}
