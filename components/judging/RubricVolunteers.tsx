"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ChevronDown, Copy, ExternalLink, Link2, Link2Off, RotateCcw } from "lucide-react";
import { reopenEvaluation } from "@/app/actions/judging";
import { setRubricLink } from "@/app/actions/rubric-links";
import { useConfirm } from "@/components/ui/Confirm";
import { useToast } from "@/components/ui/Toast";
import type { TeamAnswer } from "@/lib/judging/sheets";
import { LocalTime } from "./shared";

export type RubricLink = { slug: string; shared: boolean } | null;

/** Só admins: link de voluntários de uma rubrica e a resposta de cada equipe. */
export function RubricVolunteers({ eventId, rubricId, rubricName, link, answers, site, finished }: { eventId: string; rubricId: string; rubricName: string; link: RubricLink; answers: TeamAnswer[]; site: string; finished: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const { addToast } = useToast();
  const confirm = useConfirm();
  const sent = answers.filter((a) => a.state === "submitted").length;
  const url = `${site || (typeof window === "undefined" ? "" : window.location.origin)}/rubrica/${link?.slug}`;

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, msg: string) =>
    start(async () => {
      try {
        const r = await fn();
        addToast(r.ok ? msg : (r.error ?? "Erro"), r.ok ? "success" : "error");
      } catch {
        addToast("Sem conexão com o servidor. Nada foi alterado.", "error");
      }
    });

  const reopen = async (a: TeamAnswer) => {
    const ok = await confirm({
      title: `Reabrir a ficha de ${a.teamName}?`,
      message: "Ela volta para rascunho com o que já foi preenchido e sai do resultado até ser enviada de novo.",
      confirmLabel: "Reabrir",
    });
    if (ok !== false) act(() => reopenEvaluation(eventId, a.evaluationId!), `Ficha de ${a.teamName} reaberta.`);
  };

  const disable = async () => {
    const ok = await confirm({ title: "Desativar o link?", message: "Quem está com ele aberto não consegue mais enviar. Ao ativar de novo, o endereço será outro.", confirmLabel: "Desativar", danger: true });
    if (ok !== false) act(() => setRubricLink(eventId, rubricId, false), "Link desativado.");
  };

  return (
    <div className="w-full border-t border-base-300 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        {link?.shared ? (
          <>
            <input readOnly aria-label={`Link para voluntários de ${rubricName}`} className="input input-bordered input-sm min-w-0 flex-1 basis-52" value={url} suppressHydrationWarning onFocus={(e) => e.target.select()} />
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() =>
                navigator.clipboard.writeText(url).then(
                  () => addToast("Link copiado.", "success", 2000),
                  () => addToast("Selecione o link e copie.", "warning"),
                )
              }
            >
              <Copy size={14} /> Copiar
            </button>
            <a href={url} target="_blank" rel="noreferrer" className="btn btn-sm btn-ghost btn-square" aria-label="Abrir o link" suppressHydrationWarning>
              <ExternalLink size={15} />
            </a>
            <button type="button" className="btn btn-sm btn-ghost btn-square" disabled={pending} onClick={disable} aria-label={`Desativar o link de ${rubricName}`}>
              <Link2Off size={15} />
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-sm btn-outline" disabled={pending || finished} onClick={() => act(() => setRubricLink(eventId, rubricId, true), "Link criado.")}>
            <Link2 size={15} /> Abrir para voluntários
          </button>
        )}
        <button type="button" className="btn btn-sm btn-ghost ml-auto" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          Respostas {sent}/{answers.length} <ChevronDown size={14} className={open ? "rotate-180" : ""} />
        </button>
      </div>
      {link?.shared && (
        <p className="mt-1.5 text-xs text-base-content/70">
          {finished ? "O evento foi encerrado: o link não abre mais." : "Quem tem o link preenche esta rubrica sem conta, uma vez por equipe. Depois do envio, só um admin reabre."}
        </p>
      )}
      {open &&
        (answers.length ? (
          <ul className="mt-3 max-h-96 divide-y divide-base-300 overflow-y-auto">
            {[...answers]
              .sort((a, b) => Number(b.state === "submitted") - Number(a.state === "submitted"))
              .map((a) => (
                <li key={a.teamId} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                  <span className="min-w-0 flex-1 basis-40">
                    <span className="block break-words font-medium">
                      {a.teamNumber && <span className="mr-1.5 font-mono text-xs text-base-content/60">#{a.teamNumber}</span>}
                      {a.teamName}
                    </span>
                    <span className="block text-xs text-base-content/70">
                      {a.state === "open" ? (
                        "Sem resposta"
                      ) : (
                        <>
                          {a.state === "submitted" ? "Enviada por" : "Rascunho de"} {a.by} · <LocalTime iso={a.at} withDay />
                        </>
                      )}
                    </span>
                  </span>
                  {a.sessionId && (
                    <Link href={`/hub/${eventId}/avaliacao/sessao/${a.sessionId}`} className="btn btn-sm btn-ghost" aria-label={`Ver ficha de ${a.teamName}`}>
                      Ver ficha
                    </Link>
                  )}
                  {a.state === "submitted" && (
                    <button type="button" className="btn btn-sm btn-outline" disabled={pending} onClick={() => reopen(a)} aria-label={`Reabrir ficha de ${a.teamName}`}>
                      <RotateCcw size={14} /> Reabrir
                    </button>
                  )}
                </li>
              ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-base-content/70">Cadastre as equipes do evento primeiro.</p>
        ))}
    </div>
  );
}
