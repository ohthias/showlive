"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AArrowDown, AArrowUp, ArrowLeft, ArrowRight, List, Pause, Play, Printer, WifiOff } from "lucide-react";
import { IconButton, ToolButton, ToolEmpty } from "@/components/stage";
import { ThemeController } from "@/components/ui/ThemeController";
import { useWakeLock } from "@/hooks/useWakeLock";
import { parseBody, readingLabel, readingSeconds } from "@/lib/speeches/speech";
import type { SpeechReading } from "@/lib/speeches/store";
import { SpeechPrintout, Words } from "./SpeechPages";

const SIZES = [18, 22, 26, 32, 38, 46];

/** Leitura por voluntários: letra grande, tela acesa e rolagem automática. */
export function SpeechReader({ slug, initial }: { slug: string; initial: SpeechReading }) {
  const [data, setData] = useState(initial);
  const [state, setState] = useState<"ok" | "offline" | "gone">("ok");
  const [id, setId] = useState<string | null>(initial.list ? null : (initial.speeches[0]?.id ?? null));
  const [size, setSize] = useState(2);
  const [rolling, setRolling] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const i = data.speeches.findIndex((s) => s.id === id);
  const s = data.speeches[i];
  useWakeLock(!!s);

  useEffect(() => {
    try {
      const v = Number(localStorage.getItem("showlive:speech-size"));
      if (localStorage.getItem("showlive:speech-size") !== null && SIZES[v]) setSize(v);
    } catch {}
  }, []);
  const resize = (d: number) => {
    const v = Math.max(0, Math.min(SIZES.length - 1, size + d));
    setSize(v);
    try {
      localStorage.setItem("showlive:speech-size", String(v));
    } catch {}
  };

  // Correções da organização chegam sozinhas. Sem rede, o texto aberto continua na tela.
  useEffect(() => {
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch(`/api/discurso/${slug}`, { cache: "no-store" });
        if (r.status === 404) return setState("gone");
        if (!r.ok) throw new Error();
        const next: SpeechReading = await r.json();
        setData((d) => (JSON.stringify(d) === JSON.stringify(next) ? d : next));
        setState("ok");
      } catch {
        setState("offline");
      }
    };
    const t = setInterval(tick, 20_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [slug]);

  const seconds = s ? readingSeconds(s.body) : 0;
  // Rola a altura do texto no tempo estimado de fala; tocar na tela pausa.
  const textRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!rolling) return;
    const speed = (textRef.current?.offsetHeight ?? 1000) / Math.max(10, seconds);
    let last = performance.now();
    let y = window.scrollY;
    let raf = requestAnimationFrame(function step(t) {
      y += ((t - last) / 1000) * speed;
      last = t;
      window.scrollTo({ top: y, behavior: "instant" });
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) return setRolling(false);
      raf = requestAnimationFrame(step);
    });
    const stop = () => setRolling(false);
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchmove", stop, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchmove", stop);
    };
  }, [rolling, seconds, size]);

  const go = (next: string | null) => {
    setRolling(false);
    setId(next);
    window.scrollTo({ top: 0, behavior: "instant" });
    requestAnimationFrame(() => title.current?.focus());
  };
  const printing = useMemo(() => (s ? [s] : data.speeches), [s, data.speeches]);

  if (state === "gone")
    return (
      <main id="conteudo" className="mx-auto max-w-xl px-4 py-20">
        <ToolEmpty title="Este discurso não está mais disponível" description="A organização desativou o link. Peça o endereço atual." />
      </main>
    );

  return (
    <div data-texture="off" className="stage-tool min-h-dvh bg-base-100">
      <header className="sticky top-0 z-20 border-b border-base-300 bg-base-100/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-1 px-3 py-2">
          {s && data.list ? (
            <ToolButton variant="ghost" icon={<List />} onClick={() => go(null)}>
              Lista
            </ToolButton>
          ) : (
            <span className="truncate px-1 text-sm font-semibold">{data.event}</span>
          )}
          <span className="flex-1" />
          {state === "offline" && (
            <span role="status" className="mr-1 inline-flex items-center gap-1 text-xs text-base-content/70">
              <WifiOff size={13} aria-hidden /> Sem conexão
            </span>
          )}
          {s && (
            <>
              <IconButton size="md" label="Diminuir a letra" icon={<AArrowDown />} disabled={size === 0} onClick={() => resize(-1)} />
              <IconButton size="md" label="Aumentar a letra" icon={<AArrowUp />} disabled={size === SIZES.length - 1} onClick={() => resize(1)} />
              <IconButton size="md" label={rolling ? "Pausar a rolagem" : "Rolar sozinho no ritmo da fala"} active={rolling} icon={rolling ? <Pause /> : <Play />} onClick={() => setRolling(!rolling)} />
            </>
          )}
          <IconButton size="md" label="Imprimir" icon={<Printer />} onClick={() => window.print()} />
          <ThemeController />
        </div>
      </header>

      <main id="conteudo" className="mx-auto max-w-3xl px-5 py-8">
        {!s ? (
          <>
            <h1 ref={title} tabIndex={-1} className="stage-display text-3xl">
              Discursos
            </h1>
            <p className="mt-1 text-sm text-base-content/70">{data.event}. Toque num discurso para ler.</p>
            {data.speeches.length ? (
              <ol className="mt-5 divide-y divide-base-300 border-y border-base-300">
                {data.speeches.map((x, k) => (
                  <li key={x.id}>
                    <button type="button" onClick={() => go(x.id)} className="flex w-full items-baseline gap-3 py-3.5 text-left hover:bg-base-200/60">
                      <span className="w-7 shrink-0 text-right font-mono text-sm text-base-content/60">{k + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-lg font-bold leading-snug">{x.title}</span>
                        {x.speaker && <span className="block text-sm text-base-content/70">{x.speaker}</span>}
                      </span>
                      <span className="shrink-0 text-sm text-base-content/70">{readingLabel(readingSeconds(x.body))}</span>
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="mt-6">
                <ToolEmpty title="Nenhum discurso liberado ainda" description="Assim que a organização liberar, ele aparece aqui sozinho." />
              </div>
            )}
          </>
        ) : (
          <article>
            <p className="text-sm text-base-content/70">{[s.speaker && `Leitura: ${s.speaker}`, readingLabel(seconds)].filter(Boolean).join(" · ")}</p>
            <h1 ref={title} tabIndex={-1} className="stage-display mt-1 text-3xl leading-tight sm:text-4xl">
              {s.title}
            </h1>
            {s.tip && <p className="mt-4 rounded-md border border-warning/50 bg-warning/10 px-3 py-2 text-sm">{s.tip}</p>}
            <div ref={textRef} className="speech-reader mt-7 leading-[1.55]" style={{ fontSize: SIZES[size] }}>
              {parseBody(s.body).map((b, k) =>
                b.type === "cue" ? (
                  <p key={k} className="border-l-4 border-accent pl-3 text-[0.7em] italic text-base-content/70">
                    {b.text}
                  </p>
                ) : (
                  <p key={k}>
                    <Words words={b.words} />
                  </p>
                ),
              )}
            </div>
            {data.list && (
              <nav aria-label="Outros discursos" className="mt-12 flex justify-between gap-3 border-t border-base-300 pt-4">
                {i > 0 ? (
                  <ToolButton size="md" className="min-w-0 max-w-[48%]" icon={<ArrowLeft />} onClick={() => go(data.speeches[i - 1].id)}>
                    <span className="truncate">{data.speeches[i - 1].title}</span>
                  </ToolButton>
                ) : (
                  <span />
                )}
                {i < data.speeches.length - 1 && (
                  <ToolButton size="md" className="min-w-0 max-w-[48%]" iconRight={<ArrowRight />} onClick={() => go(data.speeches[i + 1].id)}>
                    <span className="truncate">{data.speeches[i + 1].title}</span>
                  </ToolButton>
                )}
              </nav>
            )}
          </article>
        )}
      </main>
      <SpeechPrintout speeches={printing} event={data.event} print={data.print} colors={data.colors} />
    </div>
  );
}
