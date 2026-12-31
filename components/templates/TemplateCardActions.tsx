"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowRight, BookmarkPlus, Copy, Pencil, Trash2 } from "lucide-react";
import { deleteEventTemplate, deleteRubricTemplate, duplicateEventTemplate, duplicateRubricTemplate, renameEventTemplate } from "@/app/actions/templates";
import { Field, FormDialog } from "@/components/stage/core/FormDialog";
import { useConfirm } from "@/components/ui/Confirm";
import { useToast } from "@/components/ui/Toast";

const ACTIONS = {
  event: { duplicate: duplicateEventTemplate, remove: deleteEventTemplate, message: "Os eventos já criados com ele não mudam." },
  rubric: { duplicate: duplicateRubricTemplate, remove: deleteRubricTemplate, message: "As rubricas que já estão em eventos não mudam." },
};

/** Rodapé do cartão de um template de evento ou de rubrica. */
export function TemplateCardActions({ kind, id, name, description }: { kind: keyof typeof ACTIONS; id: string; name: string; description: string | null }) {
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const confirm = useConfirm();
  const { addToast } = useToast();
  const { duplicate, remove, message } = ACTIONS[kind];
  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, done: string) =>
    start(async () => {
      try {
        const r = await fn();
        addToast(r.ok ? done : r.error, r.ok ? "success" : "error");
      } catch {
        addToast("Sem conexão com o servidor. Nada mudou.", "error");
      }
    });
  const btn = "btn btn-ghost btn-xs max-sm:min-h-9";

  return (
    <div className="mt-auto pt-4">
      <div className="flex flex-wrap items-center gap-1 border-t border-base-300 pt-3">
        {kind === "event" ? (
          <>
            <Link href={`/hub?novo=${id}`} className="btn btn-primary btn-xs gap-1 rounded-md max-sm:min-h-9" aria-label={`Usar ${name}`}>
              Usar <ArrowRight size={12} />
            </Link>
            <button type="button" className={btn} disabled={pending} onClick={() => setEditing(true)} aria-label={`Renomear ${name}`}>
              <Pencil size={12} /> Renomear
            </button>
          </>
        ) : (
          <Link href={`/hub/templates/rubricas/${id}`} className={btn} aria-label={`Editar ${name}`}>
            <Pencil size={12} /> Editar
          </Link>
        )}
        <button type="button" className={btn} disabled={pending} onClick={() => run(() => duplicate(id), "Cópia criada.")} aria-label={`Duplicar ${name}`}>
          <Copy size={12} /> Duplicar
        </button>
        <button
          type="button"
          className={`${btn} ml-auto text-error`}
          disabled={pending}
          aria-label={`Apagar ${name}`}
          onClick={async () => {
            if ((await confirm({ title: `Apagar “${name}”?`, message, confirmLabel: "Apagar", danger: true })) === false) return;
            run(() => remove(id), "Template apagado.");
          }}
        >
          <Trash2 size={12} /> Apagar
        </button>
      </div>
      {editing && <Rename id={id} name={name} description={description} onClose={() => setEditing(false)} />}
    </div>
  );
}

/** Rodapé de um pré-pronto: usar já, ou guardar uma cópia para mudar. */
export function ReadyTemplateActions({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  const { addToast } = useToast();
  return (
    <div className="mt-auto pt-4">
      <div className="flex flex-wrap items-center gap-1 border-t border-base-300 pt-3">
        <Link href={`/hub?novo=${id}`} className="btn btn-primary btn-xs gap-1 rounded-md max-sm:min-h-9" aria-label={`Usar ${name}`}>
          Usar <ArrowRight size={12} />
        </Link>
        <button
          type="button"
          className="btn btn-ghost btn-xs max-sm:min-h-9"
          disabled={pending}
          aria-label={`Guardar ${name} nos meus templates`}
          onClick={() =>
            start(async () => {
              try {
                const r = await duplicateEventTemplate(id);
                addToast(r.ok ? "Guardado nos seus templates." : r.error, r.ok ? "success" : "error");
              } catch {
                addToast("Sem conexão com o servidor. Nada foi salvo.", "error");
              }
            })
          }
        >
          <BookmarkPlus size={12} /> Guardar nos meus
        </button>
      </div>
    </div>
  );
}

function Rename({ id, name, description, onClose }: { id: string; name: string; description: string | null; onClose: () => void }) {
  const [form, setForm] = useState({ name, description: description ?? "" });
  const [pending, start] = useTransition();
  const { addToast } = useToast();
  return (
    <FormDialog
      open
      onClose={onClose}
      eyebrow="Templates"
      title="Renomear template"
      busy={pending}
      onSubmit={() =>
        start(async () => {
          const r = await renameEventTemplate(id, form);
          if (!r.ok) return addToast(r.error, "error");
          onClose();
        })
      }
      footer={
        <div className="ml-auto flex gap-2">
          <button type="button" className="btn btn-ghost rounded-lg" onClick={onClose} disabled={pending}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary rounded-lg" disabled={pending || form.name.trim().length < 3}>
            Salvar
          </button>
        </div>
      }
    >
      <Field label="Nome do template">
        <input data-autofocus value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input input-bordered w-full" />
      </Field>
      <Field label="Descrição" optional>
        <input value={form.description} maxLength={240} onChange={(e) => setForm({ ...form, description: e.target.value })} className="input input-bordered w-full" />
      </Field>
    </FormDialog>
  );
}
