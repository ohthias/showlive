"use client";

import { useEffect, useState } from "react";
import { Expand } from "lucide-react";
import type { EventTheme } from "@/db/schema";
import type { AwardsView } from "@/lib/awards/awards";
import { useWakeLock } from "@/hooks/useWakeLock";
import { AwardsStage } from "./AwardsStage";
import { channelName, type StageMessage } from "./Presenter";

/** Segunda tela do mesmo computador: segue o apresentador sem passar pela internet. */
export function ProjectionWindow({ eventId, theme }: { eventId: string; theme: EventTheme }) {
  const [view, setView] = useState<AwardsView | null>(null);
  const [heard, setHeard] = useState(false);
  useWakeLock(true);
  useEffect(() => {
    const ch = new BroadcastChannel(channelName(eventId));
    ch.onmessage = (e: MessageEvent<StageMessage>) => {
      if (e.data?.type !== "view") return;
      setHeard(true);
      setView(e.data.view);
    };
    ch.postMessage({ type: "hello" } satisfies StageMessage);
    return () => ch.close();
  }, [eventId]);
  return (
    <div className="fixed inset-0 z-50 overflow-hidden" style={{ background: theme.colors[0], color: theme.colors[2] }}>
      <AwardsStage view={view} theme={theme} />
      {!heard && <p className="absolute inset-0 grid place-items-center p-6 text-center text-xl">Abra o modo apresentador neste mesmo navegador. Esta janela segue os cliques dele.</p>}
      <button type="button" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())} className="btn btn-ghost btn-sm btn-square absolute right-4 top-4 text-current opacity-0 transition hover:opacity-100 focus-visible:opacity-100" aria-label="Tela cheia">
        <Expand size={18} />
      </button>
    </div>
  );
}
