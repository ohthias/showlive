/**
 * Cerimônia de premiação: uma apresentação feita de slides de prêmio e slides
 * de texto, no modelo do Slidev (slides, layouts, cliques, transições e notas
 * do apresentador), mas ligada aos dados do evento e ao telão.
 *
 * Funções puras: servidor, editor, apresentador e telão usam as mesmas.
 *
 * Sigilo: o telão NUNCA recebe a cerimônia inteira. `awardsView` devolve só o
 * que já pode aparecer no passo atual; o nome da vencedora entra na resposta
 * apenas no passo da revelação. Não envie `AwardsDeck` para telas públicas.
 */

import type { SeasonLook } from "./seasons";

export const MAX_SLIDES = 60;
export const MAX_WINNERS = 9;

export type AwardLayout = "spotlight" | "podium" | "envelope" | "split" | "poster";
export type TextLayout = "cover" | "section" | "statement" | "default" | "two-cols" | "image" | "quote" | "teams" | "countdown" | "end";
export type Suspense = "drum" | "countdown" | "shuffle" | "none";
export type AwardTransition = "fade" | "slide" | "zoom" | "wipe" | "none";
export type AwardPalette = "event" | "gala" | "light" | SeasonLook;
export type Place = 1 | 2 | 3;

export interface AwardWinner {
  id: string;
  place: Place;
  /** Equipe do evento; null = nome digitado (prêmio individual, convidado). */
  teamId: string | null;
  name: string;
  /** Texto pequeno abaixo do nome, revelado junto ("385 pts"). */
  note: string;
}

interface SlideBase {
  id: string;
  title: string;
  /** Notas do apresentador: nunca vão ao telão. */
  notes: string;
  transition: "default" | AwardTransition;
}

export interface AwardSlide extends SlideBase {
  kind: "award";
  layout: "default" | AwardLayout;
  suspense: "default" | Suspense;
  description: string;
  winners: AwardWinner[];
  /** Mostra as finalistas (e as usa no sorteio). Vazio = não mostra. */
  finalists: string[];
  /** De onde vieram as vencedoras ("rubric:<id>", "robot"...); null = à mão. */
  source: string | null;
}

export interface TextSlide extends SlideBase {
  kind: "text";
  layout: TextLayout;
  kicker: string;
  body: string;
  /** Segunda coluna (two-cols) ou autoria (quote). */
  body2: string;
  image: string;
  /** Uma linha por clique, como o v-clicks do Slidev. */
  clicks: boolean;
  /** Contagem regressiva (countdown), em minutos. */
  minutes: number;
}

export type AwardsSlide = AwardSlide | TextSlide;

export interface AwardsDeck {
  layout: AwardLayout;
  suspense: Suspense;
  /** Segundos de suspense (contagem e revelação automática). */
  suspenseSec: number;
  /** Revela sozinho no fim do suspense. */
  autoReveal: boolean;
  transition: AwardTransition;
  palette: AwardPalette;
  confetti: boolean;
  slides: AwardsSlide[];
}

/** Onde a cerimônia está. `at` = quando entrou neste passo (relógio do servidor). */
export interface AwardsCursor {
  slideId: string;
  step: number;
  at: number;
}

export const AWARD_LAYOUTS: Record<AwardLayout, { label: string; hint: string }> = {
  spotlight: { label: "Holofote", hint: "Tudo escuro, um facho de luz e o nome no centro" },
  podium: { label: "Pódio", hint: "3º, 2º e 1º sobem nos degraus" },
  envelope: { label: "Envelope", hint: "O envelope abre e o cartão sobe" },
  split: { label: "Painel", hint: "Prêmio de um lado, colocações do outro" },
  poster: { label: "Cartaz", hint: "Letras enormes, de ponta a ponta" },
};

export const SUSPENSES: Record<Suspense, { label: string; hint: string }> = {
  drum: { label: "Rufar de tambores", hint: "Luz pulsando até você revelar" },
  countdown: { label: "Contagem", hint: "5, 4, 3, 2, 1" },
  shuffle: { label: "Sorteio de nomes", hint: "Os nomes giram até parar na vencedora" },
  none: { label: "Sem suspense", hint: "Revela no primeiro clique" },
};

export const AWARD_TRANSITIONS: Record<AwardTransition, string> = { fade: "Fusão", slide: "Deslizar", zoom: "Zoom", wipe: "Cortina", none: "Corte seco" };
export const PALETTES: Record<AwardPalette, string> = {
  event: "Do evento",
  gala: "Gala (dourado)",
  light: "Clara",
  bioglow: "BIOGLOW (mata à noite)",
  biobuzz: "BIOBUZZ (colmeia)",
  unearthed: "UNEARTHED (escavação)",
  decode: "DECODE (símbolos)",
  rebuilt: "REBUILT (pedra e obra)",
  submerged: "SUBMERGED (fundo do mar)",
};

export const TEXT_LAYOUTS: Record<TextLayout, { label: string; title: string; body: string }> = {
  cover: { label: "Capa", title: "Cerimônia de premiação", body: "{evento}" },
  section: { label: "Abertura de bloco", title: "Prêmios técnicos", body: "" },
  statement: { label: "Frase de impacto", title: "Preparem os aplausos", body: "" },
  default: { label: "Título e texto", title: "Antes de começar", body: "- Primeiro item\n- Segundo item" },
  "two-cols": { label: "Duas colunas", title: "Obrigado", body: "**Juízes**\nNome\nNome" },
  image: { label: "Imagem e texto", title: "", body: "" },
  quote: { label: "Citação", title: "", body: "Escreva a frase aqui" },
  teams: { label: "Mural das equipes", title: "Parabéns a todas as equipes", body: "" },
  countdown: { label: "Contagem regressiva", title: "Já vamos começar", body: "" },
  end: { label: "Encerramento", title: "Até a próxima", body: "{evento}" },
};

export const EMPTY_DECK: AwardsDeck = {
  layout: "spotlight",
  suspense: "drum",
  suspenseSec: 5,
  autoReveal: false,
  transition: "fade",
  palette: "event",
  confetti: true,
  slides: [],
};

export function newId() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => (b % 36).toString(36)).join("");
}

export function newAward(over: Partial<AwardSlide> = {}): AwardSlide {
  return { id: newId(), kind: "award", title: "Novo prêmio", description: "", layout: "default", suspense: "default", transition: "default", winners: [], finalists: [], source: null, notes: "", ...over };
}

export function newText(layout: TextLayout, over: Partial<TextSlide> = {}): TextSlide {
  const d = TEXT_LAYOUTS[layout];
  return { id: newId(), kind: "text", layout, kicker: "", title: d.title, body: d.body, body2: layout === "two-cols" ? "**Voluntários**\nNome\nNome" : "", image: "", clicks: false, minutes: 5, transition: "default", notes: "", ...over };
}

export const newWinner = (place: Place, over: Partial<AwardWinner> = {}): AwardWinner => ({ id: newId(), place, teamId: null, name: "", note: "", ...over });

/* ----------------------------------------------------------- limpeza */

const oneOf = <T,>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
const keys = <K extends string>(o: Record<K, unknown>) => Object.keys(o) as K[];
const line = (v: unknown, max: number) => (typeof v === "string" ? v : "").replace(/\s+/g, " ").trim().slice(0, max);
const block = (v: unknown, max: number) => (typeof v === "string" ? v : "").replace(/\r\n?/g, "\n").replace(/[^\S\n]+/g, " ").slice(0, max).trimEnd();
const int = (v: unknown, min: number, max: number, fallback: number) => {
  const n = typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};
const isId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9]{4,16}$/.test(v);
const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

/** Imagem: só https, sem caracteres que escapem de um atributo ou url(). */
export function imageUrl(v: unknown): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (!/^https:\/\//i.test(s) || !URL.canParse(s)) return "";
  const href = new URL(s).href.replace(/["'()\\<>\s]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`);
  return href.length <= 500 ? href : "";
}

function sanitizeWinner(raw: unknown): AwardWinner {
  const r = (raw ?? {}) as Partial<AwardWinner>;
  const teamId = typeof r.teamId === "string" && UUID.test(r.teamId) ? r.teamId : null;
  return { id: isId(r.id) ? r.id : newId(), place: oneOf(r.place, [1, 2, 3] as const, 1), teamId, name: teamId ? "" : line(r.name, 80), note: line(r.note, 60) };
}

function sanitizeSlide(raw: unknown): AwardsSlide {
  const r = (raw ?? {}) as Partial<AwardSlide> & Partial<TextSlide>;
  const base = {
    id: isId(r.id) ? r.id : newId(),
    title: line(r.title, 120),
    notes: block(r.notes, 1000),
    transition: oneOf(r.transition, ["default", ...keys(AWARD_TRANSITIONS)] as const, "default"),
  };
  if ((raw as { kind?: unknown } | null)?.kind === "award") {
    return {
      ...base,
      kind: "award",
      layout: oneOf(r.layout as AwardSlide["layout"], ["default", ...keys(AWARD_LAYOUTS)] as const, "default"),
      suspense: oneOf(r.suspense, ["default", ...keys(SUSPENSES)] as const, "default"),
      description: line(r.description, 200),
      winners: (Array.isArray(r.winners) ? r.winners : []).slice(0, MAX_WINNERS).map(sanitizeWinner),
      finalists: [...new Set((Array.isArray(r.finalists) ? r.finalists : []).filter((x): x is string => typeof x === "string" && UUID.test(x)))].slice(0, 24),
      source: typeof r.source === "string" && /^[a-z]+(:[0-9a-f-]{1,40})?$/i.test(r.source) ? r.source : null,
    };
  }
  return {
    ...base,
    kind: "text",
    layout: oneOf(r.layout as TextLayout, keys(TEXT_LAYOUTS), "default"),
    kicker: line(r.kicker, 60),
    body: block(r.body, 1200),
    body2: block(r.body2, 1200),
    image: imageUrl(r.image),
    clicks: !!r.clicks,
    minutes: int(r.minutes, 1, 60, 5),
  };
}

export function sanitizeDeck(raw: unknown): AwardsDeck {
  const r = (raw ?? {}) as Partial<AwardsDeck>;
  const seen = new Set<string>();
  const d = EMPTY_DECK;
  return {
    layout: oneOf(r.layout, keys(AWARD_LAYOUTS), d.layout),
    suspense: oneOf(r.suspense, keys(SUSPENSES), d.suspense),
    suspenseSec: int(r.suspenseSec, 3, 30, d.suspenseSec),
    autoReveal: !!r.autoReveal,
    transition: oneOf(r.transition, keys(AWARD_TRANSITIONS), d.transition),
    palette: oneOf(r.palette, keys(PALETTES), d.palette),
    confetti: r.confetti === undefined ? d.confetti : !!r.confetti,
    slides: (Array.isArray(r.slides) ? r.slides : [])
      .slice(0, MAX_SLIDES)
      .map(sanitizeSlide)
      .filter((s) => !seen.has(s.id) && !!seen.add(s.id)),
  };
}

export function sanitizeCursor(raw: unknown): AwardsCursor | null {
  const r = raw as Partial<AwardsCursor> | null;
  if (!r || typeof r !== "object" || !isId(r.slideId)) return null;
  return { slideId: r.slideId, step: int(r.step, 0, 200, 0), at: Math.max(0, Number(r.at) || 0) };
}

/* ------------------------------------------------------------- passos */

export type AwardStep =
  | { phase: "intro" }
  | { phase: "suspense"; place: Place }
  | { phase: "reveal"; place: Place }
  | { phase: "text"; shown: number };

export const slideSuspense = (deck: AwardsDeck, s: AwardSlide): Suspense => (s.suspense === "default" ? deck.suspense : s.suspense);
export const slideLayout = (deck: AwardsDeck, s: AwardSlide): AwardLayout => (s.layout === "default" ? deck.layout : s.layout);

/** Vencedoras que contam: equipe escolhida ou nome digitado. */
export const filledWinners = (s: AwardSlide) => s.winners.filter((w) => w.teamId || w.name);

/** Colocações na ordem em que são reveladas: 3º, 2º, 1º. */
export function placesOf(s: AwardSlide): Place[] {
  return ([3, 2, 1] as const).filter((p) => filledWinners(s).some((w) => w.place === p));
}

const lines = (body: string) => body.split("\n").filter((l) => l.trim());

/** Cada item é um clique do apresentador. Suspense só na última colocação. */
export function stepsOf(deck: AwardsDeck, s: AwardsSlide): AwardStep[] {
  if (s.kind === "text") {
    const n = lines(s.body).length + (s.layout === "two-cols" ? lines(s.body2).length : 0);
    if (!s.clicks || n === 0 || s.layout === "quote" || s.layout === "teams") return [{ phase: "text", shown: Infinity }];
    return Array.from({ length: n + 1 }, (_, i) => ({ phase: "text" as const, shown: i }));
  }
  const out: AwardStep[] = [{ phase: "intro" }];
  const places = placesOf(s);
  places.forEach((place, i) => {
    if (i === places.length - 1 && slideSuspense(deck, s) !== "none") out.push({ phase: "suspense", place });
    out.push({ phase: "reveal", place });
  });
  return out;
}

export interface Position {
  slideId: string;
  step: number;
}

/** Próximo (ou anterior) passo; voltar cai no último passo do slide anterior. */
export function move(deck: AwardsDeck, pos: Position, dir: 1 | -1): Position | null {
  const i = deck.slides.findIndex((s) => s.id === pos.slideId);
  if (i < 0) return deck.slides[0] ? { slideId: deck.slides[0].id, step: 0 } : null;
  const step = pos.step + dir;
  if (step >= 0 && step < stepsOf(deck, deck.slides[i]).length) return { slideId: pos.slideId, step };
  const next = deck.slides[i + dir];
  return next ? { slideId: next.id, step: dir === 1 ? 0 : stepsOf(deck, next).length - 1 } : null;
}

export function moveSlide(deck: AwardsDeck, from: number, to: number): AwardsDeck {
  if (from === to || from < 0 || to < 0 || from >= deck.slides.length || to >= deck.slides.length) return deck;
  const slides = [...deck.slides];
  slides.splice(to, 0, ...slides.splice(from, 1));
  return { ...deck, slides };
}

/* ------------------------------------------------- o que o telão vê */

export interface AwardTeam {
  id: string;
  name: string;
  number: string | null;
  organization: string | null;
}

export interface ShownWinner {
  id: string;
  place: Place;
  name: string;
  sub: string | null;
  note: string;
}

interface ViewBase {
  slideId: string;
  step: number;
  at: number;
  transition: AwardTransition;
  palette: AwardPalette;
  title: string;
}

export interface AwardView extends ViewBase {
  kind: "award";
  layout: AwardLayout;
  phase: "intro" | "suspense" | "reveal";
  /** Posição deste prêmio entre os prêmios da cerimônia. */
  number: number;
  total: number;
  description: string;
  /** Colocações que este prêmio tem (sem dizer de quem são). */
  places: Place[];
  /** Colocação em suspense ou recém-revelada. */
  place: Place | null;
  shown: ShownWinner[];
  suspense: Suspense;
  suspenseSec: number;
  /** Finalistas ainda no páreo, em ordem alfabética. */
  finalists: string[];
  /** Nomes que giram no sorteio. */
  pool: string[];
  confetti: boolean;
}

export interface TextView extends ViewBase {
  kind: "text";
  layout: TextLayout;
  kicker: string;
  body: string;
  body2: string;
  image: string;
  /** Fim da contagem regressiva (ms, relógio do servidor). */
  until: number | null;
  teams: string[];
}

export type AwardsView = AwardView | TextView;

export function awardsView(deck: AwardsDeck, cursor: AwardsCursor | null, teams: AwardTeam[], eventName: string, showDetails = true): AwardsView | null {
  const slide = cursor && deck.slides.find((s) => s.id === cursor.slideId);
  if (!cursor || !slide) return null;
  const steps = stepsOf(deck, slide);
  const index = Math.min(cursor.step, steps.length - 1);
  const step = steps[index];
  const fill = (t: string) => t.replaceAll("{evento}", eventName);
  const base: ViewBase = {
    slideId: slide.id,
    step: index,
    at: cursor.at,
    transition: slide.transition === "default" ? deck.transition : slide.transition,
    palette: deck.palette,
    title: fill(slide.title),
  };
  const byName = (a: string, b: string) => a.localeCompare(b, "pt-BR");

  if (slide.kind === "text") {
    const shown = step.phase === "text" ? step.shown : Infinity;
    const first = lines(slide.body);
    const cut = (l: string[], n: number) => (n >= l.length ? l : l.slice(0, Math.max(0, n)));
    const whole = shown === Infinity;
    return {
      ...base,
      kind: "text",
      layout: slide.layout,
      kicker: fill(slide.kicker),
      body: fill(whole ? slide.body : cut(first, shown).join("\n")),
      body2: fill(whole ? slide.body2 : cut(lines(slide.body2), shown - first.length).join("\n")),
      image: slide.image,
      until: slide.layout === "countdown" ? cursor.at + slide.minutes * 60_000 : null,
      teams: slide.layout === "teams" ? teams.map((t) => t.name).sort(byName) : [],
    };
  }

  const team = new Map(teams.map((t) => [t.id, t]));
  const nameOf = (w: AwardWinner) => (w.teamId ? (team.get(w.teamId)?.name ?? "Equipe removida") : w.name);
  const places = placesOf(slide);
  const place = step.phase === "suspense" || step.phase === "reveal" ? step.place : null;
  const phase = step.phase === "text" ? "intro" : step.phase;
  const revealed = (p: Place) => place !== null && (p > place || (p === place && phase === "reveal"));
  const winners = filledWinners(slide);
  const out = new Set(winners.filter((w) => revealed(w.place)).map(nameOf));
  // Quem ainda será revelada entra na lista de finalistas: se faltasse, a
  // ausência entregaria o resultado.
  const finalists = slide.finalists.length
    ? [...new Set([...slide.finalists.flatMap((id) => team.get(id)?.name ?? []), ...winners.map(nameOf)])].filter((n) => !out.has(n)).sort(byName)
    : [];
  // Com menos de 2 finalistas no páreo, o sorteio usa todas as equipes.
  const pool = finalists.length >= 2 ? finalists : teams.map((t) => t.name).filter((n) => !out.has(n)).sort(byName);
  const awards = deck.slides.filter((s) => s.kind === "award");
  return {
    ...base,
    kind: "award",
    layout: slideLayout(deck, slide),
    phase,
    number: awards.indexOf(slide) + 1,
    total: awards.length,
    description: fill(slide.description),
    places,
    place,
    shown: winners
      .filter((w) => revealed(w.place))
      .sort((a, b) => a.place - b.place)
      .map((w) => {
        const t = w.teamId ? team.get(w.teamId) : null;
        return { id: w.id, place: w.place, name: nameOf(w), sub: (showDetails && t && [t.number && `#${t.number}`, t.organization].filter(Boolean).join(" · ")) || null, note: w.note };
      }),
    suspense: slideSuspense(deck, slide),
    suspenseSec: deck.suspenseSec,
    finalists: finalists.length >= 2 ? finalists : [],
    pool: phase === "suspense" && slideSuspense(deck, slide) === "shuffle" ? pool.slice(0, 40) : [],
    confetti: deck.confetti && phase === "reveal" && place === places[places.length - 1],
  };
}

/* ------------------------------------------------------- conferência */

export interface DeckIssue {
  slideId: string;
  level: "error" | "info";
  text: string;
}

/** O que conferir antes de subir ao palco. */
export function checkDeck(deck: AwardsDeck, teams: AwardTeam[]): DeckIssue[] {
  const issues: DeckIssue[] = [];
  const names = new Map(teams.map((t) => [t.id, t.name]));
  const firsts = new Map<string, string>();
  for (const s of deck.slides) {
    if (s.kind !== "award") continue;
    const title = s.title || "Prêmio sem nome";
    const winners = filledWinners(s);
    if (!winners.length) issues.push({ slideId: s.id, level: "error", text: `${title}: falta escolher a vencedora.` });
    if (winners.some((w) => w.teamId && !names.has(w.teamId))) issues.push({ slideId: s.id, level: "error", text: `${title}: uma equipe premiada foi apagada do evento.` });
    for (const p of [1, 2, 3] as const) if (winners.filter((w) => w.place === p).length > 1) issues.push({ slideId: s.id, level: "info", text: `${title}: empate no ${p}º lugar, as equipes aparecem juntas.` });
    for (const w of winners) {
      if (w.place !== 1 || !w.teamId || !names.has(w.teamId)) continue;
      const before = firsts.get(w.teamId);
      if (before) issues.push({ slideId: s.id, level: "info", text: `${names.get(w.teamId)} vence ${before} e ${title}. Confira se o regulamento permite.` });
      else firsts.set(w.teamId, title);
    }
  }
  return issues;
}
