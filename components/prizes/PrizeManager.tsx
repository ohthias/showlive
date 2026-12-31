"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, CircleCheck, Pencil, Plus, Trophy } from "lucide-react";
import { createPrizes, sendToCeremony, sortPrizes } from "@/app/actions/prizes";
import { cornerBtn, EmptyState, Panel } from "@/components/ui/brand";
import { useConfirm } from "@/components/ui/Confirm";
import { useToast } from "@/components/ui/Toast";
import { newPrize, NO_RULES, PRIZE_LIMIT, type Prize } from "@/lib/prizes/prizes";
import type { PrizeRoom } from "@/lib/prizes/data";
import { PrizeDecision } from "./PrizeDecision";
import { PrizeForm } from "./PrizeForm";

export type Act = <T>(fn: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>, done: (d: T) => void) => void;

export function PrizeManager({ eventId, room }: { eventId: string; room: PrizeRoom }) {
  const { list, facts, sources } = room;
  const [open, setOpen] = useState<{ id: string; mode: "edit" | "decide" } | null>(null);
  const [pending, start] = useTransition();
  const { addToast } = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const act: Act = (fn, done) =>
    start(async () => {
      try {
        const r = await fn();
        if (!r.ok) {
          addToast(r.error, "error", 8000);
          router.refresh();
          return;
        }
        done(r.data);
        router.refresh();
      } catch {
        addToast("Sem conexão com o servidor. Nada foi alterado.", "error");
      }
    });
  const names = new Map(facts.teams.map((t) => [t.id, t.name]));
  const decided = list.filter((p) => p.decided).length;

  const add = () =>
    act(
      () => createPrizes(eventId, [newPrize({ title: `Prêmio ${list.length + 1}` })]),
      (ids) => setOpen({ id: ids[0], mode: "edit" }),
    );
  // Do resultado que o evento já calcula; a organização ajusta depois.
  const fromEvent = () =>
    act(
      () =>
        createPrizes(
          eventId,
          sources.map((s) =>
            newPrize({
              title: s.title,
              source: s.key,
              places: s.key === "robot" || s.key === "overall" ? 3 : 1,
              rules: { ...NO_RULES, exclusive: s.key.startsWith("rubric:") },
            }),
          ),
        ),
      () => addToast("Prêmios criados. Confira o critério de cada um.", "success"),
    );
  const move = (i: number, dir: -1 | 1) => {
    const ids = list.map((p) => p.id);
    [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
    act(
      () => sortPrizes(eventId, ids),
      () => undefined,
    );
  };

  if (!list.length)
    return (
      <EmptyState
        icon={<Trophy size={22} />}
        title="Defina os prêmios do evento"
        text="Para cada prêmio, você diz como se ganha, quem pode concorrer e quem venceu. Depois, os decididos viram slides da cerimônia."
      >
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {sources.length > 0 && (
            <button type="button" className={`btn btn-primary min-h-11 ${cornerBtn}`} disabled={pending} onClick={fromEvent}>
              Criar a partir dos resultados ({sources.length})
            </button>
          )}
          <button type="button" className="btn btn-outline min-h-11" disabled={pending} onClick={add}>
            Criar um prêmio
          </button>
        </div>
      </EmptyState>
    );

  return (
    <div className="space-y-5">
      <Panel
        title={decided === list.length ? "Todos os prêmios decididos" : `${decided} de ${list.length} prêmios decididos`}
        action={
          <>
            <button type="button" className="btn btn-outline min-h-11" disabled={pending || list.length >= PRIZE_LIMIT} onClick={add}>
              <Plus size={16} aria-hidden /> Prêmio
            </button>
            <button
              type="button"
              className={`btn btn-primary min-h-11 ${cornerBtn}`}
              disabled={pending || !decided}
              onClick={async () => {
                const ok = await confirm({
                  title: "Atualizar os slides da cerimônia?",
                  message:
                    "Entram os prêmios já decididos. Slides que vieram daqui têm o nome e as vencedoras trocados; os outros não mudam. Nada vai ao telão.",
                  confirmLabel: "Atualizar cerimônia",
                });
                if (ok !== false)
                  act(
                    () => sendToCeremony(eventId),
                    (d) =>
                      addToast(
                        `Cerimônia atualizada: ${d.added} ${d.added === 1 ? "slide novo" : "slides novos"}, ${d.updated} ${d.updated === 1 ? "atualizado" : "atualizados"}.`,
                        "success",
                        6000,
                      ),
                  );
              }}
            >
              Levar para a cerimônia
            </button>
          </>
        }
      >
        <p className="max-w-prose text-sm text-base-content/70">
          As vencedoras ficam só com admins. Elas saem daqui na{" "}
          <Link href={`/hub/${eventId}/premiacao`} className="link font-semibold">
            cerimônia
          </Link>
          , ou na{" "}
          <Link href={`/hub/${eventId}/pagina`} className="link font-semibold">
            página do evento
          </Link>
          , se você ligar essa seção depois de encerrar.
        </p>
      </Panel>

      <ol className="space-y-3">
        {list.map((p, i) => {
          const mode = open?.id === p.id ? open.mode : null;
          return (
            <li key={p.id} className="rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border border-base-300 bg-base-100">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-3 p-4">
                <div className="min-w-0 flex-1 basis-56">
                  <h3 className="break-words text-lg font-bold leading-snug">{p.config.title}</h3>
                  <p className="text-sm text-base-content/70">
                    {sources.some((s) => s.key === p.config.source)
                      ? `Pela classificação de ${sources.find((s) => s.key === p.config.source)!.title}`
                      : p.config.source
                        ? "O resultado deste critério não existe mais"
                        : "Decisão do júri"}
                  </p>
                  {p.decided ? <Decision p={p} names={names} /> : <p className="mt-1 text-sm font-semibold">Falta decidir</p>}
                </div>
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    className="btn btn-ghost btn-square"
                    aria-label={`Subir ${p.config.title}`}
                    disabled={!i || pending}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUp size={17} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-square"
                    aria-label={`Descer ${p.config.title}`}
                    disabled={i === list.length - 1 || pending}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown size={17} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost min-h-11"
                    aria-expanded={mode === "edit"}
                    onClick={() => setOpen(mode === "edit" ? null : { id: p.id, mode: "edit" })}
                  >
                    <Pencil size={15} aria-hidden /> Critérios
                  </button>
                  <button
                    type="button"
                    className={`btn min-h-11 ${p.decided ? "btn-outline" : "btn-secondary"}`}
                    aria-expanded={mode === "decide"}
                    onClick={() => setOpen(mode === "decide" ? null : { id: p.id, mode: "decide" })}
                  >
                    {p.decided ? "Rever decisão" : "Decidir"}
                  </button>
                </div>
              </div>
              {mode === "edit" && (
                <PrizeForm
                  key={`${p.id}e${p.version}`}
                  eventId={eventId}
                  prize={p}
                  sources={sources}
                  teams={facts.teams}
                  usesCheckin={facts.arrived !== null}
                  act={act}
                  pending={pending}
                  onClose={() => setOpen(null)}
                />
              )}
              {mode === "decide" && (
                <PrizeDecision
                  key={`${p.id}d${p.version}`}
                  eventId={eventId}
                  prize={p}
                  all={list}
                  facts={facts}
                  act={act}
                  pending={pending}
                  onClose={() => setOpen(null)}
                />
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Decision({ p, names }: { p: Prize; names: Map<string, string> }) {
  return (
    <div className="mt-1.5">
      <ul className="space-y-0.5">
        {p.winners.map((w) => (
          <li key={w.teamId} className="flex items-baseline gap-2 font-semibold">
            <span className="font-mono text-sm">{w.place}º</span>
            <span className="min-w-0 break-words">{names.get(w.teamId) ?? "Equipe removida"}</span>
          </li>
        ))}
      </ul>
      <p className="mt-1 flex items-start gap-1.5 text-sm text-base-content/70">
        <CircleCheck size={16} aria-hidden className="mt-0.5 shrink-0 text-success" />
        <span className="min-w-0 break-words">
          Decidido por {p.decidedBy}
          {p.reason && `. Justificativa: ${p.reason}`}
        </span>
      </p>
    </div>
  );
}
