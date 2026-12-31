"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CopyPlus } from "lucide-react";
import { duplicateEventAction } from "@/app/actions/duplicate";
import { ToolButton, ToolDialog, ToolInput, ToolSwitch } from "@/components/stage";
import { useToast } from "@/components/ui/Toast";

/** Novo evento a partir de um existente: mesma configuração, sem resultados. */
export function DuplicateEventButton({ eventId, name, className }: { eventId: string; name: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: `${name.slice(0, 72)} (cópia)`, teams: false, judging: true, members: false });
  const [pending, start] = useTransition();
  const { addToast } = useToast();
  const router = useRouter();
  const submit = () =>
    start(async () => {
      try {
        const r = await duplicateEventAction(eventId, form);
        if (!r.ok) return addToast(r.error, "error", 6000);
        addToast("Evento criado em preparação.", "success");
        setOpen(false);
        router.push(`/hub/${r.data.id}`);
      } catch {
        addToast("Sem conexão com o servidor. Nada foi criado.", "error");
      }
    });
  return (
    <span className={className}>
      <ToolButton size="xs" icon={<CopyPlus />} onClick={() => setOpen(true)} aria-label={`Duplicar ${name}`}>
        Duplicar
      </ToolButton>
      <ToolDialog
        open={open}
        onClose={() => setOpen(false)}
        size="md"
        title={`Duplicar “${name}”`}
        description="O evento novo começa em preparação e não altera o original."
        footer={
          <>
            <ToolButton variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </ToolButton>
            <ToolButton variant="primary" disabled={pending || form.name.trim().length < 3} onClick={submit}>
              {pending ? "Criando…" : "Criar evento"}
            </ToolButton>
          </>
        }
      >
        <form
          className="space-y-3 pb-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-base-content/70">Nome do novo evento</span>
            <ToolInput data-autofocus value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <div className="divide-y divide-base-300">
            <ToolSwitch label="Copiar as equipes" checked={form.teams} onChange={(teams) => setForm({ ...form, teams })} />
            <ToolSwitch label="Copiar rubricas e salas de avaliação" checked={form.judging} onChange={(judging) => setForm({ ...form, judging })} />
            <ToolSwitch label="Copiar o acesso de admins e apuradores" checked={form.members} onChange={(members) => setForm({ ...form, members })} />
          </div>
          <p className="text-xs text-base-content/65">Sempre vão: local, formato, desafio ou arenas, rodadas, mesas, visual do telão, formulário de inscrição, conduta, página (fora do ar) e configurações. Nunca vão: data, pedidos de inscrição, ocorrências, notas, partidas, horários de avaliação e códigos de acesso.</p>
        </form>
      </ToolDialog>
    </span>
  );
}
