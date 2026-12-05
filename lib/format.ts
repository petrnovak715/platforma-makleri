export const PROPERTY_TYPES = {
  flat: "Byt",
  house: "Dům",
  land: "Pozemek",
  commercial: "Komerční",
  other: "Jiné",
} as const;

export const PROPERTY_STATUSES = {
  draft: "Rozpracováno",
  active: "V nabídce",
  sold: "Prodáno",
  archived: "Archiv",
} as const;

export type PropertyType = keyof typeof PROPERTY_TYPES;
export type PropertyStatus = keyof typeof PROPERTY_STATUSES;

export function formatPrice(value: number | null, currency = "CZK") {
  if (value == null) return "Cena neuvedena";
  return new Intl.NumberFormat("cs-CZ", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["kB", "MB", "GB"];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} ${units[i]}`;
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("cs-CZ", { day: "numeric", month: "short", year: "numeric" });
}

export function addressLine(p: { street: string | null; city: string | null }) {
  return [p.street, p.city].filter(Boolean).join(", ") || "Adresa neuvedena";
}
