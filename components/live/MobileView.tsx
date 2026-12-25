"use client";

import { useState } from "react";
import Link from "next/link";
import { ExternalLink, House, ListOrdered, LogOut, Swords, WifiOff } from "lucide-react";
import type { LiveStatus } from "@/hooks/useLiveEvent";
import type { PlayoffState, RankingRow, RoundProgress } from "@/lib/competition/ranking";
import type { LiveActivity, LiveRound, LiveSnapshot } from "@/lib/live/live-types";
import type { MobileConfig, SectionId } from "@/lib/live/mobile";
import type { Celebration as CelebrationConfig, Scene } from "@/lib/live/scenes";
import { readableOn, resolveTvStyle } from "@/lib/live/themes";
import type { EventTheme } from "@/db/schema";
import { AllianceBoard } from "./AllianceBoard";
import { Bracket } from "./Bracket";
import { ScreenBanner } from "./ScreenBanner";
import { Background, Celebration, MobileList, tvRootProps, Waiting } from "./shared";
import { TimerDisplay } from "./TimerDisplay";

type Tab = "home" | "ranking" | "bracket";
const TAB_OF = (id: SectionId): Tab => (id === "ranking" ? "ranking" : id === "bracket" ? "bracket" : "home");

/** O que o visitante vê no celular. Seções, ordem e visual vêm do Creator. */
export function MobileView({
  snapshot: s,
  config,
  theme,
  ranking,
  playoffs,
  progress,
  current,
  quals,
  flashed,
  recent,
  latest,
  scene,
  celebration,
  celebrationConfig,
  camera,
  status,
  clockOffset,
  still,
  preview,
}: {
  snapshot: LiveSnapshot;
  config: MobileConfig;
  theme: EventTheme;
  ranking: RankingRow[];
  playoffs: PlayoffState;
  progress: RoundProgress[];
  current: LiveRound | null;
  quals: LiveRound[];
  flashed: Set<string>;
  recent: string[];
  latest: string;
  scene: Scene | null;
  celebration: LiveActivity | null;
  celebrationConfig: CelebrationConfig;
  camera: React.ReactNode;
  status: LiveStatus;
  clockOffset: number;
  still: boolean;
  preview: boolean;
}) {
  const style = resolveTvStyle(theme);
  const [bg, accent, text] = theme.colors;
  const onAccent = readableOn(accent, bg);
  const [tab, setTab] = useState<Tab>("home");
  const Main = preview ? "div" : "main";
  const hasBracket = s.settings.showBrackets && ["semifinal", "final", "done"].includes(playoffs.phase);

  const section = (id: SectionId): React.ReactNode => {
    switch (id) {
      case "welcome":
        return config.welcome ? <p className="tv-panel tv-r-lg whitespace-pre-line break-words p-4 text-[15px] leading-relaxed">{config.welcome}</p> : null;
      case "timer":
        return (
          <div className="tv-panel tv-r-lg flex items-center justify-between gap-3 px-4 py-3">
            <Label>Cronômetro</Label>
            <TimerDisplay timer={s.event.timer} clockOffset={clockOffset} className="tv-num text-4xl" />
          </div>
        );
      case "progress":
        return quals.length ? (
          <div role="region" aria-label="Progresso das rodadas" className="flex flex-wrap gap-2">
            {progress.map((p) => (
              <span
                key={p.round.id}
                className={`tv-r relative isolate overflow-hidden border px-3 py-1.5 font-mono text-xs font-bold ${current?.id === p.round.id ? "border-transparent" : "border-current/20"}`}
                style={current?.id === p.round.id ? { background: "color-mix(in oklab, var(--tv-accent) 22%, transparent)" } : undefined}
              >
                <span className="absolute inset-y-0 left-0 -z-10 opacity-45" style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%`, background: "var(--tv-accent)" }} />
                {p.round.name} · {p.complete ? "✓" : `${p.done}/${p.total}`}
              </span>
            ))}
          </div>
        ) : null;
      case "camera":
        return camera;
      case "now":
        return (
          <div className="tv-r-lg p-4" style={{ background: "color-mix(in oklab, var(--tv-accent) 18%, transparent)" }}>
            <Label>No telão agora</Label>
            <p className="tv-display mt-1 text-xl font-bold leading-tight">{scene ? (scene.layout === "title" && scene.title ? scene.title : scene.name) : "Classificação"}</p>
            {scene?.layout === "title" && scene.subtitle && <p className="mt-1 text-sm">{scene.subtitle}</p>}
          </div>
        );
      case "ranking":
        return s.teams.length === 0 ? (
          <Waiting text="As equipes ainda estão sendo cadastradas." />
        ) : s.alliance ? (
          <AllianceBoard snapshot={s} medals={style.medals} showDetails={s.settings.showTeamDetails} highlight={s.settings.highlightLeader} paused={still} rowsPerPage={s.settings.rowsPerPage} />
        ) : (
          <MobileList ranking={ranking} rounds={quals} highlight={s.settings.highlightLeader} flashed={flashed} f={s.event.scoring} medals={style.medals} variant={config.list} />
        );
      case "bracket":
        return hasBracket ? (
          <>
            <Label>Playoffs</Label>
            <div className="mt-3">
              <Bracket playoffs={playoffs} dense f={s.event.scoring} />
            </div>
          </>
        ) : null;
      case "results":
        return recent.length ? (
          <div className="tv-panel tv-r-lg p-4">
            <Label>Últimas notas</Label>
            <ul className="mt-2 space-y-2 text-sm">
              {recent.slice(0, 5).map((l, i) => (
                <li key={i} className={i === 0 ? "font-bold" : ""}>
                  {l}
                </li>
              ))}
            </ul>
          </div>
        ) : null;
      case "links":
        return config.links.length ? (
          <ul className="space-y-2">
            {config.links.map((l) => (
              <li key={l.url + l.label}>
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="tv-r-lg flex min-h-12 items-center justify-between gap-3 px-4 py-3 font-bold" style={{ background: accent, color: onAccent }}>
                  <span className="min-w-0 break-words">{l.label || new URL(l.url).hostname}</span>
                  <ExternalLink size={16} className="shrink-0" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        ) : null;
      case "sponsors":
        return config.sponsors.length ? (
          <div>
            <Label>Apoio</Label>
            <ul className="mt-3 grid grid-cols-2 gap-2">
              {config.sponsors.map((p, i) => {
                const body = p.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.image} alt={p.name || "Patrocinador"} loading="lazy" className="max-h-16 max-w-full object-contain" />
                ) : (
                  <span className="text-center font-bold">{p.name}</span>
                );
                const cls = "tv-panel tv-r-lg grid h-24 place-items-center p-3";
                return (
                  <li key={i}>
                    {p.url ? (
                      <a href={p.url} target="_blank" rel="noopener noreferrer" className={cls}>
                        {body}
                      </a>
                    ) : (
                      <div className={cls}>{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null;
    }
  };

  const on = config.sections.filter((x) => x.on).map((x) => x.id);
  const tabs: { id: Tab; label: string; icon: typeof House }[] = [
    { id: "home" as const, label: "Início", icon: House },
    ...(on.includes("ranking") ? [{ id: "ranking" as const, label: "Classificação", icon: ListOrdered }] : []),
    ...(on.includes("bracket") && hasBracket ? [{ id: "bracket" as const, label: "Playoffs", icon: Swords }] : []),
  ];
  const useTabs = config.nav === "tabs" && tabs.length > 1;
  const active = tabs.some((t) => t.id === tab) ? tab : "home";
  const visible = useTabs ? on.filter((id) => TAB_OF(id) === active) : on;

  return (
    <div className="tv-root relative isolate min-h-dvh overflow-x-clip" data-still={still ? "" : undefined} {...tvRootProps(theme, style)}>
      <div className="fixed inset-0 -z-10" aria-hidden>
        <Background theme={theme} style={style} />
      </div>
      <div className={`mx-auto flex min-h-dvh max-w-xl flex-col px-4 pt-4 ${useTabs ? "pb-28" : "pb-6"}`}>
        <header>
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-bold">
              <span className="tv-r inline-flex items-center gap-1.5 px-2 py-1" style={{ background: accent, color: onAccent }}>
                {s.event.status === "live" && <span className="live-dot" />}
                {s.event.status === "live" ? "AO VIVO" : s.event.status === "finished" ? "RESULTADO FINAL" : "EM PREPARAÇÃO"}
              </span>
              {status !== "live" && !preview && (
                <span className="inline-flex items-center gap-1">
                  <WifiOff size={12} /> {status === "offline" ? "SEM CONEXÃO" : "CONECTANDO"}
                </span>
              )}
            </div>
            <Link href="/entrar" className="btn btn-ghost btn-sm btn-square text-current" aria-label="Sair">
              <LogOut size={18} />
            </Link>
          </div>
          {config.showLogo && theme.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={theme.logoUrl} alt="" className="mt-3 h-14 w-auto max-w-full object-contain" />
          )}
          <h1 className="tv-display mt-3 break-words text-3xl font-black leading-[1.05] tracking-tight">{config.title || s.event.name}</h1>
          <span className="mt-3 block h-1 w-20 rounded-full" style={{ background: `linear-gradient(90deg, ${accent}, ${style.secondary})` }} />
        </header>
        <ScreenBanner message={s.settings.screenMessage} clockOffset={clockOffset} accent={accent} bg={onAccent} secondary={style.secondary} />
        {!preview && (
          <p className="sr-only" role="status">
            {latest}
          </p>
        )}
        <Main id={preview ? undefined : "conteudo"} tabIndex={-1} className="mt-5 flex-1 space-y-5">
          {visible.map((id) => {
            const body = section(id);
            return body ? <div key={id}>{body}</div> : null;
          })}
        </Main>
        <footer className="mt-8 flex items-center justify-between font-mono text-xs">
          <span>
            SHOW<b>LIVE</b> · ROBOSTAGE
          </span>
          <span>CÓDIGO {s.event.code}</span>
        </footer>
      </div>

      {useTabs && (
        <nav aria-label="Seções" className="fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)]" style={{ background: bg, borderColor: "var(--tv-line)" }}>
          <div className="mx-auto flex max-w-xl">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-current={active === id ? "page" : undefined}
                onClick={() => {
                  setTab(id);
                  window.scrollTo({ top: 0 });
                }}
                className="relative flex min-h-16 flex-1 cursor-pointer flex-col items-center justify-center gap-1 text-xs font-bold focus-visible:outline-current!"
              >
                {active === id && <span className="absolute inset-x-6 top-0 h-1 rounded-b-full" style={{ background: accent }} />}
                <Icon size={20} aria-hidden /> {label}
              </button>
            ))}
          </div>
        </nav>
      )}

      {celebration && config.celebrate && (
        <Celebration item={celebration} accent={accent} bg={bg} text={text} secondary={style.secondary} f={s.event.scoring} motion={style.motion} config={celebrationConfig} />
      )}
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <p className="font-mono text-xs font-bold uppercase tracking-[0.16em]">{children}</p>;
}
