"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { OpsData } from "@/lib/ops/types";

/** Dados da operação, relidos a cada 10 s e logo depois de cada ação. */
export function useOps(initial: OpsData) {
  const [data, setData] = useState(initial);
  const [offline, setOffline] = useState(false);
  const [offset, setOffset] = useState(0);
  const seq = useRef(0);
  const url = `/api/central/${initial.event.id}`;
  const reload = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const r = await fetch(url, { cache: "no-store" });
      if (!r.ok) throw new Error();
      const next = (await r.json()) as OpsData;
      setOffline(false);
      // Só a leitura mais nova vale: uma lenta não desfaz o que a pessoa acabou de marcar.
      if (mine !== seq.current) return;
      setOffset(next.now - Date.now());
      setData(next);
    } catch {
      setOffline(true);
    }
  }, [url]);
  useEffect(() => {
    const tick = () => document.visibilityState === "visible" && void reload();
    const id = setInterval(tick, 10_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [reload]);
  /** Mostra o efeito já; a leitura seguinte confirma ou corrige. */
  const patch = useCallback((fn: (d: OpsData) => OpsData) => {
    seq.current++;
    setData(fn);
  }, []);
  // Entre leituras o relógio anda sozinho.
  const [, beat] = useState(0);
  useEffect(() => {
    const id = setInterval(() => beat((n) => n + 1), 15_000);
    return () => clearInterval(id);
  }, []);
  return { data, offline, reload, patch, nowMs: () => Date.now() + offset };
}
