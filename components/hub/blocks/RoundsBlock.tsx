import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Panel } from "@/components/ui/brand";
import { currentRound, roundProgress } from "@/lib/competition/ranking";
import type { LiveSnapshot } from "@/lib/live/live-types";

/** Andamento: rodadas, ou partidas no formato de alianças. */
export function RoundsBlock({ s, isAdmin, canEditScores }: { s: LiveSnapshot; isAdmin: boolean; canEditScores: boolean }) {
  if (s.alliance) return <MatchesBlock s={s} isAdmin={isAdmin} canEditScores={canEditScores} />;
  const progress = roundProgress(s.teams, s.rounds, s.scores);
  const current = currentRound(s.teams, s.rounds, s.scores);
  return (
    <Panel title="Rodadas">
      {progress.length ? (
        <ul className="space-y-3">
          {progress.map((p) => (
            <li key={p.round.id}>
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">
                  {p.round.name}
                  {s.event.status === "live" && current?.id === p.round.id && (
                    <span className="ml-2 font-mono text-[10px] font-bold tracking-wider text-primary">EM ANDAMENTO</span>
                  )}
                </span>
                <span className="font-mono text-xs text-base-content/60">
                  {p.done}/{p.total}
                </span>
              </div>
              <progress className={`progress mt-1.5 h-2 ${p.complete ? "progress-success" : "progress-primary"}`} value={p.done} max={Math.max(1, p.total)} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-base-content/60">Nenhuma rodada configurada.</p>
      )}
    </Panel>
  );
}

function MatchesBlock({ s, isAdmin, canEditScores }: { s: LiveSnapshot; isAdmin: boolean; canEditScores: boolean }) {
  const finals = s.matches.filter((m) => m.status === "final").length;
  const teamName = (id: string) => s.teams.find((t) => t.id === id)?.name ?? "?";
  return (
    <Panel
      title={`Partidas: ${finals} de ${s.matches.length}`}
      action={
        canEditScores && (
          <Link href={`/hub/${s.event.id}/partidas`} className="btn btn-ghost btn-xs">
            Gerenciar <ArrowRight size={13} />
          </Link>
        )
      }
    >
      {s.matches.length ? (
        <>
          <progress className="progress progress-primary h-2" value={finals} max={Math.max(1, s.matches.length)} />
          <ul className="mt-3 divide-y divide-base-300 text-sm">
            {s.matches
              .filter((m) => m.status !== "final")
              .slice(0, 4)
              .map((m) => (
                <li key={m.id} className="flex items-center gap-3 py-2">
                  <span className="w-10 font-mono font-bold">Q{m.number}</span>
                  <span className="min-w-0 flex-1 truncate">
                    <span className="text-error">{m.red.map((x) => teamName(x.teamId)).join(" + ")}</span>
                    {m.blue.length > 0 && (
                      <>
                        <span className="mx-1.5 opacity-40">×</span>
                        <span className="text-info">{m.blue.map((x) => teamName(x.teamId)).join(" + ")}</span>
                      </>
                    )}
                  </span>
                  {m.status === "pending" && <span className="font-mono text-[10px] text-warning">AGUARDANDO</span>}
                </li>
              ))}
          </ul>
        </>
      ) : (
        <p className="text-sm text-base-content/60">
          Nenhuma partida ainda.{" "}
          {isAdmin && (
            <Link href={`/hub/${s.event.id}/partidas`} className="link">
              Gerar o cronograma
            </Link>
          )}
        </p>
      )}
    </Panel>
  );
}
