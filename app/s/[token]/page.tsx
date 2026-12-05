import type { Metadata } from "next";
import { Clock, Phone } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PROPERTY_TYPES, formatPrice, type PropertyType } from "@/lib/format";
import { ShareGallery, type PublicFile } from "@/components/share-gallery";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Nemovitost", robots: { index: false, follow: false } };

interface ShareData {
  expired: boolean;
  expires_at?: string;
  message?: string | null;
  property?: {
    title: string;
    street: string | null;
    city: string | null;
    type: string;
    disposition: string | null;
    area_m2: number | null;
    price: number | null;
    currency: string | null;
    description: string | null;
  };
  agent?: { name: string | null; phone: string | null; org: string | null } | null;
  files?: { path: string; kind: string; is_visualization: boolean; label_text: string | null }[];
}

function Unavailable({ title, text }: { title: string; text: string }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas p-6">
      <div className="max-w-sm text-center">
        <Clock className="mx-auto mb-4 size-10 text-muted" />
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-muted">{text}</p>
      </div>
    </main>
  );
}

export default async function SharedPropertyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[\w-]{10,64}$/.test(token)) {
    return <Unavailable title="Odkaz nenalezen" text="Zkontrolujte, že jste odkaz zkopírovali celý." />;
  }

  const supabase = await createClient();
  const { data } = await supabase.rpc("get_share", { p_token: token });
  const share = data as ShareData | null;

  if (!share) return <Unavailable title="Odkaz nenalezen" text="Zkontrolujte, že jste odkaz zkopírovali celý." />;
  if (share.expired || !share.property) {
    return <Unavailable title="Platnost odkazu skončila" text="Požádejte prosím o nový odkaz toho, kdo vám ho poslal." />;
  }

  const p = share.property;
  const files = share.files ?? [];
  const signed = files.length
    ? (await supabase.storage.from("media").createSignedUrls(files.map((f) => f.path), 3600)).data ?? []
    : [];
  const urlByPath = new Map(signed.map((s) => [s.path, s.signedUrl]));
  const gallery: PublicFile[] = files
    .map((f) => ({
      url: urlByPath.get(f.path) ?? null,
      isVideo: f.kind === "video",
      visualization: f.is_visualization ? f.label_text ?? "Vizualizace" : null,
    }))
    .filter((f): f is PublicFile & { url: string } => Boolean(f.url));

  const facts = [
    PROPERTY_TYPES[p.type as PropertyType],
    p.disposition,
    p.area_m2 ? `${Number(p.area_m2).toLocaleString("cs-CZ")} m²` : null,
  ].filter(Boolean);
  const address = [p.street, p.city].filter(Boolean).join(", ");
  const agent = share.agent;

  return (
    <main className="min-h-dvh bg-canvas">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
        <header className="mb-6">
          {agent?.org && <p className="mb-2 text-sm font-medium text-accent">{agent.org}</p>}
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{p.title}</h1>
          {address && <p className="mt-1 text-muted">{address}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            {facts.length > 0 && <span>{facts.join(" · ")}</span>}
            {p.price != null && <span className="font-semibold">{formatPrice(p.price, p.currency ?? "CZK")}</span>}
          </div>
        </header>

        {share.message && (
          <div className="mb-6 whitespace-pre-line rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
            {share.message}
          </div>
        )}

        <ShareGallery files={gallery} />

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {p.description && (
            <section className="md:col-span-2">
              <h2 className="mb-2 font-medium">Popis</h2>
              <p className="whitespace-pre-line text-sm leading-relaxed text-muted">{p.description}</p>
            </section>
          )}
          {(agent?.name || agent?.phone) && (
            <aside className="rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
              <h2 className="mb-2 font-medium">Kontakt</h2>
              {agent?.name && <p>{agent.name}</p>}
              {agent?.phone && (
                <a href={`tel:${agent.phone.replace(/\s/g, "")}`} className="mt-1 inline-flex items-center gap-2 text-accent hover:underline">
                  <Phone className="size-4" /> {agent.phone}
                </a>
              )}
            </aside>
          )}
        </div>

        <footer className="mt-10 border-t border-line pt-4 text-xs text-muted">
          {share.expires_at && <>Odkaz platí do {new Date(share.expires_at).toLocaleDateString("cs-CZ")}. </>}
          Fotografie slouží jen pro vaši potřebu.
        </footer>
      </div>
    </main>
  );
}
