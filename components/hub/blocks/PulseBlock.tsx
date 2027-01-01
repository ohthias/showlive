import { useMemo } from "react";
import Link from "next/link";
import { computeAllianceRanking } from "@/lib/competition/alliance";
import { formatValue } from "@/lib/competition/format";
import { computeRanking, roundProgress } from "@/lib/competition/ranking";
import type { JudgingFacts } from "@/lib/hub/facts-types";
import { plural } from "@/lib/hub/thread";
import type { LiveSnapshot } from "@/lib/live/live-types";

interface Cell {
  label: string;
  value: string;
  detail: string;
  href?: string;
  /** 0 a 1: desenha a barra. */
  share?: number;
}

/** O dia inteiro numa linha: quanto já foi, quem lidera, quem jogou e a avaliação. */
export function PulseBlock({ s, judging, canEditScores }: { s: LiveSnapshot; judging: JudgingFacts | null; canEditScores: boolean }) {
  const cells = useMemo(() => pulse(s, judging, canEditScores), [s, judging, canEditScores]);
  if (!cells.length) return null;
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border border-base-300 bg-base-300 lg:flex [&>*:last-child:nth-child(odd)]:col-span-2">
      {cells.map((c) => (
        <div key={c.label} className={`relative min-w-0 flex-1 bg-base-100 px-4 py-3 ${c.href ? "transition-colors hover:bg-base-200/60" : ""}`}>
          <dt className="text-xs text-base-content/65">
            {c.href ? (
              // O link cobre a casa inteira.
              <Link href={c.href} className="after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                {c.label}
              </Link>
            ) : (
              c.label
            )}
          </dt>
          <dd className="mt-0.5">
            <span className="block truncate text-lg font-black tabular-nums tracking-tight">{c.value}</span>
            <span className="block truncate text-xs text-base-content/65">{c.detail}</span>
            {c.share !== undefined && (
              <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-base-300">
                <span className={`block h-full rounded-full ${c.share >= 1 ? "bg-success" : "bg-primary"}`} style={{ width: `${Math.min(1, c.share) * 100}%` }} />
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function pulse(s: LiveSnapshot, judging: JudgingFacts | null, canEditScores: boolean): Cell[] {
  const base = `/hub/${s.event.id}`;
  const cells: Cell[] = [];
  let done: number;
  let total: number;
  let played: number;
  let leader: { name: string; detail: string } | null = null;

  if (s.alliance) {
    const finals = s.matches.filter((m) => m.status === "final");
    done = finals.length;
    total = s.matches.length;
    played = new Set(finals.flatMap((m) => [...m.red, ...m.blue].map((x) => x.teamId))).size;
    const [top] = computeAllianceRanking(
      s.teams,
      s.matches.map((m) => ({ ...m, final: m.status === "final" })),
      s.alliance.config,
    );
    if (top?.played) leader = { name: top.team.name, detail: `${top.score} de pontuação no ranking` };
  } else {
    const progress = roundProgress(s.teams, s.rounds, s.scores);
    done = progress.reduce((n, p) => n + p.done, 0);
    total = progress.reduce((n, p) => n + p.total, 0);
    const rows = computeRanking(s.teams, s.rounds, s.scores, s.settings);
    played = rows.filter((r) => r.evaluated).length;
    if (rows[0]?.evaluated) leader = { name: rows[0].team.name, detail: formatValue(rows[0].score, s.event.scoring) };
  }

  if (total)
    cells.push({
      label: s.alliance ? "Partidas" : "Notas do dia",
      value: `${done} de ${total}`,
      detail: done >= total ? "tudo lançado" : `${Math.floor((done / total) * 100)}% do previsto`,
      share: done / total,
      href: canEditScores ? `${base}/${s.alliance ? "partidas" : "pontuacoes"}` : undefined,
    });
  if (leader) cells.push({ label: s.event.status === "finished" ? "Primeiro lugar" : "Na frente", value: leader.name, detail: leader.detail, href: "#classificacao" });
  if (s.teams.length) cells.push({ label: "Equipes", value: String(s.teams.length), detail: played >= s.teams.length ? "todas já jogaram" : played ? plural(played, "já jogou", "já jogaram") : "nenhuma jogou ainda", share: played / s.teams.length });
  if (judging?.sessions)
    cells.push({
      label: "Avaliação",
      value: `${judging.done} de ${judging.sessions}`,
      detail: judging.late.length ? plural(judging.late.length, "sessão atrasada", "sessões atrasadas") : "sessões concluídas",
      share: judging.done / judging.sessions,
      href: `${base}/avaliacao`,
    });
  return cells;
}
