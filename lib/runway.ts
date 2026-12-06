/** Runway – animace fotografie na krátký videoklip. Výsledek je vždy vizualizace. */
const API = "https://api.dev.runwayml.com/v1";
const VERSION = "2024-11-06";

export function runwayConfigured() {
  return Boolean(process.env.RUNWAY_API_KEY);
}

export const CLIP_MODES = {
  drone: {
    label: "Dronový přílet",
    hint: "Pomalý záběr shora nad pozemkem nebo domem",
    prompt:
      "Smooth cinematic aerial drone shot, slowly rising and gliding forward over the scene in the photo. Keep the terrain, vegetation, boundaries and every existing building exactly as in the photo. Do not add or remove any buildings or objects. Realistic natural daylight, steady camera.",
  },
  build: {
    label: "Co by tu mohlo stát",
    hint: "Ilustrativní výstavba domu na pozemku (ne skutečný projekt)",
    prompt:
      "Time-lapse visualization of a modern single-family house being built on the plot shown in the photo, from empty land to a finished house with garden. Keep the surrounding landscape, neighbours and horizon exactly as in the photo. Steady camera, realistic natural daylight.",
  },
  room: {
    label: "Průlet místností",
    hint: "Pomalý záběr dopředu do místnosti",
    prompt:
      "Slow smooth camera dolly forward into the room shown in the photo, steady gimbal movement. Keep all walls, windows, doors, furniture and objects exactly as in the photo. Do not add, remove or change anything. Realistic natural lighting.",
  },
  orbit: {
    label: "Obletění domu",
    hint: "Pomalý záběr kolem domu",
    prompt:
      "Slow smooth camera orbit around the building shown in the photo, steady drone movement. Keep the building architecture, windows, doors, roof, plot and surroundings exactly as in the photo. Do not add or remove anything. Realistic natural daylight.",
  },
} as const;
export type ClipMode = keyof typeof CLIP_MODES;

async function call(path: string, init?: RequestInit) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${process.env.RUNWAY_API_KEY ?? ""}`,
      "X-Runway-Version": VERSION,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Runway ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text) as Record<string, unknown>;
}

export async function createClip(imageUrl: string, mode: ClipMode, vertical: boolean): Promise<string> {
  const data = await call("/image_to_video", {
    method: "POST",
    body: JSON.stringify({
      model: "gen4_turbo",
      promptImage: imageUrl,
      promptText: CLIP_MODES[mode].prompt,
      ratio: vertical ? "720:1280" : "1280:720",
      duration: 5,
    }),
  });
  const id = data.id;
  if (typeof id !== "string") throw new Error("Runway nevrátil ID úlohy.");
  return id;
}

export type ClipStatus =
  | { state: "running" }
  | { state: "done"; url: string }
  | { state: "error"; message: string };

export async function getClip(taskId: string): Promise<ClipStatus> {
  const t = await call(`/tasks/${encodeURIComponent(taskId)}`);
  const status = String(t.status ?? "");
  if (status === "SUCCEEDED") {
    const out = t.output as unknown;
    const url = Array.isArray(out) ? out[0] : undefined;
    return typeof url === "string" ? { state: "done", url } : { state: "error", message: "Bez výstupu" };
  }
  if (status === "FAILED" || status === "CANCELLED") {
    return { state: "error", message: String(t.failure ?? t.failureCode ?? status) };
  }
  return { state: "running" };
}
