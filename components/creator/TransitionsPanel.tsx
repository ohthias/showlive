"use client";

import { Play } from "lucide-react";
import { Panel } from "@/components/ui/brand";
import { CELEBRATIONS, PAGE_TRANSITIONS, TRANSITIONS, type Celebration, type PageTransition, type ScenesState, type TransitionKind } from "@/lib/live/scenes";
import { Choice, Range, Section, Segmented, TextField } from "./fields";

export function TransitionsPanel({ scenes, motionOff, onChange, onTest }: { scenes: ScenesState; motionOff: boolean; onChange: (s: ScenesState, tag: string) => void; onTest: () => void }) {
  const { transition, pages, celebration } = scenes;
  const setT = (p: Partial<typeof transition>) => onChange({ ...scenes, transition: { ...transition, ...p } }, `t:${Object.keys(p)}`);
  const setP = (p: Partial<PageTransition>) => onChange({ ...scenes, pages: { ...pages, ...p } }, `p:${Object.keys(p)}`);
  const setC = (p: Partial<Celebration>) => onChange({ ...scenes, celebration: { ...celebration, ...p } }, `c:${Object.keys(p)}`);
  return (
    <Panel
      kicker="/ MOVIMENTO"
      title="Transições"
      action={
        <button type="button" className="btn btn-sm btn-primary" onClick={onTest}>
          <Play size={14} /> Testar
        </button>
      }
    >
      {motionOff && <p className="mb-4 rounded-tl-xl rounded-br-xl bg-warning/20 px-4 py-3 text-sm">As animações estão desligadas na aba Visual, então as cenas trocam em corte seco.</p>}
      <Section title="Entre cenas" first>
        <div className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(TRANSITIONS) as TransitionKind[]).map((k) => (
            <Choice
              key={k}
              active={transition.kind === k}
              onClick={() => {
                setT({ kind: k });
                onTest();
              }}
              label={TRANSITIONS[k].label}
              hint={TRANSITIONS[k].hint}
            />
          ))}
        </div>
        {transition.kind !== "cut" && (
          <div className="mt-4">
            <Range label="Duração" min={0.2} max={3} step={0.1} unit="s" value={transition.ms / 1000} onChange={(v) => setT({ ms: Math.round(v * 1000) })} />
          </div>
        )}
        <p className="mt-3 text-xs text-base-content/65">Cada cena pode ter uma transição própria, na aba Cenas. Quem pede menos movimento no aparelho vê corte seco.</p>
      </Section>
      <Section title="Entre páginas da classificação">
        <div className="space-y-4">
          <Segmented label="Efeito" value={pages.kind} options={(Object.keys(PAGE_TRANSITIONS) as PageTransition["kind"][]).map((k) => ({ id: k, label: PAGE_TRANSITIONS[k] }))} onChange={(v) => setP({ kind: v })} />
          <Range label="Tempo por página" min={5} max={60} unit="s" value={pages.sec} onChange={(v) => setP({ sec: v })} />
        </div>
      </Section>
      <Section title="Comemoração de nota nova">
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(CELEBRATIONS) as Celebration["effect"][]).map((k) => (
            <Choice key={k} active={celebration.effect === k} onClick={() => setC({ effect: k })} label={CELEBRATIONS[k].label} hint={CELEBRATIONS[k].hint} />
          ))}
        </div>
        <div className="mt-4 space-y-4">
          <TextField label="Chamada" hint="Aparece acima do nome da equipe" max={40} value={celebration.title} onChange={(v) => setC({ title: v })} />
          <Range label="Tempo na tela" min={2} max={15} unit="s" value={celebration.sec} onChange={(v) => setC({ sec: v })} />
        </div>
      </Section>
    </Panel>
  );
}
