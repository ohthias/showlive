/** Planta do evento: peças numa grade, por andar. Tipos e regras puras. */

export const MAP_KINDS = {
  arena: { label: "Arena", w: 8, h: 6 },
  pit: { label: "Pits", w: 4, h: 3 },
  judging: { label: "Sala de avaliação", w: 6, h: 4 },
  stage: { label: "Palco", w: 10, h: 3 },
  checkin: { label: "Credenciamento", w: 5, h: 3 },
  food: { label: "Alimentação", w: 6, h: 4 },
  wc: { label: "Banheiro", w: 3, h: 3 },
  social: { label: "Convivência", w: 7, h: 5 },
  aid: { label: "Primeiros socorros", w: 3, h: 3 },
  info: { label: "Informações", w: 3, h: 3 },
  door: { label: "Entrada ou saída", w: 3, h: 2 },
  wall: { label: "Outro espaço", w: 4, h: 4 },
} as const;
export type MapKind = keyof typeof MAP_KINDS;

export interface MapItem {
  id: string;
  kind: MapKind;
  label: string;
  /** Texto curto para quem procura: "2º andar, ao lado do palco". */
  note: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Local do cronograma: liga a peça ao que acontece nela. */
  venueId: string | null;
  /** Pit de uma equipe. */
  teamId: string | null;
}
export interface MapFloor {
  id: string;
  name: string;
  w: number;
  h: number;
  items: MapItem[];
}
export interface MapConfig {
  floors: MapFloor[];
}
export const MAP_LIMITS = { floors: 5, items: 150, min: 10, max: 80 } as const;

export const mapId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => (b % 36).toString(36)).join("");
export const newFloor = (name = "Térreo", items: MapItem[] = []): MapFloor => ({ id: mapId(), name, w: 40, h: 26, items });

const line = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
const int = (v: unknown, min: number, max: number, or: number) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Math.round(Number(v)))) : or);

/** Mantém a peça inteira dentro da planta. */
export function fit<T extends Pick<MapItem, "x" | "y" | "w" | "h">>(i: T, f: Pick<MapFloor, "w" | "h">): T {
  const w = int(i.w, 1, f.w, 4);
  const h = int(i.h, 1, f.h, 3);
  return { ...i, w, h, x: int(i.x, 0, f.w - w, 0), y: int(i.y, 0, f.h - h, 0) };
}

export const overlaps = (a: Pick<MapItem, "x" | "y" | "w" | "h">, b: Pick<MapItem, "x" | "y" | "w" | "h">) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Primeiro espaço livre para uma peça; sem espaço, o canto. */
export function freeSpot(f: MapFloor, w: number, h: number): { x: number; y: number } {
  for (let y = 1; y + h <= f.h; y++)
    for (let x = 1; x + w <= f.w; x++) if (!f.items.some((i) => overlaps({ x: x - 1, y: y - 1, w: w + 2, h: h + 2 }, i))) return { x, y };
  return { x: 0, y: 0 };
}

export function addItem(f: MapFloor, over: Partial<MapItem> & { kind: MapKind }): MapFloor {
  const k = MAP_KINDS[over.kind];
  const w = Math.min(over.w ?? k.w, f.w);
  const h = Math.min(over.h ?? k.h, f.h);
  const item = fit({ id: mapId(), label: k.label, note: "", venueId: null, teamId: null, ...freeSpot(f, w, h), ...over, w, h }, f);
  return { ...f, items: [...f.items, item] };
}

export function sanitizeMap(raw: unknown, known: { venues: Set<string>; teams: Set<string> }): MapConfig {
  const floors = Array.isArray((raw as MapConfig | null)?.floors) ? (raw as MapConfig).floors : [];
  const ids = new Set<string>();
  const id = (v: unknown) => {
    let x = typeof v === "string" && /^[a-z0-9]{4,12}$/.test(v) ? v : mapId();
    while (ids.has(x)) x = mapId();
    ids.add(x);
    return x;
  };
  let room = MAP_LIMITS.items as number;
  return {
    floors: floors.slice(0, MAP_LIMITS.floors).map((f, n) => {
      const size = { w: int(f?.w, MAP_LIMITS.min, MAP_LIMITS.max, 40), h: int(f?.h, MAP_LIMITS.min, MAP_LIMITS.max, 26) };
      const items = (Array.isArray(f?.items) ? f.items : []).filter((i) => Object.hasOwn(MAP_KINDS, String(i?.kind))).slice(0, room);
      room -= items.length;
      return {
        id: id(f?.id),
        name: line(f?.name, 40) || `Andar ${n + 1}`,
        ...size,
        items: items.map((i) =>
          fit(
            {
              id: id(i.id),
              kind: i.kind,
              label: line(i.label, 40) || MAP_KINDS[i.kind].label,
              note: line(i.note, 120),
              x: i.x,
              y: i.y,
              w: i.w,
              h: i.h,
              venueId: typeof i.venueId === "string" && known.venues.has(i.venueId) ? i.venueId : null,
              teamId: typeof i.teamId === "string" && known.teams.has(i.teamId) ? i.teamId : null,
            },
            size,
          ),
        ),
      };
    }),
  };
}

/** Ponto de partida: arenas, mesas e salas do evento, mais o que todo evento tem. */
export function starterMap(venues: { id: string; name: string; kind: string }[], teams: { id: string; name: string }[]): MapConfig {
  let f = newFloor();
  const place = (kind: MapKind, over: Partial<MapItem> = {}) => {
    const k = MAP_KINDS[kind];
    const size = { w: over.w ?? k.w, h: over.h ?? k.h };
    // Sem espaço: a planta cresce para baixo em vez de empilhar.
    while (f.h < MAP_LIMITS.max && f.items.length) {
      const s = freeSpot(f, size.w, size.h);
      if (s.x || s.y) break;
      f = { ...f, h: Math.min(MAP_LIMITS.max, f.h + size.h + 1) };
    }
    f = addItem(f, { kind, ...over });
  };
  const usable = venues.slice(0, 40);
  for (const v of usable.filter((v) => v.kind === "stage")) place("stage", { label: v.name, venueId: v.id });
  for (const v of usable.filter((v) => v.kind === "arena" || v.kind === "table")) place("arena", { label: v.name, venueId: v.id });
  for (const v of usable.filter((v) => v.kind === "room")) place("judging", { label: v.name, venueId: v.id });
  for (const v of usable.filter((v) => v.kind === "area")) place("social", { label: v.name, venueId: v.id });
  for (const t of teams.slice(0, 60)) place("pit", { label: t.name, teamId: t.id });
  if (!teams.length) place("pit", { w: 12, h: 5 });
  for (const k of ["checkin", "food", "wc", "social", "aid", "door"] as const) place(k);
  return { floors: [f] };
}

/** Pits das equipes que ainda não têm um. */
export function addPits(f: MapFloor, teams: { id: string; name: string }[]): MapFloor {
  const has = new Set(f.items.map((i) => i.teamId));
  let out = f;
  for (const t of teams) {
    if (has.has(t.id) || out.items.length >= MAP_LIMITS.items) continue;
    const k = MAP_KINDS.pit;
    while (out.h < MAP_LIMITS.max) {
      const s = freeSpot(out, k.w, k.h);
      if (s.x || s.y) break;
      out = { ...out, h: Math.min(MAP_LIMITS.max, out.h + k.h + 1) };
    }
    out = addItem(out, { kind: "pit", label: t.name, teamId: t.id });
  }
  return out;
}
