import type { EventTheme } from "@/db/schema";
import { httpsUrl } from "./scenes";
import { DEFAULT_THEME, sanitizeTheme } from "./themes";

/**
 * Tela do visitante no celular (/e/CODIGO em tela pequena). É independente do
 * telão: tem as próprias seções, ordem e, se a organização quiser, o próprio
 * visual. Fica em events.theme.mobile (jsonb), então não há migração.
 */

export type SectionId = "welcome" | "timer" | "progress" | "camera" | "now" | "ranking" | "bracket" | "results" | "links" | "sponsors";

export const SECTIONS: Record<SectionId, { label: string; hint: string }> = {
  welcome: { label: "Boas-vindas", hint: "Texto livre: horários, local, regras" },
  timer: { label: "Cronômetro", hint: "Tempo da partida, igual ao do telão" },
  progress: { label: "Andamento das rodadas", hint: "Quantas equipes já jogaram" },
  camera: { label: "Transmissão", hint: "Só quando a câmera é por link e está ligada" },
  now: { label: "No telão agora", hint: "Qual cena está no ar" },
  ranking: { label: "Classificação", hint: "Lista completa com busca e “sua equipe”" },
  bracket: { label: "Playoffs", hint: "Aparece quando os playoffs começam" },
  results: { label: "Últimas notas", hint: "As notas mais recentes" },
  links: { label: "Links", hint: "Botões: Instagram, mapa, inscrição" },
  sponsors: { label: "Patrocinadores", hint: "Logos com link" },
};

export type MobileList = "cards" | "compact" | "podium";
export const MOBILE_LISTS: Record<MobileList, { label: string; hint: string }> = {
  cards: { label: "Cartões", hint: "Uma equipe por cartão, com todas as rodadas" },
  compact: { label: "Compacta", hint: "Uma linha por equipe" },
  podium: { label: "Pódio + lista", hint: "Top 3 em destaque, o resto em linhas" },
};

export interface MobileConfig {
  /** "tv" usa o visual do telão; "own" usa `theme`. */
  look: "tv" | "own";
  theme: EventTheme | null;
  /** Vazio = nome do evento. */
  title: string;
  showLogo: boolean;
  welcome: string;
  /** Tudo numa página ou barra de abas embaixo. */
  nav: "scroll" | "tabs";
  list: MobileList;
  sections: { id: SectionId; on: boolean }[];
  links: { label: string; url: string }[];
  sponsors: { name: string; image: string; url: string }[];
  /** Tela cheia a cada nota nova, como no telão. */
  celebrate: boolean;
}

export const MAX_LINKS = 6;
export const MAX_SPONSORS = 12;

const IDS = Object.keys(SECTIONS) as SectionId[];
const ON_BY_DEFAULT: SectionId[] = ["progress", "camera", "ranking", "bracket"];

/** Padrão: o que o celular já mostrava antes do Creator. */
export function defaultMobile(settings: { showTimer: boolean; showTicker: boolean }): MobileConfig {
  return {
    look: "tv",
    theme: null,
    title: "",
    showLogo: true,
    welcome: "",
    nav: "scroll",
    list: "cards",
    sections: IDS.map((id) => ({ id, on: id === "timer" ? settings.showTimer : id === "results" ? settings.showTicker : ON_BY_DEFAULT.includes(id) })),
    links: [],
    sponsors: [],
    celebrate: true,
  };
}

const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
const line = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);

export function sanitizeMobile(raw: unknown, settings: { showTimer: boolean; showTicker: boolean }): MobileConfig {
  const base = defaultMobile(settings);
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<MobileConfig>;
  const seen = new Set<SectionId>();
  const sections: MobileConfig["sections"] = [];
  for (const x of list(r.sections)) {
    const id = x.id as SectionId;
    if (!IDS.includes(id) || seen.has(id)) continue;
    seen.add(id);
    sections.push({ id, on: !!x.on });
  }
  // Seção criada numa versão mais nova entra no fim, desligada.
  for (const id of IDS) if (!seen.has(id)) sections.push({ id, on: r.sections ? false : base.sections.find((s) => s.id === id)!.on });
  return {
    look: oneOf(r.look, ["tv", "own"] as const, "tv"),
    theme: r.theme ? sanitizeTheme(r.theme, DEFAULT_THEME) : null,
    title: line(r.title, 60),
    showLogo: r.showLogo === undefined ? true : !!r.showLogo,
    welcome: String(r.welcome ?? "").replace(/[^\S\n]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 600),
    nav: oneOf(r.nav, ["scroll", "tabs"] as const, "scroll"),
    list: oneOf(r.list, Object.keys(MOBILE_LISTS) as MobileList[], "cards"),
    sections,
    links: list(r.links)
      .map((l) => ({ label: line(l.label, 40), url: httpsUrl(l.url) }))
      .filter((l) => l.url)
      .slice(0, MAX_LINKS),
    sponsors: list(r.sponsors)
      .map((s) => ({ name: line(s.name, 60), image: httpsUrl(s.image), url: httpsUrl(s.url) }))
      .filter((s) => s.image || s.name)
      .slice(0, MAX_SPONSORS),
    celebrate: r.celebrate === undefined ? true : !!r.celebrate,
  };
}

/** Visual final do celular. */
export function mobileTheme(tv: EventTheme, mobile: MobileConfig): EventTheme {
  return mobile.look === "own" && mobile.theme ? { ...mobile.theme, logoUrl: mobile.theme.logoUrl || tv.logoUrl } : tv;
}
