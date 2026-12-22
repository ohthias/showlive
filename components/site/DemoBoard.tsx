"use client";

import { useEffect, useState } from "react";
import { Pause, Play, Trophy } from "lucide-react";
import { Blob, FlipNumber, StickerTag, Starburst } from "@/components/stage";

const TEAMS = ["Equipe Alfa", "Robôs do Sertão", "Mecatrônicos", "LEGOlândia", "Byte Bandeirante"];
const START = [312, 285, 270, 240, 198];

/** Telão de demonstração da landing: as notas "chegam" e a ordem muda. */
export function DemoBoard() {
  const [scores, setScores] = useState(START);
  const [flash, setFlash] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [last, setLast] = useState<{ team: string; pts: number } | null>(null);

  // Quem pediu menos movimento ao sistema já começa com tudo parado.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPaused(true);
  }, []);

  // O botão vale para a página toda: placar, faixa de ligas e fundo.
  useEffect(() => {
    const root = document.documentElement;
    if (paused) root.dataset.motion = "off";
    else delete root.dataset.motion;
    return () => void delete root.dataset.motion;
  }, [paused]);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      const i = Math.floor(Math.random() * TEAMS.length);
      const pts = 180 + Math.round(Math.random() * 22) * 10;
      setScores((prev) => prev.map((v, k) => (k === i ? Math.max(v, pts) : v)));
      setFlash(i);
      setLast({ team: TEAMS[i], pts });
    }, 2600);
    return () => clearInterval(id);
  }, [paused]);

  const order = scores.map((s, i) => ({ s, i })).sort((a, b) => b.s - a.s);

  return (
    <div className="relative">
      <Starburst size={96} tone="accent" rotate={12} className="absolute -right-6 -top-7" />
      <Blob size={80} tone="secondary" className="absolute -bottom-6 -left-6 opacity-80" />

      <div
        className="stage-night stage-noise relative overflow-hidden rounded-tl-[2rem] rounded-br-[2rem] border border-base-300 shadow-[8px_8px_0_0_var(--color-secondary)]"
        style={{ ["--tv-accent" as string]: "#e04444" }}
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3">
          <span className="inline-flex items-center gap-2 min-w-0 font-mono text-xs text-white/75">
            <span className="live-dot text-[#e04444]" />
            Telão · Regional Nordeste
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <StickerTag tone="accent" size="sm" shadow={false} rotate={2}>
              Demonstração
            </StickerTag>
            <button
              type="button"
              onClick={() => setPaused((v) => !v)}
              aria-label={paused ? "Retomar animações da página" : "Pausar animações da página"}
              className="grid size-8 place-items-center rounded-full bg-white/10 transition hover:bg-white/20 focus-visible:outline-white!"
            >
              {paused ? <Play size={14} /> : <Pause size={14} />}
            </button>
          </span>
        </div>

        <ol className="relative" style={{ height: TEAMS.length * 56 }}>
          {order.map(({ s, i }, pos) => (
            <li
              key={TEAMS[i]}
              className={`absolute inset-x-0 flex h-14 items-center gap-4 border-b border-white/5 px-5 transition-transform duration-700 ${
                flash === i ? "tv-flash" : ""
              }`}
              style={{ transform: `translateY(${pos * 56}px)` }}
            >
              <span
                className={`grid size-8 place-items-center rounded-tl-md rounded-br-md font-mono text-sm font-bold ${
                  pos === 0 ? "bg-[#fabd32] text-[#2f2108]" : "bg-white/10"
                }`}
              >
                {pos + 1}
              </span>
              <span className="flex-1 truncate font-semibold">{TEAMS[i]}</span>
              {pos === 0 && <Trophy size={16} className="text-[#fabd32]" />}
              <FlipNumber value={s} minDigits={3} className="font-mono text-lg font-bold tabular-nums" />
            </li>
          ))}
        </ol>

        <div className="flex items-center gap-3 stage-noise bg-primary px-5 py-2.5 font-mono text-[11px] text-white sm:text-xs">
          <span className="font-bold tracking-widest">ÚLTIMA NOTA</span>
          <span className="truncate opacity-90">{last ? `${last.team} · ${last.pts} pts` : "aguardando a mesa…"}</span>
        </div>
      </div>
    </div>
  );
}
