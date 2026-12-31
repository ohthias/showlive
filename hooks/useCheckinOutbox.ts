"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CheckinData, CheckinPatch } from "@/lib/checkin/checkin";

export interface QueuedCheck {
  id: string;
  teamId: string;
  patch: CheckinPatch;
  at: number;
}
type Source = { eventId: string } | { slug: string };

/** Mostra a lista como ela ficará depois de enviar o que está guardado. */
export function withQueued(d: CheckinData, items: QueuedCheck[]): CheckinData {
  if (!items.length) return d;
  const teams = new Map(d.teams.map((t) => [t.id, t]));
  for (const { teamId, patch: p, at } of items) {
    const t = teams.get(teamId);
    if (!t) continue;
    teams.set(teamId, {
      ...t,
      arrivedAt: p.arrived === false ? null : p.arrived || p.step?.on ? (t.arrivedAt ?? at) : t.arrivedAt,
      done: p.step ? { ...t.done, [p.step.id]: p.step.on } : t.done,
      people: p.people !== undefined ? p.people : t.people,
      note: p.note ?? t.note,
    });
  }
  return { ...d, teams: d.teams.map((t) => teams.get(t.id)!) };
}

/** Chegadas marcadas sem internet, na ordem dos toques. */
export function useCheckinOutbox(source: Source, name: string) {
  const key = `showlive:checkin-fila:${"slug" in source ? source.slug : source.eventId}`;
  const [items, setItems] = useState<QueuedCheck[]>([]);
  const [blocked, setBlocked] = useState<string | null>(null);
  const running = useRef(false);
  const latest = useRef({ source, name });
  latest.current = { source, name };

  const read = useCallback((): QueuedCheck[] => {
    try {
      const v = JSON.parse(localStorage.getItem(key) ?? "[]");
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  }, [key]);
  useEffect(() => {
    setItems(read());
    const on = (e: StorageEvent) => e.key === key && setItems(read());
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, [key, read]);

  const add = (teamId: string, patch: CheckinPatch) => {
    try {
      const next = [...read(), { id: crypto.randomUUID(), teamId, patch, at: Date.now() }];
      localStorage.setItem(key, JSON.stringify(next));
      setItems(next);
      return true;
    } catch {
      return false;
    }
  };

  /** Devolve o que foi enviado agora, para a tela não piscar com a lista antiga. */
  const sync = useCallback(async (): Promise<QueuedCheck[]> => {
    const list = read().slice(0, 200);
    if (!list.length || running.current || !navigator.onLine) return [];
    running.current = true;
    try {
      const r = await fetch("/api/sincronizar/credenciamento", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...latest.current.source, name: latest.current.name, items: list }),
        signal: AbortSignal.timeout(30_000),
      });
      const b = (await r.json()) as { done?: string[]; error?: string };
      if (!b.done) {
        setBlocked(b.error ?? "O servidor não respondeu.");
        return [];
      }
      const done = new Set(b.done);
      const rest = read().filter((i) => !done.has(i.id));
      localStorage.setItem(key, JSON.stringify(rest));
      setItems(rest);
      setBlocked(null);
      return list.filter((i) => done.has(i.id));
    } catch {
      return [];
    } finally {
      running.current = false;
    }
  }, [key, read]);
  return { items, blocked, add, sync };
}
