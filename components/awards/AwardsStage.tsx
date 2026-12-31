"use client";

import "@/components/live/tv-fonts";
import "@/app/awards.css";
import { Fragment, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import type { EventTheme } from "@/db/schema";
import type { AwardsView, AwardView, Place, ShownWinner, TextView } from "@/lib/awards/awards";
import { isSeasonLook, SEASON_LOOKS } from "@/lib/awards/seasons";
import { backgroundSrc } from "@/lib/live/background-src";
import { FONTS, fontCss, isVideo, numFontCss, readableOn, resolveTvStyle, safeBackground } from "@/lib/live/themes";
import { Scenery } from "./Scenery";

/**
 * O palco da premiação. Ocupa o elemento em que está (todas as medidas usam o
 * tamanho do contêiner), então o telão, o apresentador e as miniaturas do
 * editor desenham exatamente a mesma coisa.
 */
export function AwardsStage({ view, theme, clockOffset = 0, still = false }: { view: AwardsView | null; theme: EventTheme; clockOffset?: number; still?: boolean }) {
  const palette = view?.palette ?? "event";
  const season = isSeasonLook(palette) ? SEASON_LOOKS[palette] : null;
  const [bg, accent, text] = season ? season.colors : palette === "gala" ? ["#15110a", "#e6b84f", "#fbf3e0"] : palette === "light" ? ["#f7f3ea", "#1e459f", "#1f1c18"] : theme.colors;
  // A temporada traz a própria tipografia; animação e cantos continuam os do evento.
  const base = resolveTvStyle(theme);
  const style = season ? { ...base, font: season.font, numFont: season.numFont } : base;
  const second = season ? season.secondary : palette === "gala" ? "#8a5a1c" : palette === "light" ? "#cf2a2a" : style.secondary;
  const image = palette === "event" ? safeBackground(theme.background) : null;
  const caps = FONTS.find((f) => f.id === style.font)?.caps;
  const vars = {
    "--aw-bg": bg,
    "--aw-accent": accent,
    "--aw-on": readableOn(accent, bg),
    "--aw-text": text,
    "--aw-2": second,
    "--aw-font": fontCss(style.font),
    "--aw-num": numFontCss(style),
  } as CSSProperties;

  return (
    <div className="aw-root" style={vars} data-look={palette} data-season={season ? "" : undefined} data-motion={style.motion} data-still={still ? "" : undefined} data-corners={style.corners} data-caps={caps ? "" : undefined} data-light={readableOn(bg, "#000000") === "#000000" ? "" : undefined}>
      <div className="aw-frame" data-phase={view?.kind === "award" ? view.phase : "text"}>
        <div className="aw-back" aria-hidden>
          {image && (isVideo(image) ? <video src={image} autoPlay={!still} muted loop playsInline /> : <span style={{ backgroundImage: `url("${backgroundSrc(image)}")` }} />)}
          {isSeasonLook(palette) && <Scenery look={palette} />}
        </div>
        {view && (
          <Fragment key={view.slideId}>
            <div className="aw-slide" data-t={view.transition}>
              {view.kind === "award" ? <Award view={view} clockOffset={clockOffset} still={still} /> : <Text view={view} logo={theme.logoUrl ?? null} clockOffset={clockOffset} still={still} />}
            </div>
            {view.transition === "wipe" && !still && <div className="aw-wipe" aria-hidden />}
            {view.kind === "award" && view.confetti && !still && style.motion !== "off" && <Confetti key={`c${view.step}`} />}
          </Fragment>
        )}
      </div>
    </div>
  );
}

/* ============================================================ prêmio */

const placeLabel = (v: AwardView, p: Place, many: boolean) => (v.places.length > 1 || p !== 1 ? `${p}º lugar` : many ? "Vencedoras" : "Vencedora");

function Award({ view: v, clockOffset, still }: { view: AwardView; clockOffset: number; still: boolean }) {
  const suspense = v.phase === "suspense" && <SuspenseBlock key={`s${v.step}`} view={v} clockOffset={clockOffset} still={still} />;
  const now = v.phase === "reveal" ? v.shown.filter((w) => w.place === v.place) : [];
  const before = v.shown.filter((w) => !now.includes(w));
  const hero = now.length > 0 && <Winners key={`r${v.step}`} label={placeLabel(v, now[0].place, now.length > 1)} winners={now} />;
  const finalists = v.phase === "intro" && v.finalists.length > 0 && (
    <div className="aw-finalists">
      <p className="aw-kicker">Finalistas</p>
      <ul>
        {v.finalists.map((n, i) => (
          <li key={n} style={{ animationDelay: `${400 + i * 90}ms` }}>
            {n}
          </li>
        ))}
      </ul>
    </div>
  );
  const head = (
    <header className="aw-head">
      <p className="aw-kicker">
        Prêmio {v.number} de {v.total}
      </p>
      <h1 style={fit(v.title)}>{v.title}</h1>
      {v.description && <p className="aw-desc">{v.description}</p>}
    </header>
  );
  const earlier = before.length > 0 && (
    <ul className="aw-earlier">
      {before.map((w) => (
        <li key={w.id}>
          <b>{w.place}º</b> {w.name}
        </li>
      ))}
    </ul>
  );

  return (
    <div className="aw-award" data-layout={v.layout} data-phase={v.phase}>
      {v.layout === "spotlight" && <div className="aw-beam" aria-hidden />}
      {v.layout === "poster" && v.place && (
        <span key={v.place} className="aw-numeral" aria-hidden>
          {v.place}
        </span>
      )}
      {head}
      {v.layout === "podium" ? (
        <div className="aw-podium">
          {([2, 1, 3] as const)
            .filter((p) => v.places.includes(p))
            .map((p) => {
              const here = v.shown.filter((w) => w.place === p);
              return (
                <div key={p} className="aw-step" data-place={p} data-open={here.length ? "" : undefined}>
                  <div className="aw-step-top">{here.length ? <Winners label="" winners={here} /> : v.place === p ? suspense : null}</div>
                  <div className="aw-block">{p}º</div>
                </div>
              );
            })}
        </div>
      ) : v.layout === "split" && v.places.length > 1 ? (
        <ol className="aw-rows">
          {[...v.places].reverse().map((p) => {
            const here = v.shown.filter((w) => w.place === p);
            return (
              <li key={p} data-place={p} data-open={here.length ? "" : undefined}>
                <b className="aw-medal">{p}º</b>
                {here.length ? <Winners label="" winners={here} /> : v.place === p && suspense ? suspense : <span className="aw-hidden">A revelar</span>}
              </li>
            );
          })}
        </ol>
      ) : v.layout === "envelope" ? (
        <div className="aw-main">
          {v.phase !== "intro" || !finalists ? (
            <div className="aw-env" key={v.phase === "reveal" ? `open${v.step}` : "closed"} data-open={hero ? "" : undefined}>
              <div className="aw-env-back" />
              {hero && <div className="aw-card">{hero}</div>}
              <div className="aw-env-front" />
              <div className="aw-env-flap" />
              {!hero && <div className="aw-seal">{v.place && v.places.length > 1 ? `${v.place}º` : "?"}</div>}
            </div>
          ) : (
            finalists
          )}
          {suspense}
        </div>
      ) : (
        <div className="aw-main">
          {hero || suspense || finalists}
        </div>
      )}
      {(v.layout === "podium" || (v.layout === "split" && v.places.length > 1)) && finalists}
      {(v.layout === "spotlight" || v.layout === "envelope" || v.layout === "poster" || v.places.length === 1) && earlier}
    </div>
  );
}

function Winners({ label, winners }: { label: string; winners: ShownWinner[] }) {
  return (
    <div className="aw-winners" data-many={winners.length > 1 ? "" : undefined}>
      {label && <p className="aw-place">{label}</p>}
      {winners.map((w) => (
        <div key={w.id} className="aw-winner">
          <h2 style={fit(w.name)}>{w.name}</h2>
          {(w.sub || w.note) && (
            <p className="aw-sub">
              {w.note && <b>{w.note}</b>}
              {w.sub && <span>{w.sub}</span>}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

/** Largura do texto em "ems": o CSS divide o espaço por isto, então nome longo encolhe em vez de vazar. */
function fit(t: string) {
  const longest = Math.max(1, ...t.split(/\s+/).map((w) => w.length));
  return { "--fit": (0.64 * Math.max(longest, t.length > 12 ? t.length / 2 + 2 : t.length)).toFixed(2) } as CSSProperties;
}

/* ========================================================== suspense */

function useNow(offset: number, on: boolean) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!on) return;
    const tick = () => setNow(Date.now() + offset);
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [offset, on]);
  return now;
}

function SuspenseBlock({ view: v, clockOffset, still }: { view: AwardView; clockOffset: number; still: boolean }) {
  const line = v.place === 1 && isSeasonLook(v.palette) ? SEASON_LOOKS[v.palette].hold : v.place === 1 ? (v.places.length > 1 ? "E o primeiro lugar é…" : "E o prêmio vai para…") : `Em ${v.place}º lugar…`;
  const now = useNow(clockOffset, v.suspense === "countdown" && !still);
  let body: ReactNode;
  if (v.suspense === "countdown") {
    const left = Math.max(0, Math.min(v.suspenseSec, Math.ceil((v.at + v.suspenseSec * 1000 - (now ?? v.at)) / 1000)));
    body = left > 0 && (
      <span key={left} className="aw-count">
        {left}
      </span>
    );
  } else if (v.suspense === "shuffle") body = <Shuffle names={v.pool} still={still} />;
  else
    body = (
      <span className="aw-drum" aria-hidden>
        <i />
        <i />
        <i />
      </span>
    );
  return (
    <div className="aw-suspense" data-kind={v.suspense}>
      <p>{line}</p>
      {body || <span className="aw-drum" aria-hidden><i /><i /><i /></span>}
    </div>
  );
}

function Shuffle({ names, still }: { names: string[]; still: boolean }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (still || names.length < 2) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const id = setInterval(() => setI((n) => (n + 1 + Math.floor(Math.random() * (names.length - 1))) % names.length), calm ? 1200 : 170);
    return () => clearInterval(id);
  }, [names, still]);
  // O nome que está passando não é o resultado: fora do leitor de tela.
  const name = names[i % Math.max(1, names.length)] ?? "";
  return (
    <span className="aw-shuffle" style={fit(name)} aria-hidden>
      {name}
    </span>
  );
}

/* ============================================================= texto */

/** **negrito** e *itálico*. */
function inline(t: string): ReactNode[] {
  return t.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).map((p, i) => (/^\*\*[^*]+\*\*$/.test(p) ? <strong key={i}>{p.slice(2, -2)}</strong> : /^\*[^*]+\*$/.test(p) ? <em key={i}>{p.slice(1, -1)}</em> : p));
}

function Body({ text }: { text: string }) {
  const lines = text.split("\n").filter((l) => l.trim());
  if (!lines.length) return null;
  return (
    <div className="aw-body" data-long={lines.length > 7 || text.length > 320 ? "" : undefined}>
      {lines.map((l, i) => {
        const li = /^\s*(?:([-•])|(\d+)[.)])\s+(.*)$/.exec(l);
        return (
          <p key={i} data-li={li ? "" : undefined}>
            {li && <span className="aw-bullet">{li[2] ? `${li[2]}.` : ""}</span>}
            <span>{inline(li ? li[3] : l)}</span>
          </p>
        );
      })}
    </div>
  );
}

function Text({ view: v, logo, clockOffset, still }: { view: TextView; logo: string | null; clockOffset: number; still: boolean }) {
  const now = useNow(clockOffset, v.layout === "countdown" && !still);
  const left = v.until ? Math.max(0, Math.ceil((v.until - (now ?? v.at)) / 1000)) : 0;
  const title = v.title && <h1 style={fit(v.title)}>{v.title}</h1>;
  return (
    <div className="aw-text" data-layout={v.layout}>
      {(v.layout === "cover" || v.layout === "end") && logo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="aw-logo" src={logo} alt="" />
      )}
      {v.layout === "image" && v.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="aw-image" src={v.image} alt="" />
      )}
      {v.layout === "quote" ? (
        <blockquote>
          <Body text={v.body} />
          {v.body2 && <footer>{v.body2}</footer>}
        </blockquote>
      ) : (
        <div className="aw-copy">
          {v.kicker && <p className="aw-kicker">{v.kicker}</p>}
          {title}
          {v.layout === "countdown" && (
            <p className="aw-clock" role="timer">
              {left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "É agora"}
            </p>
          )}
          {v.layout === "two-cols" ? (
            <div className="aw-cols">
              <Body text={v.body} />
              <Body text={v.body2} />
            </div>
          ) : (
            <Body text={v.body} />
          )}
          {v.layout === "teams" && (
            <ul className="aw-wall" data-size={v.teams.length > 40 ? "s" : v.teams.length > 20 ? "m" : "l"}>
              {v.teams.map((t, i) => (
                <li key={t} style={{ animationDelay: `${Math.min(i * 60, 2400)}ms` }}>
                  {t}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function Confetti() {
  const bits = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => {
        const r = (n: number) => ((Math.sin(i * 127.1 + n * 311.7) * 43758.5453) % 1 + 1) % 1;
        return { left: `${r(1) * 100}%`, animationDelay: `${r(2) * 900}ms`, animationDuration: `${2600 + r(3) * 2200}ms`, "--dx": `${(r(4) - 0.5) * 30}cqw`, "--rot": `${(r(5) - 0.5) * 1400}deg`, background: ["var(--aw-accent)", "var(--aw-2)", "var(--aw-text)"][i % 3], scale: String(0.6 + r(6) * 0.9) } as CSSProperties;
      }),
    [],
  );
  return (
    <div className="aw-confetti" aria-hidden>
      {bits.map((s, i) => (
        <i key={i} style={s} />
      ))}
    </div>
  );
}
