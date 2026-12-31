import { half, type Point } from "./shape";

/** Planta do evento: peças e áreas de contorno livre, por andar. Tipos e regras puras. */

export const MAP_KINDS = {
  arena: { label: "Arena", w: 8, h: 6, group: "play" },
  practice: { label: "Treino e calibração", w: 8, h: 4, group: "play" },
  pit: { label: "Pits", w: 4, h: 4, group: "play" },
  judging: { label: "Sala de avaliação", w: 7, h: 5, group: "play" },
  stage: { label: "Palco", w: 12, h: 4, group: "play" },
  seats: { label: "Arquibancada", w: 12, h: 3, group: "play" },
  checkin: { label: "Credenciamento", w: 6, h: 5, group: "service" },
  food: { label: "Alimentação", w: 10, h: 6, group: "service" },
  wc: { label: "Banheiro", w: 6, h: 4, group: "service" },
  social: { label: "Convivência", w: 8, h: 5, group: "service" },
  aid: { label: "Primeiros socorros", w: 5, h: 4, group: "service" },
  info: { label: "Informações", w: 4, h: 4, group: "service" },
  zone: { label: "Área livre", w: 12, h: 8, group: "build" },
  line: { label: "Parede", w: 8, h: 0.5, group: "build" },
  door: { label: "Entrada ou saída", w: 3, h: 2, group: "build" },
  stairs: { label: "Escada ou rampa", w: 3, h: 4, group: "build" },
  wall: { label: "Outro espaço", w: 4, h: 4, group: "build" },
} as const;
export const MAP_GROUPS = { play: "Competição", service: "Apoio", build: "Estrutura" } as const;

/** Variações do desenho. A primeira é a padrão. */
export const MAP_ARTS: Partial<Record<MapKind, Record<string, string>>> = {
  arena: { fll: "Mesa com tapete", obr: "Pista de linha e resgate", alliance: "Campo de alianças", sumo: "Dojô de sumô", maze: "Labirinto" },
  zone: { plain: "Piso liso", court: "Quadra", carpet: "Carpete", grass: "Gramado", parking: "Estacionamento" },
};
export const ARENA_ART: Record<string, string> = { fll: "fll", fll_fe: "maze", obr: "obr", alliance: "alliance", custom: "maze" };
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
  /** Contorno livre, relativo a x e y. Sem ele, a peça é um retângulo. Em `line`, é uma linha aberta. */
  points?: Point[];
  /** Vértices arredondados. */
  soft?: boolean;
  /** Área cercada por parede. */
  walls?: boolean;
  /** Variação do desenho (MAP_ARTS). */
  art?: string;
  rot?: 0 | 90 | 180 | 270;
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
export const MAP_LIMITS = { floors: 5, items: 200, points: 60, min: 10, max: 120 } as const;

export const mapId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => (b % 36).toString(36)).join("");
export const newFloor = (name = "Térreo", items: MapItem[] = []): MapFloor => ({ id: mapId(), name, w: 40, h: 26, items });

const line = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
const int = (v: unknown, min: number, max: number, or: number) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Math.round(Number(v)))) : or);
const step = (v: unknown, min: number, max: number, or: number) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, half(Number(v)))) : or);

/** Mantém a peça inteira dentro da planta. O contorno livre acompanha a caixa. */
export function fit<T extends Pick<MapItem, "x" | "y" | "w" | "h" | "points">>(i: T, f: Pick<MapFloor, "w" | "h">): T {
  const w = step(i.w, i.points ? 0.5 : 1, f.w, 4);
  const h = step(i.h, i.points ? 0.5 : 1, f.h, 3);
  const box = { w, h, x: step(i.x, 0, f.w - w, 0), y: step(i.y, 0, f.h - h, 0) };
  return { ...i, ...box, ...(i.points ? { points: i.points.map(([a, b]) => [Math.min(w, Math.max(0, a)), Math.min(h, Math.max(0, b))] as Point) } : {}) };
}

/** Muda o tamanho; num contorno livre, os vértices são escalados juntos. */
export function resize(i: MapItem, w: number, h: number, f: Pick<MapFloor, "w" | "h">): MapItem {
  const next = fit({ ...i, w, h, points: undefined }, f);
  return { ...i, ...next, points: i.points?.map(([a, b]) => [half((a / i.w) * next.w), half((b / i.h) * next.h)] as Point) };
}

/** Áreas ficam embaixo e podem conter peças; paredes e portas ficam por cima. */
export const layerOf = (k: MapKind) => (k === "zone" ? 0 : k === "line" || k === "door" ? 2 : 1);

export const overlaps = (a: Pick<MapItem, "x" | "y" | "w" | "h">, b: Pick<MapItem, "x" | "y" | "w" | "h">) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Primeiro espaço livre para uma peça; sem espaço, o canto. */
export function freeSpot(f: MapFloor, w: number, h: number): { x: number; y: number } {
  for (let y = 1; y + h <= f.h; y++)
    for (let x = 1; x + w <= f.w; x++)
      if (!f.items.some((i) => layerOf(i.kind) === 1 && overlaps({ x: x - 1, y: y - 1, w: w + 2, h: h + 2 }, i))) return { x, y };
  return { x: 0, y: 0 };
}

export function addItem(f: MapFloor, over: Partial<MapItem> & { kind: MapKind }): MapFloor {
  const k = MAP_KINDS[over.kind];
  const w = Math.min(over.w ?? k.w, f.w);
  const h = Math.min(over.h ?? k.h, f.h);
  const item: MapItem = fit({ id: mapId(), label: k.label, note: "", venueId: null, teamId: null, ...freeSpot(f, w, h), ...over, w, h }, f);
  if (over.kind === "line" && !item.points)
    item.points = [
      [0, 0],
      [item.w, 0],
    ];
  return { ...f, items: [...f.items, item] };
}

function cleanPoints(raw: unknown, min: number): Point[] | null {
  if (!Array.isArray(raw)) return null;
  const out = raw
    .slice(0, MAP_LIMITS.points)
    .flatMap((p): Point[] => (Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? [[half(p[0]), half(p[1])]] : []));
  return out.length >= min ? out : null;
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
        items: items.map((i) => {
          const points = cleanPoints(i.points, i.kind === "line" ? 2 : 3);
          return fit(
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
              ...(points
                ? { points }
                : i.kind === "line"
                  ? {
                      points: [
                        [0, 0],
                        [int(i.w, 1, 120, 4), 0],
                      ] as Point[],
                    }
                  : {}),
              ...(i.soft === true ? { soft: true } : {}),
              ...(typeof i.walls === "boolean" ? { walls: i.walls } : {}),
              ...(Object.hasOwn(MAP_ARTS[i.kind] ?? {}, String(i.art)) ? { art: i.art } : {}),
              ...(i.rot === 90 || i.rot === 180 || i.rot === 270 ? { rot: i.rot } : {}),
            } as MapItem,
            size,
          );
        }),
      };
    }),
  };
}

/**
 * Ponto de partida: um ginásio com as arenas na quadra, a área dos pits
 * embaixo e a coluna de salas e apoio ao lado. A organização arrasta daí.
 */
export function starterMap(venues: { id: string; name: string; kind: string }[], teams: { id: string; name: string }[], format = "fll"): MapConfig {
  const items: MapItem[] = [];
  const put = (kind: MapKind, x: number, y: number, w: number, h: number, over: Partial<MapItem> = {}) =>
    void items.push({ id: mapId(), kind, label: MAP_KINDS[kind].label, note: "", x, y, w, h, venueId: null, teamId: null, ...over });
  const usable = venues.slice(0, 30);
  const known = usable.filter((v) => v.kind === "arena" || v.kind === "table");
  // Campos ainda não cadastrados: duas arenas sem ligação, para a quadra não nascer vazia.
  const arenas: { id: string | null; name: string }[] = known.length ? known : [1, 2].map((n) => ({ id: null, name: `Arena ${n}` }));
  const stage = usable.find((v) => v.kind === "stage");
  const side = usable.filter((v) => v.kind === "room" || v.kind === "area" || (v.kind === "stage" && v !== stage));

  // Quadra: arquibancada em cima, arenas em fileiras, palco embaixo se houver.
  const cols = Math.min(7, Math.max(3, Math.ceil(Math.sqrt(arenas.length * 1.5))));
  const width = cols * 10;
  const rows = Math.max(1, Math.ceil(arenas.length / cols));
  const courtH = 7.5 + rows * 7.5 + (stage ? 5.5 : 0);
  put("zone", 1, 1, width, courtH, { label: "Quadra", art: "court", walls: true });
  put("seats", 2.5, 3.5, width - 3, 3);
  arenas.forEach((v, i) => {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, arenas.length - row * cols);
    // Fileira incompleta fica centralizada.
    put("arena", 2 + (i % cols) * 10 + half(((cols - inRow) * 10) / 2), 8 + row * 7.5, 8, 6, { label: v.name, venueId: v.id, art: ARENA_ART[format] ?? "fll" });
  });
  if (stage) put("stage", half((width - 14) / 2) + 1, 8 + rows * 7.5, 14, 4, { label: stage.name, venueId: stage.id });

  // Pits em fileiras, com corredor entre elas.
  const top = courtH + 2;
  const perRow = Math.floor((width - 1.5) / 4.5);
  const px = half(1 + (width - perRow * 4.5 + 0.5) / 2);
  const list = teams.slice(0, 60);
  const pitRows = Math.max(1, Math.ceil(list.length / perRow));
  put("zone", 1, top, width, 2.5 + pitRows * 5, { label: "Área das equipes", art: "carpet" });
  if (list.length) list.forEach((t, i) => put("pit", px + (i % perRow) * 4.5, top + 2 + Math.floor(i / perRow) * 5, 4, 4.5, { label: t.name, teamId: t.id }));
  else put("pit", 2, top + 2, width - 2, 4);

  // Coluna do lado: salas em pares, depois o apoio.
  const sx = width + 3;
  let y = 1;
  side.forEach((v, i) => {
    put(v.kind === "room" ? "judging" : v.kind === "stage" ? "stage" : "social", sx + (i % 2) * 7.5, y + Math.floor(i / 2) * 5.5, 7, 5, {
      label: v.name,
      venueId: v.id,
    });
  });
  y += Math.ceil(side.length / 2) * 5.5;
  put("checkin", sx, y, 7, 5);
  put("wc", sx + 7.5, y, 7, 5);
  put("food", sx, y + 5.5, 14.5, 6.5);
  put("aid", sx, y + 12.5, 7, 4.5);
  if (!side.some((v) => v.kind === "area")) put("social", sx + 7.5, y + 12.5, 7, 4.5);
  else put("info", sx + 7.5, y + 12.5, 5, 4.5);

  const bottom = Math.max(top + 2.5 + pitRows * 5, y + 17);
  put("door", half(width / 2) - 1, courtH - 0.5, 4, 2, { label: "Entrada da quadra" });
  return {
    floors: [{ id: mapId(), name: "Térreo", w: Math.min(MAP_LIMITS.max, Math.ceil(sx + 15.5)), h: Math.min(MAP_LIMITS.max, Math.ceil(bottom + 1)), items }],
  };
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
