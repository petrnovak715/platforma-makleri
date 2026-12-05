import Link from "next/link";
import clsx from "clsx";
import { Building2, Plus, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { ButtonLink, EmptyState, Input, PageHeader } from "@/components/ui";
import { PropertyCard, type PropertyRow } from "@/components/property-card";
import { PROPERTY_STATUSES } from "@/lib/format";

export const metadata = { title: "Moje nemovitosti" };

const filters = [
  { key: "", label: "Vše aktivní" },
  { key: "draft", label: PROPERTY_STATUSES.draft },
  { key: "active", label: PROPERTY_STATUSES.active },
  { key: "sold", label: PROPERTY_STATUSES.sold },
  { key: "archived", label: PROPERTY_STATUSES.archived },
];

export default async function PropertiesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const { status = "", q = "" } = await searchParams;
  const supabase = await createClient();

  let query = supabase
    .from("properties")
    .select("id, title, street, city, type, disposition, area_m2, price, currency, status, updated_at, cover:media_assets!properties_cover_fk(storage_path)")
    .order("updated_at", { ascending: false })
    .limit(100);

  query = status ? query.eq("status", status) : query.neq("status", "archived");
  const term = q.trim().replace(/[%,()]/g, "");
  if (term) query = query.or(`title.ilike.%${term}%,city.ilike.%${term}%,street.ilike.%${term}%`);

  const { data } = await query;
  const properties = (data ?? []) as unknown as PropertyRow[];

  const paths = properties.map((p) => p.cover?.storage_path).filter((x): x is string => !!x);
  const signed = paths.length ? (await supabase.storage.from("media").createSignedUrls(paths, 3600)).data ?? [] : [];
  const urlByPath = new Map(signed.map((s) => [s.path, s.signedUrl]));

  const hrefFor = (s: string) => {
    const p = new URLSearchParams();
    if (s) p.set("status", s);
    if (q) p.set("q", q);
    const str = p.toString();
    return `/properties${str ? `?${str}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Moje nemovitosti"
        actions={<ButtonLink href="/properties/new"><Plus className="size-4" /> Nová nemovitost</ButtonLink>}
      />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-1">
          {filters.map((f) => (
            <Link
              key={f.key}
              href={hrefFor(f.key)}
              className={clsx(
                "rounded-full px-3 py-1.5 text-sm",
                status === f.key ? "bg-ink text-canvas" : "text-muted hover:bg-line/60 hover:text-ink",
              )}
            >
              {f.label}
            </Link>
          ))}
        </div>
        <form className="relative w-full sm:w-72">
          {status && <input type="hidden" name="status" value={status} />}
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input name="q" defaultValue={q} placeholder="Hledat název nebo adresu" className="pl-9" />
        </form>
      </div>

      {properties.length === 0 ? (
        <EmptyState
          icon={<Building2 className="size-6" />}
          title={q || status ? "Nic nenalezeno" : "Zatím žádné nemovitosti"}
          description={q || status ? "Zkuste jiný filtr nebo hledaný výraz." : "Založte první nemovitost a nahrajte k ní fotky a videa."}
          action={!q && !status ? <ButtonLink href="/properties/new"><Plus className="size-4" /> Založit nemovitost</ButtonLink> : undefined}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {properties.map((p) => (
            <PropertyCard key={p.id} property={p} coverUrl={p.cover ? urlByPath.get(p.cover.storage_path) : undefined} />
          ))}
        </div>
      )}
    </>
  );
}
