import { filledWinners, placesOf, slideSuspense, type AwardsDeck, type AwardTeam, type AwardTransition, type TextSlide } from "./awards";

/**
 * Exporta a cerimônia para um arquivo do Slidev (https://sli.dev): serve de
 * plano B sem internet e para quem quer continuar editando em Markdown.
 * O arquivo contém as vencedoras, então é material da organização.
 */

const TRANSITION: Record<AwardTransition, string> = { fade: "fade", slide: "slide-left", zoom: "view-transition", wipe: "slide-up", none: "none" };
const PLACE = { 1: "1º lugar", 2: "2º lugar", 3: "3º lugar" } as const;

/** Texto livre → HTML seguro dentro do Markdown: não vira tag, separador de slide nem {{ expressão }} do Vue. */
const esc = (t: string) => t.replace(/[&<>{}#*_`[\]|\\-]/g, (c) => `&#${c.charCodeAt(0)};`);
const inline = (t: string) =>
  t
    .split(/(\*\*[^*]+\*\*|\*[^*]+\*)/)
    .map((p) => (/^\*\*[^*]+\*\*$/.test(p) ? `<strong>${esc(p.slice(2, -2))}</strong>` : /^\*[^*]+\*$/.test(p) ? `<em>${esc(p.slice(1, -1))}</em>` : esc(p)))
    .join("");
const yaml = (o: Record<string, string | boolean>) => ["---", ...Object.entries(o).map(([k, v]) => `${k}: ${typeof v === "string" ? JSON.stringify(v) : v}`), "---"].join("\n");
const note = (t: string) => (t.trim() ? `\n\n<!--\n${t.replace(/--+>?/g, "–")}\n-->` : "");

function body(text: string, clicks: boolean) {
  return text
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => {
      const li = /^\s*(?:[-•]|\d+[.)])\s+(.*)$/.exec(l);
      return `<div${clicks ? " v-click" : ""} class="my-3 text-xl">${li ? "• " : ""}${inline(li ? li[1] : l)}</div>`;
    })
    .join("\n");
}

function textSlide(s: TextSlide, fill: (t: string) => string, teams: AwardTeam[]) {
  const title = s.title ? `# ${esc(fill(s.title))}` : "";
  const kicker = s.kicker ? `<div class="text-sm uppercase tracking-widest opacity-60">${esc(fill(s.kicker))}</div>` : "";
  const text = body(fill(s.body), s.clicks);
  const layout = { cover: "cover", section: "section", statement: "statement", default: "default", "two-cols": "two-cols", image: s.image ? "image-right" : "default", quote: "quote", teams: "center", countdown: "center", end: "end" }[s.layout];
  const parts = [kicker, title];
  if (s.layout === "quote") parts.splice(0, 2, `<div class="text-4xl leading-snug">“${inline(fill(s.body))}”</div>`, s.body2 && `<div class="mt-6 opacity-60">${esc(fill(s.body2))}</div>`);
  else if (s.layout === "teams") parts.push(`<div class="flex flex-wrap gap-3 justify-center">${teams.map((t) => `<span class="px-3 py-1 border rounded">${esc(t.name)}</span>`).join("")}</div>`);
  else parts.push(text);
  if (s.layout === "two-cols") parts.push("::right::", body(fill(s.body2), s.clicks));
  return { meta: { layout, ...(layout === "image-right" ? { image: s.image } : {}) }, content: parts.filter(Boolean).join("\n\n") };
}

export function toSlidev(deck: AwardsDeck, teams: AwardTeam[], eventName: string): string {
  const fill = (t: string) => t.replaceAll("{evento}", eventName);
  const names = new Map(teams.map((t) => [t.id, t.name]));
  const pages = deck.slides.map((s, i) => {
    const transition = TRANSITION[s.transition === "default" ? deck.transition : s.transition];
    let meta: Record<string, string | boolean>;
    let content: string;
    if (s.kind === "text") ({ meta, content } = textSlide(s, fill, teams));
    else {
      meta = { layout: "center", class: "text-center" };
      const places = placesOf(s);
      const reveal = places.map((p, k) => {
        const who = filledWinners(s).filter((w) => w.place === p).map((w) => `<div class="${p === 1 ? "text-6xl font-bold" : "text-3xl"}">${esc(w.teamId ? (names.get(w.teamId) ?? "Equipe removida") : w.name)}${w.note ? `<div class="text-xl opacity-60">${esc(w.note)}</div>` : ""}</div>`);
        // Cliques absolutos: o suspense some no mesmo clique em que a vencedora entra.
        const at = k + 1;
        const hold = k === places.length - 1 && slideSuspense(deck, s) !== "none";
        const drum = hold ? `<div v-click="[${at}, ${at + 1}]" class="text-3xl animate-pulse">Rufem os tambores…</div>\n\n` : "";
        return `${drum}<div v-click="${hold ? at + 1 : at}" class="mt-6">\n<div class="text-sm uppercase tracking-widest opacity-60">${PLACE[p]}</div>\n${who.join("\n")}\n</div>`;
      });
      content = [`# ${esc(fill(s.title))}`, s.description && `<div class="opacity-70">${esc(fill(s.description))}</div>`, ...reveal].filter(Boolean).join("\n\n");
    }
    const head = i === 0 ? { theme: "default", title: `Premiação · ${eventName}`, colorSchema: deck.palette === "light" ? "light" : "dark", ...meta, transition } : { ...meta, transition };
    return `${yaml(head)}\n\n${content}${note(s.notes)}`;
  });
  return `${pages.join("\n\n")}\n`;
}
