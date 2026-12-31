"use client";

import { useTransition } from "react";
import { LogOut } from "lucide-react";
import { leaveMesa } from "@/app/actions/access";
import { useConfirm } from "@/components/ui/Confirm";
import { useToast } from "@/components/ui/Toast";
import { forgetOffline } from "@/hooks/useOfflinePage";

/** Sair da mesa. Com envio guardado, sair agora prenderia a nota no aparelho. */
export function LeaveMesa({ eventId, queued }: { eventId: string; queued: number }) {
  const confirm = useConfirm();
  const { addToast } = useToast();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm btn-square"
      aria-label="Sair da mesa"
      disabled={pending}
      onClick={async () => {
        if (!navigator.onLine) return addToast("Sem internet agora. Saia da mesa quando a conexão voltar.", "warning", 6000);
        if (queued) {
          const ok = await confirm({ title: "Há envios guardados neste aparelho", message: "Eles só saem com você dentro da mesa. Espere enviar, ou saia e entre de novo depois com o mesmo código.", confirmLabel: "Sair mesmo assim", danger: true });
          if (ok === false) return;
        }
        start(async () => {
          await forgetOffline(eventId);
          await leaveMesa();
        });
      }}
    >
      <LogOut size={18} />
    </button>
  );
}
