/**
 * Discursos do evento: texto, variáveis, marcações e o que sai do hub.
 * Funções puras, usadas no servidor, no editor, na folha e na tela de leitura.
 *
 * O texto é simples: linha em branco separa parágrafos, **negrito** marca
 * ênfase e [colchetes] viram orientação para quem lê ("[pausa]").
 */

export const SPEECH_LIMITS = { perEvent: 80, title: 80, body: 6000, short: 80, tip: 300 } as const;

export type SpeechKind = "general" | "award";

export interface SpeechInput {
  kind: SpeechKind;
  title: string;
  /** Nome do prêmio, para {premio}. */
  award: string;
  /** Quem lê, para {apresentador}. */
  speaker: string;
  /** Uma ou mais, separadas por vírgula. Sigilosa até `reveal`. */
  winner: string;
  /** O link de leitura mostra a vencedora. */
  reveal: boolean;
  /** Orientação para quem lê: aparece no link e na folha, não é lida. */
  tip: string;
  body: string;
}

export interface Speech extends SpeechInput {
  id: string;
  slug: string;
  shared: boolean;
  version: number;
}

export interface SpeechContext {
  event: string;
  season: string;
  teams: number;
}

export const VARIABLES: { id: string; label: string; awardOnly?: boolean }[] = [
  { id: "evento", label: "Nome do evento" },
  { id: "temporada", label: "Temporada ou desafio" },
  { id: "equipes", label: "Quantidade de equipes" },
  { id: "apresentador", label: "Quem lê" },
  { id: "premio", label: "Nome do prêmio", awardOnly: true },
  { id: "vencedora", label: "Vencedora", awardOnly: true },
];

export const CUES = ["pausa", "aplausos", "olhe para o público", "chame ao palco"];

/* ------------------------------------------------------------- limpeza */

const line = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export function sanitizeSpeech(raw: Partial<SpeechInput>): SpeechInput {
  const kind = raw.kind === "award" ? "award" : "general";
  return {
    kind,
    title: line(raw.title, SPEECH_LIMITS.title),
    award: kind === "award" ? line(raw.award, SPEECH_LIMITS.short) : "",
    speaker: line(raw.speaker, SPEECH_LIMITS.short),
    winner: kind === "award" ? line(raw.winner, 200) : "",
    reveal: kind === "award" && raw.reveal === true,
    tip: line(raw.tip, SPEECH_LIMITS.tip),
    body: String(raw.body ?? "")
      .replace(/\r\n?/g, "\n")
      .replace(/[^\S\n]+/g, " ")
      .replace(/ *\n */g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
      .slice(0, SPEECH_LIMITS.body),
  };
}

/* ----------------------------------------------------------- variáveis */

export const WINNER_HIDDEN = "[leia o nome no envelope]";
export const WINNER_BLANK = "____________________";

export const winnerNames = (winner: string) => winner.split(",").map((w) => w.trim()).filter(Boolean);
const joined = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} e ${names.at(-1)}` : (names[0] ?? ""));

export interface ReadySpeech {
  id: string;
  kind: SpeechKind;
  title: string;
  award: string;
  speaker: string;
  tip: string;
  body: string;
}

/**
 * Troca as variáveis. `winner` diz o que fazer com a vencedora: mostrar,
 * esconder (link) ou deixar a linha para preencher à mão (folha). Fora de
 * "show", o nome some também de onde tiver sido digitado direto.
 */
export function readySpeech(s: Speech, ctx: SpeechContext, winner: "show" | "hide" | "blank"): ReadySpeech {
  const names = winnerNames(s.winner);
  const mask = winner === "hide" ? WINNER_HIDDEN : WINNER_BLANK;
  const values: Record<string, string> = {
    evento: ctx.event,
    temporada: ctx.season,
    equipes: String(ctx.teams),
    apresentador: s.speaker || WINNER_BLANK,
    premio: s.award || s.title,
    vencedora: winner === "show" && names.length ? joined(names) : winner === "show" ? WINNER_BLANK : mask,
  };
  const fill = (t: string) => {
    let safe = t;
    if (winner !== "show")
      // Do maior para o menor: "Alfa Jr" antes de "Alfa".
      for (const n of [...names].sort((a, b) => b.length - a.length))
        safe = safe.replace(new RegExp(`(?<![\\p{L}\\p{N}])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "giu"), "{vencedora}");
    return safe.replace(/\{(\w+)\}/g, (all, k: string) => (Object.hasOwn(values, k) ? values[k] : all));
  };
  return { id: s.id, kind: s.kind, title: fill(s.title), award: fill(s.award), speaker: fill(s.speaker), tip: fill(s.tip), body: fill(s.body) };
}

/* ----------------------------------------------------------- marcações */

export interface Word {
  t: string;
  b?: boolean;
  /** Orientação no meio da frase. */
  cue?: boolean;
}
export type Block = { type: "p"; words: Word[]; more?: boolean } | { type: "cue"; text: string };

/** Parágrafos e orientações. Uma linha só com [texto] vira uma orientação à parte. */
export function parseBody(body: string): Block[] {
  const out: Block[] = [];
  for (const para of body.split(/\n\s*\n/)) {
    let words: Word[] = [];
    const flush = () => {
      if (words.length) out.push({ type: "p", words });
      words = [];
    };
    for (const l of para.split("\n")) {
      const only = l.trim().match(/^\[([^\]]+)\]$/);
      if (only) {
        flush();
        out.push({ type: "cue", text: only[1] });
        continue;
      }
      for (const part of l.split(/(\*\*[^*]+\*\*|\[[^\]]+\])/)) {
        const bold = part.match(/^\*\*(.+)\*\*$/);
        const cue = part.match(/^\[(.+)\]$/);
        if (cue) words.push({ t: cue[1], cue: true });
        else {
          // Sem espaço antes: pontuação que encosta no trecho anterior ("**Alfa**!").
          const text = bold ? bold[1] : part;
          const glue = !bold && /^\S/.test(part) && words.length > 0 && /^[,.;:!?)”]/.test(part);
          text.split(/\s+/).filter(Boolean).forEach((t, i) => {
            if (i === 0 && glue) words[words.length - 1] = { ...words[words.length - 1], t: words[words.length - 1].t + t };
            else words.push(bold ? { t, b: true } : { t });
          });
        }
      }
    }
    flush();
  }
  return out;
}

/** Tempo de leitura em voz alta, em segundos: 130 palavras/min mais as pausas. */
export function readingSeconds(body: string): number {
  let words = 0;
  let extra = 0;
  const cue = (t: string) => (extra += /aplauso/i.test(t) ? 8 : /palco/i.test(t) ? 15 : 3);
  for (const b of parseBody(body)) {
    if (b.type === "cue") cue(b.text);
    else for (const w of b.words) if (w.cue) cue(w.t); else words++;
  }
  return Math.round((words / 130) * 60 + extra);
}

export function readingLabel(sec: number) {
  if (!sec) return "0 min";
  if (sec < 60) return `${Math.max(5, Math.round(sec / 5) * 5)} s`;
  const m = Math.floor(sec / 60);
  const s = Math.round((sec % 60) / 10) * 10;
  return s === 60 ? `${m + 1} min` : s ? `${m} min ${s} s` : `${m} min`;
}

/* ---------------------------------------------------------- impressão */

export const ARTS = {
  trophy: "Troféu",
  gears: "Engrenagens",
  circuit: "Circuito",
  confetti: "Confete",
  hive: "Favos",
  waves: "Ondas",
  image: "Imagem própria",
} as const;
export type ArtId = keyof typeof ARTS;

export interface SpeechPrint {
  art: ArtId;
  /** Link https da imagem própria. */
  image: string;
  /** back = no verso · behind = suave, atrás do texto · none */
  side: "back" | "behind" | "none";
  /** Cores do evento ou versão clara, que gasta menos tinta. */
  ink: "event" | "light";
  /** Letra do texto, em pontos. */
  size: 12 | 14 | 16;
  /** a5 = uma por folha · a4 = duas A5 por folha A4, para cortar ao meio. */
  paper: "a5" | "a4";
}

export const DEFAULT_PRINT: SpeechPrint = { art: "trophy", image: "", side: "back", ink: "event", size: 14, paper: "a5" };

export function sanitizePrint(raw: Partial<SpeechPrint> | null | undefined): SpeechPrint {
  const r = raw ?? {};
  const one = <T,>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
  const image = String(r.image ?? "").trim().slice(0, 500);
  return {
    art: one(r.art, Object.keys(ARTS) as ArtId[], DEFAULT_PRINT.art),
    image: /^https:\/\/[^\s"'()\\]+$/i.test(image) ? image : "",
    side: one(r.side, ["back", "behind", "none"] as const, DEFAULT_PRINT.side),
    ink: one(r.ink, ["event", "light"] as const, DEFAULT_PRINT.ink),
    size: one(r.size, [12, 14, 16] as const, DEFAULT_PRINT.size),
    paper: one(r.paper, ["a5", "a4"] as const, DEFAULT_PRINT.paper),
  };
}

/**
 * Ordem das meias folhas numa A4 deitada, frente e verso. Virando pela borda
 * curta, o verso da metade esquerda sai na direita: por isso ele vai trocado.
 */
export function a4Sheets<T>(cards: T[], back: boolean): { side: "front" | "back"; left: T | null; right: T | null }[] {
  const out: { side: "front" | "back"; left: T | null; right: T | null }[] = [];
  for (let i = 0; i < cards.length; i += 2) {
    const [a, b] = [cards[i], cards[i + 1] ?? null];
    out.push({ side: "front", left: a, right: b });
    if (back) out.push({ side: "back", left: b, right: a });
  }
  return out;
}

export interface SpeechColors {
  bg: string;
  accent: string;
  text: string;
  second: string;
}
