"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Wand2 } from "lucide-react";
import { Panel } from "@/components/ui/brand";
import type { EventTheme } from "@/db/schema";
import { awardsView, newText, type AwardsDeck, type AwardTeam } from "@/lib/awards/awards";
import { modelFor, PROGRAMS, SEASON_MODELS, seasonDeck, seasonItems, type SeasonModel } from "@/lib/awards/seasons";
import { buildCeremony, CEREMONIES, type AwardSource, type BuilderItem, type CeremonyTemplate } from "@/lib/awards/suggest";
import { AwardsStage } from "./AwardsStage";

const itemsOf = (m: SeasonModel | null, sources: AwardSource[]): BuilderItem[] => (m ? seasonItems(m, sources) : sources);
const preset = (items: BuilderItem[], m: SeasonModel | null) => new Set(items.filter((s) => (m ? !s.optional : s.winners.length)).map((s) => s.key));

/** Ponto de partida: modelo da temporada, prêmios, ordem de entrega e roteiro. */
export function CeremonyBuilder({ deck, sources, teams, theme, season, onBuild, onCancel, cancelLabel }: { deck: AwardsDeck; sources: AwardSource[]; teams: AwardTeam[]; theme: EventTheme; season: string; onBuild: (d: AwardsDeck) => void; onCancel: () => void; cancelLabel: string }) {
  const [model, setModel] = useState<SeasonModel | null>(() => modelFor(season));
  const items = itemsOf(model, sources);
  const [order, setOrder] = useState(() => items.map((s) => s.key));
  const [on, setOn] = useState(() => preset(items, model));
  const [places, setPlaces] = useState<1 | 3>(3);
  const [template, setTemplate] = useState<CeremonyTemplate>("full");
  const list = order.flatMap((k) => items.find((s) => s.key === k) ?? []);
  const chosen = list.filter((s) => on.has(s.key));
  const names = new Map(teams.map((t) => [t.id, t.name]));
  const choose = (m: SeasonModel | null) => {
    const next = itemsOf(m, sources);
    setModel(m);
    setOrder(next.map((s) => s.key));
    setOn(preset(next, m));
  };
  const swap = (i: number, j: number) => {
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
  };
  const cover = (m: SeasonModel | null) => {
    const s = newText("statement", { id: "capa", title: m?.label ?? "Seu evento" });
    return awardsView({ ...(m ? seasonDeck(deck, m) : { ...deck, palette: "event" as const }), slides: [s] }, { slideId: s.id, step: 0, at: 0 }, [], "");
  };

  return (
    <Panel title="Montar a cerimônia">
      <fieldset className="min-w-0">
        <legend className="text-sm font-semibold">Modelo da temporada</legend>
        <p className="mb-3 text-xs text-base-content/70">Traz o cenário, as frases e os prêmios oficiais do programa. Tudo pode ser mudado depois.</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {[...SEASON_MODELS, null].map((m) => {
            const active = model?.id === m?.id;
            return (
              <label key={m?.id ?? "evento"} className={`cursor-pointer overflow-hidden rounded-lg border-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary ${active ? "border-primary" : "border-base-300 hover:border-base-content/40"}`}>
                <input type="radio" name="aw-season" className="sr-only" checked={active} onChange={() => choose(m)} />
                <span className="relative block aspect-video" aria-hidden>
                  <AwardsStage view={cover(m)} theme={theme} still />
                </span>
                <span className="block p-2">
                  <span className="block text-sm font-bold">{m ? m.label : "Do evento"}</span>
                  <span className="block text-xs font-semibold text-base-content/70">{m ? `${PROGRAMS[m.program].label} · ${m.year}` : "Visual e resultados do evento"}</span>
                  <span className="mt-1 block text-xs text-base-content/70">{m ? m.hint : "Um prêmio para cada rubrica, desafio e classificação"}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 border-t border-base-300 pt-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <fieldset className="min-w-0">
          <legend className="text-sm font-semibold">Prêmios, na ordem de entrega</legend>
          <p className="mb-3 text-xs text-base-content/70">As vencedoras vêm dos resultados de agora. Os demais prêmios você preenche no editor.</p>
          <ol className="divide-y divide-base-300 rounded-lg border border-base-300">
            {list.map((s, i) => (
              <li key={s.key} className="flex items-center gap-2 p-2">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    className="checkbox checkbox-sm"
                    checked={on.has(s.key)}
                    onChange={(e) => {
                      const next = new Set(on);
                      if (e.target.checked) next.add(s.key);
                      else next.delete(s.key);
                      setOn(next);
                    }}
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold">
                      {s.title}
                      {s.optional && <span className="font-normal text-base-content/70"> (opcional)</span>}
                    </span>
                    <span className="block truncate text-xs text-base-content/70">
                      {s.winners.length ? s.winners.filter((w) => w.place <= places).map((w) => `${w.place}º ${names.get(w.teamId)}`).join(" · ") : model ? s.description : "Ainda sem resultado: você escolhe a vencedora"}
                    </span>
                  </span>
                </label>
                <button type="button" className="btn btn-ghost btn-xs btn-square" disabled={i === 0} onClick={() => swap(i, i - 1)} aria-label={`Subir ${s.title}`}>
                  <ArrowUp size={14} />
                </button>
                <button type="button" className="btn btn-ghost btn-xs btn-square" disabled={i === list.length - 1} onClick={() => swap(i, i + 1)} aria-label={`Descer ${s.title}`}>
                  <ArrowDown size={14} />
                </button>
              </li>
            ))}
          </ol>
        </fieldset>
        <div className="space-y-6">
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-semibold">Quem sobe ao palco</legend>
            <div className="join">
              {([3, 1] as const).map((p) => (
                <button key={p} type="button" aria-pressed={places === p} className={`btn btn-sm join-item ${places === p ? "btn-neutral" : "btn-outline"}`} onClick={() => setPlaces(p)}>
                  {p === 3 ? "1º, 2º e 3º" : "Só a vencedora"}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="min-w-0 space-y-2">
            <legend className="mb-2 text-sm font-semibold">Roteiro</legend>
            {(Object.keys(CEREMONIES) as CeremonyTemplate[]).map((t) => (
              <label key={t} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${template === t ? "border-primary bg-primary/10" : "border-base-300"}`}>
                <input type="radio" name="aw-template" className="radio radio-sm mt-0.5" checked={template === t} onChange={() => setTemplate(t)} />
                <span>
                  <span className="block text-sm font-bold">{CEREMONIES[t].label}</span>
                  <span className="block text-xs text-base-content/70">{CEREMONIES[t].hint}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary btn-sm" disabled={!chosen.length} onClick={() => onBuild(buildCeremony(deck, template, chosen, places, model))}>
              <Wand2 size={14} /> Montar com {chosen.length} {chosen.length === 1 ? "prêmio" : "prêmios"}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
              {cancelLabel}
            </button>
          </div>
        </div>
      </div>
    </Panel>
  );
}
