"use client";

import { useEffect, useRef, useState } from "react";
import { COVER_TRANSITIONS, type Scene, type SceneTransition, type TransitionKind } from "@/lib/live/scenes";

type Run = { n: number; kind: TransitionKind; ms: number };
const keyOf = (s: Scene | null) => s?.id ?? "auto";

/**
 * Troca de cena com transição. Devolve a cena que deve estar desenhada agora:
 * nas transições que cobrem a tela, a antiga continua até a metade do tempo.
 * Editar a cena que já está na tela não dispara transição.
 */
export function useSceneSwap(target: Scene | null, config: SceneTransition, motionOff: boolean, replay = 0) {
  const [shown, setShown] = useState(target);
  const [enter, setEnter] = useState<Run | null>(null);
  const [cover, setCover] = useState<Run | null>(null);
  const latest = useRef(target);
  latest.current = target;
  const n = useRef(0);
  const last = useRef({ key: keyOf(target), replay });

  const key = keyOf(target);
  const kind = !target || target.transition === "default" ? config.kind : target.transition;
  useEffect(() => {
    if (last.current.key === key && last.current.replay === replay) return;
    last.current = { key, replay };
    const still = motionOff || kind === "cut" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const run = { n: ++n.current, kind, ms: config.ms };
    if (still) {
      setCover(null);
      setEnter(null);
      setShown(latest.current);
      return;
    }
    if (!COVER_TRANSITIONS.includes(kind)) {
      setCover(null);
      setShown(latest.current);
      setEnter(run);
      return;
    }
    setCover(run);
    const half = setTimeout(() => {
      setShown(latest.current);
      setEnter(null);
    }, run.ms / 2);
    const end = setTimeout(() => setCover(null), run.ms);
    return () => {
      clearTimeout(half);
      clearTimeout(end);
    };
    // Só a troca de cena (ou o botão de testar) dispara; mudar a duração não.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, replay]);

  return { scene: keyOf(shown) === key ? target : shown, enter, cover };
}

/** Faixas que cobrem o telão durante a troca. */
export function TransitionCover({ run, eventName, logoUrl }: { run: Run | null; eventName: string; logoUrl?: string | null }) {
  if (!run) return null;
  const colors = ["var(--tv-2)", "var(--tv-text)", "var(--tv-accent)"];
  return (
    <div key={run.n} className="tv-cover" data-k={run.kind} style={{ ["--tms" as string]: `${run.ms}ms` }} aria-hidden>
      {run.kind === "wipe" && <span style={{ background: "linear-gradient(100deg, var(--tv-2), var(--tv-accent) 22% 78%, var(--tv-2))" }} />}
      {run.kind === "blinds" && Array.from({ length: 8 }, (_, i) => <span key={i} style={{ ["--i" as string]: i, background: i % 2 ? "var(--tv-accent)" : "color-mix(in oklab, var(--tv-accent) 86%, black)" }} />)}
      {run.kind === "stinger" && (
        <>
          {colors.map((c) => (
            <span key={c} style={{ background: c }} />
          ))}
          <div className="tv-cover-mark" style={{ color: "var(--tv-on-accent)" }}>
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt="" className="max-h-[30vh] max-w-[50vw]" />
            ) : (
              <p className="tv-display max-w-[80vw] text-center text-[9vh] font-black leading-none">{eventName}</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
