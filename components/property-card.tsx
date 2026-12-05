import Link from "next/link";
import { Building2 } from "lucide-react";
import { Badge } from "@/components/ui";
import {
  PROPERTY_STATUSES, PROPERTY_TYPES, addressLine, formatPrice,
  type PropertyStatus, type PropertyType,
} from "@/lib/format";

export interface PropertyRow {
  id: string;
  title: string;
  street: string | null;
  city: string | null;
  type: PropertyType;
  disposition: string | null;
  area_m2: number | null;
  price: number | null;
  currency: string;
  status: PropertyStatus;
  updated_at: string;
  cover: { storage_path: string } | null;
}

const statusTone = { draft: "neutral", active: "accent", sold: "ok", archived: "neutral" } as const;

export function PropertyCard({ property: p, coverUrl }: { property: PropertyRow; coverUrl?: string | null }) {
  const facts = [PROPERTY_TYPES[p.type], p.disposition, p.area_m2 ? `${Number(p.area_m2).toLocaleString("cs-CZ")} m²` : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <Link
      href={`/properties/${p.id}`}
      className="group overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface transition-shadow hover:shadow-md"
    >
      <div className="relative aspect-[4/3] bg-line/50">
        {coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={coverUrl} alt="" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
        ) : (
          <div className="flex size-full items-center justify-center text-muted">
            <Building2 className="size-8" aria-hidden />
          </div>
        )}
        <div className="absolute left-3 top-3">
          <Badge tone={statusTone[p.status]}>{PROPERTY_STATUSES[p.status]}</Badge>
        </div>
      </div>
      <div className="p-4">
        <h3 className="truncate font-medium">{p.title}</h3>
        <p className="mt-0.5 truncate text-sm text-muted">{addressLine(p)}</p>
        <div className="mt-3 flex items-center justify-between text-sm">
          <span className="text-muted">{facts}</span>
          <span className="font-medium">{formatPrice(p.price, p.currency)}</span>
        </div>
      </div>
    </Link>
  );
}
