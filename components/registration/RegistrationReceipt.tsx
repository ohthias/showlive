"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, CircleX, Copy, Hourglass, ListOrdered } from "lucide-react";
import { withdrawByToken } from "@/app/actions/registration";
import { useConfirm } from "@/components/ui/Confirm";
import { useToast } from "@/components/ui/Toast";
import { REGISTRATION_STATUS, type RegistrationStatus } from "@/lib/registration/registration";

const TITLE: Record<RegistrationStatus, string> = {
  pending: "Inscrição enviada",
  approved: "Equipe confirmada",
  waitlist: "Na lista de espera",
  rejected: "Inscrição recusada",
  withdrawn: "Inscrição cancelada",
};
const ICON = { pending: Hourglass, approved: CircleCheck, waitlist: ListOrdered, rejected: CircleX, withdrawn: CircleX } as const;

export function RegistrationReceipt({
  slug,
  token,
  name,
  status,
  removed,
}: {
  slug: string;
  token: string;
  name: string;
  status: RegistrationStatus;
  removed: boolean;
}) {
  const [pending, start] = useTransition();
  const confirm = useConfirm();
  const { addToast } = useToast();
  const router = useRouter();
  const waiting = status === "pending" || status === "waitlist";
  const Icon = removed ? CircleX : ICON[status];

  // Quem deixa a página aberta vê a resposta sem recarregar.
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(() => document.visibilityState === "visible" && router.refresh(), 60_000);
    return () => clearInterval(id);
  }, [waiting, router]);

  return (
    <section className="mt-6 rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border border-base-300 bg-base-100 p-5 sm:p-6">
      <Icon size={30} aria-hidden className={status === "approved" && !removed ? "text-success" : waiting ? "text-primary" : "text-base-content/60"} />
      <p className="mt-3 break-words font-semibold text-base-content/75">{name}</p>
      <h2 className="text-2xl font-black tracking-tight">{removed ? "Fora do evento" : TITLE[status]}</h2>
      <p className="mt-1.5 max-w-prose">
        {removed ? "A organização tirou a equipe do evento depois de confirmar. Fale com ela para saber o motivo." : REGISTRATION_STATUS[status].team}
      </p>
      {waiting && (
        <>
          <p className="mt-4 max-w-prose rounded-md bg-base-200 px-3 py-2.5 text-sm">
            <b>Guarde o endereço desta página.</b> É aqui que a resposta aparece. O ShowLive não envia e-mail.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-outline min-h-11"
              onClick={() =>
                navigator.clipboard.writeText(window.location.href).then(
                  () => addToast("Endereço copiado.", "success"),
                  () => addToast("Copie o endereço na barra do navegador.", "warning"),
                )
              }
            >
              <Copy size={16} aria-hidden /> Copiar endereço
            </button>
            <button
              type="button"
              className="btn btn-ghost min-h-11"
              disabled={pending}
              onClick={async () => {
                const ok = await confirm({
                  title: "Cancelar a inscrição?",
                  message: "A equipe sai da fila. Para voltar, será preciso fazer outra inscrição.",
                  confirmLabel: "Cancelar inscrição",
                  danger: true,
                });
                if (ok === false) return;
                start(async () => {
                  const r = await withdrawByToken(slug, token);
                  if (!r.ok) return addToast(r.error, "error");
                  router.refresh();
                });
              }}
            >
              Desistir da vaga
            </button>
          </div>
        </>
      )}
    </section>
  );
}
