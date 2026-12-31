"use client";

import { WifiOff } from "lucide-react";
import { useLiveEvent } from "@/hooks/useLiveEvent";
import type { MemberRole } from "@/lib/auth/access";
import type { HubFacts } from "@/lib/hub/facts-types";
import type { HubFunction } from "@/lib/hub/functions";
import type { LiveSnapshot } from "@/lib/live/live-types";
import { ActivityBlock } from "./blocks/ActivityBlock";
import { CodesBlock, type MesaCode } from "./blocks/CodesBlock";
import { JudgingBlock } from "./blocks/JudgingBlock";
import { PlayoffsBlock } from "./blocks/PlayoffsBlock";
import { RankingBlock } from "./blocks/RankingBlock";
import { RoundsBlock } from "./blocks/RoundsBlock";
import { TimerBlock } from "./blocks/TimerBlock";
import { WaitingBlock } from "./blocks/WaitingBlock";
import { FunctionPicker } from "./FunctionPicker";
import { CameraQuickToggle, SceneQuickSwitch, ScreenMessageBox } from "./ScreenControls";
import { ThreadView } from "./ThreadView";

interface Props {
  initial: LiveSnapshot;
  facts: HubFacts;
  codes: MesaCode[];
  role: MemberRole;
  functions: HubFunction[];
  isAdmin: boolean;
  canEditScores: boolean;
  site: string;
}

/**
 * Painel do evento: o fio da fase, o que espera por alguém e os blocos das
 * funções ligadas. Os blocos ao vivo leem o MESMO snapshot, sem consulta
 * própria, e nunca trocam de lugar sozinhos.
 */
export function Overview({ initial, facts, codes, role, functions, isAdmin, canEditScores, site }: Props) {
  const { snapshot: s, status, clockOffset } = useLiveEvent(initial, "staff");
  const on = (...f: HubFunction[]) => f.some((x) => functions.includes(x));
  const phase = s.event.status;
  const live = phase === "live";
  const running = on("conduzir", "apurar");

  return (
    <div className="space-y-6">
      {status === "connecting" && live && (
        <p role="status" className="flex items-center gap-2 text-xs text-warning">
          <WifiOff size={14} aria-hidden /> Conectando ao tempo real…
        </p>
      )}
      <ThreadView snapshot={s} facts={facts} isAdmin={isAdmin} canEditScores={canEditScores} offline={status === "offline"} />
      {phase !== "draft" && <WaitingBlock s={s} isAdmin={isAdmin} canEditScores={canEditScores} judging={on("avaliar") ? facts.judging : null} />}
      {phase !== "draft" && <FunctionPicker eventId={s.event.id} role={role} active={functions} />}

      {phase === "draft" ? (
        // Sem notas zeradas nem cronômetro parado: na preparação eles não dizem nada.
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-2">
          <CodesBlock s={s} codes={codes} site={site} />
          <ActivityBlock s={s} />
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            {live && running && <RoundsBlock s={s} isAdmin={isAdmin} canEditScores={canEditScores} />}
            {(!live || on("apurar")) && <RankingBlock s={s} canEditScores={canEditScores} />}
            {running && <PlayoffsBlock s={s} />}
            {!live && running && <RoundsBlock s={s} isAdmin={isAdmin} canEditScores={canEditScores} />}
            {on("avaliar") && <JudgingBlock eventId={s.event.id} j={facts.judging} live={live} />}
            {live && running && <ActivityBlock s={s} />}
          </div>
          <div className="space-y-6">
            {/* O apurador sempre teve o cronômetro à mão; continua até a organização decidir o contrário. */}
            {live && running && <TimerBlock s={s} clockOffset={clockOffset} isAdmin={isAdmin} />}
            {live && on("conduzir") && <CodesBlock s={s} codes={codes} site={site} />}
            {live && isAdmin && on("transmitir") && (
              <div id="telao" className="scroll-mt-28 space-y-6">
                <ScreenMessageBox eventId={s.event.id} current={s.settings.screenMessage} clockOffset={clockOffset} />
                <SceneQuickSwitch eventId={s.event.id} scenes={s.settings.scenes} />
                <CameraQuickToggle eventId={s.event.id} camera={s.settings.camera} />
              </div>
            )}
            {!live && running && <ActivityBlock s={s} />}
          </div>
        </div>
      )}
    </div>
  );
}
