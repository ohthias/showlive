"use client";

import { useCallback, useRef, useState } from "react";

const LIMIT = 60;
const MERGE_MS = 1000;

/**
 * Estado com desfazer/refazer. Mudanças seguidas com a mesma `tag` viram um
 * passo só (digitar um texto, arrastar um bloco, deslizar uma cor).
 */
export function useHistory<T>(initial: T) {
  const [h, setH] = useState({ past: [] as T[], now: initial, future: [] as T[] });
  const last = useRef({ tag: "", at: 0 });

  const set = useCallback((next: T | ((now: T) => T), tag: string) => {
    const t = Date.now();
    const merge = tag === last.current.tag && (tag.includes("gesto:") || t - last.current.at < MERGE_MS);
    last.current = { tag, at: t };
    setH((s) => {
      const now = typeof next === "function" ? (next as (now: T) => T)(s.now) : next;
      return { past: merge && s.past.length ? s.past : [...s.past, s.now].slice(-LIMIT), now, future: [] };
    });
  }, []);
  const undo = useCallback(() => {
    last.current.tag = "";
    setH((s) => (s.past.length ? { past: s.past.slice(0, -1), now: s.past[s.past.length - 1], future: [s.now, ...s.future] } : s));
  }, []);
  const redo = useCallback(() => {
    last.current.tag = "";
    setH((s) => (s.future.length ? { past: [...s.past, s.now], now: s.future[0], future: s.future.slice(1) } : s));
  }, []);
  /** Troca o estado sem criar um passo (depois de publicar ou recarregar). */
  const replace = useCallback((fn: (now: T) => T) => setH((s) => ({ ...s, now: fn(s.now) })), []);

  return { now: h.now, set, undo, redo, replace, canUndo: h.past.length > 0, canRedo: h.future.length > 0 };
}
