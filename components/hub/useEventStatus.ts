"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { setEventStatus } from "@/app/actions/events";
import { useConfirm } from "@/components/ui/Confirm";
import { useToast } from "@/components/ui/Toast";

type Status = "draft" | "live" | "finished";

/** Toda troca de fase muda o que o público vê: diz o que vai acontecer antes de fazer. */
const ASK: Record<Status, { title: string; message: string; confirmLabel: string }> = {
  live: {
    title: "Colocar o evento ao vivo?",
    message:
      "Quem tiver o código do evento passa a ver a classificação no telão e no celular, e as mesas começam a enviar notas. Os códigos são novos a cada ativação.",
    confirmLabel: "Ir ao vivo",
  },
  finished: {
    title: "Encerrar o evento?",
    message:
      "As mesas param de enviar notas e os códigos deixam de valer, inclusive o do telão. A premiação só vai ao telão com o evento ao vivo: se falta apresentar, faça isso antes. Dá para reabrir depois, com códigos novos.",
    confirmLabel: "Encerrar",
  },
  draft: {
    title: "Voltar para preparação?",
    message: "O telão e as mesas saem do ar agora e os códigos atuais deixam de valer. As notas ficam guardadas.",
    confirmLabel: "Voltar para preparação",
  },
};

export function useEventStatus(eventId: string) {
  const [pending, start] = useTransition();
  const confirm = useConfirm();
  const router = useRouter();
  const { addToast } = useToast();

  const change = async (next: Status, from: Status) => {
    if (next === from) return;
    // De encerrado para preparação nada sai do ar: não há o que confirmar.
    if (!(next === "draft" && from === "finished") && (await confirm(ASK[next])) === false) return;
    start(async () => {
      const r = await setEventStatus(eventId, next);
      if (!r.ok) return addToast(r.error, "error");
      addToast({ live: "Evento ao vivo. Os códigos já estão valendo.", finished: "Evento encerrado.", draft: "Evento em preparação." }[next], "success");
      router.refresh();
    });
  };
  return { change, pending };
}
