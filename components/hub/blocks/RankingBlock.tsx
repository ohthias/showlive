import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Panel } from "@/components/ui/brand";
import { computeAllianceRanking } from "@/lib/competition/alliance";
import { formatValue } from "@/lib/competition/format";
import { computeRanking } from "@/lib/competition/ranking";
import type { LiveSnapshot } from "@/lib/live/live-types";

interface Row {
  id: string;
  name: string;
  /** null = ainda não jogou. */
  rank: number | null;
  detail: string;
  value: string;
}

export function RankingBlock({ s, canEditScores }: { s: LiveSnapshot; canEditScores: boolean }) {
  const rows = useMemo(() => (s.alliance ? allianceRows(s) : roundRows(s)), [s]);
  const finished = s.event.status === "finished";
  const podium = finished ? rows.filter((r) => r.rank !== null && r.rank <= 3).slice(0, 3) : [];
  const list = rows.filter((r) => !podium.includes(r)).slice(0, 10 - podium.length);
  const hidden = rows.length - podium.length - list.length;

  return (
    <div id="classificacao" className="scroll-mt-28">
      <Panel
        title={finished ? "Classificação final" : "Classificação"}
        action={
          canEditScores && (
            <Link href={`/hub/${s.event.id}/${s.alliance ? "partidas" : "pontuacoes"}`} className="btn btn-ghost btn-xs">
              {s.alliance ? "Todas as partidas" : "Todas as notas"} <ArrowRight size={13} />
            </Link>
          )
        }
      >
        {podium.length > 0 && (
          <ol className="mb-3 grid gap-2 sm:grid-cols-3" aria-label="Pódio">
            {podium.map((r) => (
              <li
                key={r.id}
                className={`rounded-tl-xl rounded-br-xl border p-3 ${r.rank === 1 ? "border-accent bg-accent/15" : "border-base-300 bg-base-200/40"}`}
              >
                <p className="text-xs text-base-content/70">{r.rank}º lugar</p>
                <p className="mt-0.5 break-words font-black leading-tight tracking-tight">{r.name}</p>
                <p className="mt-1 font-mono font-bold tabular-nums">{r.value}</p>
              </li>
            ))}
          </ol>
        )}
        {rows.length === 0 && <p className="text-sm text-base-content/65">Sem equipes.</p>}
        <ol className="divide-y divide-base-300">
          {list.map((r) => (
            <li key={r.id} className={`flex items-center gap-3 py-2 ${r.rank === null ? "text-base-content/65" : ""}`}>
              <span
                className={`grid size-7 shrink-0 place-items-center rounded-tl-md rounded-br-md font-mono text-xs font-bold ${
                  r.rank === 1 ? "bg-accent text-accent-content" : r.rank !== null && r.rank <= 3 ? "bg-neutral text-neutral-content" : "bg-base-200"
                }`}
              >
                {r.rank ?? "–"}
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">{r.name}</span>
              <span className="shrink-0 font-mono text-xs text-base-content/65">{r.detail}</span>
              <span className="w-20 shrink-0 text-right font-mono font-bold tabular-nums">{r.value}</span>
            </li>
          ))}
        </ol>
        {hidden > 0 && <p className="mt-2 text-xs text-base-content/65">Mais {hidden === 1 ? "1 equipe" : `${hidden} equipes`} abaixo.</p>}
      </Panel>
    </div>
  );
}

const roundRows = (s: LiveSnapshot): Row[] =>
  computeRanking(s.teams, s.rounds, s.scores, s.settings).map((r) => ({
    id: r.team.id,
    name: r.team.name,
    rank: r.evaluated ? r.rank : null,
    detail: r.evaluated ? `${r.evaluated} rod.` : "",
    value: r.evaluated ? formatValue(r.score, s.event.scoring) : "sem nota",
  }));

function allianceRows(s: LiveSnapshot): Row[] {
  const { config } = s.alliance!;
  return computeAllianceRanking(
    s.teams,
    s.matches.map((m) => ({ ...m, final: m.status === "final" })),
    config,
  ).map((r) => ({
    id: r.team.id,
    name: r.team.name,
    rank: r.played ? r.rank : null,
    detail: r.played && config.mode === "versus" ? `${r.wins}-${r.losses}-${r.ties}` : "",
    value: r.played ? String(r.score) : "sem nota",
  }));
}
