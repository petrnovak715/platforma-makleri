import Link from "next/link";
import { Building2, Image as ImageIcon, Plus, Video } from "lucide-react";
import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { ButtonLink, Card, ComingSoon, EmptyState, PageHeader } from "@/components/ui";
import { PropertyCard, type PropertyRow } from "@/components/property-card";

export const metadata = { title: "Přehled" };

export default async function DashboardPage() {
  const session = await requireSession();
  const supabase = await createClient();

  const [recent, propertyCount, photoCount, videoCount, credits] = await Promise.all([
    supabase
      .from("properties")
      .select("id, title, street, city, type, disposition, area_m2, price, currency, status, updated_at, cover:media_assets!properties_cover_fk(storage_path)")
      .neq("status", "archived")
      .order("updated_at", { ascending: false })
      .limit(6),
    supabase.from("properties").select("id", { count: "exact", head: true }).neq("status", "archived"),
    supabase.from("media_assets").select("id", { count: "exact", head: true }).eq("kind", "photo"),
    supabase.from("media_assets").select("id", { count: "exact", head: true }).eq("kind", "video"),
    supabase.from("org_credit_balance").select("balance").eq("org_id", session.orgId).maybeSingle(),
  ]);

  const properties = (recent.data ?? []) as unknown as PropertyRow[];

  // Náhledy titulních fotek přes dočasné podepsané odkazy (bucket je soukromý)
  const paths = properties.map((p) => p.cover?.storage_path).filter((x): x is string => !!x);
  const signed = paths.length
    ? (await supabase.storage.from("media").createSignedUrls(paths, 3600)).data ?? []
    : [];
  const urlByPath = new Map(signed.map((s) => [s.path, s.signedUrl]));

  const firstName = session.fullName?.split(" ")[0];
  const stats = [
    { label: "Aktivní nemovitosti", value: propertyCount.count ?? 0, icon: Building2 },
    { label: "Fotografie", value: photoCount.count ?? 0, icon: ImageIcon },
    { label: "Videa", value: videoCount.count ?? 0, icon: Video },
  ];

  return (
    <>
      <PageHeader
        title={firstName ? `Dobrý den, ${firstName}` : "Přehled"}
        description={session.orgName}
        actions={<ButtonLink href="/properties/new"><Plus className="size-4" /> Nová nemovitost</ButtonLink>}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon }) => (
          <Card key={label} className="p-5">
            <div className="flex items-center justify-between text-sm text-muted">
              {label} <Icon className="size-4" aria-hidden />
            </div>
            <p className="mt-2 text-3xl font-semibold">{value.toLocaleString("cs-CZ")}</p>
          </Card>
        ))}
        <Card className="p-5">
          <div className="text-sm text-muted">Kredity</div>
          <p className="mt-2 text-3xl font-semibold">{(credits.data?.balance ?? 0).toLocaleString("cs-CZ")}</p>
          <p className="mt-1 text-xs text-muted">Využijete je u AI funkcí od etapy 2.</p>
        </Card>
      </div>

      <section className="mt-10">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Naposledy upravené</h2>
          {properties.length > 0 && (
            <Link href="/properties" className="text-sm font-medium text-accent">Všechny nemovitosti</Link>
          )}
        </div>
        {properties.length === 0 ? (
          <EmptyState
            icon={<Building2 className="size-6" />}
            title="Zatím tu nic není"
            description="Založte první nemovitost a nahrajte k ní fotky a videa. Z nich později vzniknou půdorysy a prezentace."
            action={<ButtonLink href="/properties/new"><Plus className="size-4" /> Založit nemovitost</ButtonLink>}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {properties.map((p) => (
              <PropertyCard key={p.id} property={p} coverUrl={p.cover ? urlByPath.get(p.cover.storage_path) : undefined} />
            ))}
          </div>
        )}
      </section>

      <section className="mt-10">
        <h2 className="mb-4 text-lg font-semibold">Zpracování</h2>
        <ComingSoon
          title="Běžící úlohy"
          stage={2}
          description="Tady uvidíte stav zpracování půdorysů, AI úprav a videí. Dlouhé úlohy poběží na serveru a stránku můžete mezitím zavřít."
        />
      </section>
    </>
  );
}
