"use client";

import { Panel } from "@/components/ui/brand";
import type { EventTheme } from "@/db/schema";
import { AWARD_LAYOUTS, AWARD_TRANSITIONS, awardsView, newAward, newWinner, PALETTES, SUSPENSES, type AwardLayout, type AwardPalette, type AwardsDeck, type AwardTransition, type Suspense } from "@/lib/awards/awards";
import { AwardsStage } from "./AwardsStage";
import { Check, Choice, Field } from "./fields";

const entries = <K extends string>(o: Record<K, string | { label: string }>) => (Object.entries(o) as [K, string | { label: string }][]).map(([k, v]) => [k, typeof v === "string" ? v : v.label] as [K, string]);

/** Amostra fixa: a miniatura não mostra equipe de verdade. */
const SAMPLE = newAward({ id: "amostra", title: "Design do Robô", winners: [newWinner(1, { id: "am1", name: "Vencedora" }), newWinner(2, { id: "am2", name: "Segunda" }), newWinner(3, { id: "am3", name: "Terceira" })] });

/** O padrão da cerimônia. Cada prêmio pode trocar o layout e o suspense. */
export function DeckSettings({ deck, theme, onChange }: { deck: AwardsDeck; theme: EventTheme; onChange: (d: AwardsDeck) => void }) {
  const sample = (layout: AwardLayout) => awardsView({ ...deck, layout, suspense: "none", slides: [SAMPLE] }, { slideId: SAMPLE.id, step: 3, at: 0 }, [], "");
  return (
    <Panel title="Padrão da cerimônia">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Layout dos prêmios</legend>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {(Object.keys(AWARD_LAYOUTS) as AwardLayout[]).map((l) => (
            <label key={l} className={`cursor-pointer overflow-hidden rounded-lg border-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary ${deck.layout === l ? "border-primary" : "border-base-300 hover:border-base-content/40"}`}>
              <input type="radio" name="aw-layout" className="sr-only" checked={deck.layout === l} onChange={() => onChange({ ...deck, layout: l })} />
              <span className="relative block aspect-video" aria-hidden>
                <AwardsStage view={sample(l)} theme={theme} still />
              </span>
              <span className="block p-2">
                <span className="block text-sm font-bold">{AWARD_LAYOUTS[l].label}</span>
                <span className="block text-xs text-base-content/70">{AWARD_LAYOUTS[l].hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Choice<Suspense> label="Suspense" value={deck.suspense} options={entries(SUSPENSES)} onChange={(suspense) => onChange({ ...deck, suspense })} />
        <Field label="Segundos de suspense">
          <input type="number" min={3} max={30} className="input input-sm w-full" value={deck.suspenseSec} onChange={(e) => onChange({ ...deck, suspenseSec: Math.min(30, Math.max(1, Number(e.target.value) || 1)) })} />
        </Field>
        <Choice<AwardTransition> label="Transição entre slides" value={deck.transition} options={entries(AWARD_TRANSITIONS)} onChange={(transition) => onChange({ ...deck, transition })} />
        <Choice<AwardPalette> label="Cores e cenário" value={deck.palette} options={entries(PALETTES)} onChange={(palette) => onChange({ ...deck, palette })} />
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Check label="Revelar sozinho" hint="Quando os segundos de suspense acabam. Desligado, a revelação espera o seu clique." checked={deck.autoReveal} onChange={(autoReveal) => onChange({ ...deck, autoReveal })} />
        <Check label="Confete" hint="Na revelação final de cada prêmio." checked={deck.confetti} onChange={(confetti) => onChange({ ...deck, confetti })} />
      </div>
    </Panel>
  );
}
