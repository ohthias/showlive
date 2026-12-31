"use client";

import { useTransition } from "react";
import Link from "next/link";
import { Timer } from "lucide-react";
import { controlTimer } from "@/app/actions/settings";
import { TimerControls } from "@/components/live/TimerControls";
import { Panel } from "@/components/ui/brand";
import { useToast } from "@/components/ui/Toast";
import type { LiveSnapshot } from "@/lib/live/live-types";

export function TimerBlock({ s, clockOffset, isAdmin }: { s: LiveSnapshot; clockOffset: number; isAdmin: boolean }) {
  return (
    <div id="tempo" className="scroll-mt-28">
      <Panel title="Tempo da partida" action={<Timer size={16} className="text-base-content/40" />}>
        <TimerControls eventId={s.event.id} timer={s.event.timer} clockOffset={clockOffset} size="lg" />
        <DurationPicker eventId={s.event.id} current={s.event.timer.durationSec} fll={s.event.format === "fll" || s.event.format === "fll_fe"} />
        {!s.settings.showTimer && isAdmin && (
          <p className="mt-3 text-xs text-base-content/55">
            O cronômetro está oculto no telão.{" "}
            <Link className="link" href={`/hub/${s.event.id}/creator?aba=exibicao`}>
              Mostrar
            </Link>
          </p>
        )}
      </Panel>
    </div>
  );
}

function DurationPicker({ eventId, current, fll }: { eventId: string; current: number; fll: boolean }) {
  const [pending, start] = useTransition();
  const { addToast } = useToast();
  const set = (sec: number) =>
    start(async () => {
      const r = await controlTimer(eventId, "duration", sec);
      if (!r.ok) addToast(r.error, "error");
    });
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      {[...new Set([150, 180, 300, 600, current])].sort((a, b) => a - b).map((sec) => (
        <button
          key={sec}
          type="button"
          disabled={pending}
          onClick={() => set(sec)}
          aria-pressed={current === sec}
          className={`btn btn-sm min-h-11 font-mono ${current === sec ? "btn-neutral" : "btn-ghost border-base-300"}`}
        >
          {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}
        </button>
      ))}
      {fll && <span className="text-xs text-base-content/65">2:30 é o tempo oficial da partida</span>}
    </div>
  );
}
