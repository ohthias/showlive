import type { LiveMatch, LiveScore, LiveSnapshot } from "@/lib/live/live-types";
import type { OutboxItem } from "./types";

/**
 * Caixa de saída da mesa: um registro por envio no localStorage, para duas
 * abas não sobrescreverem uma à outra. Nada sai daqui sem resposta do servidor.
 */
const PREFIX = "showlive:fila:";
const keyOf = (eventId: string, id: string) => `${PREFIX}${eventId}:${id}`;
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

export function readOutbox(store: Store, eventId: string): OutboxItem[] {
  const out: OutboxItem[] = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (!k?.startsWith(`${PREFIX}${eventId}:`)) continue;
    try {
      const v = JSON.parse(store.getItem(k)!);
      if (v?.id && v?.payload) out.push(v);
    } catch {
      // Registro ilegível fica onde está: apagar poderia perder uma nota.
    }
  }
  return out.sort((a, b) => a.madeAt - b.madeAt);
}
/** Lança se o aparelho não guardou: quem chama mantém a súmula aberta. */
export function putOutbox(store: Store, eventId: string, item: OutboxItem) {
  const k = keyOf(eventId, item.id);
  store.setItem(k, JSON.stringify(item));
  if (store.getItem(k) === null) throw new Error("não guardou");
}
export const dropOutbox = (store: Store, eventId: string, id: string) => store.removeItem(keyOf(eventId, id));

/** O que está guardado já conta como feito nesta mesa, para ninguém avaliar duas vezes. */
export function withOutbox(s: LiveSnapshot, items: OutboxItem[]): LiveSnapshot {
  if (!items.length) return s;
  const scores: LiveScore[] = [...s.scores];
  let matches: LiveMatch[] = s.matches;
  for (const i of items) {
    const p = i.payload;
    if (p.kind === "score") {
      if (!scores.some((x) => x.teamId === p.teamId && x.roundId === p.roundId))
        scores.push({ teamId: p.teamId, roundId: p.roundId, points: i.points, at: i.madeAt, pending: true });
    } else matches = matches.map((m) => (m.id === p.matchId && m.status === "scheduled" ? { ...m, status: "pending" as const, updated: i.madeAt } : m));
  }
  return { ...s, scores, matches };
}
