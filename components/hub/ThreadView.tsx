"use client";

import { useId, useMemo } from "react";
import Link from "next/link";
import { ArrowRight, Check, ChevronRight, Circle, CircleDashed, CircleDot, TriangleAlert, WifiOff } from "lucide-react";
import { useLiveEvent } from "@/hooks/useLiveEvent";
import type { HubFacts } from "@/lib/hub/facts-types";
import { buildThread, type Step, type StepState } from "@/lib/hub/thread";
import type { LiveSnapshot } from "@/lib/live/live-types";
import { useEventStatus } from "./useEventStatus";

interface Props {
  snapshot: LiveSnapshot;
  facts: HubFacts;
  isAdmin: boolean;
  canEditScores: boolean;
  /** Sem rede: os números podem estar velhos. */
  offline?: boolean;
  /** No /hub, o nome do evento entra no topo e leva ao painel dele. */
  heading?: React.ReactNode;
}

const STATE: Record<StepState, { icon: typeof Check; text: string; cls: string }> = {
  feita: { icon: Check, text: "Feita", cls: "text-success" },
  vez: { icon: CircleDot, text: "Na vez", cls: "text-primary" },
  falta: { icon: Circle, text: "Depois", cls: "text-base-content/45" },
  livre: { icon: CircleDashed, text: "Opcional", cls: "text-base-content/45" },
};

/** O fio: a etapa da vez em destaque e todas as outras à vista, sempre na mesma ordem. */
export function ThreadView({ snapshot, facts, isAdmin, canEditScores, offline = false, heading }: Props) {
  const thread = useMemo(() => buildThread({ snapshot, facts, isAdmin, canEditScores }), [snapshot, facts, isAdmin, canEditScores]);
  const titleId = useId();
  const turn = thread.steps.find((s) => s.state === "vez");
  const { status } = snapshot.event;
  // Lista que termina: separa o que impede do que só melhora. Ciclo ao vivo: uma fila só.
  const optional = thread.progress ? thread.steps.filter((s) => s.optional) : [];
  const main = thread.steps.filter((s) => !optional.includes(s));

  return (
    <section
      id="agora"
      aria-labelledby={titleId}
      className="scroll-mt-28 overflow-hidden rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border border-base-300 bg-base-100"
    >
      {heading && <div className="border-b border-base-300 px-4 py-3 sm:px-5">{heading}</div>}
      <div
        className={`flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:gap-6 sm:px-6 sm:py-5 ${turn ? "stage-grid-on-color bg-primary text-primary-content" : "bg-neutral text-neutral-content"}`}
      >
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-sm font-semibold">
            {thread.title}
          </h2>
          <p className="mt-1 text-2xl font-black leading-tight tracking-tight sm:text-3xl">{turn ? turn.label : "Tudo pronto"}</p>
          <p className="mt-1 text-sm">{turn ? turn.detail : "Nada espera por você neste evento."}</p>
          {offline && (
            <p role="status" className="mt-2 flex items-center gap-2 text-xs">
              <WifiOff size={14} aria-hidden /> Sem conexão. Os números podem estar velhos.
            </p>
          )}
        </div>
        {turn && <TurnButton step={turn} eventId={snapshot.event.id} status={status} />}
      </div>
      {thread.progress && <GroupTitle title="Obrigatório" done={thread.progress.done} total={thread.progress.total} />}
      <Steps steps={main} />
      {optional.length > 0 && (
        <>
          <GroupTitle title="Se quiser" done={optional.filter((s) => s.state === "feita").length} total={optional.length} />
          <Steps steps={optional} quiet />
        </>
      )}
    </section>
  );
}

function GroupTitle({ title, done, total }: { title: string; done: number; total: number }) {
  return (
    <h3 className="flex items-center gap-3 border-b border-base-300 bg-base-200/50 px-4 py-2 text-xs font-semibold text-base-content/75 [ol+&]:border-t">
      {title}
      <span aria-hidden className="flex gap-1">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`h-1.5 w-4 rounded-full ${i < done ? "bg-success" : "bg-base-content/15"}`} />
        ))}
      </span>
      <span className="font-mono tabular-nums text-base-content/65">
        {done} de {total}
      </span>
    </h3>
  );
}

/** Colunas que fecham a conta: sem casa vazia no fim da grade. */
const COLS: Record<number, string> = {
  1: "",
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-3",
  5: "sm:grid-cols-2 lg:grid-cols-5 sm:max-lg:[&>li:last-child]:col-span-2",
  6: "sm:grid-cols-2 lg:grid-cols-3",
};
const cols = (n: number) => COLS[n] ?? (n % 4 === 0 ? "sm:grid-cols-2 xl:grid-cols-4" : "sm:grid-cols-2 sm:[&>li:last-child:nth-child(odd)]:col-span-2");

function Steps({ steps, quiet = false }: { steps: Step[]; /** O título do grupo já diz que é opcional. */ quiet?: boolean }) {
  return (
    <ol className={`grid gap-px bg-base-300 ${cols(steps.length)}`}>
      {steps.map((s) => (
        <StepRow key={s.id} step={s} quiet={quiet} />
      ))}
    </ol>
  );
}

const strong =
  "inline-flex min-h-11 items-center justify-center gap-2 self-start sm:self-center whitespace-nowrap rounded-tl-lg rounded-br-lg rounded-tr-sm rounded-bl-sm bg-base-100 px-5 py-2 text-sm font-bold text-base-content transition-colors hover:bg-base-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current disabled:opacity-60";

function TurnButton({ step, eventId, status }: { step: Step; eventId: string; status: "draft" | "live" | "finished" }) {
  const { change, pending } = useEventStatus(eventId);
  const a = step.action;
  if (!a) return null;
  if ("href" in a)
    return (
      <Link href={a.href} className={strong}>
        {a.label} <ArrowRight size={16} aria-hidden />
      </Link>
    );
  return (
    <button type="button" className={strong} disabled={pending} onClick={() => change(a.run === "live" ? "live" : "finished", status)}>
      {pending && <span className="loading loading-spinner loading-xs" />} {a.label}
    </button>
  );
}

function StepRow({ step, quiet }: { step: Step; quiet: boolean }) {
  const st = STATE[step.state];
  const Icon = step.warn ? TriangleAlert : st.icon;
  const href = step.action && "href" in step.action ? step.action.href : null;
  const body = (
    <>
      <Icon size={18} aria-hidden className={`mt-0.5 shrink-0 ${step.warn ? "text-warning" : st.cls}`} />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-bold">{step.label}</span>
          <span className={`text-xs ${quiet && step.state === "livre" && !step.warn ? "sr-only" : ""} ${step.state === "vez" ? "font-semibold text-primary" : "text-base-content/60"}`}>
            {step.warn ? "Atenção" : (step.tag ?? st.text)}
          </span>
        </span>
        <span className="mt-0.5 block text-[13px] text-base-content/65">{step.detail}</span>
      </span>
      {href && <ChevronRight size={16} aria-hidden className="mt-1 shrink-0 text-base-content/35 group-hover:text-base-content" />}
    </>
  );
  const cls = "flex h-full min-h-16 items-start gap-3 px-4 py-3 text-sm";
  return (
    <li
      aria-current={step.state === "vez" ? "step" : undefined}
      className={step.state === "vez" ? "bg-[color-mix(in_oklab,var(--color-primary)_6%,var(--color-base-100))]" : "bg-base-100"}
    >
      {href ? (
        <Link
          href={href}
          title={step.action?.label}
          className={`${cls} group transition-colors hover:bg-base-200/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary`}
        >
          {body}
        </Link>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}

/** Para fora do painel do evento (/hub): assina o tempo real por conta própria. */
export function LiveThreadView({ initial, ...rest }: Omit<Props, "snapshot" | "offline"> & { initial: LiveSnapshot }) {
  const { snapshot, status } = useLiveEvent(initial, "staff", { enabled: initial.event.status === "live" });
  return <ThreadView snapshot={initial.event.status === "live" ? snapshot : initial} offline={status === "offline"} {...rest} />;
}
