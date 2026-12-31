"use client";

import "./tv-fonts";
import "@/app/telao-a11y.css";
import "@/app/telao-creator.css";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Expand, Lock, LogOut, Minimize, Pause, Play, Trophy, WifiOff } from "lucide-react";
import { useLiveEvent } from "@/hooks/useLiveEvent";
import type { EventTheme } from "@/db/schema";
import type { LiveActivity, LiveSnapshot } from "@/lib/live/live-types";
import {
  computeExtraRanking,
  computePlayoffs,
  computeRanking,
  currentRound,
  qualifyingRounds,
  roundProgress,
  type RankingRow,
} from "@/lib/competition/ranking";
import { readableOn, resolveTvStyle, sanitizeTheme, type TvStyle } from "@/lib/live/themes";
import { Bracket } from "./Bracket";
import { AllianceBoard } from "./AllianceBoard";
import { AwardsScreen } from "@/components/awards/AwardsScreen";
import { CameraFeed, CameraMenu, useLocalCamera } from "./CameraFeed";
import { ScreenBanner } from "./ScreenBanner";
import { ScheduleStrip } from "@/components/schedule/ScheduleStrip";
import { TimerDisplay } from "./TimerDisplay";
import { QrBadge } from "./QrBadge";
import { useWakeLock } from "@/hooks/useWakeLock";
import { bestLabel, formatClockTime, formatScore, formatValue, type ScoreFormat } from "@/lib/competition/format";
import { computeAllianceRanking } from "@/lib/competition/alliance";
import { sanitizeScene, sanitizeScenes, sceneAt, sceneFlags, sceneTheme, type Scene, type ScenesState } from "@/lib/live/scenes";
import { mobileTheme, sanitizeMobile, type MobileConfig } from "@/lib/live/mobile";
import { FreeScene } from "./FreeScene";
import { MobileView } from "./MobileView";
import { TransitionCover, useSceneSwap } from "./SceneTransition";
import { Background, Celebration, describe, MEDALS, Move, RankBadge, Score, tvRootProps, useCountUp, Waiting } from "./shared";
import { LeadersBoard, LowerThird, ScenePodium, SpotlightBoard, TitleCard, type SceneRow } from "./SceneViews";

/** Tela de visitante (celular em pé ou deitado). Igual a .tv-only-phone em app/telao-creator.css. */
const PHONE_QUERY = "(max-width: 767.98px), (pointer: coarse) and (max-height: 480px) and (orientation: landscape)";
const MOVE_MS = 25_000;

type Slide = { kind: "ranking"; page: number } | { kind: "bracket" } | { kind: "podium" } | { kind: "extra"; roundId: string };
type Moves = Map<string, number>;

/** Rascunho do Creator, já limpo. */
interface PreviewDraft {
  theme: EventTheme;
  mobile: MobileConfig;
  scenes: ScenesState;
  scene: Scene | null;
  replay: number;
}

/** Cena no ar agora; no rodízio, acorda sozinho na hora da próxima. */
function useScheduledScene(state: ScenesState, clockOffset: number, serverNow: number, paused: boolean) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    if (paused || !state.rotation.on) return;
    let id: ReturnType<typeof setTimeout>;
    const tick = () => {
      const t = Date.now() + clockOffset;
      setNow(t);
      const { nextIn } = sceneAt(state, t);
      if (nextIn !== null) id = setTimeout(tick, nextIn + 20);
    };
    tick();
    return () => clearTimeout(id);
  }, [state, clockOffset, paused]);
  return sceneAt(state, now).scene;
}

/**
 * `forceScene` (só na prévia do hub): id da cena a mostrar, ou "auto" para o
 * modo automático. Sem ele, o telão mostra a cena que está no ar.
 */
export function Telao({ initial, preview = false, forceScene }: { initial: LiveSnapshot; preview?: boolean; forceScene?: string }) {
  const { snapshot: s, status, clockOffset } = useLiveEvent(initial, "public", { enabled: !preview });
  useWakeLock(!preview);
  const f = s.event.scoring;

  /* Na prévia, o Creator manda o rascunho (visual, cenas, celular) por postMessage. */
  const [draft, setDraft] = useState<PreviewDraft | null>(null);
  useEffect(() => {
    if (!preview) return;
    const on = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.type !== "showlive:draft") return;
      const d = e.data;
      setDraft({
        theme: sanitizeTheme(d.theme, s.event.theme),
        mobile: sanitizeMobile(d.mobile, s.settings),
        scenes: sanitizeScenes(d.scenes),
        scene: d.scene ? sanitizeScene(d.scene) : null,
        replay: Number(d.replay) || 0,
      });
    };
    window.addEventListener("message", on);
    window.parent?.postMessage({ type: "showlive:preview-ready" }, window.location.origin);
    return () => window.removeEventListener("message", on);
  }, [preview, s.event.theme, s.settings]);

  /* ---------------------------------------------- pausar movimento */
  const rootRef = useRef<HTMLDivElement>(null);
  const [still, setStill] = useState(false);

  const show = draft?.scenes ?? s.settings.scenes;
  const scheduled = useScheduledScene(show, clockOffset, initial.serverNow, still);
  const target: Scene | null = draft
    ? draft.scene
    : forceScene !== undefined
      ? forceScene === "auto"
        ? null
        : (show.items.find((x) => x.id === forceScene) ?? null)
      : scheduled;
  const eventTheme = draft?.theme ?? s.event.theme;
  const { scene, enter, cover } = useSceneSwap(target, show.transition, resolveTvStyle(eventTheme).motion === "off", draft?.replay ?? 0);
  const flags = sceneFlags(scene, s.settings);
  const free = scene?.layout === "free";

  const mobile = useMemo(() => draft?.mobile ?? sanitizeMobile(s.event.theme.mobile, s.settings), [draft?.mobile, s.event.theme.mobile, s.settings]);
  const theme = sceneTheme(eventTheme, scene);
  const baseStyle = resolveTvStyle(theme);
  // A cena pode trocar o estilo da tabela sem mexer no tema.
  const style: TvStyle = scene?.layout === "ranking" && scene.board !== "theme" ? { ...baseStyle, layout: scene.board } : baseStyle;
  const [bg, accent, text] = theme.colors;
  // Na prévia, o telão aparece dentro do hub, que já tem a sua <main>.
  const Main = preview ? "div" : "main";
  const onAccent = readableOn(accent, bg);

  const ranking = useMemo(() => computeRanking(s.teams, s.rounds, s.scores, s.settings), [s]);
  const playoffs = useMemo(() => computePlayoffs(s.teams, s.rounds, s.scores, s.settings), [s]);
  const progress = useMemo(() => roundProgress(s.teams, s.rounds, s.scores), [s]);
  const current = useMemo(() => currentRound(s.teams, s.rounds, s.scores), [s]);
  const quals = useMemo(() => qualifyingRounds(s.rounds), [s.rounds]);
  const flashed = useFlashedTeams(s);
  const moves = useRankMoves(ranking);
  const celebration = useCelebrations(s.activity, s.settings.celebrateScores, show.celebration.sec * 1000);

  /* Linhas genéricas para as disposições das cenas (rodadas ou alianças). */
  const sceneRows: SceneRow[] = useMemo(() => {
    const sub = (t: { number: string | null; organization: string | null }) =>
      s.settings.showTeamDetails ? [t.number && `#${t.number}`, t.organization].filter(Boolean).join(" · ") || null : null;
    if (s.alliance) {
      const cfg = s.alliance.config;
      return computeAllianceRanking(s.teams, s.matches.map((m) => ({ ...m, final: m.status === "final" })), cfg).map((r) => ({
        id: r.team.id,
        rank: r.rank,
        name: r.team.name,
        sub: sub(r.team),
        value: r.evaluated ? (cfg.rankBy === "score_avg" ? `${r.avg.toFixed(1)}` : cfg.rankBy === "rp_total" ? `${r.rp} RP` : `${r.rs.toFixed(2)} RS`) : null,
        detail: r.played ? `${r.wins}V · ${r.losses}D · ${r.ties}E` : null,
        evaluated: r.evaluated > 0,
      }));
    }
    return ranking.map((r) => ({
      id: r.team.id,
      rank: r.rank,
      name: r.team.name,
      sub: sub(r.team),
      value: r.evaluated ? formatScore(r.score, f) : null,
      detail: quals.length > 1 ? quals.map((q) => `${q.name}: ${r.byRound[q.id] == null ? "—" : formatValue(r.byRound[q.id] as number, f)}`).join("  ·  ") : null,
      evaluated: r.evaluated > 0,
    }));
  }, [s, ranking, quals, f]);
  const recentLines = useMemo(() => s.activity.map((a) => describe(a, f)).filter(Boolean), [s.activity, f]);
  const latest = useMemo(() => {
    const last = s.activity.reduce<LiveActivity | null>((m, a) => (!m || a.id > m.id ? a : m), null);
    return last ? describe(last, f) : "";
  }, [s.activity, f]);
  const currentProgress = current ? progress.find((p) => p.round.id === current.id) : null;

  /* --------------------------------------------------------- slides */
  const maxPerPage = Math.round(Math.max(5, s.settings.rowsPerPage) * (style.layout === "split" ? 2 : style.layout === "compact" ? 1.5 : 1));
  const pages = Math.max(1, Math.ceil(ranking.length / maxPerPage));
  /* distribui por igual: 12 equipes em 2 páginas = 6 + 6, não 10 + 2 */
  const perPage = Math.max(1, Math.ceil(ranking.length / pages));
  const slides: Slide[] = useMemo(() => {
    const list: Slide[] = [];
    if (s.event.status === "finished" && ranking.length >= 3 && ranking[0].evaluated > 0) list.push({ kind: "podium" });
    for (let p = 0; p < pages; p++) list.push({ kind: "ranking", page: p });
    if (s.settings.showBrackets && ["semifinal", "final", "done"].includes(playoffs.phase)) list.push({ kind: "bracket" });
    for (const r of s.rounds)
      if (r.kind === "extra" && s.scores.some((x) => x.roundId === r.id)) list.push({ kind: "extra", roundId: r.id });
    return list;
  }, [pages, playoffs.phase, s.settings.showBrackets, s.event.status, ranking, s.rounds, s.scores]);
  const tbIdx = useMemo(() => {
    const m = new Map<string, number | null | undefined>();
    for (const x of s.scores) m.set(`${x.teamId}:${x.roundId}`, x.tb);
    return m;
  }, [s.scores]);
  const showTb = s.event.format === "obr";

  useEffect(() => {
    const video = rootRef.current?.querySelector<HTMLVideoElement>("video[data-tv-bg]");
    if (!video) return;
    if (still || window.matchMedia("(prefers-reduced-motion: reduce)").matches) video.pause();
    else void video.play().catch(() => undefined);
  }, [still, theme.background]);

  const slideMs = show.pages.sec * 1000;
  const [slideIdx, setSlideIdx] = useState(0);
  useEffect(() => {
    if (still || slides.length <= 1) return;
    const id = setInterval(() => setSlideIdx((i) => i + 1), slideMs);
    return () => clearInterval(id);
  }, [slides.length, still, slideMs]);
  const activeSlide = slideIdx % slides.length;
  const slide = slides[activeSlide] ?? slides[0];

  /* ---------------------------------------------------- tela cheia */
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());

  /* ------------------------------------------------------- câmera */
  const cam = s.settings.camera;
  const [localCam, setLocalCam] = useLocalCamera(s.event.id);
  // Câmera do aparelho só liga onde o operador ativou; transmissão por link aparece em todas as telas.
  const camAvailable = cam.enabled && (cam.source === "url" || preview || localCam.use);
  const camScene = scene?.layout === "camera";
  // Janela da câmera por cima da classificação só nas cenas que permitem.
  const camOn = camAvailable && flags.cameraOverlay && !camScene;
  // Um só player por vez (a câmera local não deve abrir duas vezes): decide pelo tamanho da tela.
  const [desktop, setDesktop] = useState<boolean | null>(null);
  useEffect(() => {
    const mq = window.matchMedia(PHONE_QUERY);
    const on = () => setDesktop(!mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  // No celular a câmera é uma seção própria e só faz sentido por link.
  const camMobile = cam.enabled && (cam.source === "url" || preview) && desktop === false;
  const camDesk = camOn && desktop === true;
  const camFeed = (extra = "") => <CameraFeed camera={cam} deviceId={localCam.deviceId} preview={preview} className={extra} />;
  const pipWidth = { s: "22vw", m: "30vw", l: "38vw" }[cam.size];
  const pipPos = { br: "bottom-24 right-6", bl: "bottom-24 left-6", tr: "top-6 right-6", tl: "top-6 left-6" }[cam.corner];

  const controls = (
    <>
      {cam.enabled && cam.source === "local" && (
        <span className="hidden md:block">
          <CameraMenu pref={localCam} onChange={setLocalCam} />
        </span>
      )}
      <button
        type="button"
        onClick={() => setStill((v) => !v)}
        className="btn btn-ghost btn-sm btn-square text-current"
        aria-label={still ? "Retomar movimento e troca de páginas" : "Pausar movimento e troca de páginas"}
        title={still ? "Retomar" : "Pausar"}
      >
        {still ? <Play size={18} /> : <Pause size={18} />}
      </button>
      <button type="button" onClick={toggleFull} className="btn btn-ghost btn-sm btn-square text-current" aria-label={full ? "Sair da tela cheia" : "Tela cheia"}>
        {full ? <Minimize size={18} /> : <Expand size={18} />}
      </button>
      <Link href="/entrar" className="btn btn-ghost btn-sm btn-square text-current" aria-label="Sair">
        <LogOut size={18} />
      </Link>
    </>
  );

  // Cerimônia de premiação no ar: ocupa a tela toda, no projetor e no celular.
  if (s.awards && !preview) return <AwardsScreen view={s.awards} theme={s.event.theme} clockOffset={clockOffset} controls={controls} offline={status === "offline"} />;

  const statusBadge =
    s.event.status === "live" ? "AO VIVO" : s.event.status === "finished" ? "RESULTADO FINAL" : "EM PREPARAÇÃO";

  const boardProps = {
    rounds: quals,
    mode: s.settings.rankingMode,
    f,
    tb: showTb ? (t: string, r: string) => tbIdx.get(`${t}:${r}`) : null,
    showDetails: s.settings.showTeamDetails,
    highlight: s.settings.highlightLeader,
    flashed,
    moves: style.rankMoves ? moves : new Map(),
    medals: style.medals,
    animate: style.motion !== "off",
  };

  const phone = desktop !== true && (
    <div className="tv-only-phone">
      <ScheduleStrip phone schedule={s.schedule} clockOffset={clockOffset} colors={mobileTheme(eventTheme, mobile).colors} />
      <MobileView
        snapshot={s}
        config={mobile}
        theme={mobileTheme(eventTheme, mobile)}
        ranking={ranking}
        playoffs={playoffs}
        progress={progress}
        current={current}
        quals={quals}
        flashed={flashed}
        recent={recentLines}
        latest={latest}
        scene={target}
        celebration={celebration}
        celebrationConfig={show.celebration}
        camera={camMobile ? camFeed() : null}
        status={status}
        clockOffset={clockOffset}
        still={still}
        preview={preview}
      />
    </div>
  );
  if (desktop === false) return phone;

  return (
    <>
    {phone}
    <div
      ref={rootRef}
      data-still={still ? "" : undefined}
      className="tv-only-screen tv-root relative isolate min-h-dvh overflow-hidden"
      {...tvRootProps(theme, style, slideMs)}
    >
      <div key={`bg-${scene?.look ? scene.id : "event"}`} className={enter ? "tv-bg-enter" : undefined}>
        <Background theme={theme} style={style} />
      </div>

      <div
        key={`scene-${enter?.n ?? 0}`}
        data-enter={enter?.kind}
        style={enter ? ({ "--tms": `${enter.ms}ms` } as React.CSSProperties) : undefined}
        className={`tv-scene relative z-10 mx-auto flex min-h-dvh flex-col ${free ? "" : "max-w-[105rem] px-4 py-4 md:px-10 md:py-6"}`}
      >
        {free && (
          <FreeScene
            scene={scene}
            snapshot={s}
            rows={sceneRows}
            recent={recentLines}
            roundName={current?.name ?? null}
            progress={currentProgress ? { done: currentProgress.done, total: currentProgress.total } : null}
            clockOffset={clockOffset}
            code={preview ? (s.event.code ?? "PREVIA") : s.event.code}
            medals={style.medals}
            fg={text}
            bg={bg}
            preview={preview}
            camera={camAvailable && desktop ? camFeed("size-full") : null}
          />
        )}
        {/* ------------------------------------------------ topo */}
        <header className={`flex flex-wrap items-center gap-x-6 gap-y-3 ${flags.header && !free ? "" : "hidden"}`}>
          {theme.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={theme.logoUrl} alt="" className="h-12 w-auto md:h-16" />
          )}
          <div className="order-first min-w-0 basis-full md:order-none md:basis-0 md:flex-1">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold tracking-[0.2em] md:text-xs">
              <span className="tv-r inline-flex items-center gap-1.5 px-2 py-1" style={{ background: accent, color: onAccent }}>
                {s.event.status === "live" && <span className="live-dot" />}
                {statusBadge}
              </span>
              <span className="opacity-60">
                {s.event.format === "obr" ? "OBR" : s.event.format === "custom" ? "DESAFIO" : s.event.format === "alliance" ? "ALIANÇAS" : "FLL"} ·{" "}
                {s.event.seasonLabel.toUpperCase()}
              </span>
              {preview && (
                <span className="tv-r border border-current/30 px-2 py-1">PRÉVIA · {s.event.code ? "AO VIVO" : "FORA DO AR"}</span>
              )}
              {status !== "live" && !preview && (
                <span className="inline-flex items-center gap-1 opacity-70">
                  <WifiOff size={12} /> {status === "offline" ? "SEM CONEXÃO" : "CONECTANDO"}
                </span>
              )}
            </div>
            <h1 className="tv-display mt-2 text-3xl font-black leading-[1.05] tracking-tight md:truncate md:text-4xl lg:text-5xl 2xl:text-6xl">
              {s.event.name}
            </h1>
            <span className="mt-2 block h-1 w-20 rounded-full" style={{ background: `linear-gradient(90deg, ${accent}, ${style.secondary})` }} />
            {s.event.challenge?.objective && (
              <p className="mt-2 hidden max-w-3xl truncate text-sm opacity-60 md:block">{s.event.challenge.objective}</p>
            )}
          </div>

          {flags.timer && scene?.layout !== "spotlight" && scene?.layout !== "title" && (
            <div className="tv-panel tv-r-lg flex items-center gap-3 px-4 py-1.5 md:block md:px-5 md:py-2 md:text-right">
              <p className="font-mono text-[10px] font-bold tracking-[0.2em] opacity-60">CRONÔMETRO</p>
              <TimerDisplay timer={s.event.timer} clockOffset={clockOffset} className="tv-num text-2xl md:text-6xl" />
            </div>
          )}

          <div className={`ml-auto flex items-center gap-1 opacity-80 transition focus-within:opacity-100 hover:opacity-100 md:ml-0 ${preview ? "hidden" : ""}`}>{controls}</div>
        </header>
        {/* Cena sem cabeçalho: os controles do aparelho ficam num canto, quase invisíveis. */}
        {(!flags.header || free) && !preview && (
          <div className="fixed right-4 top-4 z-30 hidden items-center gap-1 opacity-0 transition hover:opacity-100 focus-within:opacity-100 md:flex">{controls}</div>
        )}

        {!(camDesk && cam.layout === "full") && !(camScene && camAvailable && desktop) && (
          <div className={free ? "relative z-20 px-6" : "contents"}>
            <ScreenBanner message={s.settings.screenMessage} clockOffset={clockOffset} accent={accent} bg={onAccent} secondary={style.secondary} />
          </div>
        )}

        {/* Programação: agora e a seguir. A cena livre tem a própria composição. */}
        {flags.header && (scene?.layout as string | undefined) !== "free" && <ScheduleStrip schedule={s.schedule} clockOffset={clockOffset} colors={theme.colors} />}

        {/* ------------------------------------------ progresso */}
        {quals.length > 0 && (!scene || scene.layout === "ranking") && flags.header && (
          <div role="region" aria-label="Progresso das rodadas" className="mt-5 flex flex-wrap gap-2">
            {progress.map((p) => {
              const active = current?.id === p.round.id;
              const pct = p.total ? (p.done / p.total) * 100 : 0;
              return (
                <div
                  key={p.round.id}
                  className={`tv-r relative isolate overflow-hidden border px-3 py-1.5 font-mono text-[11px] font-bold tracking-wider md:text-xs ${
                    active ? "border-transparent" : "border-current/15 opacity-70"
                  }`}
                  style={active ? { background: `color-mix(in oklab, ${accent} 22%, transparent)` } : undefined}
                >
                  <span className="absolute inset-y-0 left-0 -z-10 opacity-45 transition-[width] duration-700" style={{ width: `${pct}%`, background: accent }} />
                  {p.round.name.toUpperCase()} · {p.complete ? "✓" : `${p.done}/${p.total}`}
                </div>
              );
            })}
            {playoffs.phase !== "off" && playoffs.phase !== "waiting" && (
              <div className="tv-r px-3 py-1.5 font-mono text-[11px] font-bold tracking-wider md:text-xs" style={{ background: accent, color: onAccent }}>
                PLAYOFFS · {playoffs.phase === "done" ? "ENCERRADOS" : playoffs.phase === "semifinal" ? "SEMIFINAL" : "FINAL"}
              </div>
            )}
          </div>
        )}

        {/* Leitor de tela: só a novidade mais recente, sem repetir o letreiro. */}
        {!preview && (
          <p className="sr-only" role="status">
            {latest}
          </p>
        )}

        {/* ------------------------------------------- conteúdo */}
        <Main id={preview ? undefined : "conteudo"} tabIndex={-1} className="mt-5 flex-1">
          {camDesk && cam.layout === "full" ? (
            <div className="relative">
              {camFeed("mx-auto max-h-[calc(100dvh-16rem)]")}
              <ScreenBanner message={s.settings.screenMessage} clockOffset={clockOffset} accent={accent} bg={onAccent} secondary={style.secondary} overlay />
            </div>
          ) : null}
          <div
            className={
              camDesk && cam.layout === "full"
                ? "hidden"
                : camDesk && cam.layout === "split"
                  ? "md:grid md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] md:items-start md:gap-6"
                  : ""
            }
          >
          <div className={`min-w-0 ${scene && scene.layout !== "ranking" ? "hidden" : ""}`}>
          {scene && scene.layout !== "ranking" ? null : s.teams.length === 0 ? (
            <Waiting text="As equipes ainda estão sendo cadastradas." />
          ) : s.alliance ? (
            <AllianceBoard
              snapshot={s}
              medals={style.medals}
              showDetails={s.settings.showTeamDetails}
              highlight={s.settings.highlightLeader}
              paused={still}
              rowsPerPage={Math.round(Math.max(5, s.settings.rowsPerPage) * (style.layout === "compact" ? 1.5 : 1))}
            />
          ) : (
            <>
              <div>
                <div key={`${slide.kind}-${slide.kind === "ranking" ? slide.page : slide.kind === "extra" ? slide.roundId : ""}-${style.layout}`} className="tv-page" data-t={slideIdx > 0 ? show.pages.kind : "fade"}>
                  {slide.kind === "ranking" &&
                    (() => {
                      const rows = ranking.slice(slide.page * perPage, (slide.page + 1) * perPage);
                      if (style.layout === "cards") return <CardsBoard rows={rows} {...boardProps} />;
                      if (style.layout === "split") return <SplitBoard rows={rows} {...boardProps} />;
                      return <TableBoard rows={rows} compact={style.layout === "compact"} {...boardProps} />;
                    })()}
                  {slide.kind === "bracket" && (
                    <div className="tv-panel tv-r-xl p-10">
                      <Bracket playoffs={playoffs} f={s.event.scoring} />
                    </div>
                  )}
                  {slide.kind === "podium" && <Podium rows={ranking} champion={playoffs.champion?.name} f={f} medals={style.medals} />}
                  {slide.kind === "extra" && <ExtraBoard snapshot={s} roundId={slide.roundId} medals={style.medals} />}
                </div>

                {slides.length > 1 && (
                  <div className="mt-5 flex justify-center gap-2" aria-hidden>
                    {slides.map((sl, i) => (
                      <span
                        key={i}
                        className="relative h-1.5 overflow-hidden rounded-full transition-all duration-500"
                        style={{ width: i === activeSlide ? 40 : 8, background: "color-mix(in oklab, currentColor 25%, transparent)" }}
                        title={sl.kind}
                      >
                        {i === activeSlide && (
                          <span key={slideIdx} className="tv-dot-fill absolute inset-y-0 left-0 rounded-full" style={{ background: accent }} />
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
          </div>
          {camDesk && cam.layout === "split" && <div className="sticky top-6">{camFeed()}</div>}
          </div>
          {/* Disposições das cenas (o celular tem a própria tela, em MobileView). */}
          {scene && scene.layout !== "ranking" && !free && (
            <div>
              {scene.layout === "leaders" && <LeadersBoard rows={sceneRows} topN={scene.topN} medals={style.medals} />}
              {scene.layout === "spotlight" && (
                <SpotlightBoard
                  snapshot={s}
                  rows={sceneRows}
                  topN={scene.topN}
                  roundName={current?.name ?? null}
                  progress={currentProgress ? { done: currentProgress.done, total: currentProgress.total } : null}
                  recent={recentLines}
                  clockOffset={clockOffset}
                  medals={style.medals}
                />
              )}
              {scene.layout === "title" && (
                <TitleCard
                  scene={scene}
                  eventName={s.event.name}
                  logoUrl={flags.header ? null : theme.logoUrl}
                  code={preview ? (s.event.code ?? "PREVIA") : s.event.code}
                  showQr={flags.qr}
                  showTimer={flags.timer}
                  snapshot={s}
                  clockOffset={clockOffset}
                  fg={text}
                  bg={bg}
                />
              )}
              {scene.layout === "podium" && <ScenePodium rows={sceneRows} medals={style.medals} champion={s.alliance ? null : playoffs.champion?.name} />}
              {scene.layout === "camera" &&
                (camAvailable ? (
                  <div className="relative">
                    <CameraFeed camera={{ ...cam, layout: "full" }} deviceId={localCam.deviceId} preview={preview} className="mx-auto max-h-[calc(100dvh-8rem)]" />
                    <div className="absolute inset-x-6 bottom-6">
                      <LowerThird rows={sceneRows} topN={scene.topN} medals={style.medals} label={cam.label ? cam.label.toUpperCase() : "CLASSIFICAÇÃO"} />
                    </div>
                    <ScreenBanner message={s.settings.screenMessage} clockOffset={clockOffset} accent={accent} bg={onAccent} secondary={style.secondary} overlay />
                  </div>
                ) : (
                  <Waiting text={cam.enabled ? "Ative a câmera neste computador no menu de câmera (canto superior)." : "A câmera está desligada. Ligue em Creator › Exibição."} />
                ))}
            </div>
          )}
          {camDesk && cam.layout === "pip" && (
            <div className={`fixed z-20 ${pipPos}`} style={{ width: pipWidth }}>
              {camFeed("shadow-2xl")}
            </div>
          )}
        </Main>

        {flags.ticker && (
          <div className={free ? "relative z-20 px-6 pb-6" : "contents"}>
            <Ticker items={s.activity} accent={accent} onAccent={onAccent} bg={bg} text={text} f={f} />
          </div>
        )}

        {flags.qr && scene?.layout !== "title" && !free && s.event.code && !preview && (
          <div className={`fixed bottom-24 z-20 ${camOn && cam.layout === "pip" && cam.corner === "br" ? "left-6" : "right-6"}`}>
            <QrBadge code={s.event.code} fg={bg} bg={text} />
          </div>
        )}
        <footer className={`mt-4 items-center justify-between font-mono text-[10px] tracking-[0.15em] opacity-45 ${free ? "hidden" : "flex"}`}>
          <span>
            SHOW<b>LIVE</b> · ROBOSTAGE
          </span>
          <span>CÓDIGO {s.event.code}</span>
        </footer>
      </div>

      <TransitionCover run={cover} eventName={s.event.name} logoUrl={theme.logoUrl} />
      {celebration && desktop && (
        <Celebration item={celebration} accent={accent} bg={bg} text={text} secondary={style.secondary} f={f} motion={style.motion} config={show.celebration} />
      )}
    </div>
    </>
  );
}

/* ============================================================== partes */

type BoardProps = {
  rows: RankingRow[];
  rounds: LiveSnapshot["rounds"];
  mode: "best" | "sum" | "best2";
  f: ScoreFormat;
  tb: ((teamId: string, roundId: string) => number | null | undefined) | null;
  showDetails: boolean;
  highlight: boolean;
  flashed: Set<string>;
  moves: Moves;
  medals: boolean;
  animate: boolean;
};

function Total({ row, f, animate }: { row: RankingRow; f: ScoreFormat; animate: boolean }) {
  const v = useCountUp(row.evaluated ? row.score : null, animate);
  if (!row.evaluated || v === null) return <span className="opacity-30">—</span>;
  return <>{formatValue(v, f)}</>;
}

function TeamName({ row, showDetails, leader, size }: { row: RankingRow; showDetails: boolean; leader: boolean; size: string }) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-3">
        <span className={`tv-display truncate font-bold ${size}`}>{row.team.name}</span>
        {leader && <Trophy size={20} className="shrink-0" style={{ color: "var(--tv-accent)" }} />}
      </div>
      {showDetails && (row.team.number || row.team.organization) && (
        <p className="truncate font-mono text-xs opacity-50">
          {[row.team.number && `#${row.team.number}`, row.team.organization].filter(Boolean).join(" · ")}
        </p>
      )}
    </div>
  );
}

/** Cabeçalho da rodada: "R1" em telas médias, "ROUND 1" a partir de lg. */
function RoundLabel({ name }: { name: string }) {
  const short = name.replace(/^Round\s*/i, "R").replace(/^Rodada\s*/i, "R");
  return (
    <>
      <span className="lg:hidden" title={name}>{short.toUpperCase()}</span>
      <span className="hidden lg:inline">{name.toUpperCase()}</span>
    </>
  );
}

function TableBoard({ rows, rounds, mode, f, tb, highlight, flashed, showDetails, moves, medals, animate, compact }: BoardProps & { compact: boolean }) {
  const ref = useFlip<HTMLTableSectionElement>(rows, animate);
  const py = compact ? "py-1.5" : "py-2.5";
  return (
    <div className="tv-panel tv-r-xl overflow-hidden">
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">Classificação</caption>
        <thead>
          <tr className="font-mono text-xs font-bold tracking-[0.18em]" style={{ background: "var(--tv-accent)", color: "var(--tv-on-accent, var(--tv-bg))" }}>
            <th className={`w-16 px-3 text-center lg:w-24 lg:px-6 ${compact ? "py-2" : "py-3"}`} scope="col" aria-label="Posição">
              #
            </th>
            <th scope="col" className="px-3 lg:px-4">EQUIPE</th>
            {rounds.map((r) => (
              <th scope="col" key={r.id} className="w-20 whitespace-nowrap px-2 text-center lg:w-32 lg:px-4">
                <RoundLabel name={r.name} />
                {r.arena && <span className="block text-[10px] opacity-70">{r.arena.toUpperCase()}</span>}
              </th>
            ))}
            <th scope="col" className="w-28 whitespace-nowrap px-3 text-right lg:w-44 lg:px-6">{bestLabel(f, mode)}</th>
          </tr>
        </thead>
        <tbody ref={ref}>
          {rows.map((row, i) => {
            const leader = highlight && row.rank === 1 && row.evaluated > 0;
            return (
              <tr
                key={row.team.id}
                data-flip={row.team.id}
                className={`tv-row-enter border-t ${flashed.has(row.team.id) ? "tv-flash" : ""} ${leader ? "tv-shimmer" : ""}`}
                style={{
                  borderColor: "var(--tv-line)",
                  animationDelay: `${i * 45}ms`,
                  ...(leader ? { background: "color-mix(in oklab, var(--tv-accent) 16%, transparent)" } : i % 2 ? { background: "color-mix(in oklab, var(--tv-text) 3%, transparent)" } : {}),
                }}
              >
                <td className={`px-3 lg:px-6 ${py} text-center`}>
                  <div className="flex items-center justify-center gap-1.5">
                    <RankBadge row={row} medals={medals} highlight={highlight} size={compact ? "sm" : "md"} />
                    <span className="w-7 text-left">
                      <Move delta={moves.get(row.team.id)} />
                    </span>
                  </div>
                </td>
                <td className={`px-3 lg:px-4 ${py}`}>
                  <TeamName row={row} showDetails={showDetails && !compact} leader={leader} size={compact ? "text-lg" : "text-xl 2xl:text-2xl"} />
                </td>
                {rounds.map((r) => (
                  <td key={r.id} className={`tv-num px-2 lg:px-4 ${py} text-center ${compact ? "text-base" : "text-lg lg:text-xl"} opacity-85`}>
                    <Score value={row.byRound[r.id]} f={f} />
                    {tb && typeof tb(row.team.id, r.id) === "number" && (
                      <span className="block text-xs opacity-50">{formatClockTime(tb(row.team.id, r.id) as number)}</span>
                    )}
                  </td>
                ))}
                <td className={`tv-num px-3 lg:px-6 ${py} text-right font-black ${compact ? "text-2xl" : "text-2xl lg:text-3xl"}`}>
                  <Total row={row} f={f} animate={animate} />
                  {tb && row.tbTotal !== null && <span className="block text-xs font-normal opacity-50">Σ {formatClockTime(row.tbTotal)}</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function CardsBoard({ rows, rounds, mode, f, tb, highlight, flashed, showDetails, moves, medals, animate }: BoardProps) {
  const ref = useFlip<HTMLOListElement>(rows, animate);
  return (
    <div>
      <div aria-hidden className="mb-2 flex items-center gap-4 px-5 font-mono text-[11px] font-bold tracking-[0.18em] opacity-55">
        <span className="w-[5.5rem]">#</span>
        <span className="flex-1">EQUIPE</span>
        {rounds.map((r) => (
          <span key={r.id} className="w-24 whitespace-nowrap text-center">
            <RoundLabel name={r.name} />
          </span>
        ))}
        <span className="w-40 text-right">{bestLabel(f, mode)}</span>
      </div>
      <ol ref={ref} className="space-y-1.5">
        {rows.map((row, i) => {
          const leader = highlight && row.rank === 1 && row.evaluated > 0;
          return (
            <li
              key={row.team.id}
              data-flip={row.team.id}
              className={`tv-panel tv-r-lg tv-row-enter relative flex items-center gap-4 overflow-hidden px-5 py-1.5 ${flashed.has(row.team.id) ? "tv-flash" : ""} ${leader ? "tv-shimmer" : ""}`}
              style={{
                animationDelay: `${i * 45}ms`,
                ...(leader ? { background: "color-mix(in oklab, var(--tv-accent) 20%, color-mix(in oklab, var(--tv-bg) 70%, transparent))", borderColor: "var(--tv-accent)" } : {}),
              }}
            >
              <span className="absolute inset-y-0 left-0 w-1" style={{ background: leader ? "var(--tv-accent)" : row.rank <= 3 && row.evaluated ? "var(--tv-2)" : "transparent" }} />
              <div className="flex w-[5.5rem] items-center gap-1.5">
                <RankBadge row={row} medals={medals} highlight={highlight} />
                <Move delta={moves.get(row.team.id)} />
              </div>
              <div className="min-w-0 flex-1">
                <TeamName row={row} showDetails={showDetails} leader={leader} size="text-xl 2xl:text-2xl" />
              </div>
              {rounds.map((r) => {
                const v = row.byRound[r.id];
                const best = v !== undefined && v !== null && row.evaluated > 0 && v === row.score && mode === "best";
                return (
                  <span
                    key={r.id}
                    className="tv-r tv-num w-24 py-0.5 text-center text-lg"
                    style={{ background: best ? "color-mix(in oklab, var(--tv-accent) 22%, transparent)" : "var(--tv-soft)" }}
                  >
                    <span className="sr-only">{r.name}: </span>
                    <Score value={v} f={f} />
                    {tb && typeof tb(row.team.id, r.id) === "number" && (
                      <span className="block text-[10px] leading-tight opacity-55">{formatClockTime(tb(row.team.id, r.id) as number)}</span>
                    )}
                  </span>
                );
              })}
              <span className="tv-num w-40 text-right text-3xl font-black 2xl:text-4xl">
                <Total row={row} f={f} animate={animate} />
                {tb && row.tbTotal !== null && <span className="block text-xs font-normal opacity-50">Σ {formatClockTime(row.tbTotal)}</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function SplitBoard({ rows, rounds, f, highlight, flashed, showDetails, moves, medals, animate }: BoardProps) {
  const half = Math.ceil(rows.length / 2);
  const cols = [rows.slice(0, half), rows.slice(half)];
  return (
    <div className="grid grid-cols-2 gap-4">
      {cols.map((col, c) => (
        <SplitColumn key={c} rows={col} offset={c * half} {...{ rounds, f, highlight, flashed, showDetails, moves, medals, animate }} />
      ))}
    </div>
  );
}

function SplitColumn({
  rows,
  offset,
  rounds,
  f,
  highlight,
  flashed,
  showDetails,
  moves,
  medals,
  animate,
}: Omit<BoardProps, "mode" | "tb"> & { offset: number }) {
  const ref = useFlip<HTMLOListElement>(rows, animate);
  return (
    <ol ref={ref} className="space-y-1.5">
      {rows.map((row, i) => {
        const leader = highlight && row.rank === 1 && row.evaluated > 0;
        return (
          <li
            key={row.team.id}
            data-flip={row.team.id}
            className={`tv-panel tv-r-lg tv-row-enter flex items-center gap-3 px-4 py-2 ${flashed.has(row.team.id) ? "tv-flash" : ""} ${leader ? "tv-shimmer" : ""}`}
            style={{ animationDelay: `${(offset + i) * 35}ms`, ...(leader ? { borderColor: "var(--tv-accent)", background: "color-mix(in oklab, var(--tv-accent) 18%, transparent)" } : {}) }}
          >
            <RankBadge row={row} medals={medals} highlight={highlight} size="sm" />
            <span className="w-6">
              <Move delta={moves.get(row.team.id)} />
            </span>
            <div className="min-w-0 flex-1">
              <TeamName row={row} showDetails={showDetails} leader={leader} size="text-lg" />
              <p className="tv-num mt-0.5 truncate text-xs opacity-55">
                {rounds.map((r, k) => (
                  <span key={r.id}>
                    {k > 0 && "  ·  "}
                    {r.name.replace(/^Round\s*/i, "R").replace(/^Rodada\s*/i, "R")} <Score value={row.byRound[r.id]} f={f} />
                  </span>
                ))}
              </p>
            </div>
            <span className="tv-num text-2xl font-black">
              <Total row={row} f={f} animate={animate} />
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Podium({ rows, champion, f, medals }: { rows: RankingRow[]; champion?: string; f: ScoreFormat; medals: boolean }) {
  const top = rows.slice(0, 3);
  const order = [top[1], top[0], top[2]].filter(Boolean);
  const heights = ["h-44", "h-64", "h-32"];
  return (
    <div className="flex flex-col items-center">
      <p className="font-mono text-sm font-bold tracking-[0.25em] opacity-60">CLASSIFICAÇÃO FINAL</p>
      {champion && (
        <p className="mt-2 text-xl">
          Campeã dos playoffs: <b className="tv-display">{champion}</b>
        </p>
      )}
      <div className="mt-10 flex w-full max-w-5xl items-end justify-center gap-6">
        {order.map((row, k) => {
          const idx = top.indexOf(row);
          const medal = medals ? MEDALS[idx] : null;
          return (
            <div key={row.team.id} className="tv-row-enter flex flex-1 flex-col items-center gap-3" style={{ animationDelay: `${[400, 900, 0][k]}ms` }}>
              <p className="tv-display text-center text-3xl font-black leading-tight">{row.team.name}</p>
              <p className="tv-num text-2xl opacity-75">{formatScore(row.score, f)}</p>
              <div
                className={`tv-r-xl tv-num flex w-full items-start justify-center pt-5 text-7xl font-black ${heights[[1, 0, 2][idx]]} ${idx === 0 ? "tv-shimmer" : ""}`}
                style={
                  medal
                    ? { background: medal.bg, color: medal.fg }
                    : idx === 0
                      ? { background: "var(--tv-accent)", color: "var(--tv-on-accent, var(--tv-bg))" }
                      : { background: "color-mix(in oklab, currentColor 12%, transparent)" }
                }
              >
                {row.rank}º
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Ticker({ items, accent, onAccent, bg, text, f }: { items: LiveActivity[]; accent: string; onAccent: string; bg: string; text: string; f: ScoreFormat }) {
  const lines = items.map((a) => describe(a, f)).filter(Boolean).slice(0, 10);
  if (!lines.length) return null;
  const doubled = [...lines, ...lines];
  return (
    <section aria-label="Últimos resultados" className="tv-r-lg mt-5 flex items-center overflow-hidden" style={{ background: accent, color: onAccent }}>
      <span className="z-10 flex shrink-0 items-center gap-2 px-4 py-2.5 font-mono text-xs font-black tracking-[0.2em]" style={{ background: bg, color: text }}>
        <span className="live-dot" style={{ color: accent }} /> AGORA
      </span>
      <div tabIndex={0} className="ticker-window min-w-0 flex-1 overflow-hidden py-2.5">
        <div className="ticker-track font-semibold" style={{ ["--ticker-speed" as string]: `${Math.max(20, lines.length * 7)}s` }}>
          {doubled.map((l, i) => (
            <span key={i} aria-hidden={i >= lines.length || undefined} className="flex items-center gap-3">
              <span className="size-1.5 rotate-45 bg-current opacity-60" />
              {l}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

function ExtraBoard({ snapshot: s, roundId, medals }: { snapshot: LiveSnapshot; roundId: string; medals: boolean }) {
  const round = s.rounds.find((r) => r.id === roundId);
  if (!round?.extra) return null;
  const rows = computeExtraRanking(s.teams, round, s.scores).slice(0, 10);
  const ef = round.extra.scoring;
  return (
    <div className="tv-panel tv-r-xl overflow-hidden">
      <div className="flex items-center justify-between px-6 py-4" style={{ background: "var(--tv-accent)", color: "var(--tv-on-accent, var(--tv-bg))" }}>
        <span className="font-mono text-xs font-bold tracking-[0.2em]">DESAFIO EXTRA · RANKING PRÓPRIO</span>
        <span className="tv-display text-2xl font-black">{round.extra.name}</span>
      </div>
      <ol>
        {rows.map((r, i) => (
          <li key={r.team.id} className="tv-row-enter flex items-center gap-4 border-t px-6 py-3" style={{ borderColor: "var(--tv-line)", animationDelay: `${i * 45}ms` }}>
            <RankBadge row={{ rank: r.rank, evaluated: r.value === null ? 0 : 1 }} medals={medals} highlight />
            <span className="tv-display flex-1 truncate text-xl font-bold">{r.team.name}</span>
            <span className="tv-num text-3xl font-black">
              {r.value === null ? <Lock size={18} className="inline opacity-60" /> : formatScore(r.value, ef)}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ============================================================ efeitos */

/** Reordenação animada (FLIP): cada item com data-flip desliza da posição antiga para a nova. */
function useFlip<T extends HTMLElement>(rows: RankingRow[], enabled: boolean) {
  const ref = useRef<T>(null);
  const last = useRef<Map<string, number>>(new Map());
  const order = rows.map((r) => r.team.id).join(",");
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const now = new Map<string, number>();
    el.querySelectorAll<HTMLElement>("[data-flip]").forEach((n) => now.set(n.dataset.flip!, n.getBoundingClientRect().top));
    if (enabled && last.current.size) {
      el.querySelectorAll<HTMLElement>("[data-flip]").forEach((n) => {
        const before = last.current.get(n.dataset.flip!);
        const after = now.get(n.dataset.flip!);
        if (before === undefined || after === undefined) return;
        const dy = before - after;
        if (Math.abs(dy) < 2) return;
        n.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 750, easing: "cubic-bezier(.2,.8,.2,1)" });
      });
    }
    last.current = now;
  }, [order, enabled]);
  return ref;
}

/** Quantas posições cada equipe subiu (+) ou caiu (−) nos últimos segundos. */
function useRankMoves(ranking: RankingRow[]): Moves {
  const prev = useRef<Map<string, number> | null>(null);
  const [moves, setMoves] = useState<Map<string, { d: number; at: number }>>(new Map());
  const sig = ranking.map((r) => `${r.team.id}:${r.rank}`).join(",");
  useEffect(() => {
    const now = new Map(ranking.filter((r) => r.evaluated > 0).map((r) => [r.team.id, r.rank]));
    if (prev.current) {
      const t = Date.now();
      const changed: [string, { d: number; at: number }][] = [];
      for (const [id, rank] of now) {
        const before = prev.current.get(id);
        if (before !== undefined && before !== rank) changed.push([id, { d: before - rank, at: t }]);
      }
      if (changed.length) setMoves((m) => new Map([...m, ...changed]));
    }
    prev.current = now;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  useEffect(() => {
    if (!moves.size) return;
    const id = setInterval(() => {
      const t = Date.now();
      setMoves((m) => {
        const next = new Map([...m].filter(([, v]) => t - v.at < MOVE_MS));
        return next.size === m.size ? m : next;
      });
    }, 2000);
    return () => clearInterval(id);
  }, [moves.size]);
  return useMemo(() => new Map([...moves].map(([k, v]) => [k, v.d])), [moves]);
}

/** Equipes cuja nota mudou desde o último snapshot (pisca a linha). */
function useFlashedTeams(s: LiveSnapshot) {
  const prev = useRef<Map<string, number> | null>(null);
  const [flashed, setFlashed] = useState<Set<string>>(new Set());
  useEffect(() => {
    const now = new Map<string, number>();
    for (const sc of s.scores) now.set(`${sc.teamId}:${sc.roundId}`, sc.at);
    if (prev.current) {
      const changed = new Set<string>();
      for (const [k, at] of now) if (prev.current.get(k) !== at) changed.add(k.split(":")[0]);
      if (changed.size) {
        setFlashed(changed);
        const id = setTimeout(() => setFlashed(new Set()), 2500);
        prev.current = now;
        return () => clearTimeout(id);
      }
    }
    prev.current = now;
  }, [s.scores]);
  return flashed;
}

/** Fila de comemorações: uma por nota nova que chegar com o telão aberto. */
function useCelebrations(activity: LiveActivity[], enabled: boolean, ms: number) {
  const lastSeen = useRef<number | null>(null);
  const [queue, setQueue] = useState<LiveActivity[]>([]);
  const [current, setCurrent] = useState<LiveActivity | null>(null);

  useEffect(() => {
    const maxId = activity.reduce((m, a) => Math.max(m, a.id), 0);
    if (lastSeen.current === null) {
      lastSeen.current = maxId;
      return;
    }
    const fresh = activity.filter((a) => a.id > lastSeen.current! && a.kind === "score").sort((a, b) => a.id - b.id);
    lastSeen.current = Math.max(lastSeen.current, maxId);
    if (enabled && fresh.length) setQueue((q) => [...q, ...fresh].slice(-5));
  }, [activity, enabled]);

  useEffect(() => {
    if (current || !queue.length) return;
    setCurrent(queue[0]);
    setQueue((q) => q.slice(1));
  }, [queue, current]);

  useEffect(() => {
    if (!current) return;
    const id = setTimeout(() => setCurrent(null), ms);
    return () => clearTimeout(id);
  }, [current, ms]);

  return current;
}

