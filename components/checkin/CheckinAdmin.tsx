"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, ExternalLink, Link2, Link2Off, Plus, X } from "lucide-react";
import { saveCheckinSettings } from "@/app/actions/checkin";
import { IconButton, Panel, ToolButton, ToolInput } from "@/components/stage";
import { useToast } from "@/components/ui/Toast";
import { toolLinkClass } from "@/components/ui/tool";
import { MAX_STEPS, type CheckinStep } from "@/lib/checkin/checkin";

/** Só admins: o que conferir e o link para voluntários. */
export function CheckinAdmin({ eventId, steps, slug, shared, site }: { eventId: string; steps: CheckinStep[]; slug: string | null; shared: boolean; site: string }) {
  const [list, setList] = useState<{ id?: string; label: string }[]>(steps);
  const [pending, start] = useTransition();
  const { addToast } = useToast();
  const router = useRouter();
  const url = `${site || (typeof window === "undefined" ? "" : window.location.origin)}/credenciamento/${slug}`;
  const save = (patch: Parameters<typeof saveCheckinSettings>[1], msg: string) =>
    start(async () => {
      try {
        const r = await saveCheckinSettings(eventId, patch);
        if (!r.ok) return addToast(r.error, "error");
        addToast(msg, "success", 2500);
        router.refresh();
      } catch {
        addToast("Sem conexão com o servidor. Nada foi alterado.", "error");
      }
    });
  const changed = JSON.stringify(list) !== JSON.stringify(steps);
  return (
    <Panel title="Link e itens de conferência" collapsible defaultOpen={!shared}>
      <div className="grid gap-5 text-[13px] lg:grid-cols-2">
        <section className="space-y-2">
          <h3 className="font-semibold">Link para voluntários</h3>
          <p className="text-base-content/70">Quem tem o link marca chegadas pelo celular, sem conta. Funciona com o evento em preparação.</p>
          {shared && slug ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <ToolInput readOnly aria-label="Link do credenciamento" className="min-w-0 flex-1 basis-52" value={url} onFocus={(e) => e.target.select()} />
              <ToolButton icon={<Copy />} onClick={() => navigator.clipboard.writeText(url).then(() => addToast("Link copiado.", "success", 2000), () => addToast("Selecione o link e copie.", "warning"))}>
                Copiar
              </ToolButton>
              <a href={url} target="_blank" rel="noreferrer" className={toolLinkClass("outline")}>
                <ExternalLink size={14} /> Abrir
              </a>
              <IconButton variant="outline" label="Desativar o link" icon={<Link2Off />} disabled={pending} onClick={() => save({ shared: false }, "Link desativado.")} />
            </div>
          ) : (
            <ToolButton variant="primary" icon={<Link2 />} disabled={pending} onClick={() => save({ shared: true }, "Link criado.")}>
              Criar link
            </ToolButton>
          )}
        </section>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            save({ steps: list }, "Itens salvos.");
          }}
        >
          <h3 className="font-semibold">O que conferir na chegada</h3>
          {list.map((s, i) => (
            <div key={s.id ?? `n${i}`} className="flex gap-1">
              <ToolInput aria-label={`Item ${i + 1}`} maxLength={40} value={s.label} onChange={(e) => setList(list.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} />
              <IconButton label={`Remover ${s.label || `item ${i + 1}`}`} icon={<X />} onClick={() => setList(list.filter((_, k) => k !== i))} />
            </div>
          ))}
          <div className="flex gap-2">
            <ToolButton icon={<Plus />} disabled={list.length >= MAX_STEPS} onClick={() => setList([...list, { label: "" }])}>
              Item
            </ToolButton>
            {changed && (
              <ToolButton type="submit" variant="primary" disabled={pending}>
                Salvar itens
              </ToolButton>
            )}
          </div>
        </form>
      </div>
    </Panel>
  );
}
