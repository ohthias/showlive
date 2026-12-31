"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Copy, FileDown, GripVertical, Info, Plus, Presentation, Save, Trash2, TriangleAlert, Trophy, Type, Undo2, Wand2 } from "lucide-react";
import { saveAwards } from "@/app/actions/awards";
import { Panel } from "@/components/ui/brand";
import { useConfirm } from "@/components/ui/Confirm";
import { useToast } from "@/components/ui/Toast";
import type { EventTheme } from "@/db/schema";
import { awardsView, checkDeck, MAX_SLIDES, moveSlide, newAward, newId, newText, stepsOf, TEXT_LAYOUTS, type AwardsDeck, type AwardsSlide, type AwardTeam, type TextLayout } from "@/lib/awards/awards";
import { toSlidev } from "@/lib/awards/slidev";
import type { AwardSource } from "@/lib/awards/suggest";
import { AwardsStage } from "./AwardsStage";
import { CeremonyBuilder } from "./CeremonyBuilder";
import { DeckSettings } from "./DeckSettings";
import { SlideForm } from "./SlideForm";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export const stepName = (deck: AwardsDeck, slide: AwardsSlide, i: number) => {
  const s = stepsOf(deck, slide)[i];
  if (!s || s.phase === "text") return s?.shown === Infinity || !i ? "Slide" : `Linha ${i}`;
  return s.phase === "intro" ? "Apresentação" : s.phase === "suspense" ? "Suspense" : `Revela ${s.place}º`;
};

export function AwardsEditor({
  eventId,
  eventName,
  onAir,
  initial,
  version: initialVersion,
  teams,
  theme,
  showDetails,
  sources,
  season,
}: {
  eventId: string;
  eventName: string;
  onAir: boolean;
  initial: AwardsDeck;
  version: number;
  teams: AwardTeam[];
  theme: EventTheme;
  showDetails: boolean;
  sources: AwardSource[];
  /** Temporada do evento: sugere o modelo da FIRST que combina. */
  season: string;
}) {
  const [deck, setDeck] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [version, setVersion] = useState(initialVersion);
  const [selected, setSelected] = useState<string | null>(initial.slides[0]?.id ?? null);
  const [step, setStep] = useState(0);
  const [building, setBuilding] = useState(initial.slides.length === 0);
  const [drag, setDrag] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const { addToast } = useToast();
  const confirm = useConfirm();
  const dirty = !same(deck, saved);

  /* Desfazer: digitação seguida conta como uma mudança só. */
  const past = useRef<{ deck: AwardsDeck; at: number }[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const update = useCallback(
    (next: AwardsDeck) => {
      const last = past.current.at(-1);
      const now = Date.now();
      if (last && now - last.at < 700) last.at = now;
      else past.current = [...past.current.slice(-49), { deck, at: now }];
      setCanUndo(true);
      setDeck(next);
    },
    [deck],
  );
  const undo = () => {
    const last = past.current.pop();
    if (last) setDeck(last.deck);
    setCanUndo(past.current.length > 0);
  };

  useEffect(() => {
    if (!dirty) return;
    const on = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", on);
    return () => window.removeEventListener("beforeunload", on);
  }, [dirty]);

  const index = Math.max(0, deck.slides.findIndex((s) => s.id === selected));
  const slide = deck.slides[index] as AwardsSlide | undefined;
  const steps = slide ? stepsOf(deck, slide) : [];
  const at = Math.min(step, Math.max(0, steps.length - 1));
  const view = useMemo(() => (slide ? awardsView(deck, { slideId: slide.id, step: at, at: 0 }, teams, eventName, showDetails) : null), [deck, slide, at, teams, eventName, showDetails]);
  const issues = useMemo(() => checkDeck(deck, teams), [deck, teams]);
  const full = deck.slides.length >= MAX_SLIDES;

  const pick = (id: string | null) => {
    setSelected(id);
    setStep(0);
  };
  const insert = (s: AwardsSlide) => {
    const slides = [...deck.slides];
    slides.splice(slide ? index + 1 : slides.length, 0, s);
    update({ ...deck, slides });
    pick(s.id);
  };
  const change = (s: AwardsSlide) => update({ ...deck, slides: deck.slides.map((x) => (x.id === s.id ? s : x)) });
  const remove = (i: number) => {
    update({ ...deck, slides: deck.slides.filter((_, k) => k !== i) });
    if (deck.slides[i].id === slide?.id) pick(deck.slides[i + 1]?.id ?? deck.slides[i - 1]?.id ?? null);
  };

  const save = () =>
    start(async () => {
      const r = await saveAwards(eventId, deck, version);
      if (!r.ok) return addToast(r.error, "error", 7000);
      // O servidor limpa o texto; o que foi digitado durante o envio continua na tela.
      setDeck((cur) => (cur === deck ? r.data.deck : cur));
      setSaved(r.data.deck);
      setVersion(r.data.version);
      addToast(onAir ? "Cerimônia salva. O telão já usa esta versão." : "Cerimônia salva.", "success");
    });

  const download = () => {
    const url = URL.createObjectURL(new Blob([toSlidev(deck, teams, eventName)], { type: "text/markdown" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "premiacao-slides.md" });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    addToast("Baixado. O arquivo tem o nome das vencedoras: não compartilhe antes da cerimônia.", "warning", 8000);
  };

  if (building)
    return (
      <CeremonyBuilder
        deck={deck}
        sources={sources}
        teams={teams}
        theme={theme}
        season={season}
        onCancel={() => setBuilding(false)}
        cancelLabel={deck.slides.length ? "Voltar" : "Começar do zero"}
        onBuild={async (next) => {
          if (deck.slides.length && (await confirm({ title: "Substituir os slides atuais?", message: "A cerimônia montada antes sai do editor. Dá para desfazer até você salvar.", confirmLabel: "Substituir", danger: true })) === false) return;
          update(next);
          pick(next.slides[0]?.id ?? null);
          setBuilding(false);
        }}
      />
    );

  return (
    <div className="space-y-5">
      <div className="sticky top-[6.75rem] z-20 flex flex-wrap items-center gap-2 rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border border-base-300 bg-base-100 p-2 shadow-sm lg:top-16">
        <p className="mr-auto px-2 text-sm text-base-content/70" role="status">
          {dirty ? "Mudanças não salvas" : "Tudo salvo"}
          {onAir && <b className="ml-2 text-error">Cerimônia no telão</b>}
        </p>
        <button type="button" className="btn btn-ghost btn-sm btn-square" disabled={!canUndo} onClick={undo} aria-label="Desfazer" title="Desfazer">
          <Undo2 size={16} />
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setBuilding(true)}>
          <Wand2 size={14} /> Montar de novo
        </button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={!deck.slides.length} onClick={download} title="Arquivo .md para abrir no Slidev (sli.dev)">
          <FileDown size={14} /> Slidev
        </button>
        <button type="button" className="btn btn-primary btn-sm" disabled={!dirty || pending} onClick={save}>
          {pending ? <span className="loading loading-spinner loading-xs" /> : <Save size={14} />} Salvar
        </button>
        {dirty || !deck.slides.length ? (
          <button type="button" className="btn btn-sm" disabled title="Salve antes de apresentar">
            <Presentation size={14} /> Apresentar
          </button>
        ) : (
          <Link href={`/hub/${eventId}/premiacao/apresentar`} className="btn btn-error btn-sm">
            <Presentation size={14} /> Apresentar
          </Link>
        )}
      </div>

      {issues.length > 0 && (
        <ul aria-label="Para conferir" className="space-y-1 rounded-lg border border-base-300 bg-base-100 p-3 text-sm">
          {issues.map((i, k) => (
            <li key={k}>
              <button type="button" onClick={() => pick(i.slideId)} className="flex w-full items-start gap-2 rounded px-1 py-0.5 text-left hover:bg-base-200">
                {i.level === "error" ? <TriangleAlert size={16} className="mt-0.5 shrink-0 text-error" aria-label="Falta" /> : <Info size={16} className="mt-0.5 shrink-0 text-info" aria-label="Aviso" />}
                {i.text}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[19rem_minmax(0,1fr)]">
        <Panel title="Ordem de entrega">
          <ol className="space-y-1">
            {deck.slides.map((s, i) => {
              const on = s.id === slide?.id;
              const award = s.kind === "award";
              const label = s.title.replaceAll("{evento}", eventName) || (s.kind === "text" ? s.body.split("\n")[0] || TEXT_LAYOUTS[s.layout].label : "Prêmio sem nome");
              return (
                <li
                  key={s.id}
                  onDragOver={(e) => {
                    if (!drag) return;
                    e.preventDefault();
                    const from = deck.slides.findIndex((x) => x.id === drag);
                    if (from !== i) update(moveSlide(deck, from, i));
                  }}
                  onDrop={(e) => e.preventDefault()}
                  className={`flex items-center gap-1 rounded-md border pr-1 ${on ? "border-primary bg-primary/10" : "border-transparent hover:bg-base-200"} ${drag === s.id ? "opacity-50" : ""}`}
                >
                  <span
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", s.id);
                      setDrag(s.id);
                    }}
                    onDragEnd={() => setDrag(null)}
                    className="flex cursor-grab items-center self-stretch py-2 pl-1 text-base-content/50"
                    title="Arraste para mudar a ordem"
                  >
                    <GripVertical size={16} />
                  </span>
                  <button type="button" onClick={() => pick(s.id)} aria-current={on ? "true" : undefined} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-2 text-left text-sm">
                    <span className={`grid size-6 shrink-0 place-items-center rounded ${award ? "bg-primary text-primary-content" : "bg-base-200"}`}>{award ? <Trophy size={13} aria-label="Prêmio" /> : <Type size={13} aria-label="Texto" />}</span>
                    <span className={`truncate ${award ? "font-bold" : ""}`}>{label}</span>
                  </button>
                  {on && (
                    <>
                      <button type="button" className="btn btn-ghost btn-xs btn-square" disabled={i === 0} onClick={() => update(moveSlide(deck, i, i - 1))} aria-label={`Subir ${label}`}>
                        <ArrowUp size={14} />
                      </button>
                      <button type="button" className="btn btn-ghost btn-xs btn-square" disabled={i === deck.slides.length - 1} onClick={() => update(moveSlide(deck, i, i + 1))} aria-label={`Descer ${label}`}>
                        <ArrowDown size={14} />
                      </button>
                    </>
                  )}
                </li>
              );
            })}
          </ol>
          {!deck.slides.length && <p className="text-sm text-base-content/70">Nenhum slide ainda. Adicione um prêmio ou um slide de texto.</p>}
          <div className="mt-4 grid gap-2 border-t border-base-300 pt-4">
            <button type="button" className="btn btn-primary btn-sm" disabled={full} onClick={() => insert(newAward())}>
              <Plus size={14} /> Prêmio
            </button>
            <select
              className="select select-sm w-full"
              aria-label="Adicionar slide de texto"
              value=""
              disabled={full}
              onChange={(e) => insert(newText(e.target.value as TextLayout))}
            >
              <option value="" disabled>
                Adicionar slide de texto…
              </option>
              {(Object.keys(TEXT_LAYOUTS) as TextLayout[]).map((l) => (
                <option key={l} value={l}>
                  {TEXT_LAYOUTS[l].label}
                </option>
              ))}
            </select>
            {full && <p className="text-xs text-base-content/70">Limite de {MAX_SLIDES} slides.</p>}
          </div>
        </Panel>

        <div className="min-w-0 space-y-5">
          {slide && (
            <Panel
              title={slide.kind === "award" ? "Slide de prêmio" : TEXT_LAYOUTS[slide.layout].label}
              action={
                <>
                  <button type="button" className="btn btn-ghost btn-xs" disabled={full} onClick={() => insert({ ...structuredClone(slide), id: newId() })}>
                    <Copy size={13} /> Duplicar
                  </button>
                  <button type="button" className="btn btn-ghost btn-xs text-error" onClick={() => remove(index)}>
                    <Trash2 size={13} /> Apagar
                  </button>
                </>
              }
            >
              <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-base-300">
                <AwardsStage view={view && { ...view, at: 0 }} theme={theme} still={view?.kind === "award" ? view.phase === "suspense" && view.suspense === "countdown" : view?.layout === "countdown"} />
              </div>
              {steps.length > 1 && (
                <div className="mt-3 flex flex-wrap items-center gap-1" role="group" aria-label="Cliques deste slide">
                  {steps.map((_, i) => (
                    <button key={i} type="button" aria-pressed={i === at} onClick={() => setStep(i)} className={`btn btn-xs ${i === at ? "btn-neutral" : "btn-ghost"}`}>
                      {i + 1}. {stepName(deck, slide, i)}
                    </button>
                  ))}
                </div>
              )}
              <div className="mt-5">
                <SlideForm key={slide.id} deck={deck} slide={slide} teams={teams} sources={sources} onChange={change} />
              </div>
            </Panel>
          )}
          <DeckSettings deck={deck} theme={theme} onChange={update} />
        </div>
      </div>
    </div>
  );
}
