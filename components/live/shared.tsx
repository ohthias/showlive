"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Lock, Search } from "lucide-react";
import type { EventTheme } from "@/db/schema";
import { formatScore, formatValue, type ScoreFormat } from "@/lib/competition/format";
import type { RankingRow } from "@/lib/competition/ranking";
import { backgroundSrc } from "@/lib/live/background-src";
import type { LiveActivity, LiveSnapshot } from "@/lib/live/live-types";
import type { MobileList as MobileListStyle } from "@/lib/live/mobile";
import type { Celebration as CelebrationConfig } from "@/lib/live/scenes";
import { FONTS, fontCss, isVideo, numFontCss, readableOn, type TvStyle } from "@/lib/live/themes";

/** Peças usadas tanto no telão (Telao) quanto na tela do celular (MobileView). */

export const MEDALS = [
  { bg: "linear-gradient(135deg,#ffe27a,#e0a821)", fg: "#2a1d00" },
  { bg: "linear-gradient(135deg,#f1f4f8,#aab4c0)", fg: "#1c2229" },
  { bg: "linear-gradient(135deg,#f0b27f,#b8693a)", fg: "#2a1405" },
];

/** Atributos e variáveis CSS da raiz `.tv-root` para um tema. */
export function tvRootProps(theme: EventTheme, style: TvStyle, slideMs = 12_000) {
  const [bg, accent, text] = theme.colors;
  return {
    "data-corners": style.corners,
    "data-panel": style.panel,
    "data-motion": style.motion,
    "data-layout": style.layout,
    "data-caps": FONTS.find((x) => x.id === style.font)?.caps ? "1" : "0",
    style: {
      "--tv-bg": bg,
      "--tv-accent": accent,
      "--tv-on-accent": readableOn(accent, bg),
      "--tv-text": text,
      "--tv-2": style.secondary,
      "--tv-font": fontCss(style.font),
      "--tv-num": numFontCss(style),
      "--slide-ms": `${slideMs}ms`,
      color: text,
      backgroundColor: bg,
    } as React.CSSProperties,
  };
}

/* ================================================================ fundo */

export function Background({ theme, style }: { theme: EventTheme; style: TvStyle }) {
  const [bg, accent] = theme.colors;
  const sec = style.secondary;
  const mix = (c: string, p: number) => `color-mix(in oklab, ${c} ${p}%, transparent)`;
  let base: string = bg;
  if (!theme.background) {
    if (style.bgStyle === "gradient") base = `linear-gradient(135deg, ${bg} 0%, ${bg} 35%, color-mix(in oklab, ${sec} 38%, ${bg}) 100%)`;
    else if (style.bgStyle === "spotlight")
      base = `radial-gradient(1200px 620px at 8% -12%, ${mix(accent, 26)}, transparent 62%), radial-gradient(900px 500px at 100% 110%, ${mix(sec, 14)}, transparent 60%), ${bg}`;
    else if (style.bgStyle === "mesh")
      base = `radial-gradient(40% 50% at 15% 20%, ${mix(accent, 22)}, transparent 70%), radial-gradient(35% 45% at 85% 15%, ${mix(sec, 20)}, transparent 70%), radial-gradient(45% 50% at 70% 90%, ${mix(accent, 14)}, transparent 70%), radial-gradient(30% 40% at 25% 85%, ${mix(sec, 12)}, transparent 70%), ${bg}`;
  }
  return (
    <div className="absolute inset-0 -z-10 overflow-hidden" aria-hidden>
      {theme.background ? (
        <>
          {isVideo(theme.background) ? (
            <video className="absolute inset-0 size-full object-cover" data-tv-bg src={theme.background} autoPlay loop muted playsInline />
          ) : (
            <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${backgroundSrc(theme.background)})` }} />
          )}
          <div
            className={`absolute inset-0 ${theme.blur ? "backdrop-blur-md" : ""}`}
            style={{ background: `linear-gradient(180deg, color-mix(in oklab, ${bg} 70%, transparent), color-mix(in oklab, ${bg} 92%, transparent))` }}
          />
        </>
      ) : (
        <div className="absolute inset-0" style={{ background: base }} />
      )}
      {!theme.background && style.bgStyle === "aurora" && (
        <>
          <span className="tv-blob" style={{ background: accent, left: "-18vmax", top: "-26vmax", ["--dur" as string]: "28s" }} />
          <span className="tv-blob" style={{ background: sec, right: "-22vmax", top: "-8vmax", ["--dur" as string]: "34s", animationDelay: "-9s" }} />
          <span className="tv-blob" style={{ background: accent, left: "20vmax", bottom: "-40vmax", opacity: 0.22, ["--dur" as string]: "40s", animationDelay: "-17s" }} />
        </>
      )}
      {style.pattern !== "none" && (
        <div className="tv-pattern" data-p={style.pattern} style={{ ["--tv-pat-op" as string]: style.patternOpacity / 100 }} />
      )}
      {/* vinheta: segura o contraste nas bordas */}
      <div className="absolute inset-0" style={{ background: `radial-gradient(120% 90% at 50% 40%, transparent 55%, color-mix(in oklab, ${bg} 70%, transparent) 100%)` }} />
    </div>
  );
}

export function Score({ value, f }: { value: number | null | undefined; f: ScoreFormat }) {
  if (value === undefined)
    return (
      <span className="opacity-30">
        <span aria-hidden>—</span>
        <span className="sr-only">sem nota</span>
      </span>
    );
  if (value === null)
    return (
      <span className="inline-flex items-center gap-1 opacity-60" title="Nota revelada ao fim da rodada">
        <Lock size={14} aria-hidden /> <span aria-hidden>✓</span>
        <span className="sr-only">nota revelada ao fim da rodada</span>
      </span>
    );
  return <>{formatValue(value, f)}</>;
}

export function RankBadge({ row, medals, highlight, size = "md" }: { row: { rank: number; evaluated: number }; medals: boolean; highlight: boolean; size?: "sm" | "md" | "lg" }) {
  const scored = row.evaluated > 0;
  const medal = medals && scored && row.rank <= 3 ? MEDALS[row.rank - 1] : null;
  const leader = !medal && highlight && scored && row.rank === 1;
  const cls = size === "lg" ? "size-14 text-2xl" : size === "sm" ? "size-8 text-base" : "size-10 text-lg";
  return (
    <span
      className={`tv-r tv-num inline-grid shrink-0 place-items-center font-bold ${cls}`}
      style={
        medal
          ? { background: medal.bg, color: medal.fg, boxShadow: "inset 0 -2px 0 rgb(0 0 0 / .18)" }
          : leader
            ? { background: "var(--tv-accent)", color: "var(--tv-on-accent, var(--tv-bg))" }
            : { background: "var(--tv-soft)" }
      }
    >
      {row.rank}
    </span>
  );
}

export function Move({ delta }: { delta: number | undefined }) {
  if (!delta) return null;
  const up = delta > 0;
  return (
    <span
      key={delta}
      className="tv-move tv-num inline-flex items-center text-sm font-bold"
      style={{ color: up ? "#3ddc84" : "#ff6b6b" }}
      title={up ? `Subiu ${delta}` : `Caiu ${-delta}`}
    >
      {up ? <ChevronUp size={16} strokeWidth={3} /> : <ChevronDown size={16} strokeWidth={3} />}
      <span aria-hidden>{Math.abs(delta)}</span>
      <span className="sr-only">{up ? `subiu ${delta}` : `caiu ${-delta}`}</span>
    </span>
  );
}

export function MobileList({
  ranking,
  rounds,
  highlight,
  flashed,
  f,
  medals,
  variant = "cards",
}: {
  ranking: RankingRow[];
  rounds: LiveSnapshot["rounds"];
  highlight: boolean;
  flashed: Set<string>;
  f: ScoreFormat;
  medals: boolean;
  variant?: MobileListStyle;
}) {
  const [q, setQ] = useState("");
  const [mine, setMine] = useState<string | null>(null);
  useEffect(() => setMine(localStorage.getItem("showlive:minha-equipe")), []);
  const pick = (id: string) => {
    const next = mine === id ? null : id;
    setMine(next);
    if (next) localStorage.setItem("showlive:minha-equipe", next);
    else localStorage.removeItem("showlive:minha-equipe");
  };
  const filtered = ranking.filter((r) => r.team.name.toLowerCase().includes(q.toLowerCase()));
  const pinned = ranking.find((r) => r.team.id === mine);
  const top = variant === "podium" && !q && ranking.length >= 3 && ranking[0].evaluated > 0 ? ranking.slice(0, 3) : [];
  const rest = top.length ? filtered.slice(3) : filtered;
  const compact = variant !== "cards";

  return (
    <div>
      <label className="tv-panel tv-r-lg flex items-center gap-2 px-3 py-2.5">
        <Search size={16} className="opacity-60" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Encontre sua equipe"
          aria-label="Encontre sua equipe"
          type="search"
          className="min-h-6 w-full bg-transparent text-base outline-none placeholder:text-current/75"
        />
      </label>
      {pinned && !q && (
        <div className="tv-r-lg mt-3 p-3" style={{ background: "color-mix(in oklab, var(--tv-accent) 20%, transparent)" }}>
          <p className="font-mono text-[10px] font-bold tracking-[0.2em] opacity-70">SUA EQUIPE</p>
          <p className="tv-display mt-1 text-lg font-bold">
            {pinned.rank}º · {pinned.team.name} · <span className="tv-num">{pinned.evaluated ? formatScore(pinned.score, f) : "—"}</span>
          </p>
        </div>
      )}
      {top.length > 0 && (
        <ol className="mt-5 flex items-end gap-2">
          {[top[1], top[0], top[2]].map((row) => {
            const i = top.indexOf(row);
            return (
              <li key={row.team.id} className={i === 0 ? "order-2 min-w-0 flex-[1.2]" : i === 1 ? "order-1 min-w-0 flex-1" : "order-3 min-w-0 flex-1"}>
                <button type="button" aria-pressed={mine === row.team.id} onClick={() => pick(row.team.id)} className="block w-full cursor-pointer text-center">
                  <span className="tv-display line-clamp-3 break-words text-sm font-bold leading-tight">{row.team.name}</span>
                  <span className="tv-num mt-1 block text-lg font-black">{row.evaluated ? formatValue(row.score, f) : "—"}</span>
                  <span
                    className={`tv-r-lg tv-num mt-2 grid place-items-center text-3xl font-black ${["h-28", "h-20", "h-14"][i]}`}
                    style={medals ? { background: MEDALS[i].bg, color: MEDALS[i].fg } : { background: i ? "var(--tv-soft)" : "var(--tv-accent)", color: i ? undefined : "var(--tv-on-accent)" }}
                  >
                    {row.rank}º
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      <ol className={compact ? "mt-3 space-y-1" : "mt-3 space-y-2"}>
        {rest.map((row) => {
          const leader = highlight && row.rank === 1 && row.evaluated > 0;
          return (
            <li
              key={row.team.id}
              className={`tv-panel tv-r-lg ${flashed.has(row.team.id) ? "tv-flash" : ""}`}
              style={leader ? { borderColor: "var(--tv-accent)" } : undefined}
            >
              <button
                type="button"
                aria-pressed={mine === row.team.id}
                onClick={() => pick(row.team.id)}
                className={`block w-full cursor-pointer text-left focus-visible:outline-current! ${compact ? "min-h-11 px-3 py-1.5" : "p-3"}`}
              >
              <span className="flex items-center gap-3">
                <RankBadge row={row} medals={medals} highlight={highlight} size="sm" />
                <span className="tv-display min-w-0 flex-1 break-words font-bold">{row.team.name}</span>
                {mine === row.team.id && <span aria-hidden className="text-xs opacity-60">★</span>}
                <span className="tv-num text-xl font-black">{row.evaluated ? formatValue(row.score, f) : "—"}</span>
              </span>
              {/* Nomes curtos (R1, R2…) e cada nota inteira numa linha: nada de "Round 1:" quebrando no meio. */}
              {!compact && <span className="tv-num mt-2 flex flex-wrap gap-x-3 gap-y-1 pl-11 text-xs">
                {rounds.map((r) => (
                  <span key={r.id} className="whitespace-nowrap" title={r.name}>
                    <span className="opacity-50">{r.name.replace(/^Round\s*/i, "R").replace(/^Rodada\s*/i, "R")}</span>{" "}
                    <span className="opacity-80"><Score value={row.byRound[r.id]} f={f} /></span>
                  </span>
                ))}
              </span>}
              </button>
            </li>
          );
        })}
      </ol>
      {!filtered.length && (
        <p className="mt-6 text-center text-sm" role="status">
          Nenhuma equipe com esse nome.
        </p>
      )}
      <p className="mt-3 text-center text-xs opacity-50">Toque numa equipe para fixá-la no topo.</p>
    </div>
  );
}

export function describe(a: LiveActivity, f: ScoreFormat) {
  const p = a.payload;
  const v = (n: number) => formatScore(n, p.unit ? { ...f, unit: p.unit, decimals: (p.decimals ?? f.decimals) as 0 | 1 | 2 } : f);
  switch (a.kind) {
    case "score":
      return p.points !== undefined ? `${p.team}: ${v(p.points)} · ${p.round}` : `${p.team} concluiu: ${p.round}`;
    case "score_edit":
      return p.points !== undefined ? `Nota revisada: ${p.team} · ${p.round} → ${v(p.points)}` : `Nota revisada: ${p.team} · ${p.round}`;
    case "score_void":
      return `${p.team} vai repetir: ${p.round}`;
    case "message":
    case "match":
      return p.message ?? "";
    default:
      return "";
  }
}

export function Waiting({ text }: { text: string }) {
  return (
    <div className="grid h-full min-h-[40vh] place-items-center text-center">
      <div>
        <span className="live-dot mx-auto block size-3" style={{ color: "var(--tv-accent)" }} />
        <p className="tv-display mt-6 text-2xl font-bold">Em instantes…</p>
        <p className="mt-2 opacity-60">{text}</p>
      </div>
    </div>
  );
}

/** Número que conta do valor anterior até o novo. */
export function useCountUp(value: number | null, enabled: boolean) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (!enabled || value === null || from.current === null || from.current === value) {
      from.current = value;
      setShown(value);
      return;
    }
    const start = from.current;
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 1100);
      const e = 1 - Math.pow(1 - k, 3);
      setShown(start + (value - start) * e);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      from.current = value;
    };
  }, [value, enabled]);
  return shown;
}

export function Celebration({
  item,
  accent,
  bg,
  text,
  secondary,
  f,
  motion,
  config,
}: {
  item: LiveActivity;
  accent: string;
  bg: string;
  text: string;
  secondary: string;
  f: ScoreFormat;
  motion: TvStyle["motion"];
  config: CelebrationConfig;
}) {
  const confetti = motion === "full" && (config.effect === "full" || config.effect === "confetti");
  const rays = motion === "full" && (config.effect === "full" || config.effect === "rays");
  const bits = useMemo(
    () =>
      Array.from({ length: confetti ? 48 : 0 }, (_, i) => ({
        left: Math.random() * 100,
        x: (Math.random() - 0.5) * 300,
        r: 360 + Math.random() * 720,
        d: 2 + Math.random() * 1.8,
        delay: Math.random() * 0.4,
        color: [accent, text, secondary, "#fabd32"][i % 4],
        round: i % 3 === 0,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.id, confetti],
  );
  const p = item.payload;
  const value = useCountUp(p.points ?? null, motion === "full");
  return (
    <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center overflow-hidden" style={{ background: "color-mix(in oklab, black 50%, transparent)" }} aria-hidden>
      {rays && <div className="tv-rays" />}
      {bits.map((b, i) => (
        <span
          key={i}
          className={`confetti-bit ${b.round ? "rounded-full" : "rounded-sm"}`}
          style={{
            left: `${b.left}%`,
            background: b.color,
            ["--x" as string]: `${b.x}px`,
            ["--r" as string]: `${b.r}deg`,
            ["--d" as string]: `${b.d}s`,
            ["--delay" as string]: `${b.delay}s`,
          }}
        />
      ))}
      <div
        className="celebrate-in tv-r-xl relative mx-6 max-w-3xl px-10 py-9 text-center md:px-16 md:py-12"
        style={{ background: bg, color: text, boxShadow: `12px 12px 0 0 ${accent}`, border: `2px solid ${accent}` }}
      >
        <p className="font-mono text-xs font-bold tracking-[0.3em] opacity-60">{[p.round, config.title].filter(Boolean).join(" · ").toUpperCase()}</p>
        <p className="tv-display mt-3 text-4xl font-black tracking-tight md:text-6xl">{p.team}</p>
        {p.points !== undefined && value !== null ? (
          <p className="tv-num mt-4 text-7xl font-black md:text-9xl" style={{ color: accent }}>
            {formatValue(value, p.unit ? { ...f, unit: p.unit, decimals: (p.decimals ?? f.decimals) as 0 | 1 | 2 } : f)}
            <span className="ml-2 text-2xl md:text-4xl">{p.unit ?? f.unit}</span>
          </p>
        ) : (
          <p className="mt-4 text-2xl opacity-80">Nota registrada — revelada ao fim da rodada.</p>
        )}
      </div>
    </div>
  );
}
