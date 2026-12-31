"use client";

import { CloudUpload, Pencil, RefreshCw, Trash2, WifiOff } from "lucide-react";
import { useConfirm } from "@/components/ui/Confirm";
import type { OutboxItem } from "@/lib/offline/types";

const hour = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** Envios guardados no aparelho. Aparece só quando existe algum, ou sem conexão. */
export function OutboxPanel({
  items,
  offline,
  sending,
  blocked,
  onSync,
  onEdit,
  onRemove,
}: {
  items: OutboxItem[];
  offline: boolean;
  sending: boolean;
  blocked: string | null;
  onSync: () => void;
  onEdit?: (i: OutboxItem) => void;
  onRemove: (id: string) => void;
}) {
  const confirm = useConfirm();
  if (!items.length && !offline) return null;
  return (
    <section aria-label="Envios guardados" className="mb-4 rounded-tl-2xl rounded-br-2xl border-2 border-warning bg-warning/10 p-4">
      <div className="flex flex-wrap items-center gap-3">
        {offline ? <WifiOff size={20} aria-hidden className="shrink-0" /> : <CloudUpload size={20} aria-hidden className="shrink-0" />}
        <div className="min-w-0 flex-1 basis-52 text-sm" role="status">
          <p className="font-bold">{offline ? "Sem internet. Pode continuar avaliando." : sending ? "Enviando o que ficou guardado" : "Envios esperando"}</p>
          <p>
            {items.length
              ? `${items.length === 1 ? "1 envio está guardado" : `${items.length} envios estão guardados`} neste aparelho. Não limpe o navegador nem troque de aparelho.`
              : "Os próximos envios ficam neste aparelho e saem sozinhos quando a conexão voltar."}
          </p>
          {blocked && !offline && <p className="mt-1 font-semibold">{blocked}</p>}
        </div>
        {items.length > 0 && !offline && (
          <button type="button" className="btn btn-sm min-h-11" disabled={sending} onClick={onSync}>
            <RefreshCw size={15} aria-hidden /> Enviar agora
          </button>
        )}
      </div>
      {items.length > 0 && (
        <ul className="mt-3 divide-y divide-base-content/15 border-t border-base-content/15">
          {items.map((i) => (
            <li key={i.id} className="flex items-center gap-2 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="break-words font-semibold">
                  {i.title} <span className="font-mono">{i.value}</span>
                </p>
                <p className="text-xs">
                  Às {hour.format(i.madeAt)}
                  {i.waiting ? `. ${i.waiting}` : ""}
                </p>
              </div>
              {onEdit && (
                <button type="button" className="btn btn-sm btn-outline min-h-11" onClick={() => onEdit(i)} aria-label={`Corrigir ${i.title}`}>
                  <Pencil size={14} aria-hidden /> Corrigir
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-square min-h-11"
                aria-label={`Apagar ${i.title}`}
                onClick={async () => {
                  const ok = await confirm({
                    title: `Apagar ${i.title}?`,
                    message: "Este envio existe só neste aparelho. Apagado, não tem como recuperar.",
                    confirmLabel: "Apagar envio",
                    danger: true,
                  });
                  if (ok !== false) onRemove(i.id);
                }}
              >
                <Trash2 size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
