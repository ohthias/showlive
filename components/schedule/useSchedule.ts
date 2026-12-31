"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { editSchedule } from "@/app/actions/schedule";
import { useToast } from "@/components/ui/Toast";
import { useServerClock } from "@/hooks/useLiveEvent";
import type { ScheduleData } from "@/lib/schedule/data";
import { issuesOf, type Op } from "@/lib/schedule/ops";
import { allVenues, clocked, project, shownStatuses } from "@/lib/schedule/schedule";
import type { Issue } from "@/lib/schedule/types";

const POLL_MS = 5000;

export interface PendingConflict {
  issues: Issue[];
  /** Grava aceitando os conflitos. */
  accept: (reason: string) => Promise<void>;
  cancel: () => void;
}

/**
 * Estado do cronograma na tela da organização. Todas as visualizações leem
 * daqui, então mostram sempre a mesma versão dos dados.
 */
export function useSchedule(eventId: string, initial: ScheduleData) {
  const [data, setData] = useState(initial);
  const [offset, setOffset] = useState(() => initial.serverNow - Date.now());
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const [conflict, setConflict] = useState<PendingConflict | null>(null);
  const { addToast } = useToast();
  const keyRef = useRef(initial.key);
  const versionRef = useRef(initial.version);

  const reload = useCallback(
    async (force = false) => {
      try {
        const res = await fetch(`/api/cronograma/${eventId}${force ? "" : `?key=${encodeURIComponent(keyRef.current)}`}`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const next = await res.json();
        setOffline(false);
        // Uma resposta antiga que chega atrasada não desfaz o que já está na tela.
        if (next.unchanged || next.version < versionRef.current) return;
        keyRef.current = next.key;
        versionRef.current = next.version;
        setOffset(next.serverNow - Date.now());
        setData(next);
      } catch {
        setOffline(true);
      }
    },
    [eventId],
  );

  // Acompanha o que outras pessoas mudam. Para com a aba escondida.
  useEffect(() => {
    const tick = () => document.visibilityState === "visible" && void reload();
    const id = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [reload]);

  /** Devolve true quando gravou. Conflitos abrem o diálogo de justificativa. */
  const edit = useCallback(
    async (op: Op, success?: string): Promise<boolean> => {
      const send = async (reason: string | null): Promise<boolean | "conflict"> => {
        setBusy(true);
        try {
          const r = await editSchedule(eventId, op, reason);
          if (!r.ok) {
            addToast(r.error, "error", 6000);
            // Erro costuma ser tela desatualizada: busca a versão atual.
            await reload(true);
            return false;
          }
          if (r.data.status === "conflict") {
            const issues = r.data.issues;
            // Espera a decisão da pessoa, não o servidor.
            setBusy(false);
            return await new Promise<boolean>((resolve) => {
              setConflict({
                issues,
                cancel: () => {
                  setConflict(null);
                  resolve(false);
                },
                accept: async (why) => {
                  const done = await send(why);
                  if (done === true) {
                    setConflict(null);
                    resolve(true);
                  }
                },
              });
            });
          }
          await reload(true);
          if (success) addToast(success, "success", 2500);
          return true;
        } catch {
          addToast("Sem conexão com o servidor. Nada foi alterado.", "error", 6000);
          return false;
        } finally {
          setBusy(false);
        }
      };
      return (await send(null)) === true;
    },
    [eventId, addToast, reload],
  );

  const now = useServerClock(offset, 5000);
  const { state } = data;
  const base = useMemo(() => {
    const entries = project(state);
    const venues = allVenues(state);
    return {
      entries,
      byId: new Map(entries.map((e) => [e.id, e])),
      clocks: clocked(entries, state.config),
      issues: issuesOf(state),
      venues,
      venueName: new Map(venues.map((v) => [v.id, v.name])),
      teamName: new Map(state.teams.map((t) => [t.id, t.name])),
    };
  }, [state]);
  const status = useMemo(() => shownStatuses(base.clocks, now, state.config.flow), [base.clocks, now, state.config.flow]);

  return { data, ...base, status, now, busy, offline, edit, reload, conflict };
}

export type ScheduleStore = ReturnType<typeof useSchedule>;
