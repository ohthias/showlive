"use client";

import { useMemo, useState } from "react";
import { CircleAlert } from "lucide-react";
import { decide, reopen } from "@/app/actions/prizes";
import { cornerBtn } from "@/components/ui/brand";
import { useToast } from "@/components/ui/Toast";
import { candidates, objections, suggest, type Prize, type PrizeFacts, type PrizeWinner } from "@/lib/prizes/prizes";
import type { Act } from "./PrizeManager";

export function PrizeDecision({
  eventId,
  prize,
  all,
  facts,
  act,
  pending,
  onClose,
}: {
  eventId: string;
  prize: Prize;
  all: Prize[];
  facts: PrizeFacts;
  act: Act;
  pending: boolean;
  onClose: () => void;
}) {
  const list = useMemo(() => candidates(prize, all, facts), [prize, all, facts]);
  const hint = useMemo(() => suggest(prize, list), [prize, list]);
  const [winners, setWinners] = useState<PrizeWinner[]>(prize.decided ? prize.winners : hint.winners);
  const [reason, setReason] = useState(prize.reason);
  const [showOut, setShowOut] = useState(false);
  const { addToast } = useToast();
  const issues = objections(prize, winners, list);
  const out = list.filter((c) => c.blocks.length);
  const shown = showOut ? list : list.filter((c) => !c.blocks.length || winners.some((w) => w.teamId === c.teamId));
  const places = prize.config.places === 3 ? ([1, 2, 3] as const) : ([1] as const);
  const put = (teamId: string, place: 1 | 2 | 3 | 0) =>
    setWinners((w) => [...w.filter((x) => x.teamId !== teamId), ...(place ? [{ teamId, place }] : [])].sort((a, b) => a.place - b.place));

  return (
    <div className="space-y-4 border-t border-base-300 p-4 sm:p-5">
      {prize.config.criteria && <p className="max-w-prose whitespace-pre-line break-words">{prize.config.criteria}</p>}
      {hint.tie.length > 0 && (
        <p className="flex items-start gap-2 text-sm font-semibold">
          <CircleAlert size={18} aria-hidden className="mt-0.5 shrink-0" /> Empate entre {hint.tie.join(", ")}. Escolha você quem vence, ou coloque as empatadas
          na mesma posição.
        </p>
      )}
      {!prize.decided && hint.winners.length > 0 && (
        <p className="text-sm text-base-content/70">Já marcadas: as primeiras da classificação que cumprem as regras.</p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Candidatas a {prize.config.title}</caption>
          <thead>
            <tr className="border-b border-base-300">
              <th scope="col" className="py-2 pr-3 font-semibold">
                Equipe
              </th>
              {prize.config.source && (
                <th scope="col" className="px-3 py-2 font-semibold">
                  Resultado
                </th>
              )}
              <th scope="col" className="py-2 pl-3 text-right font-semibold">
                Colocação
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-base-300">
            {shown.map((c) => (
              <tr key={c.teamId}>
                <th scope="row" className="min-w-36 py-2.5 pr-3 align-top font-normal">
                  <span className="block break-words font-semibold">{c.name}</span>
                  {c.blocks.map((b) => (
                    <span key={b} className="block break-words font-medium text-error">
                      {b}
                    </span>
                  ))}
                  {c.nomination !== null && <span className="block break-words">Indicada{c.nomination ? `: ${c.nomination}` : " pelo júri"}</span>}
                  {c.already.length > 0 && <span className="block break-words text-base-content/70">Também venceu {c.already.join(", ")}</span>}
                </th>
                {prize.config.source && (
                  <td className="whitespace-nowrap px-3 py-2.5 align-top font-mono tabular-nums">
                    {c.rank ? `${c.rank}º` : "Sem resultado"} {c.value}
                  </td>
                )}
                <td className="py-1.5 pl-3 text-right align-top">
                  <select
                    aria-label={`Colocação de ${c.name}`}
                    className="select select-bordered w-28"
                    value={winners.find((w) => w.teamId === c.teamId)?.place ?? 0}
                    onChange={(e) => put(c.teamId, Number(e.target.value) as 0 | 1 | 2 | 3)}
                  >
                    <option value={0}>Nenhuma</option>
                    {places.map((p) => (
                      <option key={p} value={p}>
                        {p}º lugar
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <p className="py-3 text-sm">Nenhuma equipe cumpre as regras deste prêmio.</p>}
      </div>
      {out.length > 0 && (
        <button type="button" className="btn btn-ghost btn-sm min-h-11" onClick={() => setShowOut((v) => !v)}>
          {showOut ? "Esconder" : "Mostrar"} quem está fora das regras ({out.length})
        </button>
      )}
      {issues.length > 0 && winners.length > 0 && (
        <div className="rounded-tl-2xl rounded-br-2xl border-2 border-warning bg-warning/10 p-4 text-sm">
          <p className="font-bold">Esta decisão foge da regra do prêmio</p>
          <ul className="mt-1 list-disc pl-5">
            {issues.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
          <label className="mt-3 block">
            <span className="font-medium">Justificativa</span>
            <input maxLength={300} className="input input-bordered mt-1 w-full" value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={`btn btn-primary min-h-11 ${cornerBtn}`}
          disabled={pending || !winners.some((w) => w.place === 1) || (issues.length > 0 && !reason.trim())}
          onClick={() =>
            act(
              () => decide(eventId, prize.id, prize.version, winners, reason),
              () => {
                addToast("Decisão registrada.", "success");
                onClose();
              },
            )
          }
        >
          {prize.decided ? "Registrar nova decisão" : "Registrar decisão"}
        </button>
        {prize.decided && (
          <button
            type="button"
            className="btn btn-outline min-h-11"
            disabled={pending}
            onClick={() =>
              act(
                () => reopen(eventId, prize.id, prize.version),
                () => addToast("Decisão reaberta.", "success"),
              )
            }
          >
            Reabrir sem decidir
          </button>
        )}
        <button type="button" className="btn btn-ghost min-h-11" onClick={onClose}>
          Fechar
        </button>
      </div>
    </div>
  );
}
