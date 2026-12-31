"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, BookmarkPlus, ChevronDown, ListChecks, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { addRubricPresets, deleteRubric, moveRubric, saveRubric } from "@/app/actions/judging";
import { addRubricTemplate, saveRubricAsTemplate } from "@/app/actions/templates";
import { cornerBtn, EmptyState, Panel, Tag } from "@/components/ui/brand";
import { useConfirm } from "@/components/ui/Confirm";
import { useToast } from "@/components/ui/Toast";
import { LIMITS, scoreRubric } from "@/lib/judging/rubric";
import type { RubricDefinition } from "@/lib/judging/rubric-types";
import type { TeamAnswer } from "@/lib/judging/sheets";
import { RubricEditor } from "./RubricEditor";
import { RubricVolunteers, type RubricLink } from "./RubricVolunteers";

type Rubric = { id: string; name: string; description: string | null; weight: number; definition: RubricDefinition; sheets: number; link: RubricLink; answers: TeamAnswer[] };
type PresetSummary = {
  id: string;
  name: string;
  description: string;
  weight: number;
  levels: string[];
  sections: { title: string; criteria: string[] }[];
};
type Group = {
  id: string;
  label: string;
  description: string;
  origin: "adapted" | "original";
  sessionMinutes: number | null;
  recommended: string[];
  presets: PresetSummary[];
};

export function RubricManager({
  eventId,
  rubrics,
  presetGroups,
  suggested,
  site,
  finished,
  templates,
}: {
  eventId: string;
  rubrics: Rubric[];
  presetGroups: Group[];
  suggested: string;
  site: string;
  finished: boolean;
  /** Rubricas salvas na conta de quem está olhando. */
  templates: { id: string; name: string; description: string | null; criteria: number }[];
}) {
  const [editing, setEditing] = useState<Rubric | "new" | null>(null);
  const [pending, start] = useTransition();
  const { addToast } = useToast();
  const confirm = useConfirm();

  const addPresets = (g: Group, presetIds?: string[]) =>
    start(async () => {
      const r = await addRubricPresets(eventId, g.id, presetIds);
      if (!r.ok) return addToast(r.error, "error");
      addToast(
        `${r.data.added} rubrica(s) de ${g.label} adicionada(s).${g.origin === "adapted" ? " Revise os textos com o material da temporada." : ""}`,
        "success",
        5000,
      );
    });
  const run = (fn: () => ReturnType<typeof addRubricTemplate> | ReturnType<typeof saveRubricAsTemplate>, done: string) =>
    start(async () => {
      const r = await fn();
      addToast(r.ok ? done : r.error, r.ok ? "success" : "error", 5000);
    });
  const existingNames = new Set(rubrics.map((r) => r.name.toLowerCase()));

  const remove = async (r: Rubric) => {
    const ok = await confirm({
      title: `Apagar a rubrica “${r.name}”?`,
      message: r.sheets ? `${r.sheets} ficha(s) preenchida(s) com ela serão apagadas.` : "Ela também sai das salas que a aplicavam.",
      confirmLabel: "Apagar",
      danger: true,
      typeToConfirm: r.sheets ? r.name : undefined,
    });
    if (ok === false) return;
    start(async () => {
      const res = await deleteRubric(eventId, r.id);
      if (!res.ok) addToast(res.error, "error");
    });
  };

  if (editing) {
    return (
      <RubricEditor
        isNew={editing === "new"}
        initial={editing === "new" ? null : editing}
        sheets={editing === "new" ? 0 : editing.sheets}
        onSave={(input) => saveRubric(eventId, editing === "new" ? null : editing.id, input)}
        onClose={() => setEditing(null)}
      />
    );
  }

  const ordered = [...presetGroups].sort((a, b) => (a.id === suggested ? -1 : b.id === suggested ? 1 : 0));

  return (
    <div className="space-y-6">
      <Panel
        kicker={`/ ${rubrics.length} RUBRICA(S)`}
        title="Rubricas do evento"
        action={
          <button type="button" className={`btn btn-sm btn-primary ${cornerBtn}`} onClick={() => setEditing("new")} disabled={rubrics.length >= LIMITS.rubricsPerEvent}>
            <Plus size={15} /> Nova rubrica
          </button>
        }
      >
        {rubrics.length === 0 ? (
          <EmptyState icon={<ListChecks size={22} />} title="Nenhuma rubrica ainda" text="Comece por um modelo abaixo ou crie a sua do zero." />
        ) : (
          <ul className="space-y-3">
            {rubrics.map((r, i) => {
              const s = scoreRubric(r.definition, {});
              return (
                <li key={r.id} className={`flex flex-wrap items-start gap-3 rounded-tl-xl rounded-br-xl border border-base-300 p-4 ${pending ? "opacity-60" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{r.name}</p>
                    {r.description && <p className="text-sm text-base-content/60">{r.description}</p>}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Tag className="border-base-content/20">{s.criteria} CRITÉRIOS</Tag>
                      <Tag className="border-base-content/20">
                        ESCALA {r.definition.levels[0].value}–{r.definition.levels.at(-1)!.value}
                      </Tag>
                      <Tag className="border-base-content/20">MÁX. {s.max}</Tag>
                      <Tag className="border-primary/40 text-primary">PESO {r.weight}</Tag>
                      {r.sheets > 0 && <Tag className="border-success/40 text-success">{r.sheets} FICHA(S)</Tag>}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button type="button" className="btn btn-ghost btn-sm btn-square" disabled={i === 0 || pending} onClick={() => start(async () => void (await moveRubric(eventId, r.id, -1)))} aria-label="Subir">
                      <ArrowUp size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm btn-square"
                      disabled={i === rubrics.length - 1 || pending}
                      onClick={() => start(async () => void (await moveRubric(eventId, r.id, 1)))}
                      aria-label="Descer"
                    >
                      <ArrowDown size={15} />
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm btn-square" onClick={() => setEditing(r)} aria-label={`Editar ${r.name}`}>
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm btn-square"
                      disabled={pending}
                      onClick={() => run(() => saveRubricAsTemplate(eventId, r.id), "Guardada nos seus templates. Mudanças aqui não alteram a cópia.")}
                      aria-label={`Salvar ${r.name} como template`}
                      title="Salvar como template"
                    >
                      <BookmarkPlus size={15} />
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm btn-square text-error" onClick={() => remove(r)} aria-label={`Apagar ${r.name}`}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <RubricVolunteers eventId={eventId} rubricId={r.id} rubricName={r.name} link={r.link} answers={r.answers} site={site} finished={finished} />
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel
        kicker={`/ ${templates.length} NA SUA CONTA`}
        title="Meus templates de rubrica"
        action={
          <Link href="/hub/templates?tipo=rubricas" className="btn btn-ghost btn-sm">
            Gerenciar
          </Link>
        }
      >
        {templates.length === 0 ? (
          <p className="text-sm text-base-content/65">Use o marcador ao lado de uma rubrica para guardá-la aqui e reaproveitar em outros eventos.</p>
        ) : (
          <ul className="grid gap-2 md:grid-cols-2">
            {templates.map((t) => (
              <li key={t.id} className="flex items-center gap-3 rounded-tl-xl rounded-br-xl border border-base-300 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{t.name}</p>
                  <p className="truncate text-xs text-base-content/65">
                    {t.criteria} {t.criteria === 1 ? "critério" : "critérios"}
                    {t.description && ` · ${t.description}`}
                  </p>
                </div>
                {existingNames.has(t.name.toLowerCase()) ? (
                  <Tag className="border-success/40 text-success">NO EVENTO</Tag>
                ) : (
                  <button
                    type="button"
                    className="btn btn-outline btn-xs"
                    disabled={pending || rubrics.length >= LIMITS.rubricsPerEvent}
                    aria-label={`Adicionar ${t.name}`}
                    onClick={() => run(() => addRubricTemplate(eventId, t.id), `“${t.name}” entrou no evento.`)}
                  >
                    <Plus size={12} /> Adicionar
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel kicker={`/ MODELOS · ${presetGroups.reduce((a, g) => a + g.presets.length, 0)} RUBRICAS PRONTAS`} title="Começar de um modelo">
        <PresetGallery groups={ordered} suggested={suggested} existing={existingNames} pending={pending} full={rubrics.length >= LIMITS.rubricsPerEvent} onAdd={addPresets} />
        <p className="mt-4 text-xs text-base-content/55">
          <b>Adaptados</b> seguem a estrutura pública do programa, com textos de apoio escritos para o ShowLive: confira com a rubrica oficial da
          temporada. <b>Originais</b> foram criados para o ShowLive. Depois de adicionar, tudo pode ser editado.
        </p>
      </Panel>
    </div>
  );
}

/* ------------------------------------------------------------ modelos */

function PresetGallery({
  groups,
  suggested,
  existing,
  pending,
  full,
  onAdd,
}: {
  groups: Group[];
  suggested: string;
  existing: Set<string>;
  pending: boolean;
  full: boolean;
  onAdd: (g: Group, presetIds?: string[]) => void;
}) {
  const [filter, setFilter] = useState<"all" | "adapted" | "original">("all");
  const [openGroup, setOpenGroup] = useState<string | null>(suggested);
  const [preview, setPreview] = useState<string | null>(null);
  const visible = groups.filter((g) => filter === "all" || g.origin === filter);

  return (
    <div>
      <div role="tablist" className="mb-4 flex flex-wrap gap-1">
        {(
          [
            ["all", "Todos"],
            ["adapted", "Programas oficiais"],
            ["original", "Originais ShowLive"],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={filter === k} className={`btn btn-xs ${filter === k ? "btn-neutral" : "btn-ghost"}`} onClick={() => setFilter(k)}>
            {label}
          </button>
        ))}
      </div>
      <div className="space-y-3">
        {visible.map((g) => {
          const open = openGroup === g.id;
          const missing = g.presets.filter((p) => g.recommended.includes(p.id) && !existing.has(p.name.toLowerCase()));
          const allRecommended = g.recommended.length === g.presets.length;
          return (
            <div key={g.id} className={`rounded-tl-xl rounded-br-xl border-2 ${g.id === suggested ? "border-primary/50" : "border-base-300"}`}>
              <button type="button" className="flex w-full items-start gap-3 p-4 text-left" onClick={() => setOpenGroup(open ? null : g.id)} aria-expanded={open}>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-bold">
                    {g.label}
                    <Tag className={g.origin === "adapted" ? "border-secondary/40 text-secondary" : "border-base-content/25 text-base-content/60"}>
                      {g.origin === "adapted" ? "ADAPTADO" : "ORIGINAL"}
                    </Tag>
                    {g.id === suggested && <Tag className="border-primary/40 text-primary">SUGERIDO</Tag>}
                  </p>
                  <p className="mt-1 text-xs text-base-content/60">{g.description}</p>
                  <p className="mt-1 text-[11px] text-base-content/50">
                    {g.presets.length} rubrica(s){g.sessionMinutes ? ` · sessão sugerida de ${g.sessionMinutes} min` : ""}
                  </p>
                </div>
                <ChevronDown size={18} className={`mt-1 shrink-0 transition ${open ? "rotate-180" : ""}`} />
              </button>
              {open && (
                <div className="border-t border-base-300 p-4">
                  <ul className="space-y-2">
                    {g.presets.map((p) => {
                      const added = existing.has(p.name.toLowerCase());
                      const criteria = p.sections.reduce((a, s) => a + s.criteria.length, 0);
                      const showing = preview === p.id;
                      return (
                        <li key={p.id} className="rounded-tl-lg rounded-br-lg bg-base-200/50 p-3">
                          <div className="flex flex-wrap items-start gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-bold">{p.name}</p>
                              <p className="text-xs text-base-content/60">{p.description}</p>
                              <p className="mt-1 text-[11px] text-base-content/50">
                                {criteria} critérios · {p.levels.length} níveis
                                {p.weight !== 1 && ` · peso ${p.weight}${p.weight === 0 ? " (não conta no geral)" : ""}`}
                              </p>
                            </div>
                            <button type="button" className="btn btn-ghost btn-xs" aria-expanded={showing} aria-label={`${showing ? "Ocultar" : "Ver"} critérios de ${p.name}`} onClick={() => setPreview(showing ? null : p.id)}>
                              {showing ? "Ocultar" : "Ver critérios"}
                            </button>
                            {added ? (
                              <Tag className="border-success/40 text-success">NO EVENTO</Tag>
                            ) : (
                              <button type="button" className="btn btn-outline btn-xs" disabled={pending || full} aria-label={`Adicionar ${p.name}`} onClick={() => onAdd(g, [p.id])}>
                                <Plus size={12} /> Adicionar
                              </button>
                            )}
                          </div>
                          {showing && (
                            <div className="mt-3 space-y-2 border-t border-base-300 pt-3 text-xs">
                              <p className="text-base-content/60">Escala: {p.levels.join(" · ")}</p>
                              {p.sections.map((s) => (
                                <div key={s.title}>
                                  <p className="kicker">{s.title.toUpperCase()}</p>
                                  <ul className="ml-4 list-disc">
                                    {s.criteria.map((c) => (
                                      <li key={c}>{c}</li>
                                    ))}
                                  </ul>
                                </div>
                              ))}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  {missing.length > 1 && (
                    <button type="button" className={`btn btn-sm btn-primary mt-3 ${cornerBtn}`} disabled={pending || full} onClick={() => onAdd(g, missing.map((p) => p.id))}>
                      <Sparkles size={14} /> {allRecommended ? `Adicionar as ${missing.length} rubricas` : `Adicionar o conjunto recomendado (${missing.length})`}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
