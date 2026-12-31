"use client";

import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2, X } from "lucide-react";
import type { RubricInput } from "@/app/actions/judging";
import { cornerBtn, Panel } from "@/components/ui/brand";
import { useToast } from "@/components/ui/Toast";
import type { ActionResult } from "@/lib/auth/action";
import { allCriteria, blankRubric, LIMITS, rubricId, scoreRubric } from "@/lib/judging/rubric";
import type { RubricCriterion, RubricDefinition } from "@/lib/judging/rubric-types";

export interface RubricDraft {
  name: string;
  description: string | null;
  weight: number;
  definition: RubricDefinition;
}

/** Editor de rubrica. Serve à rubrica de um evento e ao template da conta: quem usa diz como salvar. */
export function RubricEditor({
  initial,
  sheets = 0,
  isNew,
  noun = "rubrica",
  onSave,
  onClose,
}: {
  initial: RubricDraft | null;
  /** Fichas já preenchidas com ela. */
  sheets?: number;
  isNew: boolean;
  noun?: "rubrica" | "template";
  onSave: (input: RubricInput) => Promise<ActionResult<unknown>>;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [weight, setWeight] = useState(initial?.weight ?? 1);
  const [def, setDef] = useState<RubricDefinition>(() => structuredClone(initial?.definition ?? blankRubric()));
  const [pending, start] = useTransition();
  const { addToast } = useToast();

  const total = allCriteria(def).length;
  const s = scoreRubric(def, {});

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await onSave({ name, description, weight, definition: def });
      if (!r.ok) return addToast(r.error, "error", 5000);
      addToast(noun === "template" ? "Template salvo." : isNew ? "Rubrica criada." : "Rubrica atualizada.", "success");
      onClose();
    });
  };

  const setLevels = (levels: RubricDefinition["levels"]) =>
    setDef((d) => ({
      ...d,
      levels,
      commentFromLevel: levels.some((l) => l.value === d.commentFromLevel) ? d.commentFromLevel : null,
    }));
  const setSection = (si: number, fn: (s: RubricDefinition["sections"][number]) => RubricDefinition["sections"][number]) =>
    setDef((d) => ({ ...d, sections: d.sections.map((s, i) => (i === si ? fn(s) : s)) }));
  const setCriterion = (si: number, ci: number, patch: Partial<RubricCriterion>) =>
    setSection(si, (s) => ({ ...s, criteria: s.criteria.map((c, i) => (i === ci ? { ...c, ...patch } : c)) }));

  return (
    <form onSubmit={save} className="space-y-6 pb-24">
      <div className="flex items-center gap-3">
        <button type="button" className="btn btn-ghost btn-sm btn-square" onClick={onClose} aria-label="Fechar editor">
          <X size={18} />
        </button>
        <div>
          <p className="kicker">/ {noun === "template" ? "TEMPLATE DE RUBRICA" : isNew ? "NOVA RUBRICA" : "EDITAR RUBRICA"}</p>
          <h2 className="text-xl font-bold tracking-tight">{name || "Sem nome"}</h2>
        </div>
      </div>

      {sheets > 0 && (
        <p className="rounded-tl-xl rounded-br-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
          Esta rubrica já tem {sheets} ficha(s). Ao salvar, os totais são recalculados; respostas de critérios removidos são descartadas e
          fichas que ficarem incompletas voltam para rascunho.
        </p>
      )}

      <Panel kicker="/ 1" title="Identificação">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,1fr)_120px]">
          <label className="block">
            <span className="text-xs font-medium text-base-content/70">Nome</span>
            <input className="input input-bordered mt-1 w-full" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} required placeholder="Projeto de Inovação" />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-base-content/70">Peso no geral</span>
            <input type="number" step={0.5} min={0} max={10} className="input input-bordered mt-1 w-full" value={weight} onChange={(e) => setWeight(Number(e.target.value))} />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-base-content/70">Descrição (a banca vê no topo da ficha)</span>
            <input className="input input-bordered mt-1 w-full" value={description} maxLength={240} onChange={(e) => setDescription(e.target.value)} />
          </label>
        </div>
      </Panel>

      <Panel kicker="/ 2" title="Escala">
        <div className="flex flex-wrap gap-2">
          {def.levels.map((l, i) => (
            <div key={i} className="flex items-center gap-1 rounded-tl-lg rounded-br-lg border border-base-300 p-1">
              <input
                type="number"
                className="input input-bordered input-sm w-16 font-mono"
                value={l.value}
                min={0}
                max={100}
                onChange={(e) => setLevels(def.levels.map((x, j) => (j === i ? { ...x, value: Number(e.target.value) } : x)))}
                aria-label={`Valor do nível ${i + 1}`}
              />
              <input
                className="input input-bordered input-sm w-40"
                value={l.label}
                maxLength={30}
                onChange={(e) => setLevels(def.levels.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                aria-label={`Nome do nível ${i + 1}`}
              />
              <button
                type="button"
                className="btn btn-ghost btn-xs btn-square"
                disabled={def.levels.length <= LIMITS.levels.min}
                onClick={() => setLevels(def.levels.filter((_, j) => j !== i))}
                aria-label={`Remover nível ${l.label}`}
              >
                <X size={13} />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="btn btn-sm btn-outline"
            disabled={def.levels.length >= LIMITS.levels.max}
            onClick={() => {
              const next = Math.max(...def.levels.map((l) => l.value)) + 1;
              setLevels([...def.levels, { value: next, label: `Nível ${next}` }]);
            }}
          >
            <Plus size={14} /> Nível
          </button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-medium text-base-content/70">Comentário obrigatório a partir do nível</span>
            <select
              className="select select-bordered mt-1 w-full"
              value={def.commentFromLevel ?? ""}
              onChange={(e) => setDef((d) => ({ ...d, commentFromLevel: e.target.value === "" ? null : Number(e.target.value) }))}
            >
              <option value="">Nunca obrigatório</option>
              {def.levels.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.value} · {l.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex cursor-pointer items-center gap-3 self-end rounded-tl-xl rounded-br-xl bg-base-200/70 px-4 py-3">
            <input type="checkbox" className="toggle toggle-primary toggle-sm" checked={def.requireFeedback} onChange={(e) => setDef((d) => ({ ...d, requireFeedback: e.target.checked }))} />
            <span className="text-sm">Exigir “pontos fortes” e “o que melhorar” ao enviar</span>
          </label>
        </div>
      </Panel>

      <Panel kicker={`/ 3 · ${total} CRITÉRIOS · MÁX. ${s.max}`} title="Seções e critérios">
        <div className="space-y-5">
          {def.sections.map((section, si) => (
            <div key={section.id} className="rounded-tl-xl rounded-br-xl border border-base-300 p-4">
              <div className="flex items-center gap-2">
                <input
                  className="input input-bordered input-sm flex-1 font-bold"
                  value={section.title}
                  maxLength={80}
                  onChange={(e) => setSection(si, (s) => ({ ...s, title: e.target.value }))}
                  aria-label="Título da seção"
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm btn-square text-error"
                  disabled={def.sections.length <= 1}
                  onClick={() => setDef((d) => ({ ...d, sections: d.sections.filter((_, i) => i !== si) }))}
                  aria-label="Remover seção"
                >
                  <Trash2 size={15} />
                </button>
              </div>
              <ul className="mt-3 space-y-2">
                {section.criteria.map((c, ci) => (
                  <CriterionEditor
                    key={c.id}
                    criterion={c}
                    levels={def.levels}
                    first={ci === 0}
                    last={ci === section.criteria.length - 1}
                    onChange={(p) => setCriterion(si, ci, p)}
                    onMove={(dir) =>
                      setSection(si, (s) => {
                        const list = [...s.criteria];
                        [list[ci], list[ci + dir]] = [list[ci + dir], list[ci]];
                        return { ...s, criteria: list };
                      })
                    }
                    onRemove={() => setSection(si, (s) => ({ ...s, criteria: s.criteria.filter((_, i) => i !== ci) }))}
                  />
                ))}
              </ul>
              <button
                type="button"
                className="btn btn-ghost btn-sm mt-2"
                disabled={total >= LIMITS.criteria}
                onClick={() => setSection(si, (s) => ({ ...s, criteria: [...s.criteria, { id: rubricId(), label: "" }] }))}
              >
                <Plus size={14} /> Critério
              </button>
            </div>
          ))}
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={def.sections.length >= LIMITS.sections}
            onClick={() => setDef((d) => ({ ...d, sections: [...d.sections, { id: rubricId("s"), title: `Seção ${d.sections.length + 1}`, criteria: [{ id: rubricId(), label: "" }] }] }))}
          >
            <Plus size={14} /> Seção
          </button>
        </div>
      </Panel>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-base-300 bg-base-100/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-end gap-2 px-4 py-3">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className={`btn btn-primary ${cornerBtn}`} disabled={pending}>
            {pending && <span className="loading loading-spinner loading-sm" />} Salvar {noun}
          </button>
        </div>
      </div>
    </form>
  );
}

function CriterionEditor({
  criterion,
  levels,
  first,
  last,
  onChange,
  onMove,
  onRemove,
}: {
  criterion: RubricCriterion;
  levels: RubricDefinition["levels"];
  first: boolean;
  last: boolean;
  onChange: (p: Partial<RubricCriterion>) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <li className="rounded-tl-lg rounded-br-lg bg-base-200/50 p-2">
      <div className="flex flex-wrap items-center gap-1">
        <input
          className="input input-bordered input-sm min-w-0 flex-1 basis-40"
          placeholder="Nome do critério"
          value={criterion.label}
          maxLength={120}
          onChange={(e) => onChange({ label: e.target.value })}
          aria-label="Nome do critério"
        />
        <input
          type="number"
          step={0.5}
          min={0}
          max={10}
          className="input input-bordered input-sm w-20"
          value={criterion.weight ?? 1}
          onChange={(e) => onChange({ weight: Number(e.target.value) })}
          title="Peso"
          aria-label="Peso do critério"
        />
        <button type="button" className="btn btn-ghost btn-xs btn-square" onClick={() => setOpen((v) => !v)} aria-label={`Detalhes de ${criterion.label || "critério"}`} aria-expanded={open}>
          <ChevronDown size={14} className={open ? "rotate-180" : ""} />
        </button>
        <button type="button" className="btn btn-ghost btn-xs btn-square" disabled={first} onClick={() => onMove(-1)} aria-label={`Subir ${criterion.label || "critério"}`}>
          <ArrowUp size={13} />
        </button>
        <button type="button" className="btn btn-ghost btn-xs btn-square" disabled={last} onClick={() => onMove(1)} aria-label={`Descer ${criterion.label || "critério"}`}>
          <ArrowDown size={13} />
        </button>
        <button type="button" className="btn btn-ghost btn-xs btn-square text-error" onClick={onRemove} aria-label={`Remover ${criterion.label || "critério"}`}>
          <Trash2 size={13} />
        </button>
      </div>
      {open && (
        <div className="mt-2 space-y-2 pl-1">
          <input
            className="input input-bordered input-sm w-full"
            placeholder="O que a banca observa (opcional)"
            aria-label="O que a banca observa"
            value={criterion.description ?? ""}
            maxLength={500}
            onChange={(e) => onChange({ description: e.target.value })}
          />
          <div className="grid gap-2 md:grid-cols-2">
            {levels.map((l, i) => (
              <label key={l.value} className="block">
                <span className="text-[11px] text-base-content/60">
                  {l.value} · {l.label}
                </span>
                <textarea
                  className="textarea textarea-bordered textarea-sm w-full"
                  rows={2}
                  maxLength={400}
                  value={criterion.hints?.[i] ?? ""}
                  onChange={(e) => {
                    const hints = levels.map((_, j) => criterion.hints?.[j] ?? "");
                    hints[i] = e.target.value;
                    onChange({ hints });
                  }}
                />
              </label>
            ))}
          </div>
        </div>
      )}
    </li>
  );
}
