"use client";

import { Plus, RefreshCw, X } from "lucide-react";
import { AWARD_LAYOUTS, AWARD_TRANSITIONS, MAX_WINNERS, newWinner, SUSPENSES, TEXT_LAYOUTS, type AwardLayout, type AwardsDeck, type AwardSlide, type AwardsSlide, type AwardTeam, type AwardTransition, type AwardWinner, type Place, type Suspense, type TextLayout, type TextSlide } from "@/lib/awards/awards";
import { sourceChanged, sourceWinners, type AwardSource } from "@/lib/awards/suggest";
import { Check, Choice, Field } from "./fields";

const OTHER = "outro";
const labels = <K extends string>(o: Record<K, { label: string }>) => (Object.keys(o) as K[]).map((k) => [k, o[k].label] as [K, string]);

export function SlideForm({ deck, slide, teams, sources, onChange }: { deck: AwardsDeck; slide: AwardsSlide; teams: AwardTeam[]; sources: AwardSource[]; onChange: (s: AwardsSlide) => void }) {
  return (
    <div className="space-y-5">
      {slide.kind === "award" ? <AwardForm deck={deck} slide={slide} teams={teams} sources={sources} onChange={onChange} /> : <TextForm slide={slide} onChange={onChange} />}
      <div className="grid gap-4 border-t border-base-300 pt-5 sm:grid-cols-[1fr_2fr]">
        <Choice<"default" | AwardTransition>
          label="Como o slide entra"
          value={slide.transition}
          options={[["default", `Padrão (${AWARD_TRANSITIONS[deck.transition]})`], ...(Object.entries(AWARD_TRANSITIONS) as [AwardTransition, string][])]}
          onChange={(transition) => onChange({ ...slide, transition })}
        />
        <Field label="Notas do apresentador" hint="Só aparecem no modo apresentador, nunca no telão.">
          <textarea className="textarea textarea-sm w-full" rows={3} maxLength={1000} value={slide.notes} onChange={(e) => onChange({ ...slide, notes: e.target.value })} />
        </Field>
      </div>
    </div>
  );
}

function AwardForm({ deck, slide, teams, sources, onChange }: { deck: AwardsDeck; slide: AwardSlide; teams: AwardTeam[]; sources: AwardSource[]; onChange: (s: AwardSlide) => void }) {
  const source = sources.find((s) => s.key === slide.source);
  const setWinner = (w: AwardWinner) => onChange({ ...slide, winners: slide.winners.map((x) => (x.id === w.id ? w : x)) });
  const depth = Math.max(0, ...slide.winners.map((w) => w.place)) > 1 ? 3 : 1;
  const nextPlace = ([1, 2, 3] as const).find((p) => !slide.winners.some((w) => w.place === p)) ?? 1;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome do prêmio">
          <input className="input input-sm w-full" maxLength={120} value={slide.title} onChange={(e) => onChange({ ...slide, title: e.target.value })} />
        </Field>
        <Field label="Descrição">
          <input className="input input-sm w-full" maxLength={200} placeholder="O que este prêmio reconhece" value={slide.description} onChange={(e) => onChange({ ...slide, description: e.target.value })} />
        </Field>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Vencedoras</legend>
        <p className="mb-3 text-xs text-base-content/70">A revelação vai do 3º ao 1º lugar. Duas equipes na mesma colocação aparecem juntas.</p>
        <ul className="space-y-2">
          {slide.winners.map((w) => (
            <li key={w.id} className="grid grid-cols-[5rem_minmax(0,1fr)_2rem] gap-2 md:grid-cols-[5rem_minmax(0,1.6fr)_minmax(0,1fr)_2rem]">
              <select className="select select-sm" aria-label="Colocação" value={w.place} onChange={(e) => setWinner({ ...w, place: Number(e.target.value) as Place })}>
                {[1, 2, 3].map((p) => (
                  <option key={p} value={p}>
                    {p}º
                  </option>
                ))}
              </select>
              <span className="grid min-w-0 gap-2">
                <select className="select select-sm w-full" aria-label="Equipe" value={w.teamId ?? OTHER} onChange={(e) => setWinner({ ...w, teamId: e.target.value === OTHER ? null : e.target.value, name: "" })}>
                  <option value={OTHER}>Outro nome (digitar)</option>
                  {w.teamId && !teams.some((t) => t.id === w.teamId) && <option value={w.teamId}>Equipe removida</option>}
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                {!w.teamId && <input className="input input-sm w-full" aria-label="Nome" placeholder="Pessoa ou equipe" maxLength={80} value={w.name} onChange={(e) => setWinner({ ...w, name: e.target.value })} />}
              </span>
              <button type="button" className="btn btn-ghost btn-sm btn-square md:order-last" aria-label="Remover vencedora" onClick={() => onChange({ ...slide, winners: slide.winners.filter((x) => x.id !== w.id) })}>
                <X size={15} />
              </button>
              <input className="input input-sm col-span-2 col-start-2 w-full md:col-span-1 md:col-start-auto" aria-label="Detalhe" placeholder="Detalhe (ex.: 385 pts)" maxLength={60} value={w.note} onChange={(e) => setWinner({ ...w, note: e.target.value })} />
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-outline btn-sm" disabled={slide.winners.length >= MAX_WINNERS} onClick={() => onChange({ ...slide, winners: [...slide.winners, newWinner(nextPlace)] })}>
            <Plus size={14} /> Vencedora
          </button>
          <select
            className="select select-sm w-auto max-w-full"
            aria-label="Preencher com um resultado do evento"
            value=""
            onChange={(e) => {
              const s = sources.find((x) => x.key === e.target.value);
              if (s) onChange({ ...slide, source: s.key, winners: sourceWinners(s, 3) });
            }}
          >
            <option value="" disabled>
              Preencher com um resultado…
            </option>
            {sources.map((s) => (
              <option key={s.key} value={s.key} disabled={!s.winners.length}>
                {s.title}
                {s.winners.length ? "" : " (sem resultado)"}
              </option>
            ))}
          </select>
        </div>
        {source && source.winners.length > 0 && sourceChanged(slide, source) && (
          <p className="mt-3 flex flex-wrap items-center gap-2 rounded-md bg-warning/15 p-2 text-sm">
            Diferente do resultado atual de {source.title}.
            <button type="button" className="btn btn-xs" onClick={() => onChange({ ...slide, winners: sourceWinners(source, depth) })}>
              <RefreshCw size={12} /> Usar o resultado atual
            </button>
          </p>
        )}
      </fieldset>

      <details className="rounded-lg border border-base-300">
        <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">Finalistas{slide.finalists.length ? ` (${slide.finalists.length})` : ""}</summary>
        <div className="border-t border-base-300 p-3">
          <p className="mb-2 text-xs text-base-content/70">Aparecem antes do suspense e são os nomes do sorteio. As vencedoras entram na lista automaticamente. Sem finalistas, o sorteio usa todas as equipes.</p>
          <div className="grid gap-1 sm:grid-cols-2">
            {teams.map((t) => (
              <label key={t.id} className="flex cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" className="checkbox checkbox-xs" checked={slide.finalists.includes(t.id)} onChange={(e) => onChange({ ...slide, finalists: e.target.checked ? [...slide.finalists, t.id] : slide.finalists.filter((x) => x !== t.id) })} />
                <span className="truncate">{t.name}</span>
              </label>
            ))}
          </div>
        </div>
      </details>

      <div className="grid gap-4 sm:grid-cols-2">
        <Choice<"default" | AwardLayout> label="Layout" value={slide.layout} options={[["default", `Padrão (${AWARD_LAYOUTS[deck.layout].label})`], ...labels(AWARD_LAYOUTS)]} onChange={(layout) => onChange({ ...slide, layout })} />
        <Choice<"default" | Suspense> label="Suspense" value={slide.suspense} options={[["default", `Padrão (${SUSPENSES[deck.suspense].label})`], ...labels(SUSPENSES)]} onChange={(suspense) => onChange({ ...slide, suspense })} />
      </div>
    </>
  );
}

function TextForm({ slide: s, onChange }: { slide: TextSlide; onChange: (s: TextSlide) => void }) {
  const quote = s.layout === "quote";
  const body = s.layout !== "teams" && s.layout !== "countdown";
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Choice<TextLayout> label="Layout" value={s.layout} options={labels(TEXT_LAYOUTS)} onChange={(layout) => onChange({ ...s, layout })} />
        {!quote && (
          <Field label="Linha acima do título">
            <input className="input input-sm w-full" maxLength={60} value={s.kicker} onChange={(e) => onChange({ ...s, kicker: e.target.value })} />
          </Field>
        )}
      </div>
      {!quote && (
        <Field label="Título" hint="{evento} vira o nome do evento.">
          <input className="input input-sm w-full" maxLength={120} value={s.title} onChange={(e) => onChange({ ...s, title: e.target.value })} />
        </Field>
      )}
      {body && (
        <div className={s.layout === "two-cols" ? "grid gap-4 sm:grid-cols-2" : ""}>
          <Field label={quote ? "Citação" : s.layout === "two-cols" ? "Coluna da esquerda" : "Texto"} hint={quote ? undefined : "Uma linha por item. Comece com - para marcador; use **negrito** e *itálico*."}>
            <textarea className="textarea w-full" rows={5} maxLength={1200} value={s.body} onChange={(e) => onChange({ ...s, body: e.target.value })} />
          </Field>
          {s.layout === "two-cols" && (
            <Field label="Coluna da direita">
              <textarea className="textarea w-full" rows={5} maxLength={1200} value={s.body2} onChange={(e) => onChange({ ...s, body2: e.target.value })} />
            </Field>
          )}
        </div>
      )}
      {quote && (
        <Field label="Quem disse">
          <input className="input input-sm w-full" maxLength={120} value={s.body2} onChange={(e) => onChange({ ...s, body2: e.target.value })} />
        </Field>
      )}
      {s.layout === "image" && (
        <Field label="Imagem" hint="Link https da imagem.">
          <input type="url" className="input input-sm w-full" placeholder="https://" maxLength={500} value={s.image} onChange={(e) => onChange({ ...s, image: e.target.value })} />
        </Field>
      )}
      {s.layout === "countdown" && (
        <Field label="Minutos" hint="A contagem começa quando o slide entra no telão." className="max-w-40">
          <input type="number" min={1} max={60} className="input input-sm w-full" value={s.minutes} onChange={(e) => onChange({ ...s, minutes: Math.min(60, Math.max(1, Number(e.target.value) || 1)) })} />
        </Field>
      )}
      {body && !quote && <Check label="Mostrar uma linha por clique" checked={s.clicks} onChange={(clicks) => onChange({ ...s, clicks })} />}
    </>
  );
}
