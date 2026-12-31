import type { Op } from "@/lib/schedule/ops";
import { hourOf, minutesText, today, venueHealth } from "./health";
import { staleEntries, type QueueRow } from "./queue";
import type { OpsData } from "./types";

/**
 * Assistente (puro): regras sobre os dados do evento, sem adivinhar. Cada
 * sugestão mostra o número que a motivou e nunca se aplica sozinha.
 */
export interface Option {
  id: string;
  label: string;
  detail: string;
  /** Muda o cronograma, depois de a pessoa ver o efeito e confirmar. */
  op?: Op;
  href?: string;
}
export interface Insight {
  id: string;
  level: "now" | "soon" | "note";
  title: string;
  why: string;
  options: Option[];
}

const MIN = 60_000;
const round5 = (n: number) => Math.max(5, Math.round(n / 5) * 5);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function insights(d: OpsData, queue: QueueRow[]): Insight[] {
  const out: Insight[] = [];
  const base = `/hub/${d.event.id}`;
  const old = staleEntries(d);
  const day = today(d).filter((e) => !old.includes(e));
  const venues = venueHealth(d);
  const hour = (ms: number) => hourOf(ms, d.timezone);
  const openAt = (id: string) =>
    day.filter((e) => e.venueIds.includes(id) && !e.isBreak && !["done", "cancelled", "suspended"].includes(e.status)).sort((a, b) => a.from! - b.from!);
  /** Outro local do mesmo tipo, de pé e livre naquele intervalo. */
  const freeVenue = (id: string, from: number, to: number) => {
    const kind = venues.find((v) => v.id === id)?.kind;
    return venues.find(
      (v) =>
        v.id !== id &&
        v.kind === kind &&
        v.state !== "down" &&
        v.behind < 5 &&
        !day.some((e) => e.venueIds.includes(v.id) && e.status !== "done" && e.status !== "cancelled" && e.from! < to && from < e.to!),
    );
  };

  for (const v of venues) {
    const list = openAt(v.id);
    if (v.state === "down" && list.length) {
      const e = list[0];
      const start = Math.max(e.from!, d.now);
      const spare = e.movable ? freeVenue(v.id, start, start + (e.to! - e.from!)) : undefined;
      const options: Option[] = [];
      if (spare && d.hasSchedule)
        options.push({
          id: "move",
          label: `Levar ${e.title} para ${spare.name}`,
          detail: `${spare.name} está livre nesse horário`,
          op: venueOp(e.id, v.id, spare.id),
        });
      if (e.movable && d.hasSchedule)
        options.push({
          id: "delay",
          label: `Adiar ${v.name} em 15 min`,
          detail: "Empurra tudo o que falta neste local",
          op: { op: "delay", id: e.id, min: 15, cascade: "venue", keepBreaks: true, extend: false },
        });
      out.push({
        id: `down:${v.id}`,
        level: "now",
        title: `${v.name} está parada com ${plural(list.length, "compromisso", "compromissos")} pela frente`,
        why: `${v.note ? `${v.note}. ` : ""}O próximo é ${e.title}, previsto para ${hour(e.from!)}.`,
        options,
      });
      continue;
    }
    if (v.behind >= 5 && list.length) {
      const min = round5(v.behind);
      const e = list[0];
      const target = list.find((x) => x.from! > d.now) ?? e;
      const spare = target.movable ? freeVenue(v.id, target.from!, target.to!) : undefined;
      const lastEnd = Math.max(...list.map((x) => x.to!)) + v.behind * MIN;
      const options: Option[] = [];
      if (e.movable && d.hasSchedule)
        options.push({
          id: "delay",
          label: `Adiar ${v.name} em ${min} min`,
          detail: "O horário publicado volta a bater com o real",
          op: { op: "delay", id: e.id, min, cascade: "venue", keepBreaks: true, extend: false },
        });
      if (spare && d.hasSchedule)
        options.push({
          id: "move",
          label: `Levar ${target.title} para ${spare.name}`,
          detail: `Tira uma da fila: ${spare.name} está livre às ${hour(target.from!)}`,
          op: venueOp(target.id, v.id, spare.id),
        });
      out.push({
        id: `behind:${v.id}`,
        level: v.behind >= 15 ? "now" : "soon",
        title: `${v.name} está ${minutesText(v.behind)} atrás do cronograma`,
        why: `Faltam ${plural(list.length, "compromisso", "compromissos")}. Nesse ritmo o último termina perto das ${hour(lastEnd)}.`,
        options,
      });
    }
  }

  for (const r of queue) {
    if (r.swap) {
      const who = r.teams.filter((t) => t.state === "absent" || t.state === "not_arrived" || t.state === "busy").map((t) => t.name);
      out.push({
        id: `swap:${r.id}`,
        level: "now",
        title: `${r.title} pode trocar de lugar com ${r.swap.title}`,
        why: `${who.join(", ")} ${who.length === 1 ? "não está pronta" : "não estão prontas"} e as equipes de ${r.swap.title} estão livres.`,
        options: d.hasSchedule
          ? [{ id: "swap", label: "Trocar os horários", detail: `${r.title} vai para ${hour(r.swap.from)}`, op: { op: "swap", a: r.id, b: r.swap.id } }]
          : [{ id: "queue", label: "Abrir a fila", detail: "", href: `${base}/fila` }],
      });
    }
    const clash = r.teams.find((t) => t.clash?.overlap && !t.clash.now);
    if (clash && r.from !== null && r.from <= clash.clash!.from)
      out.push({
        id: `clash:${r.id}:${clash.id}`,
        level: r.inMin !== null && r.inMin < 30 ? "now" : "soon",
        title: `${clash.name} tem dois compromissos às ${hour(Math.max(r.from, clash.clash!.from))}`,
        why: `${r.title} e ${clash.clash!.title} se sobrepõem.`,
        options: [{ id: "open", label: "Resolver no cronograma", detail: "", href: `${base}/cronograma` }],
      });
  }

  if (old.length)
    out.push({
      id: "stale",
      level: "soon",
      title: `${plural(old.length, "horário passou", "horários passaram")} há mais de 1h30 sem registro`,
      why: `${old
        .slice(0, 3)
        .map((e) => e.title)
        .join(", ")}${old.length > 3 ? " e outros" : ""}. Enquanto ninguém marca, os atrasos deles ficam fora da conta.`,
      options: [{ id: "open", label: "Marcar no cronograma", detail: "", href: `${base}/cronograma` }],
    });

  // O dia cabe no horário?
  const rest = day.filter((e) => !e.isBreak && !["done", "cancelled", "suspended"].includes(e.status));
  if (d.closesAt && rest.length) {
    const worst = rest
      .map((e) => ({ e, end: e.to! + Math.max(0, ...e.venueIds.map((id) => venues.find((v) => v.id === id)?.behind ?? 0)) * MIN }))
      .sort((a, b) => b.end - a.end)[0];
    if (worst.end > d.closesAt)
      out.push({
        id: "close",
        level: "soon",
        title: `O dia deve passar do encerramento em ${Math.round((worst.end - d.closesAt) / MIN)} min`,
        why: `${worst.e.title} terminaria às ${hour(worst.end)}; o encerramento é às ${hour(d.closesAt)}.`,
        options: [{ id: "open", label: "Rever o cronograma", detail: "", href: `${base}/cronograma` }],
      });
  }

  // O mesmo problema se repetindo no mesmo lugar.
  const repeat = new Map<string, number>();
  for (const c of [...d.helpClosed, ...d.help]) repeat.set(`${c.caller}|${c.kindLabel}`, (repeat.get(`${c.caller}|${c.kindLabel}`) ?? 0) + 1);
  for (const [k, n] of repeat) {
    if (n < 3) continue;
    const [caller, kind] = k.split("|");
    out.push({
      id: `repeat:${k}`,
      level: "note",
      title: `${caller} já chamou ${n} vezes por “${kind.toLowerCase()}”`,
      why: "Vale olhar a causa em vez de atender um por um.",
      options: [{ id: "open", label: "Ver chamados", detail: "", href: `${base}/chamados` }],
    });
  }
  if (d.pending.oldest && d.now - d.pending.oldest > 10 * MIN)
    out.push({
      id: "approve",
      level: "soon",
      title: `${plural(d.pending.count, "resultado espera", "resultados esperam")} aprovação há mais de 10 min`,
      why: "Enquanto isso, a classificação do público está desatualizada.",
      options: [{ id: "open", label: "Conferir e aprovar", detail: "", href: `${base}#esperando` }],
    });
  const byTeam = new Map<string, number>();
  for (const c of d.conduct ?? []) byTeam.set(c.about, (byTeam.get(c.about) ?? 0) + 1);
  for (const [about, n] of byTeam)
    if (n >= 2 && d.teams.some((t) => t.name === about))
      out.push({
        id: `conduct:${about}`,
        level: "note",
        title: `${about} tem ${n} ocorrências de conduta`,
        why: "Uma conversa com o técnico pode evitar a próxima.",
        options: [{ id: "open", label: "Ver ocorrências", detail: "", href: `${base}/conduta` }],
      });

  const rank = { now: 0, soon: 1, note: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

const venueOp = (id: string, from: string, to: string): Op => ({ op: "venue", id, from, to });

/* ---------------------------------------------------------- relatório */

/** Texto do momento, pronto para colar no grupo da organização ou guardar. */
export function report(d: OpsData, queue: QueueRow[], list: Insight[]): string {
  const hour = (ms: number) => hourOf(ms, d.timezone);
  const day = today(d);
  const venues = venueHealth(d);
  const done = day.filter((e) => e.status === "done" && !e.isBreak).length;
  const total = day.filter((e) => e.status !== "cancelled" && !e.isBreak).length;
  const cancelled = day.filter((e) => e.status === "cancelled" || e.status === "suspended");
  const answered = d.helpClosed.filter((c) => c.minutes !== null).map((c) => c.minutes!);
  const kinds = new Map<string, number>();
  for (const c of [...d.helpClosed, ...d.help]) kinds.set(c.kindLabel, (kinds.get(c.kindLabel) ?? 0) + 1);
  const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: d.timezone }).format(d.now);
  const block = (title: string, lines: string[]) => (lines.length ? [`## ${title}`, ...lines.map((l) => `- ${l}`), ""] : []);
  return [
    `# ${d.event.name}`,
    `Relatório operacional de ${date}, às ${hour(d.now)}`,
    "",
    ...block("Andamento", [
      ...(total ? [`${done} de ${total} compromissos de hoje concluídos`] : []),
      ...(d.progress.total ? [`${d.progress.label}: ${d.progress.done} de ${d.progress.total}`] : []),
      ...(d.arrived ? [`${d.arrived.length} de ${d.teams.length} equipes credenciadas`] : [`${d.teams.length} equipes inscritas`]),
      ...(d.pending.count ? [`${plural(d.pending.count, "resultado aguarda", "resultados aguardam")} aprovação`] : []),
    ]),
    ...block(
      "Locais",
      venues
        .filter((v) => v.tone === "down" || v.behind >= 5 || v.state)
        .map(
          (v) =>
            `${v.name}: ${v.state === "down" ? "parada" : v.behind >= 5 ? `${minutesText(v.behind)} de atraso` : "pede atenção"}${v.note ? ` (${v.note})` : ""}`,
        ),
    ),
    ...block("Equipes ausentes na chamada", [
      ...new Set(queue.flatMap((r) => r.teams.filter((t) => t.state === "absent").map((t) => `${t.name}, em ${r.title}`))),
    ]),
    ...block(
      "Cancelados ou suspensos",
      cancelled.map((e) => e.title),
    ),
    ...block("Chamados", [
      ...[...kinds].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}: ${n}`),
      ...(answered.length ? [`Tempo médio até alguém assumir: ${Math.round(answered.reduce((a, b) => a + b, 0) / answered.length)} min`] : []),
      ...(d.help.length ? [`${plural(d.help.length, "chamado aberto", "chamados abertos")} agora`] : []),
    ]),
    // Sem nomes: o relatório circula em grupo.
    ...block("Conduta", d.conduct?.length ? [`${plural(d.conduct.length, "ocorrência registrada", "ocorrências registradas")}`] : []),
    ...block(
      "Sugestões em aberto",
      list.filter((i) => i.level !== "note").map((i) => `${i.title}. ${i.why}`),
    ),
  ]
    .join("\n")
    .trim();
}
