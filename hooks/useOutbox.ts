"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { dropOutbox, putOutbox, readOutbox } from "@/lib/offline/outbox";
import { MAX_SYNC, type OutboxItem, type SyncOutcome } from "@/lib/offline/types";

const RETRY_MS = 15_000;

/** Caixa de saída da mesa: guarda no aparelho e envia sozinha quando dá. */
export function useOutbox(eventId: string, connected: boolean, onSynced: () => void) {
  const [items, setItems] = useState<OutboxItem[]>([]);
  const [sending, setSending] = useState(false);
  const [blocked, setBlocked] = useState<string | null>(null);
  const { addToast } = useToast();
  const running = useRef(false);
  const synced = useRef(onSynced);
  synced.current = onSynced;

  const reload = useCallback(() => {
    try {
      setItems(readOutbox(localStorage, eventId));
    } catch {}
  }, [eventId]);
  useEffect(() => {
    reload();
    // Outra aba da mesma mesa enviou ou guardou algo.
    const on = (e: StorageEvent) => (!e.key || e.key.startsWith("showlive:fila:")) && reload();
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, [reload]);

  /** false = o aparelho não conseguiu guardar; a súmula continua aberta. */
  const add = useCallback(
    (item: OutboxItem) => {
      try {
        putOutbox(localStorage, eventId, item);
        reload();
        return true;
      } catch {
        return false;
      }
    },
    [eventId, reload],
  );
  const remove = useCallback(
    (id: string) => {
      dropOutbox(localStorage, eventId, id);
      reload();
    },
    [eventId, reload],
  );

  const sync = useCallback(async () => {
    if (running.current || !navigator.onLine) return;
    const batch = readOutbox(localStorage, eventId).slice(0, MAX_SYNC);
    if (!batch.length) return;
    running.current = true;
    setSending(true);
    try {
      const r = await fetch(`/api/sincronizar/${eventId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: batch }),
        signal: AbortSignal.timeout(30_000),
      });
      const body = (await r.json()) as { results?: SyncOutcome[]; error?: string };
      if (!body.results) return setBlocked(body.error ?? "O servidor não respondeu. Tentando de novo em instantes.");
      setBlocked(null);
      let sent = 0;
      for (const o of body.results) {
        const item = batch.find((i) => i.id === o.id);
        if (!item) continue;
        if (o.status === "waiting") {
          if (item.waiting !== o.message) putOutbox(localStorage, eventId, { ...item, waiting: o.message });
          continue;
        }
        dropOutbox(localStorage, eventId, o.id);
        if (o.status === "applied") sent++;
        else addToast(`${o.message}: já havia outro resultado. A organização recebeu o seu e vai decidir.`, "warning", 10_000);
      }
      if (sent) addToast(sent === 1 ? "O envio guardado chegou." : `${sent} envios guardados chegaram.`, "success", 5000);
      reload();
      synced.current();
    } catch {
      // Ainda sem rede: tudo continua guardado.
    } finally {
      running.current = false;
      setSending(false);
    }
  }, [eventId, addToast, reload]);

  const waiting = items.length > 0;
  useEffect(() => {
    if (!waiting) return;
    void sync();
    const id = setInterval(() => void sync(), RETRY_MS);
    const on = () => void sync();
    window.addEventListener("online", on);
    return () => {
      clearInterval(id);
      window.removeEventListener("online", on);
    };
  }, [waiting, connected, sync]);

  return { items, sending, blocked, add, remove, sync };
}

/** Uma resposta que demora demais num wi-fi ruim conta como sem conexão: o envio é guardado e conferido depois. */
export function withTimeout<T>(send: () => Promise<T>, ms = 12_000): Promise<T> {
  if (!navigator.onLine) return Promise.reject(new Error("offline"));
  return Promise.race([send(), new Promise<never>((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);
}
