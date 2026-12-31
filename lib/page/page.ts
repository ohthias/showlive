/** Página pública do evento (/evento/SLUG): configuração e limpeza. Puro. */

export const PAGE_SECTIONS = {
  teams: { label: "Equipes confirmadas", hint: "Nome, número e escola." },
  schedule: { label: "Programação", hint: "Link para o cronograma, se ele estiver publicado." },
  live: { label: "Acompanhar ao vivo", hint: "Com o evento ao vivo, leva à classificação." },
  conduct: { label: "Código de conduta", hint: "O texto da área Conduta, se estiver ligado." },
  sponsors: { label: "Patrocinadores", hint: "Os mesmos do Creator, em Celular." },
  result: { label: "Resultado final", hint: "Os 3 primeiros, só depois de encerrar o evento." },
} as const;
export type PageSection = keyof typeof PAGE_SECTIONS;

export interface PageConfig {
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
export const PAGE_LIMITS = { faq: 12, links: 8 } as const;

export const DEFAULT_PAGE: PageConfig = {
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
  show: { teams: true, schedule: true, live: true, conduct: true, sponsors: true, result: false },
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

export function sanitizePage(raw: unknown): PageConfig {
  const r = (raw ?? {}) as Partial<PageConfig>;
  const show = { ...DEFAULT_PAGE.show };
  for (const k of Object.keys(show) as PageSection[]) if (typeof r.show?.[k] === "boolean") show[k] = r.show[k];
  return {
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
