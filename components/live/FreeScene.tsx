"use client";

import { ImageIcon } from "lucide-react";
import { useServerClock } from "@/hooks/useLiveEvent";
import type { LiveSnapshot } from "@/lib/live/live-types";
import { fillVars, type Block, type Scene } from "@/lib/live/scenes";
import { QrCode } from "./QrBadge";
import type { SceneRow } from "./SceneViews";
import { MEDALS } from "./shared";
import { TimerDisplay } from "./TimerDisplay";

const COLOR = { text: "var(--tv-text)", accent: "var(--tv-accent)", secondary: "var(--tv-2)" } as const;
const JUSTIFY = { left: "justify-start text-left", center: "justify-center text-center", right: "justify-end text-right" } as const;

export interface FreeData {
  snapshot: LiveSnapshot;
  rows: SceneRow[];
  recent: string[];
  roundName: string | null;
  progress: { done: number; total: number } | null;
  clockOffset: number;
  code: string | null;
  medals: boolean;
  fg: string;
  bg: string;
  preview: boolean;
  /** Já resolvida (link ou aparelho); null = câmera desligada. */
  camera: React.ReactNode;
}

/** Cena livre: os blocos montados no Creator, em % da tela. */
export function FreeScene({ scene, ...d }: { scene: Scene } & FreeData) {
  const leader = d.rows.find((r) => r.evaluated)?.name ?? "";
  const vars = { evento: d.snapshot.event.name, rodada: d.roundName ?? "", lider: leader, codigo: d.code ?? "" };
  return (
    <div className="absolute inset-0">
      {scene.blocks.length === 0 && d.preview && <p className="absolute inset-0 grid place-items-center text-2xl opacity-70">Cena vazia. Adicione um bloco.</p>}
      {scene.blocks.map((b) => (
        <div key={b.id} className={`tv-block ${b.panel ? "tv-panel tv-r-lg overflow-hidden" : ""}`} style={{ left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, height: `${b.h}%`, color: b.kind === "shape" ? undefined : COLOR[b.color] }}>
          <BlockBody b={b} vars={vars} {...d} />
        </div>
      ))}
    </div>
  );
}

function Title({ text }: { text: string }) {
  if (!text) return null;
  return (
    <p className="shrink-0 truncate px-[3cqw] py-[1.2vh] font-mono text-[1.7vh] font-bold tracking-[0.2em]" style={{ background: "var(--tv-accent)", color: "var(--tv-on-accent)" }}>
      {text}
    </p>
  );
}

function BlockBody({ b, vars, snapshot: s, rows, recent, roundName, progress, clockOffset, code, medals, fg, bg, preview, camera }: { b: Block; vars: Parameters<typeof fillVars>[1] } & FreeData) {
  switch (b.kind) {
    case "text":
      return (
        <div className={`flex h-full items-center ${b.panel ? "px-[3cqw]" : ""} ${JUSTIFY[b.align]}`}>
          <p className="tv-display tv-block-text font-black" data-s={b.size}>
            {fillVars(b.text, vars)}
          </p>
        </div>
      );
    case "image":
      if (!b.url)
        return preview ? (
          <div className="grid h-full place-items-center border-2 border-dashed border-current/40 text-center text-xl">
            <span className="opacity-80">
              <ImageIcon className="mx-auto" size={40} /> Cole o link da imagem
            </span>
          </div>
        ) : null;
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={b.url} alt={b.text} className={`size-full object-contain ${b.panel ? "p-[4%]" : ""}`} />
      );
    case "shape":
      return <div className="tv-r size-full" style={{ background: COLOR[b.color] }} />;
    case "timer":
      return (
        <div className={`flex h-full items-center px-[4cqw] ${JUSTIFY[b.align]}`}>
          <TimerDisplay timer={s.event.timer} clockOffset={clockOffset} className="tv-num tv-block-num font-black" />
        </div>
      );
    case "clock":
      return (
        <div className={`flex h-full items-center ${b.panel ? "px-[4cqw]" : ""} ${JUSTIFY[b.align]}`}>
          <Clock offset={clockOffset} />
        </div>
      );
    case "round":
      return (
        <div className={`flex h-full flex-col justify-center gap-[1vh] px-[4cqw] ${b.align === "center" ? "text-center" : b.align === "right" ? "text-right" : ""}`}>
          <p className="tv-display truncate text-[4vh] font-black leading-none">{roundName ?? "Aguardando"}</p>
          {progress && (
            <>
              <div className="h-[1vh] overflow-hidden rounded-full" style={{ background: "var(--tv-soft)" }}>
                <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%`, background: "var(--tv-accent)" }} />
              </div>
              <p className="tv-num text-[1.9vh]">
                {progress.done}/{progress.total} equipes jogaram
              </p>
            </>
          )}
        </div>
      );
    case "ranking": {
      const list = rows.slice(0, b.topN);
      return (
        <div className="flex h-full flex-col" style={{ ["--rows" as string]: b.topN }}>
          <Title text={fillVars(b.text, vars)} />
          <ol className="flex min-h-0 flex-1 flex-col">
            {list.map((r) => {
              const medal = medals && r.evaluated && r.rank <= 3 ? MEDALS[r.rank - 1] : null;
              return (
                <li key={r.id} className="tv-block-row flex min-h-0 items-center gap-[2.5cqw] border-t px-[3cqw]" style={{ borderColor: "var(--tv-line)", flex: `0 0 ${100 / b.topN}%` }}>
                  <span className="tv-r tv-num grid size-[1.7em] shrink-0 place-items-center font-black" style={medal ? { background: medal.bg, color: medal.fg } : { background: "var(--tv-soft)" }}>
                    {r.rank}
                  </span>
                  <span className="tv-display min-w-0 flex-1 truncate font-bold">{r.name}</span>
                  <span className="tv-num font-black">{r.value ?? "—"}</span>
                </li>
              );
            })}
          </ol>
        </div>
      );
    }
    case "results":
      return (
        <div className="flex h-full flex-col" style={{ ["--rows" as string]: b.topN }}>
          <Title text={fillVars(b.text, vars)} />
          <ul className="flex min-h-0 flex-1 flex-col">
            {(recent.length ? recent.slice(0, b.topN) : ["Nenhuma nota ainda"]).map((l, i) => (
              <li key={i} className="tv-block-row flex min-h-0 items-center border-t px-[3cqw]" style={{ borderColor: "var(--tv-line)", flex: `0 0 ${100 / b.topN}%` }}>
                <span className={`truncate ${i === 0 ? "font-bold" : ""}`}>{l}</span>
              </li>
            ))}
          </ul>
        </div>
      );
    case "qr":
      return code ? (
        <div className="grid h-full place-items-center">
          <div className="tv-r-lg size-[min(100cqw,100cqh)] p-[6%]" style={{ background: fg }}>
            <QrCode code={code} fg={bg} bg={fg} className="size-full" />
          </div>
        </div>
      ) : null;
    case "camera":
      return camera ?? (preview ? <div className="tv-r-lg grid h-full place-items-center border-2 border-dashed border-current/40 p-4 text-center text-xl">Câmera desligada. Ligue em Exibição.</div> : null);
  }
}

function Clock({ offset }: { offset: number }) {
  const now = useServerClock(offset, 1000);
  return (
    <span className="tv-num tv-block-num font-black" suppressHydrationWarning>
      {new Date(now).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
    </span>
  );
}
