"use client";

import { useEffect } from "react";

/** Avisa a Central, a cada 30 s, que esta mesa ou sala está com a tela aberta. */
export function usePresence(eventId: string, como: "mesa" | "banca", v: { busy: boolean; detail: string; queued: number }, enabled = true) {
  const { busy, detail, queued } = v;
  useEffect(() => {
    if (!enabled) return;
    const beat = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      void fetch(`/api/presenca/${eventId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ como, busy, detail, queued }),
        keepalive: true,
      }).catch(() => undefined);
    };
    const first = setTimeout(beat, 800);
    const id = setInterval(beat, 30_000);
    document.addEventListener("visibilitychange", beat);
    return () => {
      clearTimeout(first);
      clearInterval(id);
      document.removeEventListener("visibilitychange", beat);
    };
  }, [eventId, como, busy, detail, queued, enabled]);
}
