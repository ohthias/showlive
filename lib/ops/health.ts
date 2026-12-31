import { queueTotals, staleEntries, type QueueRow } from "./queue";
import type { OpsData, OpsEntry, Station, VenueInfo } from "./types";

/** Saúde operacional (pura): o que está de pé, o que atrasou e o que espera alguém. */

const MIN = 60_000;
/** A mesa dá sinal a cada 30 s; depois disto ela conta como fora do ar. */
export const ONLINE_MS = 90_000;
export const hourOf = (ms: number, timeZone: string) => new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone }).format(ms);
export const minutesText = (n: number) => (n < 60 ? `${n} min` : `${Math.floor(n / 60)}h${n % 60 ? String(n % 60).padStart(2, "0") : ""}`);
export const isOnline = (s: Pick<Station, "seenAt">, now: number) => s.seenAt !== null && now - s.seenAt < ONLINE_MS;

export type VenueTone = "down" | "attention" | "running" | "idle";
export interface VenueHealth extends VenueInfo {
  tone: VenueTone;
  current: OpsEntry | null;
  next: OpsEntry | null;
  /** Minutos atrás do cronograma (0 = em dia). */
  behind: number;
  /** Mesa ou sala ligada a este local: null quando não dá para saber. */
  online: boolean | null;
}

const settled = (e: OpsEntry) => e.status === "done" || e.status === "cancelled";

/** Compromissos do dia de agora (com folga para eventos que viram a noite). */
export const today = (d: OpsData) => d.entries.filter((e) => e.from !== null && Math.abs(e.from - d.now) < 14 * 3_600_000);

export function venueHealth(d: OpsData): VenueHealth[] {
  const stale = new Set(staleEntries(d).map((e) => e.id));
  const day = today(d).filter((e) => !stale.has(e.id));
  return d.venues.map((v) => {
    const mine = day.filter((e) => e.venueIds.includes(v.id) && !e.isBreak).sort((a, b) => a.from! - b.from!);
    const current = mine.find((e) => e.status === "running") ?? null;
    const next = mine.find((e) => !settled(e) && e !== current && e.status !== "suspended") ?? null;
    // Atraso que ainda conta: o primeiro que já devia ter resultado, ou um resultado que invadiu o horário do seguinte.
    const last = mine.filter((e) => e.doneAt !== null).sort((a, b) => b.doneAt! - a.doneAt!)[0];
    const pending = mine.find((e) => !settled(e) && e.status !== "suspended");
    const waiting = mine.find((e) => e.status === "late" && e.to! < d.now);
    const behind = Math.max(0, waiting ? Math.round((d.now - waiting.to!) / MIN) : 0, last && pending ? Math.round((last.doneAt! - pending.from!) / MIN) : 0);
    const who = v.id.startsWith("table:") ? `code:${v.id.slice(6)}` : v.id.startsWith("room:") ? v.id : null;
    const station = who ? d.stations.find((s) => s.whoId === who) : undefined;
    const calling = !!who && d.help.some((c) => c.callerId === who);
    const tone: VenueTone =
      v.state === "down" ? "down" : v.state === "attention" || calling || behind >= 5 ? "attention" : current || station?.busy ? "running" : "idle";
    return { ...v, tone, current, next, behind, online: station?.seenAt ? isOnline(station, d.now) : null };
  });
}

export type Level = "ok" | "attention" | "critical";
export interface Problem {
  id: string;
  level: Exclude<Level, "ok">;
  title: string;
  detail: string;
  href: string;
  action: string;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function problems(d: OpsData, queue: QueueRow[]): Problem[] {
  const base = `/hub/${d.event.id}`;
  const out: Problem[] = [];
  const add = (p: Problem) => out.push(p);
  for (const c of d.help) {
    const min = Math.round((d.now - c.at) / MIN);
    const urgent = c.kind === "health" || (!c.taken && min >= 5);
    add({
      id: `help:${c.id}`,
      level: urgent ? "critical" : "attention",
      title: `${c.kindLabel}: ${c.caller}`,
      detail: `${c.note ? `${c.note}. ` : ""}${c.taken ? `${c.taken} está atendendo` : min < 1 ? "Chamou agora" : `Esperando há ${min} min`}`,
      href: `${base}/chamados`,
      action: c.taken ? "Ver" : "Atender",
    });
  }
  for (const v of venueHealth(d)) {
    if (v.state === "down")
      add({
        id: `down:${v.id}`,
        level: "critical",
        title: `${v.name} parada`,
        detail: v.note || "Sem detalhe informado",
        href: `${base}/assistente`,
        action: "Ver opções",
      });
    else if (v.state === "attention")
      add({
        id: `att:${v.id}`,
        level: "attention",
        title: `${v.name} pede atenção`,
        detail: v.note || "Sem detalhe informado",
        href: "#locais",
        action: "Ver",
      });
    if (v.behind >= 5 && v.state !== "down")
      add({
        id: `late:${v.id}`,
        level: v.behind >= 20 ? "critical" : "attention",
        title: `${v.name} atrasada`,
        detail: `${minutesText(v.behind)} atrás do cronograma`,
        href: `${base}/assistente`,
        action: "Ver opções",
      });
  }
  const covered = new Set(
    venueHealth(d)
      .filter((v) => v.behind >= 5 || v.state === "down")
      .map((v) => v.id),
  );
  const old = new Set(staleEntries(d).map((e) => e.id));
  const loose = today(d).filter((e) => !old.has(e.id) && e.status === "late" && !e.isBreak && !e.venueIds.some((v) => covered.has(v)));
  if (loose.length)
    add({
      id: "late",
      level: "attention",
      title: plural(loose.length, "compromisso atrasado", "compromissos atrasados"),
      detail: loose
        .slice(0, 3)
        .map((e) => e.title)
        .join(", "),
      href: `${base}/cronograma`,
      action: "Abrir cronograma",
    });
  const stale = staleEntries(d);
  if (stale.length)
    add({
      id: "stale",
      level: "attention",
      title: `${plural(stale.length, "horário vencido", "horários vencidos")} sem registro`,
      detail: `${stale
        .slice(0, 3)
        .map((e) => e.title)
        .join(", ")}${stale.length > 3 ? " e outros" : ""}. Marque o que aconteceu ou remarque.`,
      href: `${base}/cronograma`,
      action: "Abrir cronograma",
    });
  const q = queueTotals(queue);
  const missing = queue.filter((r) => r.advice === "search").flatMap((r) => r.teams.filter((t) => t.state === "absent" || t.state === "not_arrived"));
  if (missing.length)
    add({
      id: "missing",
      level: "critical",
      title: plural(new Set(missing.map((t) => t.id)).size, "equipe faltando na hora", "equipes faltando na hora"),
      detail: [...new Set(missing.map((t) => t.name))].slice(0, 4).join(", "),
      href: `${base}/fila`,
      action: "Abrir fila",
    });
  if (q.clashes)
    add({
      id: "clash",
      level: "attention",
      title: plural(q.clashes, "equipe em dois lugares", "equipes em dois lugares"),
      detail: "Dois compromissos no mesmo horário",
      href: `${base}/fila`,
      action: "Abrir fila",
    });
  if (d.conflicts.length)
    add({
      id: "offline",
      level: "attention",
      title: plural(d.conflicts.length, "envio sem internet para decidir", "envios sem internet para decidir"),
      detail: "Chegaram depois de outra nota",
      href: "#sincronizacao",
      action: "Decidir",
    });
  if (d.pending.count) {
    const min = d.pending.oldest ? Math.round((d.now - d.pending.oldest) / MIN) : 0;
    add({
      id: "approve",
      level: "attention",
      title: plural(d.pending.count, "resultado para aprovar", "resultados para aprovar"),
      detail: min >= 1 ? `O mais antigo espera há ${min} min` : "Acabou de chegar",
      href: `${base}#esperando`,
      action: "Conferir",
    });
  }
  // Só quem já abriu a tela hoje e sumiu: mesa nunca usada não é problema.
  for (const s of d.stations)
    if (d.event.status === "live" && s.seenAt !== null && !isOnline(s, d.now) && d.now - s.seenAt < 30 * MIN)
      add({
        id: `off:${s.whoId}`,
        level: "attention",
        title: `${s.label} sem conexão`,
        detail: `Último sinal há ${Math.max(1, Math.round((d.now - s.seenAt) / MIN))} min. Os envios ficam guardados no aparelho.`,
        href: "#equipe",
        action: "Ver",
      });
  return out.sort((a, b) => Number(b.level === "critical") - Number(a.level === "critical"));
}

export const overall = (list: Problem[]): Level => (list.some((p) => p.level === "critical") ? "critical" : list.length ? "attention" : "ok");

export function referees(d: OpsData) {
  const online = d.stations.filter((s) => isOnline(s, d.now));
  return { online: online.length, free: online.filter((s) => !s.busy).length, total: d.stations.length, queued: d.stations.reduce((n, s) => n + s.queued, 0) };
}
