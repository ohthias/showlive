"use client";

import { ArrowLeft, ArrowRight, Copy, Crown, LayoutTemplate, ListOrdered, Plus, Sparkles, Timer, Trash2, Trophy, Type, Video, type LucideIcon } from "lucide-react";
import { Panel, Tag } from "@/components/ui/brand";
import { defaultScene, MAX_SCENES, moveScene, newSceneId, removeScene, SCENE_LAYOUTS, upsertScene, type Scene, type SceneLayout, type ScenesState } from "@/lib/live/scenes";

const ICONS: Record<SceneLayout, LucideIcon> = { ranking: ListOrdered, leaders: Crown, spotlight: Timer, title: Type, camera: Video, podium: Trophy, free: LayoutTemplate };

/** Lista de cenas: escolher, criar, duplicar, ordenar e apagar (no rascunho). */
export function ScenesPanel({ scenes, onAir, selected, onSelect, onChange }: { scenes: ScenesState; onAir: string | null; selected: string; onSelect: (id: string) => void; onChange: (s: ScenesState, tag: string) => void }) {
  const full = scenes.items.length >= MAX_SCENES;
  const add = (scene: Scene) => {
    onChange(upsertScene(scenes, scene), `cena:${scene.id}`);
    onSelect(scene.id);
  };
  return (
    <Panel
      kicker={`/ ${scenes.items.length} DE ${MAX_SCENES} CENAS`}
      title="Escolha a cena"
      action={
        <button type="button" className="btn btn-primary btn-sm" disabled={full} onClick={() => add(defaultScene("free", newSceneId()))}>
          <Plus size={14} /> Nova cena
        </button>
      }
    >
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <SceneCard icon={Sparkles} name="Automática" hint="Classificação em páginas" selected={selected === "auto"} onAir={onAir === "auto"} onSelect={() => onSelect("auto")} />
        {scenes.items.map((sc, i) => (
          <SceneCard key={sc.id} icon={ICONS[sc.layout]} name={sc.name || "Sem nome"} hint={SCENE_LAYOUTS[sc.layout].label} selected={selected === sc.id} onAir={onAir === sc.id} onSelect={() => onSelect(sc.id)}>
            <Tool label={`Mover ${sc.name} para a esquerda`} icon={ArrowLeft} disabled={i === 0} onClick={() => onChange(moveScene(scenes, sc.id, -1), "mover")} />
            <Tool label={`Mover ${sc.name} para a direita`} icon={ArrowRight} disabled={i === scenes.items.length - 1} onClick={() => onChange(moveScene(scenes, sc.id, 1), "mover")} />
            <Tool label={`Duplicar ${sc.name}`} icon={Copy} disabled={full} onClick={() => add({ ...sc, id: newSceneId(), name: `${sc.name} 2`.slice(0, 30) })} />
            <Tool
              label={`Apagar ${sc.name}`}
              icon={Trash2}
              danger
              onClick={() => {
                onChange(removeScene(scenes, sc.id), `apagar:${sc.id}`);
                if (selected === sc.id) onSelect("auto");
              }}
            />
          </SceneCard>
        ))}
      </ul>
    </Panel>
  );
}

function Tool({ label, icon: Icon, onClick, disabled, danger }: { label: string; icon: LucideIcon; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button type="button" className={`btn btn-ghost btn-xs btn-square ${danger ? "text-error" : ""}`} title={label} aria-label={label} disabled={disabled} onClick={onClick}>
      <Icon size={13} />
    </button>
  );
}

function SceneCard({ icon: Icon, name, hint, selected, onAir, onSelect, children }: { icon: LucideIcon; name: string; hint: string; selected: boolean; onAir: boolean; onSelect: () => void; children?: React.ReactNode }) {
  return (
    <li className={`flex min-h-28 flex-col rounded-tl-xl rounded-br-xl border-2 p-3 transition ${selected ? "border-base-content bg-base-200" : onAir ? "border-error" : "border-base-300 hover:border-base-content/40"}`}>
      <button type="button" onClick={onSelect} className="flex flex-1 cursor-pointer flex-col items-start text-left" aria-pressed={selected}>
        <span className="flex w-full items-center gap-2">
          <Icon size={18} className="text-base-content/70" />
          {onAir && (
            <Tag className="border-error/50 bg-error text-error-content">
              <span className="live-dot" /> NO AR
            </Tag>
          )}
        </span>
        <span className="mt-2 line-clamp-1 font-bold">{name}</span>
        <span className="line-clamp-2 text-xs text-base-content/65">{hint}</span>
      </button>
      {children && <div className="mt-2 flex gap-0.5 border-t border-base-300 pt-1.5">{children}</div>}
    </li>
  );
}
