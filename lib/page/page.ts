/** Página pública do evento (/evento/SLUG): configuração e limpeza. Puro. */

export const PAGE_SECTIONS = {
  teams: { label: "Equipes confirmadas", hint: "Nome, número e escola." },
  schedule: { label: "Programação", hint: "Link para o cronograma, se ele estiver publicado." },
  agenda: { label: "Agora e a seguir", hint: "Cada família escolhe a equipe e vê só os horários dela. Usa o cronograma publicado." },
  calls: { label: "Equipes chamadas", hint: "As chamadas feitas na Fila, por até 20 minutos." },
  live: { label: "Acompanhar ao vivo", hint: "Com o evento ao vivo, leva à classificação." },
  conduct: { label: "Código de conduta", hint: "O texto da área Conduta, se estiver ligado." },
  sponsors: { label: "Patrocinadores", hint: "Os mesmos do Creator, em Celular." },
  prizes: { label: "Prêmios em disputa", hint: "Nome e descrição de cada prêmio, sem vencedoras." },
  result: { label: "Resultado final", hint: "Os 3 primeiros, só depois de encerrar o evento." },
  winners: { label: "Vencedoras dos prêmios", hint: "As decididas em Prêmios, só depois de encerrar o evento." },
} as const;
export type PageSection = keyof typeof PAGE_SECTIONS;

/** Blocos do corpo da página, na ordem que a organização escolher. */
export const PAGE_BLOCKS = { agenda: "Agora e a seguir", result: "Resultado e prêmios", about: "Sobre", info: "Bom saber", map: "Planta", gallery: "Fotos", faq: "Dúvidas", teams: "Equipes", conduct: "Código de conduta" } as const;
export type PageBlock = keyof typeof PAGE_BLOCKS;
export const BLOCK_ORDER = Object.keys(PAGE_BLOCKS) as PageBlock[];

export interface PageNotice {
  id: string;
  text: string;
  at: number;
}
export interface PageConfig {
  /** Avisos do dia, do mais novo para o mais antigo. */
  notices: PageNotice[];
  /** Estacionamento, comida, acessibilidade... */
  info: { label: string; text: string }[];
  gallery: { url: string; alt: string }[];
  order: PageBlock[];
  tagline: string;
  about: string;
  cover: string | null;
  coverAlt: string;
  mapUrl: string | null;
  organizer: string;
  contact: string;
  faq: { q: string; a: string }[];
  links: { label: string; url: string }[];
  show: Record<PageSection, boolean>;
}
export const PAGE_LIMITS = { faq: 12, links: 8, notices: 6, info: 10, gallery: 9 } as const;

export const DEFAULT_PAGE: PageConfig = {
  notices: [],
  info: [],
  gallery: [],
  order: BLOCK_ORDER,
  tagline: "",
  about: "",
  cover: null,
  coverAlt: "",
  mapUrl: null,
  organizer: "",
  contact: "",
  faq: [],
  links: [],
  // O resultado começa escondido: publicar sozinho poderia entregar a premiação.
  show: { teams: true, schedule: true, agenda: true, calls: true, live: true, conduct: true, sponsors: true, prizes: false, result: false, winners: false },
};

const line = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
const block = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, max);

/** Endereço https, ou null se vazio. Lança dizendo qual campo corrigir. */
export function httpsUrl(v: unknown, what: string): string | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  if (!/^https:\/\//i.test(s) || !URL.canParse(s) || s.length > 500) throw new Error(`Confira ${what}: o endereço precisa começar com https://`);
  return new URL(s).href;
}

/** Bloco repetido ou desconhecido sai; bloco que faltou entra no fim. */
export function cleanOrder(raw: unknown): PageBlock[] {
  const known = (Array.isArray(raw) ? raw : []).filter((x): x is PageBlock => BLOCK_ORDER.includes(x));
  return [...new Set([...known, ...BLOCK_ORDER])];
}

export function sanitizePage(raw: unknown): PageConfig {
  const r = (raw ?? {}) as Partial<PageConfig>;
  const show = { ...DEFAULT_PAGE.show };
  for (const k of Object.keys(show) as PageSection[]) if (typeof r.show?.[k] === "boolean") show[k] = r.show[k];
  return {
    notices: (Array.isArray(r.notices) ? r.notices : [])
      .map((x) => ({ id: /^[a-z0-9-]{4,40}$/i.test(String(x?.id)) ? String(x.id) : crypto.randomUUID(), text: line(x?.text, 240), at: Number.isFinite(Number(x?.at)) ? Math.min(Date.now(), Math.max(0, Number(x.at))) : Date.now() }))
      .filter((x) => x.text)
      .sort((a, b) => b.at - a.at)
      .slice(0, PAGE_LIMITS.notices),
    info: (Array.isArray(r.info) ? r.info : [])
      .map((x) => ({ label: line(x?.label, 60), text: block(x?.text, 400) }))
      .filter((x) => x.label && x.text)
      .slice(0, PAGE_LIMITS.info),
    gallery: (Array.isArray(r.gallery) ? r.gallery : [])
      .map((x, i) => ({ url: httpsUrl(x?.url, `a foto ${i + 1}`), alt: line(x?.alt, 160) }))
      .filter((x): x is { url: string; alt: string } => !!x.url)
      .slice(0, PAGE_LIMITS.gallery),
    order: cleanOrder(r.order),
    tagline: line(r.tagline, 140),
    about: block(r.about, 3000),
    cover: httpsUrl(r.cover, "a imagem de capa"),
    coverAlt: line(r.coverAlt, 160),
    mapUrl: httpsUrl(r.mapUrl, "o link do mapa"),
    organizer: line(r.organizer, 80),
    contact: line(r.contact, 120),
    faq: (Array.isArray(r.faq) ? r.faq : [])
      .map((x) => ({ q: line(x?.q, 160), a: block(x?.a, 800) }))
      .filter((x) => x.q && x.a)
      .slice(0, PAGE_LIMITS.faq),
    links: (Array.isArray(r.links) ? r.links : [])
      .map((x) => ({ label: line(x?.label, 60), url: httpsUrl(x?.url, `o link “${line(x?.label, 60)}”`) }))
      .filter((x): x is { label: string; url: string } => !!x.label && !!x.url)
      .slice(0, PAGE_LIMITS.links),
    show,
  };
}
