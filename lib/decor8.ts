/**
 * Decor8 AI – virtuální vybavení místností.
 * Výsledek je vždy vizualizace a v aplikaci se tak i označuje.
 */
const API = "https://api.decor8.ai";

export function decor8Configured() {
  return Boolean(process.env.DECOR8_API_KEY);
}

export const ROOM_TYPES = {
  livingroom: "Obývací pokoj",
  bedroom: "Ložnice",
  kitchen: "Kuchyně",
  diningroom: "Jídelna",
  openplan: "Obývák s kuchyní",
  kidsroom: "Dětský pokoj",
  office: "Pracovna",
  bathroom: "Koupelna",
  foyer: "Předsíň",
  balcony: "Balkon",
} as const;

export const DESIGN_STYLES = {
  modern: "Moderní",
  scandinavian: "Skandinávský",
  minimalist: "Minimalistický",
  japandi: "Japandi",
  contemporary: "Současný",
  industrial: "Industriální",
  modernfarmhouse: "Venkovský moderní",
  luxemodern: "Luxusní",
  traditional: "Klasický",
  warmminimalist: "Útulný minimalismus",
} as const;

export type RoomType = keyof typeof ROOM_TYPES;
export type DesignStyle = keyof typeof DESIGN_STYLES;

/** Vrátí adresu vygenerovaného obrázku. Volání je synchronní (obvykle desítky sekund). */
export async function stageRoom(imageUrl: string, room: RoomType, style: DesignStyle): Promise<string> {
  const res = await fetch(`${API}/generate_designs_for_room`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.DECOR8_API_KEY ?? ""}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      input_image_url: imageUrl,
      room_type: room,
      design_style: style,
      num_images: 1,
    }),
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Decor8 ${res.status}: ${text.slice(0, 300)}`);
  let data: { error?: string; message?: string; info?: { images?: { url?: string }[] } };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Decor8: neplatná odpověď ${text.slice(0, 200)}`);
  }
  const url = data.info?.images?.[0]?.url;
  if (data.error || !url) throw new Error(`Decor8: ${data.error || data.message || "bez obrázku"}`);
  return url;
}
