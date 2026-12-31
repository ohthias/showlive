"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CircleCheck, Copy, Download, EyeOff } from "lucide-react";
import { previewOp } from "@/app/actions/ops";
import { editSchedule } from "@/app/actions/schedule";
import { cornerBtn, Panel } from "@/components/ui/brand";
import { useToast } from "@/components/ui/Toast";
import { useOps } from "@/hooks/useOps";
import { insights, report, type Insight, type Option } from "@/lib/ops/insights";
import { buildQueue } from "@/lib/ops/queue";
import type { OpsData } from "@/lib/ops/types";
import { StaleNotice } from "./parts";

type Preview = { changes: { title: string; from: string; to: string }[]; conflicts: string[] };
const LEVEL: Record<Insight["level"], string> = { now: "Agora", soon: "Em breve", note: "Para saber" };

export function Assistant({ initial, isAdmin }: { initial: OpsData; isAdmin: boolean }) {
  const { data, offline, reload, nowMs } = useOps(initial);
  const d = { ...data, now: nowMs() };
  const queue = buildQueue(d);
  const all = insights(d, queue);
  const [hidden, setHidden] = useState<string[]>([]);
  const key = `showlive:assistente:${d.event.id}`;
  useEffect(() => {
    try {
      setHidden(JSON.parse(sessionStorage.getItem(key) ?? "[]"));
    } catch {}
  }, [key]);
  const hide = (ids: string[]) => {
    setHidden(ids);
    try {
      sessionStorage.setItem(key, JSON.stringify(ids));
    } catch {}
  };
  const list = all.filter((i) => !hidden.includes(i.id));
  const [open, setOpen] = useState<{ insight: string; option: Option; preview: Preview } | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const { addToast } = useToast();
  const text = report(d, queue, all);

  const look = async (insight: string, option: Option) => {
    setBusy(true);
    try {
      const r = await previewOp(d.event.id, option.op!);
      if (!r.ok) return addToast(r.error, "error", 6000);
      setReason("");
      setOpen({ insight, option, preview: r.data });
    } catch {
      addToast("Sem conexão com o servidor.", "error");
    } finally {
      setBusy(false);
    }
  };
  const apply = async () => {
    if (!open) return;
    setBusy(true);
    try {
      const r = await editSchedule(d.event.id, open.option.op!, open.preview.conflicts.length ? reason : null);
      if (!r.ok) return addToast(r.error, "error", 6000);
      if (r.data.status === "conflict") {
        // O cronograma mudou entre a prévia e agora: mostra o que apareceu em vez de gravar.
        const conflicts = r.data.issues.map((i) => i.message);
        setOpen((o) => o && { ...o, preview: { ...o.preview, conflicts } });
        return addToast("Apareceram conflitos novos. Confira antes de aplicar.", "warning", 6000);
      }
      setOpen(null);
      addToast("Cronograma atualizado.", "success");
      await reload();
    } catch {
      addToast("Sem conexão. Confira o cronograma antes de tentar de novo.", "error", 7000);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <StaleNotice show={offline} />
      <Panel title="Sugestões">
        {!d.hasSchedule && (
          <p className="mb-4 text-sm">
            Sem cronograma montado, o assistente só vê partidas, sessões e chamados.{" "}
            {isAdmin && (
              <Link className="link font-semibold" href={`/hub/${d.event.id}/cronograma`}>
                Montar cronograma
              </Link>
            )}
          </p>
        )}
        {list.length ? (
          <ul className="-my-4 divide-y divide-base-300">
            {list.map((i) => (
              <li key={i.id} className="py-4">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm font-semibold ${i.level === "now" ? "text-error" : "text-base-content/70"}`}>{LEVEL[i.level]}</p>
                    <h3 className="break-words text-lg font-bold leading-snug">{i.title}</h3>
                    <p className="mt-0.5 max-w-prose break-words text-[15px]">{i.why}</p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-square"
                    aria-label={`Ocultar: ${i.title}`}
                    title="Ocultar neste aparelho"
                    onClick={() => hide([...hidden, i.id])}
                  >
                    <EyeOff size={17} />
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {i.options.map((o) =>
                    o.href ? (
                      <Link key={o.id} href={o.href} className="btn btn-outline btn-sm min-h-11">
                        {o.label}
                      </Link>
                    ) : isAdmin ? (
                      <button
                        key={o.id}
                        type="button"
                        aria-expanded={open?.insight === i.id && open.option.id === o.id}
                        disabled={busy}
                        className="btn btn-outline btn-sm h-auto min-h-11 py-2"
                        onClick={() => look(i.id, o)}
                      >
                        {o.label}
                      </button>
                    ) : (
                      <p key={o.id} className="text-sm">
                        A organização pode: {o.label.toLowerCase()}.
                      </p>
                    ),
                  )}
                </div>
                {open?.insight === i.id && (
                  <div className="mt-4 rounded-tl-2xl rounded-br-2xl bg-base-200/60 p-4">
                    <p className="font-bold">{open.option.label}</p>
                    {open.option.detail && <p className="text-sm text-base-content/70">{open.option.detail}</p>}
                    {open.preview.changes.length ? (
                      <ul className="mt-3 max-h-72 divide-y divide-base-content/10 overflow-auto text-sm">
                        {open.preview.changes.map((c, n) => (
                          <li key={n} className="flex flex-wrap items-baseline gap-x-3 py-1.5">
                            <span className="min-w-0 flex-1 basis-40 break-words font-semibold">{c.title}</span>
                            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                              {c.from} <ArrowRight size={13} aria-label="para" /> <b>{c.to}</b>
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-sm">Esta mudança não altera nenhum horário agora.</p>
                    )}
                    {open.preview.conflicts.length > 0 && (
                      <div className="mt-3 border-t border-base-content/15 pt-3 text-sm">
                        <p className="font-bold">
                          {open.preview.conflicts.length === 1 ? "Cria 1 conflito" : `Cria ${open.preview.conflicts.length} conflitos`}
                        </p>
                        <ul className="mt-1 list-disc space-y-1 pl-5">
                          {open.preview.conflicts.slice(0, 6).map((c) => (
                            <li key={c}>{c}</li>
                          ))}
                        </ul>
                        <label className="mt-3 block">
                          <span className="font-medium">Por que aplicar mesmo assim</span>
                          <input className="input input-bordered mt-1 w-full" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
                        </label>
                      </div>
                    )}
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={`btn btn-primary min-h-11 ${cornerBtn}`}
                        disabled={busy || !open.preview.changes.length || (open.preview.conflicts.length > 0 && !reason.trim())}
                        onClick={apply}
                      >
                        Aplicar no cronograma
                      </button>
                      <button type="button" className="btn btn-ghost min-h-11" onClick={() => setOpen(null)}>
                        Deixar como está
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="flex items-center gap-2">
            <CircleCheck size={19} aria-hidden className="shrink-0 text-success" /> Nenhum atraso ou conflito para resolver agora.
          </p>
        )}
        {hidden.some((id) => all.some((i) => i.id === id)) && (
          <button type="button" className="btn btn-ghost btn-sm mt-6 min-h-11" onClick={() => hide([])}>
            Mostrar as ocultas
          </button>
        )}
      </Panel>

      <Panel
        title="Relatório do momento"
        action={
          <>
            <button
              type="button"
              className="btn btn-outline btn-sm min-h-11"
              onClick={() =>
                navigator.clipboard.writeText(text).then(
                  () => addToast("Relatório copiado.", "success"),
                  () => addToast("Não deu para copiar neste aparelho.", "warning"),
                )
              }
            >
              <Copy size={15} aria-hidden /> Copiar
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm min-h-11"
              onClick={() => {
                const a = document.createElement("a");
                a.href = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
                a.download = "relatorio-operacional.md";
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 1000);
              }}
            >
              <Download size={15} aria-hidden /> Baixar
            </button>
          </>
        }
      >
        <Report text={text} />
        <p className="mt-4 text-sm text-base-content/70">
          O balanço completo, depois do evento, fica em{" "}
          {isAdmin ? (
            <Link className="link font-semibold" href={`/hub/${d.event.id}/resumo`}>
              Resumo
            </Link>
          ) : (
            "Resumo"
          )}
          .
        </p>
      </Panel>
      <p className="max-w-prose text-sm text-base-content/70">
        As sugestões vêm de regras sobre os horários, as chamadas e os registros deste evento. Nada muda sem alguém da organização aplicar.
      </p>
    </div>
  );
}

/** O mesmo texto que é copiado, com os títulos em destaque. */
function Report({ text }: { text: string }) {
  const [, when, ...rest] = text.split("\n");
  const blocks = rest.join("\n").split("## ").slice(1);
  return (
    <div>
      <p className="text-sm text-base-content/70">{when}</p>
      <div className="mt-3 grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {blocks.map((b) => {
          const [title, ...lines] = b.trim().split("\n");
          return (
            <section key={title}>
              <h3 className="font-bold">{title}</h3>
              <ul className="mt-1 space-y-1 text-[15px]">
                {lines.map((l, i) => (
                  <li key={i} className="break-words">
                    {l.replace(/^- /, "")}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
