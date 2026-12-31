"use client";

import { useState, useTransition } from "react";
import { BookmarkPlus } from "lucide-react";
import { saveEventAsTemplate } from "@/app/actions/templates";
import { Field, FormDialog } from "@/components/stage/core/FormDialog";
import { ToolButton } from "@/components/stage";
import { useToast } from "@/components/ui/Toast";

/** Guarda a configuração do evento nos templates da conta: um novo, ou por cima de um que já existe. */
export function SaveEventTemplateButton({ eventId, name, templates, size = "xs" }: { eventId: string; name: string; templates: { id: string; name: string }[]; size?: "xs" | "sm" }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name, description: "", replaceId: "" });
  const [pending, start] = useTransition();
  const { addToast } = useToast();

  const submit = () =>
    start(async () => {
      try {
        const r = await saveEventAsTemplate(eventId, form);
        if (!r.ok) return addToast(r.error, "error", 6000);
        addToast(form.replaceId ? "Template atualizado." : "Template salvo. Ele já aparece em Novo evento.", "success");
        setOpen(false);
      } catch {
        addToast("Sem conexão com o servidor. Nada foi salvo.", "error");
      }
    });

  return (
    <>
      <ToolButton size={size} icon={<BookmarkPlus />} onClick={() => setOpen(true)} aria-label={`Salvar ${name} como template`}>
        {size === "xs" ? "Template" : "Salvar como template"}
      </ToolButton>
      <FormDialog
        open={open}
        onClose={() => setOpen(false)}
        eyebrow="Templates"
        title="Salvar como template"
        description={`A configuração de “${name}”, para começar outros eventos.`}
        busy={pending}
        onSubmit={submit}
        footer={
          <div className="ml-auto flex gap-2">
            <button type="button" className="btn btn-ghost rounded-lg" onClick={() => setOpen(false)} disabled={pending}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary gap-2 rounded-lg" disabled={pending || (!form.replaceId && form.name.trim().length < 3)}>
              {pending && <span className="loading loading-spinner loading-sm" />}
              {form.replaceId ? "Atualizar template" : "Salvar template"}
            </button>
          </div>
        }
      >
        {templates.length > 0 && (
          <Field label="Onde salvar" hint={form.replaceId ? "O nome e a descrição dele continuam. Eventos já criados não mudam." : undefined}>
            <select value={form.replaceId} onChange={(e) => setForm({ ...form, replaceId: e.target.value })} className="select select-bordered w-full">
              <option value="">Template novo</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  Por cima de “{t.name}”
                </option>
              ))}
            </select>
          </Field>
        )}
        {!form.replaceId && (
          <>
            <Field label="Nome do template">
              <input data-autofocus value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input input-bordered w-full" />
            </Field>
            <Field label="Descrição" optional>
              <input value={form.description} maxLength={240} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Ex.: 3 mesas, 2 salas, com semifinal" className="input input-bordered w-full" />
            </Field>
          </>
        )}
        <p className="text-xs text-base-content/65">
          Vão: formato, desafio ou arenas, rodadas, mesas, rubricas, salas, regras, visual do telão, local, formulário de inscrição, conduta, página, planta e prêmios. Não vão: equipes, pessoas,
          data, notas, partidas, inscrições recebidas e códigos.
        </p>
      </FormDialog>
    </>
  );
}
