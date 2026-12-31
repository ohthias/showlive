"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Eye, Pencil, Plus, Trash2 } from "lucide-react";
import { saveRegistrationForm } from "@/app/actions/registration";
import { ToolDialog } from "@/components/stage";
import { cornerBtn, Panel } from "@/components/ui/brand";
import { useToast } from "@/components/ui/Toast";
import type { PublicConduct } from "@/lib/conduct/store";
import {
  CORE_FIELDS,
  FIELD_PRESETS,
  FIELD_TYPES,
  FORM_LIMITS,
  hasOptions,
  newField,
  sanitizeForm,
  type CoreField,
  type CoreMode,
  type FieldType,
  type FormConfig,
  type FormField,
} from "@/lib/registration/form";
import { RegistrationForm } from "./RegistrationForm";

/** Monta o formulário: o que é pedido, em que ordem e o que é obrigatório. */
export function FormBuilder({ eventId, eventName, saved, conduct }: { eventId: string; eventName: string; saved: FormConfig; conduct: PublicConduct | null }) {
  const [form, setForm] = useState(saved);
  const [open, setOpen] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [pending, start] = useTransition();
  const { addToast } = useToast();
  const router = useRouter();
  const changed = JSON.stringify(form) !== JSON.stringify(saved);
  const full = form.custom.length >= FORM_LIMITS.fields;

  const setCustom = (custom: FormField[]) => setForm({ ...form, custom });
  const patch = (id: string, p: Partial<FormField>) => setCustom(form.custom.map((f) => (f.id === id ? { ...f, ...p } : f)));
  const move = (i: number, d: -1 | 1) => {
    const next = [...form.custom];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setCustom(next);
  };
  const add = (f: Parameters<typeof newField>[0], edit: boolean) => {
    const field = newField(f);
    setCustom([...form.custom, field]);
    setOpen(edit ? field.id : null);
  };
  const check = () => {
    try {
      return sanitizeForm(form);
    } catch (err) {
      addToast((err as Error).message, "error", 5000);
      return null;
    }
  };
  const save = () => {
    const ok = check();
    if (!ok) return;
    start(async () => {
      try {
        const r = await saveRegistrationForm(eventId, ok);
        if (!r.ok) return addToast(r.error, "error", 6000);
        setForm(ok);
        setOpen(null);
        addToast("Formulário salvo.", "success");
        router.refresh();
      } catch {
        addToast("Sem conexão com o servidor. Nada foi alterado.", "error");
      }
    });
  };

  return (
    <Panel
      title="Formulário"
      action={
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => check() && setPreview(true)}>
            <Eye size={15} aria-hidden /> Prévia
          </button>
          <button type="button" className={`btn btn-sm ${changed ? `btn-primary ${cornerBtn}` : "btn-outline"}`} disabled={pending || !changed} onClick={save}>
            {changed ? "Salvar formulário" : "Salvo"}
          </button>
        </>
      }
    >
      <p className="max-w-prose text-sm text-base-content/70">
        Sempre pedimos o nome da equipe e o nome e e-mail do responsável. O resto é você quem decide. Peça só o que vai usar.
      </p>

      <ul className="mt-4 divide-y divide-base-300 border-y border-base-300">
        {(Object.keys(CORE_FIELDS) as CoreField[]).map((k) => (
          <li key={k} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm">
            <span className="font-medium">{CORE_FIELDS[k]}</span>
            <select
              aria-label={`${CORE_FIELDS[k]}: pedir?`}
              className="select select-bordered w-40"
              value={form.core[k]}
              onChange={(e) => setForm({ ...form, core: { ...form.core, [k]: e.target.value as CoreMode } })}
            >
              <option value="off">Não pedir</option>
              <option value="optional">Opcional</option>
              <option value="required">Obrigatório</option>
            </select>
          </li>
        ))}
      </ul>

      <h3 className="mt-6 font-bold">Suas perguntas</h3>
      {!form.custom.length && <p className="mt-1 text-sm text-base-content/70">Nenhuma ainda. Comece por uma pronta ou crie a sua.</p>}
      <ol className="mt-2 space-y-2">
        {form.custom.map((f, i) => (
          <li key={f.id} className="rounded-md border border-base-300">
            <div className="flex flex-wrap items-center gap-2 p-2 pl-3">
              <div className="min-w-0 flex-1 basis-48 text-sm">
                <p className="break-words font-medium">{f.label || "Pergunta sem texto"}</p>
                <p className="text-xs text-base-content/65">
                  {FIELD_TYPES[f.type].label}, {f.required || f.type === "consent" ? "obrigatória" : "opcional"}
                </p>
              </div>
              <div className="flex">
                <button
                  type="button"
                  className="btn btn-ghost btn-square btn-sm min-h-10 min-w-10"
                  aria-label={`Subir “${f.label}”`}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp size={15} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-square btn-sm min-h-10 min-w-10"
                  aria-label={`Descer “${f.label}”`}
                  disabled={i === form.custom.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown size={15} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-square btn-sm min-h-10 min-w-10"
                  aria-label={`Editar “${f.label}”`}
                  aria-expanded={open === f.id}
                  onClick={() => setOpen(open === f.id ? null : f.id)}
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-square btn-sm min-h-10 min-w-10 text-error"
                  aria-label={`Tirar “${f.label}”`}
                  onClick={() => setCustom(form.custom.filter((x) => x.id !== f.id))}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
            {open === f.id && <FieldEditor field={f} onChange={(p) => patch(f.id, p)} />}
          </li>
        ))}
      </ol>

      {full ? (
        <p className="mt-3 text-sm text-base-content/70">O formulário chegou a {FORM_LIMITS.fields} perguntas, o máximo.</p>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-full text-sm text-base-content/70 sm:w-auto">Prontas:</span>
            {FIELD_PRESETS.filter((p) => !form.custom.some((f) => f.label === p.field.label)).map((p) => (
              <button key={p.name} type="button" className="btn btn-outline btn-sm" onClick={() => add(p.field, false)}>
                <Plus size={14} aria-hidden /> {p.name}
              </button>
            ))}
          </div>
          <label className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-base-content/70">Criar outra:</span>
            <select
              className="select select-bordered w-56"
              value=""
              onChange={(e) => e.target.value && add({ type: e.target.value as FieldType, label: "" }, true)}
            >
              <option value="">Tipo de resposta</option>
              {(Object.keys(FIELD_TYPES) as FieldType[]).map((t) => (
                <option key={t} value={t}>
                  {FIELD_TYPES[t].label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <ToolDialog
        open={preview}
        onClose={() => setPreview(false)}
        size="lg"
        title="Prévia do formulário"
        description="É assim que a equipe vê. Dá para preencher: nada é enviado."
      >
        <RegistrationForm slug="" eventName={eventName} vacancies={null} closesAt={null} config={form} conduct={conduct} preview />
      </ToolDialog>
    </Panel>
  );
}

function FieldEditor({ field: f, onChange }: { field: FormField; onChange: (p: Partial<FormField>) => void }) {
  return (
    <div className="space-y-4 border-t border-base-300 bg-base-200/40 p-3 text-sm">
      <label className="block">
        <span className="font-medium">{f.type === "consent" ? "Declaração" : "Pergunta"}</span>
        <input autoFocus className="input input-bordered mt-1 w-full" maxLength={160} value={f.label} onChange={(e) => onChange({ label: e.target.value })} />
      </label>
      <label className="block">
        <span className="font-medium">Explicação (opcional)</span>
        <input className="input input-bordered mt-1 w-full" maxLength={200} value={f.hint} onChange={(e) => onChange({ hint: e.target.value })} />
      </label>
      {hasOptions(f.type) && (
        <label className="block">
          <span className="font-medium">{f.type === "members" ? "Funções, uma por linha" : "Opções, uma por linha"}</span>
          <textarea
            className="textarea textarea-bordered mt-1 w-full"
            rows={4}
            value={f.options.join("\n")}
            onChange={(e) => onChange({ options: e.target.value.split("\n").slice(0, FORM_LIMITS.options) })}
          />
        </label>
      )}
      {f.type === "members" && (
        <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
          <label className="block">
            <span className="font-medium">Pedir mais uma informação de cada pessoa (opcional)</span>
            <input
              className="input input-bordered mt-1 w-full"
              maxLength={40}
              placeholder="Ex.: Tamanho da camiseta"
              value={f.extra}
              onChange={(e) => onChange({ extra: e.target.value })}
            />
          </label>
          <label className="block">
            <span className="font-medium">Máximo de pessoas</span>
            <input
              type="number"
              min={1}
              max={FORM_LIMITS.members}
              className="input input-bordered mt-1 w-full"
              value={f.max || ""}
              onChange={(e) => onChange({ max: Number(e.target.value) })}
            />
          </label>
        </div>
      )}
      {f.type === "members" && (
        <p className="text-xs text-base-content/70">
          O formulário também pede que o responsável confirme ter autorização dos participantes e das famílias. Evite pedir documento ou data de nascimento se
          não for usar.
        </p>
      )}
      {f.type !== "consent" && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input type="checkbox" className="toggle toggle-primary" checked={f.required} onChange={(e) => onChange({ required: e.target.checked })} />
          <span className="font-medium">Resposta obrigatória</span>
        </label>
      )}
    </div>
  );
}
