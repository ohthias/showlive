import type { PageConfig } from "./page";
import type { PublicEvent } from "./store";

/** Aplica o rascunho do editor sobre os dados completos, escondendo o que está desligado. Só na prévia. */
export function composePreview(data: PublicEvent, { show, ...content }: PageConfig): PublicEvent {
  return {
    ...data,
    ...content,
    // Endereço ainda pela metade não deve virar imagem quebrada nem link morto.
    cover: ok(content.cover) ? content.cover : null,
    mapUrl: ok(content.mapUrl) ? content.mapUrl : null,
    gallery: content.gallery.filter((g) => ok(g.url)),
    links: content.links.filter((l) => l.label && ok(l.url)),
    faq: content.faq.filter((f) => f.q && f.a),
    info: content.info.filter((i) => i.label && i.text),
    notices: content.notices.filter((n) => n.text),
    teams: show.teams ? data.teams : [],
    conduct: show.conduct ? data.conduct : null,
    scheduleSlug: show.schedule ? data.scheduleSlug : null,
    sponsors: show.sponsors ? data.sponsors : [],
    prizes: show.prizes ? data.prizes : [],
    result: show.result ? data.result : [],
    winners: show.winners ? data.winners : [],
    live: { ...data.live, liveCode: show.live ? data.live.liveCode : null, agenda: show.agenda ? data.live.agenda : null, calls: show.calls ? data.live.calls : [] },
  };
}
const ok = (u: string | null) => !!u && /^https:\/\//i.test(u) && URL.canParse(u);
