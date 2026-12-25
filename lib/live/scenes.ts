import type { EventTheme } from "@/db/schema";
import { DEFAULT_THEME, sanitizeTheme } from "./themes";

/**
 * Cenas do telão. Uma cena é uma disposição pronta (o que aparece e como) ou
 * uma cena livre, montada bloco a bloco no Creator. O evento guarda as cenas,
 * qual está no ar, as transições e o rodízio; sem cena no ar o telão usa o
 * modo automático (classificação em slides, como sempre foi). Funções puras:
 * servidor, hub e telão.
 *
 * Fica em event_settings.scenes (jsonb), que tem gatilho de revisão: trocar a
 * cena no hub chega ao telão na hora pelo SSE. Campos novos entram com um
 * padrão em sanitizeScenes, então não é preciso migração.
 */

export const MAX_SCENES = 12;
export const MAX_BLOCKS = 16;

export type SceneLayout = "ranking" | "leaders" | "spotlight" | "title" | "camera" | "podium" | "free";
/** Tabela da classificação: "theme" = a escolhida no estilo do telão. */
export type SceneBoard = "theme" | "table" | "cards" | "compact" | "split";
export type SceneToggle = "auto" | "on" | "off";

/** Aparência própria de uma cena; o que falta vem do visual do evento. */
export type SceneLook = Pick<EventTheme, "colors" | "secondary" | "background" | "blur" | "bgStyle" | "pattern" | "patternOpacity">;

/* ------------------------------------------------------------- blocos */

export type BlockKind = "text" | "image" | "ranking" | "timer" | "clock" | "round" | "results" | "qr" | "camera" | "shape";
export type BlockSize = "s" | "m" | "l" | "xl";

/** Peça de uma cena livre. Posição e tamanho em % da tela. */
export interface Block {
  id: string;
  kind: BlockKind;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Texto (aceita variáveis) ou título do bloco. */
  text: string;
  /** Imagem: link https. */
  url: string;
  size: BlockSize;
  align: "left" | "center" | "right";
  color: "text" | "accent" | "secondary";
  /** Fundo de painel atrás do bloco. */
  panel: boolean;
  /** Classificação e últimas notas: quantas linhas. */
  topN: number;
}

/* --------------------------------------------------------- transições */

export type TransitionKind = "cut" | "fade" | "slide" | "zoom" | "flip" | "wipe" | "blinds" | "stinger";

export interface SceneTransition {
  kind: TransitionKind;
  /** Duração em ms. */
  ms: number;
}

export interface PageTransition {
  kind: "cut" | "fade" | "slide" | "zoom";
  /** Segundos em cada página da classificação. */
  sec: number;
}

export interface Celebration {
  effect: "full" | "confetti" | "rays" | "simple";
  sec: number;
  /** Chamada acima do nome da equipe. */
  title: string;
}

export interface Rotation {
  on: boolean;
  /** Quando o rodízio começou (ms): todas as telas calculam a mesma cena. */
  since: number;
}

export interface Scene {
  id: string;
  name: string;
  layout: SceneLayout;
  /** Classificação: estilo da tabela. */
  board: SceneBoard;
  /** Destaque / Rodada / Câmera: quantas equipes aparecem. */
  topN: 3 | 5 | 8 | 10;
  /** Mensagem: título grande e texto de apoio (título vazio = nome do evento). */
  title: string;
  subtitle: string;
  /** Mostra o cabeçalho (nome do evento, status, cronômetro). */
  showHeader: boolean;
  /** "auto" segue a configuração do evento; on/off força nesta cena. */
  showTimer: SceneToggle;
  showTicker: SceneToggle;
  showQr: SceneToggle;
  /** Classificação/Destaque: janela da câmera (se ligada) ou nunca. */
  camera: "auto" | "off";
  /** null = visual do evento. */
  look: SceneLook | null;
  /** Como esta cena entra. */
  transition: "default" | TransitionKind;
  /** Rodízio: participa e por quantos segundos. */
  inRotation: boolean;
  durationSec: number;
  /** Só na cena livre. */
  blocks: Block[];
}

export interface ScenesState {
  items: Scene[];
  /** Cena no ar. null = automático. */
  activeId: string | null;
  rotation: Rotation;
  transition: SceneTransition;
  pages: PageTransition;
  celebration: Celebration;
}

export const EMPTY_SCENES: ScenesState = {
  items: [],
  activeId: null,
  rotation: { on: false, since: 0 },
  transition: { kind: "fade", ms: 700 },
  pages: { kind: "slide", sec: 12 },
  celebration: { effect: "full", sec: 5, title: "NOVA NOTA" },
};

export const TRANSITIONS: Record<TransitionKind, { label: string; hint: string }> = {
  cut: { label: "Corte seco", hint: "Troca na hora" },
  fade: { label: "Fusão", hint: "Uma cena some, a outra aparece" },
  slide: { label: "Deslizar", hint: "A cena nova entra pela direita" },
  zoom: { label: "Zoom", hint: "A cena nova cresce do centro" },
  flip: { label: "Virar", hint: "Como virar uma placa" },
  wipe: { label: "Cortina", hint: "Uma faixa da sua cor cobre e revela" },
  blinds: { label: "Persianas", hint: "Barras fecham e abrem" },
  stinger: { label: "Vinheta", hint: "Faixas com o logo ou o nome do evento" },
};

/** Transições que cobrem a tela: a cena troca escondida, na metade do tempo. */
export const COVER_TRANSITIONS: readonly TransitionKind[] = ["wipe", "blinds", "stinger"];

export const PAGE_TRANSITIONS: Record<PageTransition["kind"], string> = { cut: "Corte seco", fade: "Fusão", slide: "Deslizar", zoom: "Zoom" };

export const CELEBRATIONS: Record<Celebration["effect"], { label: string; hint: string }> = {
  full: { label: "Completa", hint: "Raios girando e confete" },
  confetti: { label: "Confete", hint: "Só confete" },
  rays: { label: "Raios", hint: "Só os raios girando" },
  simple: { label: "Cartão", hint: "Só o cartão com a nota" },
};

export const SCENE_LAYOUTS: Record<SceneLayout, { label: string; hint: string; name: string }> = {
  ranking: { label: "Classificação", hint: "A tabela completa, em páginas. Escolha o estilo da tabela.", name: "Classificação" },
  leaders: { label: "Destaque das líderes", hint: "As primeiras colocadas em cartões grandes, o resto em lista curta.", name: "Líderes" },
  spotlight: { label: "Rodada em andamento", hint: "Cronômetro gigante, rodada atual, top da classificação e últimas notas.", name: "Rodada ao vivo" },
  title: { label: "Mensagem / intervalo", hint: "Título grande com texto de apoio: abertura, intervalo, almoço, premiação.", name: "Intervalo" },
  camera: { label: "Câmera + faixa", hint: "A câmera em tela cheia com uma faixa da classificação embaixo.", name: "Câmera" },
  podium: { label: "Pódio", hint: "As três primeiras no pódio. Para a premiação.", name: "Pódio" },
  free: { label: "Cena livre", hint: "Tela em branco: arraste texto, imagem, placar, cronômetro, QR e câmera.", name: "Cena livre" },
};

export const SCENE_BOARDS: Record<SceneBoard, string> = {
  theme: "Do estilo do telão",
  table: "Clássica",
  cards: "Cartões",
  compact: "Compacta",
  split: "Duas colunas",
};

const LAYOUTS = Object.keys(SCENE_LAYOUTS) as SceneLayout[];
const BOARDS = Object.keys(SCENE_BOARDS) as SceneBoard[];
const TOGGLES: SceneToggle[] = ["auto", "on", "off"];
const TRANSITION_KINDS = Object.keys(TRANSITIONS) as TransitionKind[];
const TOPS = [3, 5, 8, 10] as const;

const oneOf = <T,>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
const between = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Number(v);
  return v === null || v === undefined || v === "" || !Number.isFinite(n) ? fallback : Math.min(max, Math.max(min, Math.round(n)));
};
const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** Padrões de cada disposição para uma cena nova. */
export function defaultScene(layout: SceneLayout, id: string): Scene {
  return {
    id,
    name: SCENE_LAYOUTS[layout].name,
    layout,
    board: "theme",
    topN: layout === "camera" ? 5 : layout === "spotlight" ? 5 : 3,
    title: layout === "title" ? "Intervalo" : "",
    subtitle: layout === "title" ? "Voltamos em instantes" : "",
    showHeader: layout !== "camera" && layout !== "title" && layout !== "free",
    showTimer: layout === "spotlight" ? "on" : "auto",
    showTicker: layout === "title" || layout === "podium" || layout === "free" ? "off" : "auto",
    showQr: layout === "title" ? "on" : layout === "free" ? "off" : "auto",
    camera: "auto",
    look: null,
    transition: "default",
    inRotation: true,
    durationSec: 20,
    blocks: [],
  };
}

export const BLOCKS: Record<BlockKind, { label: string; w: number; h: number; text?: string; size?: BlockSize; panel?: boolean; topN?: number }> = {
  text: { label: "Texto", w: 50, h: 14, text: "Escreva aqui", size: "l" },
  image: { label: "Imagem", w: 24, h: 24 },
  ranking: { label: "Classificação", w: 44, h: 70, text: "CLASSIFICAÇÃO", panel: true, topN: 8 },
  timer: { label: "Cronômetro", w: 40, h: 30, panel: true },
  clock: { label: "Hora atual", w: 20, h: 12 },
  round: { label: "Rodada atual", w: 36, h: 14, panel: true },
  results: { label: "Últimas notas", w: 40, h: 30, text: "ÚLTIMAS NOTAS", panel: true, topN: 4 },
  qr: { label: "QR code", w: 14, h: 25 },
  camera: { label: "Câmera", w: 50, h: 50 },
  shape: { label: "Faixa de cor", w: 100, h: 12 },
};

export function newBlock(kind: BlockKind, over: Partial<Block> = {}): Block {
  const b = BLOCKS[kind];
  return {
    id: newSceneId(),
    kind,
    x: Math.round((100 - b.w) / 2),
    y: Math.round((100 - b.h) / 2),
    w: b.w,
    h: b.h,
    text: b.text ?? "",
    url: "",
    size: b.size ?? "m",
    align: "center",
    color: kind === "shape" ? "accent" : "text",
    panel: b.panel ?? false,
    topN: b.topN ?? 5,
    ...over,
  };
}

/** Pontos de partida para uma cena livre. */
export const FREE_TEMPLATES: { id: string; label: string; blocks: () => Block[] }[] = [
  { id: "blank", label: "Em branco", blocks: () => [] },
  {
    id: "opening",
    label: "Abertura",
    blocks: () => [
      newBlock("shape", { x: 0, y: 0, w: 2, h: 100 }),
      newBlock("text", { x: 8, y: 26, w: 84, h: 26, text: "{evento}", size: "xl", align: "left" }),
      newBlock("text", { x: 8, y: 54, w: 60, h: 10, text: "Já vamos começar", size: "m", align: "left" }),
      newBlock("clock", { x: 8, y: 72, w: 20, h: 14 }),
      newBlock("qr", { x: 78, y: 64, w: 16, h: 28 }),
    ],
  },
  {
    id: "board",
    label: "Placar + câmera",
    blocks: () => [
      newBlock("camera", { x: 3, y: 5, w: 56, h: 56 }),
      newBlock("timer", { x: 3, y: 65, w: 27, h: 29 }),
      newBlock("results", { x: 32, y: 65, w: 27, h: 29, topN: 3 }),
      newBlock("ranking", { x: 62, y: 5, w: 35, h: 89, topN: 10 }),
    ],
  },
  {
    id: "sponsors",
    label: "Patrocinadores",
    blocks: () => [
      newBlock("text", { x: 10, y: 8, w: 80, h: 14, text: "Obrigado a quem apoia", size: "l" }),
      ...[0, 1, 2, 3, 4, 5].map((i) => newBlock("image", { x: 8 + (i % 3) * 29, y: 30 + Math.floor(i / 3) * 32, w: 26, h: 26, panel: true })),
    ],
  },
];

export function newSceneId() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 10);
}

/** Link de imagem ou de página: só https, até 500 caracteres. Vazio = nenhum. */
export function httpsUrl(v: unknown): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (!/^https:\/\//i.test(s) || !URL.canParse(s)) return "";
  const href = new URL(s).href;
  return href.length <= 500 ? href : "";
}

export function sanitizeBlock(raw: unknown): Block {
  const r = (raw ?? {}) as Partial<Block>;
  const kind = oneOf(r.kind, Object.keys(BLOCKS) as BlockKind[], "text");
  const base = newBlock(kind);
  const w = between(r.w, 2, 100, base.w);
  const h = between(r.h, 2, 100, base.h);
  return {
    id: /^[a-z0-9]{4,16}$/.test(String(r.id ?? "")) ? String(r.id) : base.id,
    kind,
    w,
    h,
    // Nunca fora da tela: o bloco inteiro cabe.
    x: between(r.x, 0, 100 - w, Math.min(base.x, 100 - w)),
    y: between(r.y, 0, 100 - h, Math.min(base.y, 100 - h)),
    text: r.text === undefined ? base.text : String(r.text ?? "").replace(/[^\S\n]+/g, " ").trim().slice(0, 200),
    url: httpsUrl(r.url),
    size: oneOf(r.size, ["s", "m", "l", "xl"] as const, base.size),
    align: oneOf(r.align, ["left", "center", "right"] as const, base.align),
    color: oneOf(r.color, ["text", "accent", "secondary"] as const, base.color),
    panel: r.panel === undefined ? base.panel : !!r.panel,
    topN: between(r.topN, 1, 20, base.topN),
  };
}

function sanitizeLook(raw: unknown): SceneLook | null {
  if (!raw || typeof raw !== "object") return null;
  const t = sanitizeTheme(raw as Partial<EventTheme>, DEFAULT_THEME);
  return { colors: t.colors, secondary: t.secondary, background: t.background, blur: t.blur, bgStyle: t.bgStyle, pattern: t.pattern, patternOpacity: t.patternOpacity };
}

/** Visual do evento com o da cena por cima. */
export function sceneTheme(theme: EventTheme, scene: Scene | null): EventTheme {
  return scene?.look ? { ...theme, ...scene.look } : theme;
}

/** Troca {evento}, {rodada}, {lider} e {codigo} pelos valores de agora. */
export const TEXT_VARS = { evento: "nome do evento", rodada: "rodada atual", lider: "equipe em primeiro", codigo: "código do evento" } as const;
export function fillVars(text: string, vars: Record<keyof typeof TEXT_VARS, string>) {
  return text.replace(/\{(evento|rodada|lider|codigo)\}/g, (_, k: keyof typeof TEXT_VARS) => vars[k]);
}

export function sanitizeScene(raw: unknown, fallbackId?: string): Scene {
  const r = (raw ?? {}) as Partial<Scene>;
  const id = /^[a-z0-9]{4,16}$/.test(String(r.id ?? "")) ? String(r.id) : (fallbackId ?? newSceneId());
  const layout = oneOf(r.layout, LAYOUTS, "ranking");
  const base = defaultScene(layout, id);
  const name = clean(r.name, 30) || base.name;
  return {
    id,
    name,
    layout,
    board: oneOf(r.board, BOARDS, base.board),
    topN: oneOf(Number(r.topN) as Scene["topN"], TOPS, base.topN),
    title: r.title === undefined ? base.title : clean(r.title, 60),
    subtitle: r.subtitle === undefined ? base.subtitle : clean(r.subtitle, 140),
    showHeader: r.showHeader === undefined ? base.showHeader : !!r.showHeader,
    showTimer: oneOf(r.showTimer, TOGGLES, base.showTimer),
    showTicker: oneOf(r.showTicker, TOGGLES, base.showTicker),
    showQr: oneOf(r.showQr, TOGGLES, base.showQr),
    camera: oneOf(r.camera, ["auto", "off"] as const, base.camera),
    look: sanitizeLook(r.look),
    transition: oneOf(r.transition, ["default", ...TRANSITION_KINDS] as const, "default"),
    inRotation: r.inRotation === undefined ? true : !!r.inRotation,
    durationSec: between(r.durationSec, 5, 600, base.durationSec),
    blocks: layout === "free" && Array.isArray(r.blocks) ? uniqueById(r.blocks.slice(0, MAX_BLOCKS).map(sanitizeBlock)) : [],
  };
}

/** Lê o que está no banco (pode estar vazio ou ser de uma versão antiga). */
export function sanitizeScenes(raw: unknown): ScenesState {
  const r = (raw ?? {}) as Partial<ScenesState>;
  const seen = new Set<string>();
  const items: Scene[] = [];
  for (const it of Array.isArray(r.items) ? r.items : []) {
    if (items.length >= MAX_SCENES) break;
    const s = sanitizeScene(it);
    if (seen.has(s.id)) continue;
    seen.add(s.id);
    items.push(s);
  }
  const activeId = typeof r.activeId === "string" && seen.has(r.activeId) ? r.activeId : null;
  const { rotation, transition, pages, celebration } = r;
  const d = EMPTY_SCENES;
  return {
    items,
    activeId,
    rotation: { on: !!rotation?.on, since: Math.max(0, Number(rotation?.since) || 0) },
    transition: { kind: oneOf(transition?.kind, TRANSITION_KINDS, d.transition.kind), ms: between(transition?.ms, 200, 3000, d.transition.ms) },
    pages: { kind: oneOf(pages?.kind, Object.keys(PAGE_TRANSITIONS) as PageTransition["kind"][], d.pages.kind), sec: between(pages?.sec, 5, 120, d.pages.sec) },
    celebration: {
      effect: oneOf(celebration?.effect, Object.keys(CELEBRATIONS) as Celebration["effect"][], d.celebration.effect),
      sec: between(celebration?.sec, 2, 15, d.celebration.sec),
      title: celebration?.title === undefined ? d.celebration.title : clean(celebration.title, 40),
    },
  };
}

function uniqueById<T extends { id: string }>(list: T[]): T[] {
  const seen = new Set<string>();
  return list.filter((x) => !seen.has(x.id) && !!seen.add(x.id));
}

/* ------------------------------------------------------------- rodízio */

export const rotationScenes = (state: ScenesState) => state.items.filter((s) => s.inRotation);

/**
 * Cena que deve estar na tela em `now` (relógio do servidor) e em quantos ms
 * ela muda. Não há "próxima cena" guardada em lugar nenhum: cada tela faz a
 * mesma conta, então todas trocam juntas, inclusive a que abriu agora.
 */
export function sceneAt(state: ScenesState | null | undefined, now: number): { scene: Scene | null; nextIn: number | null } {
  if (!state) return { scene: null, nextIn: null };
  const list = state.rotation.on ? rotationScenes(state) : [];
  if (!list.length) return { scene: activeScene(state), nextIn: null };
  if (list.length === 1) return { scene: list[0], nextIn: null };
  const total = list.reduce((n, s) => n + s.durationSec * 1000, 0);
  let t = Math.max(0, now - state.rotation.since) % total;
  for (const s of list) {
    const d = s.durationSec * 1000;
    if (t < d) return { scene: s, nextIn: d - t };
    t -= d;
  }
  return { scene: list[0], nextIn: null };
}

export function activeScene(state: ScenesState | null | undefined): Scene | null {
  if (!state?.activeId) return null;
  return state.items.find((s) => s.id === state.activeId) ?? null;
}

/** Junta uma cena (nova ou editada) à lista, respeitando o limite. */
export function upsertScene(state: ScenesState, scene: Scene): ScenesState {
  const i = state.items.findIndex((s) => s.id === scene.id);
  if (i >= 0) return { ...state, items: state.items.map((s, k) => (k === i ? scene : s)) };
  if (state.items.length >= MAX_SCENES) throw new Error(`Limite de ${MAX_SCENES} cenas por evento.`);
  return { ...state, items: [...state.items, scene] };
}

export function removeScene(state: ScenesState, id: string): ScenesState {
  return { ...state, items: state.items.filter((s) => s.id !== id), activeId: state.activeId === id ? null : state.activeId };
}

export function moveScene(state: ScenesState, id: string, dir: -1 | 1): ScenesState {
  const i = state.items.findIndex((s) => s.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= state.items.length) return state;
  const items = [...state.items];
  [items[i], items[j]] = [items[j], items[i]];
  return { ...state, items };
}

const pick = (t: SceneToggle | undefined, fallback: boolean) => (t === "on" ? true : t === "off" ? false : fallback);

/** O que aparece no telão com esta cena (null = modo automático). */
export function sceneFlags(scene: Scene | null, settings: { showTimer: boolean; showTicker: boolean; showQrCode: boolean }) {
  return {
    header: scene ? scene.showHeader : true,
    timer: pick(scene?.showTimer, settings.showTimer),
    ticker: pick(scene?.showTicker, settings.showTicker),
    qr: pick(scene?.showQr, settings.showQrCode),
    /** Janela da câmera por cima da classificação. */
    cameraOverlay: !scene || ((scene.layout === "ranking" || scene.layout === "leaders") && scene.camera === "auto"),
  };
}
