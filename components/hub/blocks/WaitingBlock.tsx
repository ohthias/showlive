"use client";

import { useTransition } from "react";
import Link from "next/link";
import { Check, CheckCheck, X } from "lucide-react";
import { approveMatches } from "@/app/actions/matches";
import { approveScores, rejectScore } from "@/app/actions/scores";
import { updateSettings } from "@/app/actions/settings";
import { Panel } from "@/components/ui/brand";
import { useConfirm } from "@/components/ui/Confirm";
import { useToast } from "@/components/ui/Toast";
import { formatScore } from "@/lib/competition/format";
import type { JudgingFacts } from "@/lib/hub/facts-types";
import { plural } from "@/lib/hub/thread";
import type { LiveSnapshot } from "@/lib/live/live-types";

/** 44 px: dá para acertar andando pelo ginásio. */
const target = "btn min-h-11";

/**
 * O que está parado esperando a organização. Vem sempre primeiro. Some quando
 * está vazio, a não ser que o evento exija aprovação: aí as notas chegam o
 * tempo todo e o bloco fica, para o resto da tela não pular a cada uma.
 */
export function WaitingBlock({
  s,
  isAdmin,
  canEditScores,
  judging,
}: {
  s: LiveSnapshot;
  isAdmin: boolean;
  canEditScores: boolean;
  judging: JudgingFacts | null;
}) {
  const [pending, start] = useTransition();
  const { addToast } = useToast();
  const confirm = useConfirm();
  const id = s.event.id;
  const live = s.event.status === "live";
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, ok?: string) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) addToast(r.error ?? "Algo deu errado.", "error");
      else if (ok) addToast(ok, "success");
    });

  // Só para quem pode aprovar: para os outros, não é "esperando você".
  const scores = s.scores.filter((x) => canEditScores && x.pending).sort((a, b) => (a.created ?? 0) - (b.created ?? 0));
  const matches = s.matches.filter((m) => canEditScores && m.status === "pending");
  const total = scores.length + matches.length;
  const paused = live && isAdmin && s.settings.submissionsPaused;
  const late = live ? (judging?.late.length ?? 0) : 0;
  if (!total && !paused && !late && !(live && canEditScores && s.settings.requireApproval)) return null;

  const team = (tid: string) => s.teams.find((t) => t.id === tid)?.name ?? "?";
  const side = (m: (typeof matches)[number]["red"]) => m.map((x) => team(x.teamId)).join(" + ");

  return (
    <div id="esperando" className="scroll-mt-28">
      <Panel
        title="Esperando você"
        action={
          total > 1 && (
            <button
              type="button"
              className={`${target} btn-success`}
              disabled={pending}
              onClick={async () => {
                const ok = await confirm({
                  title: `Aprovar ${total} resultados?`,
                  message: "Todos entram na classificação e aparecem para o público.",
                  confirmLabel: "Aprovar todos",
                });
                if (ok === false) return;
                act(() => (s.alliance ? approveMatches(id, "all") : approveScores(id, "all")), "Resultados aprovados.");
              }}
            >
              <CheckCheck size={16} aria-hidden /> Aprovar todos
            </button>
          )
        }
      >
        <ul className="divide-y divide-base-300 [&>li:first-child]:pt-0 [&>li:last-child]:pb-0">
          {paused && (
            <li className="flex flex-wrap items-center gap-3 py-3">
              <p className="min-w-0 flex-1 basis-48 text-sm">
                <span className="block font-medium">Envios das mesas pausados</span>
                <span className="text-base-content/65">As mesas não conseguem lançar notas.</span>
              </p>
              <button
                type="button"
                className={`${target} btn-outline`}
                disabled={pending}
                onClick={() => act(() => updateSettings(id, { submissionsPaused: false }), "Envios liberados.")}
              >
                Liberar envios
              </button>
            </li>
          )}
          {late > 0 && (
            <li className="flex flex-wrap items-center gap-3 py-3">
              <p className="min-w-0 flex-1 basis-48 text-sm">
                <span className="block font-medium">{plural(late, "sessão de avaliação atrasada", "sessões de avaliação atrasadas")}</span>
                <span className="text-base-content/65">Passaram do horário e continuam abertas.</span>
              </p>
              <Link href={`/hub/${id}/avaliacao`} className={`${target} btn-outline`}>
                Ver salas
              </Link>
            </li>
          )}
          {scores.map((x) => {
            const r = s.rounds.find((y) => y.id === x.roundId);
            const who = `${team(x.teamId)}, ${r?.name ?? "rodada"}`;
            return (
              <li key={`${x.teamId}:${x.roundId}`} className="flex items-center gap-3 py-2.5">
                <p className="min-w-0 flex-1 text-sm">
                  <span className="block break-words font-medium">{team(x.teamId)}</span>
                  <span className="block truncate text-base-content/65">
                    {r?.name}
                    {x.by && `, por ${x.by}`}
                  </span>
                </p>
                <span className="font-mono text-lg font-bold tabular-nums">
                  {x.points === null ? "?" : formatScore(x.points, r?.extra?.scoring ?? s.event.scoring)}
                </span>
                <span className="flex gap-1">
                  <button
                    type="button"
                    className={`${target} btn-ghost btn-square text-error`}
                    aria-label={`Rejeitar nota de ${who}`}
                    disabled={pending}
                    onClick={async () => {
                      const ok = await confirm({
                        title: "Rejeitar esta nota?",
                        message: "A nota é apagada e a equipe volta a ficar pendente nessa rodada para a mesa avaliar de novo.",
                        confirmLabel: "Rejeitar",
                        danger: true,
                      });
                      if (ok !== false) act(() => rejectScore(id, x.teamId, x.roundId));
                    }}
                  >
                    <X size={18} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className={`${target} btn-success btn-square`}
                    aria-label={`Aprovar nota de ${who}`}
                    disabled={pending}
                    onClick={() => act(() => approveScores(id, [{ teamId: x.teamId, roundId: x.roundId }]))}
                  >
                    <Check size={18} aria-hidden />
                  </button>
                </span>
              </li>
            );
          })}
          {matches.map((m) => (
            <li key={m.id} className="flex items-center gap-3 py-2.5">
              <p className="min-w-0 flex-1 text-sm">
                <span className="block font-medium">Partida Q{m.number}</span>
                <span className="block text-base-content/65">
                  {side(m.red)}
                  {m.blue.length > 0 && ` × ${side(m.blue)}`}
                </span>
              </p>
              <span className="whitespace-nowrap font-mono text-lg font-bold tabular-nums">
                {m.result?.red.score ?? "?"}
                {m.result?.blue && ` × ${m.result.blue.score}`}
              </span>
              <button
                type="button"
                className={`${target} btn-success btn-square`}
                aria-label={`Aprovar partida Q${m.number}`}
                disabled={pending}
                onClick={() => act(() => approveMatches(id, [m.id]))}
              >
                <Check size={18} aria-hidden />
              </button>
            </li>
          ))}
          {!total && !paused && !late && (
            <li className="text-sm text-base-content/65">Nada agora. Notas das mesas aparecem aqui antes de irem para o telão.</li>
          )}
        </ul>
      </Panel>
    </div>
  );
}
