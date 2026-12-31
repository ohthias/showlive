"use client";

import "@/app/speech.css";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { a4Sheets, parseBody, readingLabel, readingSeconds, type Block, type ReadySpeech, type SpeechColors, type SpeechPrint, type Word } from "@/lib/speeches/speech";
import { SpeechArt } from "./SpeechArt";

/** Junta palavras seguidas do mesmo estilo num trecho só. */
export function Words({ words }: { words: Word[] }) {
  const runs: Word[] = [];
  for (const w of words) {
    const last = runs.at(-1);
    if (last && !!last.b === !!w.b && !last.cue && !w.cue) last.t += ` ${w.t}`;
    else runs.push({ ...w });
  }
  return runs.map((r, i) => (
    <span key={i}>
      {i > 0 && " "}
      {r.cue ? <span className="speech-cue">[{r.t}]</span> : r.b ? <strong>{r.t}</strong> : r.t}
    </span>
  ));
}

function Head({ s }: { s: ReadySpeech }) {
  return (
    <div className="speech-head-wrap">
      <div className="speech-head">
        <h2>{s.title}</h2>
        <p style={{ paddingBottom: "2mm" }}>{[s.speaker && `Leitura: ${s.speaker}`, readingLabel(readingSeconds(s.body))].filter(Boolean).join(" · ")}</p>
      </div>
      {s.tip && <p className="speech-tip" style={{ margin: 0, paddingTop: "2.5mm" }}>{s.tip}</p>}
    </div>
  );
}
const Piece = ({ b }: { b: Block }) => (b.type === "cue" ? <p className="speech-cue">[{b.text}]</p> : <p>{<Words words={b.words} />}{b.more && " →"}</p>);

type Page = { head: boolean; blocks: Block[]; /** Letra usada, em pontos. */ pt: number };
const TEXT_MM = 172;
const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Divide o discurso em páginas A5 medindo o texto de verdade no navegador.
 * Um parágrafo que não cabe continua na folha seguinte, com uma seta.
 */
function usePages(speech: ReadySpeech, size: number): { pages: Page[]; measure: ReactNode } {
  const ref = useRef<HTMLDivElement>(null);
  const blocks = useMemo(() => parseBody(speech.body), [speech.body]);
  const [fonts, setFonts] = useState(0);
  const [pages, setPages] = useState<Page[]>([{ head: true, blocks, pt: size }]);
  useEffect(() => {
    void document.fonts?.ready.then(() => setFonts((n) => n + 1));
  }, []);
  useIso(() => {
    const box = ref.current;
    if (!box) return;
    const split = (pt: number) => {
      box.style.setProperty("--pt", `${pt}pt`);
      const probe = box.querySelector<HTMLElement>("[data-probe]")!;
      const ruler = box.querySelector<HTMLElement>("[data-ruler]")!.getBoundingClientRect().height;
      const els = Array.from(box.querySelectorAll<HTMLElement>("[data-block]"));
      const height = (words: Word[]) => {
        probe.replaceChildren(
          ...words.flatMap((w, i) => {
            const el = document.createElement(w.b ? "strong" : "span");
            if (w.cue) el.className = "speech-cue";
            el.textContent = w.cue ? `[${w.t}]` : w.t;
            return i ? [document.createTextNode(" "), el] : [el];
          }),
          " →",
        );
        return probe.getBoundingClientRect().height;
      };
      const out: Page[] = [{ head: true, blocks: [], pt }];
      let used = box.querySelector<HTMLElement>("[data-head]")!.getBoundingClientRect().height;
      const next = () => {
        out.push({ head: false, blocks: [], pt });
        used = 0;
      };
      blocks.forEach((b, i) => {
        const h = els[i].getBoundingClientRect().height;
        if (used + h <= ruler) {
          out.at(-1)!.blocks.push(b);
          used += h;
          return;
        }
        if (b.type === "cue") {
          next();
          out.at(-1)!.blocks.push(b);
          used = h;
          return;
        }
        let rest = b.words;
        while (rest.length) {
          // Busca binária: quantas palavras ainda cabem nesta folha.
          let [lo, hi] = [0, rest.length];
          while (lo < hi) {
            const mid = Math.ceil((lo + hi) / 2);
            if (used + height(rest.slice(0, mid)) <= ruler) lo = mid;
            else hi = mid - 1;
          }
          // Menos de 8 palavras no pé da folha atrapalha mais do que ajuda.
          if (lo < rest.length && lo < 8 && used > 0) {
            next();
            continue;
          }
          const take = Math.max(1, lo);
          const part = rest.slice(0, take);
          rest = rest.slice(take);
          out.at(-1)!.blocks.push({ type: "p", words: part, more: rest.length > 0 });
          used += height(part);
          if (rest.length) next();
        }
      });
      return { out, tail: used / ruler };
    };
    let best = split(size);
    // Sobrou só um pedacinho para outra folha: vale diminuir um pouco a letra.
    if (best.out.length > 1 && best.tail < 0.3)
      for (const f of [0.96, 0.92, 0.88, 0.84]) {
        const pt = Math.max(11, Math.round(size * f * 10) / 10);
        const tried = split(pt);
        if (tried.out.length < best.out.length) {
          best = tried;
          break;
        }
      }
    setPages(best.out);
  }, [blocks, size, fonts, speech.title, speech.speaker, speech.tip]);
  const measure = (
    <div ref={ref} className="speech-measure" aria-hidden style={{ "--pt": `${size}pt` } as CSSProperties}>
      <div data-ruler style={{ height: `${TEXT_MM}mm`, position: "absolute", padding: 0 }} />
      <div data-head style={{ padding: 0 }}>
        <Head s={speech} />
      </div>
      {blocks.map((b, i) => (
        <div data-block key={i} style={{ paddingBottom: ".7em" }}>
          <Piece b={b} />
        </div>
      ))}
      <p data-probe />
    </div>
  );
  return { pages, measure };
}

function Front({ s, page, i, total, print, colors, event }: { s: ReadySpeech; page: Page; i: number; total: number; print: SpeechPrint; colors: SpeechColors; event: string }) {
  return (
    <div className="speech-card" style={{ "--pt": `${page.pt}pt`, "--accent": colors.accent } as CSSProperties}>
      {/* Fundo sempre branco: o escuro do evento viraria cinza atrás do texto. */}
      {print.side === "behind" && <SpeechArt plain print={{ ...print, ink: "light" }} colors={colors} event={event} title={s.title} className="speech-behind" />}
      <div className="speech-text">
        {page.head && <Head s={s} />}
        {page.blocks.map((b, k) => (
          <Piece key={k} b={b} />
        ))}
      </div>
      <div className="speech-foot">
        <span>
          {event}
          {!page.head && ` · ${s.title}`}
        </span>
        {total > 1 && (
          <span>
            {i + 1} de {total}
          </span>
        )}
      </div>
    </div>
  );
}
const Back = ({ s, print, colors, event }: { s: ReadySpeech; print: SpeechPrint; colors: SpeechColors; event: string }) => (
  <div className="speech-card" style={{ background: "#fff" }}>
    <SpeechArt print={print} colors={colors} event={event} title={s.title} />
  </div>
);

interface Props {
  event: string;
  print: SpeechPrint;
  colors: SpeechColors;
}

/** Um discurso já dividido em folhas; avisa quantas são. */
function Paginated({ speech, size, onPages }: { speech: ReadySpeech; size: number; onPages: (id: string, pages: Page[]) => void }) {
  const { pages, measure } = usePages(speech, size);
  const report = useRef(onPages);
  report.current = onPages;
  useIso(() => report.current(speech.id, pages), [pages, speech.id]);
  return <>{measure}</>;
}

/** Prévia na tela: frente e verso, na escala pedida. */
export function SpeechPreview({ speech, scale, ...p }: Props & { speech: ReadySpeech; scale: number }) {
  const { pages, measure } = usePages(speech, p.print.size);
  const box = (key: string, label: string, child: ReactNode) => (
    <figure key={key} className="shrink-0">
      <div className="overflow-hidden rounded-sm border border-base-300 shadow-md" style={{ width: `${148 * scale}mm`, height: `${210 * scale}mm` }}>
        <div style={{ transform: `scale(${scale})`, transformOrigin: "0 0", width: "148mm", height: "210mm" }}>{child}</div>
      </div>
      <figcaption className="mt-1.5 text-center text-xs text-base-content/70">{label}</figcaption>
    </figure>
  );
  return (
    <>
      {measure}
      {pages.flatMap((pg, i) => [
        box(`f${i}`, pages.length > 1 ? `Folha ${i + 1}, frente` : "Frente", <Front s={speech} page={pg} i={i} total={pages.length} {...p} />),
        ...(p.print.side === "back" && i === 0 ? [box("b", pages.length > 1 ? "Verso de todas" : "Verso", <Back s={speech} {...p} />)] : []),
      ])}
    </>
  );
}

/**
 * O que vai para a impressora. Fica direto no <body>, fora das molduras do
 * site, e define o tamanho do papel enquanto estiver na página.
 */
export function SpeechPrintout({ speeches, onCount, ...p }: Props & { speeches: ReadySpeech[]; onCount?: (sheets: number) => void }) {
  const [all, setAll] = useState<Record<string, Page[]>>({});
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const cards = speeches.flatMap((s) => (all[s.id] ?? []).map((page, i, l) => ({ s, page, i, total: l.length })));
  const back = p.print.side === "back";
  const a4 = p.print.paper === "a4";
  const sheets = a4 ? Math.ceil(cards.length / 2) : cards.length;
  const count = useRef(onCount);
  count.current = onCount;
  useEffect(() => count.current?.(sheets), [sheets]);
  const front = (c: (typeof cards)[number]) => <Front key={`${c.s.id}${c.i}`} {...c} {...p} />;
  const verso = (c: (typeof cards)[number]) => <Back key={`${c.s.id}${c.i}b`} s={c.s} {...p} />;
  const blank = <div className="speech-card" />;
  return (
    <>
      {speeches.map((s) => (
        <Paginated key={s.id} speech={s} size={p.print.size} onPages={(id, pages) => setAll((a) => (a[id] === pages ? a : { ...a, [id]: pages }))} />
      ))}
      {mounted &&
        createPortal(
          <div className="speech-print">
            <style>{`@page { size: ${a4 ? "A4 landscape" : "A5 portrait"}; margin: 0; }`}</style>
            {a4
              ? a4Sheets(cards, back).map((sh, i) => (
                  <div key={i} className="speech-a4" data-side={sh.side}>
                    {sh.side === "front" ? (
                      <>
                        {sh.left ? front(sh.left) : blank}
                        {sh.right ? front(sh.right) : blank}
                      </>
                    ) : (
                      <>
                        {sh.left ? verso(sh.left) : blank}
                        {sh.right ? verso(sh.right) : blank}
                      </>
                    )}
                  </div>
                ))
              : cards.flatMap((c) => (back ? [front(c), verso(c)] : [front(c)]))}
          </div>,
          document.body,
        )}
    </>
  );
}

export const printHelp = (p: SpeechPrint) =>
  p.side !== "back"
    ? p.paper === "a4"
      ? "Papel A4 deitado, sem margens. Depois é só cortar na linha."
      : "Papel A5, sem margens."
    : p.paper === "a4"
      ? "Papel A4 deitado, sem margens, frente e verso virando pela borda curta. Depois é só cortar na linha."
      : "Papel A5, sem margens, frente e verso virando pela borda longa.";
