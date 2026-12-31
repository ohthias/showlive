import { Bracket } from "@/components/live/Bracket";
import { Panel } from "@/components/ui/brand";
import { computePlayoffs } from "@/lib/competition/ranking";
import type { LiveSnapshot } from "@/lib/live/live-types";

export function PlayoffsBlock({ s }: { s: LiveSnapshot }) {
  const playoffs = computePlayoffs(s.teams, s.rounds, s.scores, s.settings);
  if (playoffs.phase === "off") return null;
  return (
    <Panel title="Playoffs">
      {playoffs.phase === "waiting" ? (
        <p className="text-sm text-base-content/60">A chave aparece quando todas as equipes tiverem nota em todas as rodadas.</p>
      ) : (
        <Bracket playoffs={playoffs} dense f={s.event.scoring} />
      )}
    </Panel>
  );
}
