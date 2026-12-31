"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, MonitorUp, Radio, Square } from "lucide-react";
import { setAwardsLive } from "@/app/actions/awards";
import type { EventTheme } from "@/db/schema";
import { awardsView, filledWinners, move, stepsOf, type AwardsCursor, type AwardsDeck, type AwardsView, type AwardTeam, type Position } from "@/lib/awards/awards";
import { stepName } from "./AwardsEditor";
import { AwardsStage } from "./AwardsStage";

export const channelName = (eventId: string) => `showlive-premiacao:${eventId}`;
export type StageMessage = { type: "view"; view: AwardsView | null } | { type: "hello" };

/**
 * Modo apresentador. No ensaio, só esta tela e a janela de projeção mudam;
 * no ar, cada passo também vai para o servidor, que repassa aos telões.
 */
export function Presenter({ eventId, eventName, eventLive, deck, version, initialLive, teams, theme, showDetails }: { eventId: string; eventName: string; eventLive: boolean; deck: AwardsDeck; version: number; initialLive: AwardsCursor | null; teams: AwardTeam[]; theme: EventTheme; showDetails: boolean }) {
  const resume = initialLive && deck.slides.some((s) => s.id === initialLive.slideId) ? initialLive : null;
  const [cursor, setCursor] = useState<AwardsCursor>(resume ?? { slideId: deck.slides[0].id, step: 0, at: 0 });
  const router = useRouter();
  const [onAir, setOnAir] = useState(!!resume);
  const [error, setError] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState<number | null>(null);

  const index = Math.max(0, deck.slides.findIndex((s) => s.id === cursor.slideId));
  const slide = deck.slides[index];
  const steps = stepsOf(deck, slide);
  const step = steps[Math.min(cursor.step, steps.length - 1)];
  const nextPos = move(deck, cursor, 1);
  const prevPos = move(deck, cursor, -1);
  const show = useCallback((c: AwardsCursor | null) => awardsView(deck, c, teams, eventName, showDetails), [deck, teams, eventName, showDetails]);
  const view = useMemo(() => show(cursor), [show, cursor]);
  const nextView = useMemo(() => (nextPos ? show({ ...nextPos, at: 0 }) : null), [show, nextPos?.slideId, nextPos?.step]); // eslint-disable-line react-hooks/exhaustive-deps
  const nextSlide = nextPos && deck.slides.find((s) => s.id === nextPos.slideId);

  /* Envio em fila: com cliques rápidos, só o passo mais novo vai para o servidor. */
  const wanted = useRef<{ target: Position | null } | null>(null);
  const sending = useRef(false);
  const send = useCallback(
    async (target: Position | null) => {
      wanted.current = { target };
      if (sending.current) return;
      sending.current = true;
      while (wanted.current) {
        const { target: t } = wanted.current;
        wanted.current = null;
        const r = await setAwardsLive(eventId, t && { slideId: t.slideId, step: t.step }).catch(() => ({ ok: false as const, error: "Sem conexão com o servidor." }));
        setError(r.ok ? null : r.error);
        // A cerimônia foi editada em outra tela: carrega a versão que o telão já usa.
        if (r.ok && r.data.version !== version) router.refresh();
        if (!r.ok && !wanted.current) break;
      }
      sending.current = false;
    },
    [eventId, version, router],
  );

  const go = useCallback(
    (p: Position | null) => {
      if (!p) return;
      setCursor({ ...p, at: Date.now() });
      setStartedAt((t) => t ?? Date.now());
      if (onAir) void send(p);
    },
    [onAir, send],
  );

  /* ------------------------------------------------ janela de projeção */
  const channel = useRef<BroadcastChannel | null>(null);
  const latest = useRef(view);
  useEffect(() => {
    latest.current = view;
    channel.current?.postMessage({ type: "view", view } satisfies StageMessage);
  }, [view]);
  useEffect(() => {
    const ch = new BroadcastChannel(channelName(eventId));
    channel.current = ch;
    ch.onmessage = (e: MessageEvent<StageMessage>) => {
      if (e.data?.type === "hello") ch.postMessage({ type: "view", view: latest.current } satisfies StageMessage);
    };
    ch.postMessage({ type: "view", view: latest.current } satisfies StageMessage);
    return () => {
      channel.current = null;
      ch.close();
    };
  }, [eventId]);

  /* ----------------------------------------------- revelação automática */
  const auto = deck.autoReveal && step.phase === "suspense";
  const nextRef = useRef(nextPos);
  nextRef.current = nextPos;
  useEffect(() => {
    if (!auto || !cursor.at) return;
    const id = setTimeout(() => go(nextRef.current), Math.max(0, cursor.at + deck.suspenseSec * 1000 - Date.now()));
    return () => clearTimeout(id);
  }, [auto, cursor.at, deck.suspenseSec, go]);

  /* ------------------------------------------- teclado e passador */
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      // Espaço num botão focado já é o clique dele.
      if (e.key === " " && (e.target as HTMLElement).closest?.("a, button")) return;
      const dir = ["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key) ? 1 : ["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key) ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      go(dir === 1 ? nextPos : prevPos);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [go, nextPos, prevPos]);

  useEffect(() => {
    setNow(Date.now());
    // Contagens começam agora, não no relógio zerado da primeira renderização.
    setCursor((c) => (c.at ? c : { ...c, at: Date.now() }));
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const elapsed = startedAt && now ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0;

  const toggleAir = () => {
    setError(null);
    if (onAir) {
      setOnAir(false);
      void send(null);
    } else {
      const c = { ...cursor, at: Date.now() };
      setOnAir(true);
      setCursor(c);
      void send(c);
    }
  };

  const nextLabel = !nextPos || !nextSlide ? "Fim da cerimônia" : nextSlide.id === slide.id ? stepName(deck, nextSlide, nextPos.step) : `Próximo slide: ${(nextSlide.title || "sem título").replaceAll("{evento}", eventName)}`;
  const winners = slide.kind === "award" ? [...filledWinners(slide)].sort((a, b) => b.place - a.place) : [];
  const teamName = new Map(teams.map((t) => [t.id, t.name]));

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-auto bg-base-200 text-base-content">
      <header className="flex flex-wrap items-center gap-2 border-b border-base-300 bg-base-100 px-4 py-2">
        <Link href={`/hub/${eventId}/premiacao`} className="btn btn-ghost btn-sm">
          <ArrowLeft size={15} /> Editor
        </Link>
        <p className="mr-auto text-sm text-base-content/70">Esta tela mostra as vencedoras. Não projete.</p>
        <span className="font-mono text-sm tabular-nums" title="Tempo de cerimônia">
          {String(Math.floor(elapsed / 60)).padStart(2, "0")}:{String(elapsed % 60).padStart(2, "0")}
        </span>
        <a href={`/hub/${eventId}/premiacao/tela`} target="showlive-premiacao" className="btn btn-outline btn-sm" title="Projeta deste computador, sem depender da internet">
          <MonitorUp size={15} /> Janela de projeção
        </a>
        <button type="button" className={`btn btn-sm ${onAir ? "btn-neutral" : "btn-error"}`} disabled={!onAir && !eventLive} onClick={toggleAir}>
          {onAir ? <Square size={14} /> : <Radio size={15} />} {onAir ? "Tirar do telão" : "Colocar no telão"}
        </button>
      </header>
      <p role="status" className={`px-4 py-1.5 text-sm font-semibold ${error ? "bg-warning text-warning-content" : onAir ? "bg-error text-error-content" : "bg-base-300"}`}>
        {error ? (
          <>
            O telão não acompanhou: {error}{" "}
            <button type="button" className="underline" onClick={() => void send(onAir ? cursor : null)}>
              Tentar de novo
            </button>
          </>
        ) : onAir ? (
          "No telão: cada clique muda todas as telas do público."
        ) : eventLive ? (
          "Ensaio: o público não vê nada."
        ) : (
          "Ensaio. Para usar o telão do público, coloque o evento ao vivo; a janela de projeção funciona sem isso."
        )}
      </p>

      <div className="grid flex-1 grid-cols-[minmax(0,1fr)] content-start gap-4 p-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section aria-label="Agora" className="min-w-0">
          <div className="relative aspect-video overflow-hidden rounded-lg border border-base-300">
            <AwardsStage view={view} theme={theme} />
          </div>
          <div className="mt-3 flex flex-wrap gap-1" aria-label="Cliques deste slide" role="group">
            {steps.map((_, i) => (
              <button key={i} type="button" className={`btn btn-xs ${i === Math.min(cursor.step, steps.length - 1) ? "btn-neutral" : "btn-ghost"}`} onClick={() => go({ slideId: slide.id, step: i })}>
                {i + 1}. {stepName(deck, slide, i)}
              </button>
            ))}
          </div>
          <div className="sticky bottom-0 mt-3 grid grid-cols-[auto_1fr] gap-2 bg-base-200 py-2">
            <button type="button" className="btn btn-lg" disabled={!prevPos} onClick={() => go(prevPos)} aria-label="Voltar">
              <ChevronLeft />
            </button>
            <button type="button" className="btn btn-primary btn-lg min-w-0" disabled={!nextPos} onClick={() => go(nextPos)}>
              <span className="truncate">{nextLabel}</span> {nextPos && <ChevronRight className="shrink-0" />}
            </button>
          </div>
        </section>

        <aside className="min-w-0 space-y-4">
          <section>
            <h2 className="mb-1 text-sm font-semibold">A seguir</h2>
            <div className="relative aspect-video overflow-hidden rounded-lg border border-base-300">
              <AwardsStage view={nextView} theme={theme} still />
            </div>
          </section>
          {winners.length > 0 && (
            <section>
              <h2 className="mb-1 text-sm font-semibold">Vencedoras deste prêmio</h2>
              <ul className="text-lg">
                {winners.map((w) => (
                  <li key={w.id}>
                    {w.place}º <b>{w.teamId ? (teamName.get(w.teamId) ?? "Equipe removida") : w.name}</b>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {slide.notes && (
            <section>
              <h2 className="mb-1 text-sm font-semibold">Notas</h2>
              <p className="whitespace-pre-wrap text-lg leading-snug">{slide.notes}</p>
            </section>
          )}
          <section>
            <h2 className="mb-1 text-sm font-semibold">
              Slide {index + 1} de {deck.slides.length}
            </h2>
            <ol className="max-h-72 overflow-auto rounded-lg border border-base-300 bg-base-100 p-1 text-sm">
              {deck.slides.map((s) => (
                <li key={s.id}>
                  <button type="button" aria-current={s.id === slide.id ? "true" : undefined} onClick={() => go({ slideId: s.id, step: 0 })} className={`w-full cursor-pointer truncate rounded px-2 py-1 text-left ${s.id === slide.id ? "bg-primary text-primary-content" : "hover:bg-base-200"} ${s.kind === "award" ? "font-bold" : ""}`}>
                    {(s.title || (s.kind === "text" ? s.body.split("\n")[0] : "") || "Sem título").replaceAll("{evento}", eventName)}
                  </button>
                </li>
              ))}
            </ol>
          </section>
          <p className="text-xs text-base-content/70">Avance com →, espaço ou passador de slides. Volte com ←.</p>
        </aside>
      </div>
    </div>
  );
}
