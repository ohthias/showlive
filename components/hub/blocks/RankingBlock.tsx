import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Panel } from "@/components/ui/brand";
import { computeAllianceRanking } from "@/lib/competition/alliance";
import { formatValue } from "@/lib/competition/format";
import { computeRanking } from "@/lib/competition/ranking";
import type { LiveSnapshot } from "@/lib/live/live-types";

export function RankingBlock({ s, canEditScores }: { s: LiveSnapshot; canEditScores: boolean }) {
  return (
    <div id="classificacao" className="scroll-mt-28">
      <Panel
        title={s.event.status === "finished" ? "Classificação final" : "Classificação"}
        action={
          canEditScores && (
            <Link href={`/hub/${s.event.id}/${s.alliance ? "partidas" : "pontuacoes"}`} className="btn btn-ghost btn-xs">
              {s.alliance ? "Todas as partidas" : "Todas as notas"} <ArrowRight size={13} />
            </Link>
          )
        }
      >
        {s.alliance ? <AllianceTable s={s} /> : <RoundsTable s={s} />}
      </Panel>
    </div>
  );
}

function RoundsTable({ s }: { s: LiveSnapshot }) {
  const ranking = useMemo(() => computeRanking(s.teams, s.rounds, s.scores, s.settings), [s]);
  return ranking.length ? (
    <ol className="divide-y divide-base-300">
      {ranking.slice(0, 10).map((r) => (
        <li key={r.team.id} className="flex items-center gap-3 py-2">
          <span
            className={`grid size-7 place-items-center rounded-tl-md rounded-br-md font-mono text-xs font-bold ${
              r.rank === 1 && r.evaluated ? "bg-accent text-accent-content" : "bg-base-200"
            }`}
          >
            {r.rank}
          </span>
          <span className="flex-1 truncate font-medium">{r.team.name}</span>
          <span className="font-mono text-xs text-base-content/50">{r.evaluated} rod.</span>
          <span className="w-20 text-right font-mono font-bold tabular-nums">{r.evaluated ? formatValue(r.score, s.event.scoring) : "—"}</span>
        </li>
      ))}
    </ol>
  ) : (
    <p className="text-sm text-base-content/60">Sem equipes.</p>
  );
}

function AllianceTable({ s }: { s: LiveSnapshot }) {
  const { config } = s.alliance!;
  const rows = useMemo(
    () =>
      computeAllianceRanking(
        s.teams,
        s.matches.map((m) => ({ ...m, final: m.status === "final" })),
        config,
      ),
    [s.teams, s.matches, config],
  );
  return (
    <ol className="divide-y divide-base-300">
      {rows.slice(0, 10).map((r) => (
        <li key={r.team.id} className="flex items-center gap-3 py-2">
          <span
            className={`grid size-7 place-items-center rounded-tl-md rounded-br-md font-mono text-xs font-bold ${r.rank === 1 && r.played ? "bg-accent text-accent-content" : "bg-base-200"}`}
          >
            {r.played ? r.rank : "—"}
          </span>
          <span className="flex-1 truncate font-medium">{r.team.name}</span>
          {config.mode === "versus" && (
            <span className="font-mono text-xs text-base-content/50">
              {r.wins}-{r.losses}-{r.ties}
            </span>
          )}
          <span className="w-20 text-right font-mono font-bold tabular-nums">{r.played ? r.score : "—"}</span>
        </li>
      ))}
    </ol>
  );
}
