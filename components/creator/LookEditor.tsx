"use client";

import { Check as CheckIcon } from "lucide-react";
import type { EventTheme } from "@/db/schema";
import { backgroundSrc } from "@/lib/live/background-src";
import { BG_STYLES, CORNERS, FONTS, LAYOUTS, MOTIONS, NUM_FONTS, PANELS, PATTERNS, fontCss, isVideo, resolveTvStyle, THEME_PRESETS, type TvStyle } from "@/lib/live/themes";
import { bgSwatch, Check, Choice, ColorField, ContrastHint, LayoutGlyph, Option, Range, Section, Segmented, TextField } from "./fields";

/**
 * Editor de aparência. Serve para o evento, para o celular e para uma cena:
 * `scope` só esconde o que não se aplica (uma cena muda cor e fundo; o celular
 * não usa a tabela do telão).
 */
export function LookEditor({ theme, onChange, scope }: { theme: EventTheme; onChange: (t: EventTheme, tag: string) => void; scope: "event" | "mobile" | "scene" }) {
  const st = resolveTvStyle(theme);
  const patch = (p: Partial<EventTheme>, tag = Object.keys(p).join()) => onChange({ ...theme, ...p, preset: "custom" }, tag);
  const setColor = (i: 0 | 1 | 2, v: string) => {
    const colors = [...theme.colors] as EventTheme["colors"];
    colors[i] = v;
    patch({ colors }, `color${i}`);
  };

  return (
    <div>
      {scope !== "scene" && (
        <Section title="Temas prontos" first>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {THEME_PRESETS.map((p) => (
              <PresetCard
                key={p.id}
                preset={p}
                active={theme.preset === p.id}
                onClick={() => onChange({ ...p.theme, logoUrl: theme.logoUrl, motion: st.motion, medals: st.medals, rankMoves: st.rankMoves }, "preset")}
              />
            ))}
          </div>
        </Section>
      )}

      <Section title="Cores" first={scope === "scene"}>
        <div className="grid grid-cols-2 gap-2">
          {(["Fundo", "Destaque", "Texto"] as const).map((label, i) => (
            <ColorField key={label} label={label} value={theme.colors[i]} onChange={(v) => setColor(i as 0 | 1 | 2, v)} />
          ))}
          <ColorField label="Secundária" value={st.secondary} onChange={(v) => patch({ secondary: v })} />
        </div>
        <ContrastHint bg={theme.colors[0]} fg={theme.colors[2]} />
      </Section>

      <Section title="Fundo">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {BG_STYLES.map((b) => (
            <Option key={b.id} active={st.bgStyle === b.id} onClick={() => patch({ bgStyle: b.id })} disabled={!!theme.background}>
              <span className="block h-10 w-full rounded-tl-md rounded-br-md" style={{ background: bgSwatch(b.id, theme.colors[0], theme.colors[1], st.secondary) }} />
              <span className="mt-1.5 block text-xs font-semibold">{b.label}</span>
            </Option>
          ))}
        </div>
        {theme.background && <p className="mt-2 text-xs text-base-content/65">Com imagem ou vídeo de fundo, o estilo de fundo não aparece.</p>}

        <p className="mb-2 mt-5 text-sm font-medium">Textura</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {PATTERNS.map((pt) => (
            <Option key={pt.id} active={st.pattern === pt.id} onClick={() => patch({ pattern: pt.id })}>
              <span className="relative block h-10 w-full overflow-hidden rounded-tl-md rounded-br-md" style={{ background: theme.colors[0], ["--tv-text" as string]: theme.colors[2] }}>
                {pt.id !== "none" && <span className="tv-pattern" data-p={pt.id} style={{ ["--tv-pat-op" as string]: 0.7 }} />}
              </span>
              <span className="mt-1.5 block truncate text-xs font-semibold">{pt.label}</span>
            </Option>
          ))}
        </div>
        {st.pattern !== "none" && (
          <div className="mt-3">
            <Range label="Intensidade" value={st.patternOpacity} min={2} max={30} unit="%" onChange={(v) => patch({ patternOpacity: v })} />
          </div>
        )}

        <div className="mt-5 space-y-3">
          <TextField url label="Imagem ou vídeo de fundo (opcional)" value={theme.background ?? ""} onChange={(v) => patch({ background: v || null })} placeholder="https://… (.jpg, .png, .webp ou .mp4)" />
          {theme.background && <Check label="Desfocar a mídia (melhora a leitura)" checked={theme.blur} onChange={(v) => patch({ blur: v })} />}
          {scope !== "scene" && (
            <TextField
              url
              label={scope === "mobile" ? "Logo no celular (opcional)" : "Logo do evento (opcional)"}
              hint={scope === "mobile" ? "Vazio usa o logo do evento." : undefined}
              value={theme.logoUrl ?? ""}
              onChange={(v) => onChange({ ...theme, logoUrl: v || null }, "logo")}
              placeholder="https://…/logo.png"
            />
          )}
        </div>
      </Section>

      {scope !== "scene" && (
        <>
          <Section title={scope === "event" ? "Tabela e painéis" : "Painéis"}>
            {scope === "event" && (
              <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {LAYOUTS.map((l) => (
                  <Option key={l.id} active={st.layout === l.id} onClick={() => patch({ layout: l.id })}>
                    <LayoutGlyph id={l.id} />
                    <span className="mt-1.5 block text-xs font-semibold">{l.label}</span>
                    <span className="block text-xs leading-tight text-base-content/65">{l.hint}</span>
                  </Option>
                ))}
              </div>
            )}
            <div className="grid gap-4">
              <Segmented label="Painéis" value={st.panel} options={PANELS} onChange={(v) => patch({ panel: v })} />
              <Segmented label="Cantos" value={st.corners} options={CORNERS} onChange={(v) => patch({ corners: v })} />
            </div>
          </Section>

          <Section title="Fontes">
            <p className="mb-2 text-sm font-medium">Títulos e nomes das equipes</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {FONTS.map((ft) => (
                <Option key={ft.id} active={st.font === ft.id} onClick={() => patch({ font: ft.id })}>
                  <span className={`block text-lg font-bold leading-tight ${ft.caps ? "uppercase" : ""}`} style={{ fontFamily: ft.css }}>
                    Robô 42
                  </span>
                  <span className="mt-0.5 block text-xs text-base-content/65">{ft.label}</span>
                </Option>
              ))}
            </div>
            <p className="mb-2 mt-4 text-sm font-medium">Números e pontuação</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {NUM_FONTS.map((nf) => (
                <Option key={nf.id} active={st.numFont === nf.id} onClick={() => patch({ numFont: nf.id })}>
                  <span className="block text-xl font-black tabular-nums" style={{ fontFamily: nf.css ?? fontCss(st.font) }}>
                    1.285
                  </span>
                  <span className="mt-0.5 block text-xs text-base-content/65">{nf.label}</span>
                </Option>
              ))}
            </div>
          </Section>

          <Section title="Animações">
            <div className="grid gap-2 sm:grid-cols-3">
              {MOTIONS.map((m) => (
                <Choice key={m.id} active={st.motion === m.id} onClick={() => patch({ motion: m.id })} label={m.label} hint={m.hint} />
              ))}
            </div>
            <div className="mt-3 space-y-2">
              <Check label="Medalhas de ouro, prata e bronze no top 3" checked={st.medals} onChange={(v) => patch({ medals: v })} />
              {scope === "event" && <Check label="Setas de quem subiu ou caiu de posição" checked={st.rankMoves} onChange={(v) => patch({ rankMoves: v })} />}
            </div>
          </Section>
        </>
      )}
    </div>
  );
}

function PresetCard({ preset, active, onClick }: { preset: (typeof THEME_PRESETS)[number]; active: boolean; onClick: () => void }) {
  const { theme } = preset;
  const [bg, accent, text] = theme.colors;
  const ps = resolveTvStyle(theme);
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`relative h-24 cursor-pointer overflow-hidden rounded-tl-xl rounded-br-xl border-2 text-left transition ${
        active ? "border-base-content shadow-[3px_3px_0_0_var(--color-base-content)]" : "border-transparent hover:-translate-y-0.5"
      }`}
      style={{ background: bg, color: text, ["--tv-text" as string]: text }}
    >
      {theme.background && !isVideo(theme.background) ? (
        <span className="absolute inset-0 bg-cover bg-center opacity-45" style={{ backgroundImage: `url(${backgroundSrc(theme.background)})` }} />
      ) : (
        <span
          className="absolute inset-0"
          style={{ background: `radial-gradient(120% 90% at 0% 0%, color-mix(in oklab, ${accent} 35%, transparent), transparent 60%), radial-gradient(100% 80% at 100% 100%, color-mix(in oklab, ${ps.secondary} 30%, transparent), transparent 60%)` }}
        />
      )}
      {ps.pattern !== "none" && <span className="tv-pattern" data-p={ps.pattern} style={{ ["--tv-pat-op" as string]: 0.18 }} />}
      <span className="absolute right-2 top-2 flex gap-1">
        <span className="size-4 rounded-tl-md rounded-br-md" style={{ background: accent }} />
        <span className="size-4 rounded-tl-md rounded-br-md" style={{ background: ps.secondary }} />
      </span>
      <span className="absolute bottom-2 left-2.5 right-2 truncate text-base font-bold" style={{ fontFamily: fontCss(ps.font) }}>
        {preset.name}
      </span>
      {active && <CheckIcon size={14} className="absolute left-2 top-2" />}
    </button>
  );
}
