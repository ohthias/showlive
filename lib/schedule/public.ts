import { allVenues, clocked, project, sortDays } from "./schedule";
import { hhmm } from "./time";
import type { EventDay, ItemType, Kind, LogEntry, ScheduleConfig, ScheduleState, StoredStatus } from "./types";

/**
 * O que sai do hub: só campos escolhidos um a um. Observações internas,
 * responsáveis, conflitos, justificativas e quem editou nunca entram aqui.
 */

export interface PublicItem {
  id: string;
  type: ItemType;
  kind: Kind;
  trackId: string;
  dayId: string;
  parentId: string | null;
  title: string;
  description: string | null;
  start: number;
  end: number;
  /** Instantes, para comparar com o relógio sem depender do fuso do aparelho. */
  from: number;
  to: number;
  venues: string[];
  category: string | null;
  teams: string[];
  status: StoredStatus;
  statusNote: string | null;
  delay: number;
  /** Partida ou sessão: o andamento vem do resultado, não do relógio. */
  tracked: boolean;
}

export interface PublicChange {
  at: number;
  title: string;
  text: string;
}

export interface PublicSchedule {
  timezone: string;
  flow: ScheduleConfig["flow"];
  days: EventDay[];
  tracks: { id: string; name: string }[];
  items: PublicItem[];
  changes: PublicChange[];
  updatedAt: number;
}

const CHANGE_WINDOW = 48 * 3_600_000;

/** `everything` inclui o que é interno: só para a folha impressa pela organização. */
export function publicSchedule(state: ScheduleState, log: LogEntry[], updatedAt: number, since: number | null, everything = false): PublicSchedule {
  const { config } = state;
  const tracks = config.tracks.filter((t) => everything || t.visibility === "public");
  const shown = new Set(tracks.map((t) => t.id));
  const venueName = new Map(allVenues(state).map((v) => [v.id, v.name]));
  const teams = new Map(state.teams.map((t) => [t.id, t.number ? `${t.name} #${t.number}` : t.name]));
  const entries = project(state).filter((e) => (everything || e.public) && shown.has(e.trackId) && e.dayId !== null && e.start !== null && e.end !== null);
  const at = new Map(clocked(entries, config).map((c) => [c.id, c]));
  const ids = new Set(entries.map((e) => e.id));

  const items = entries
    .map((e): PublicItem => ({
      id: e.id,
      type: e.type,
      kind: e.kind,
      trackId: e.trackId,
      dayId: e.dayId!,
      parentId: e.parentId && ids.has(e.parentId) ? e.parentId : null,
      title: e.title,
      description: e.description,
      start: e.start!,
      end: e.end!,
      from: at.get(e.id)!.from!,
      to: at.get(e.id)!.to!,
      venues: e.venues.flatMap((v) => venueName.get(v) ?? []),
      category: e.category,
      teams: e.teamIds.flatMap((t) => teams.get(t) ?? []),
      status: e.status,
      statusNote: e.statusNote,
      delay: e.delay,
      tracked: e.source !== "item",
    }))
    .sort((a, b) => a.from - b.from || b.to - a.to);

  return {
    timezone: config.timezone,
    flow: config.flow,
    days: sortDays(config.days),
    tracks: tracks.filter((t) => t.source === "manual" || items.some((i) => i.trackId === t.id)).map((t) => ({ id: t.id, name: t.name })),
    items,
    changes: publicChanges(items, log, config, updatedAt, since),
    updatedAt,
  };
}

/** Avisos de mudança: só de atividades que o público vê, e só depois de publicado. */
function publicChanges(items: PublicItem[], log: LogEntry[], config: ScheduleConfig, now: number, since: number | null): PublicChange[] {
  if (since === null) return [];
  const byId = new Map(items.map((i) => [i.id, i]));
  const dayLabel = new Map(config.days.map((d) => [d.id, `${d.date.slice(8)}/${d.date.slice(5, 7)}`]));
  const seen = new Set<string>();
  const out: PublicChange[] = [];
  for (const l of [...log].sort((a, b) => b.id - a.id)) {
    if (out.length >= 8 || !l.itemId || l.at < since || l.at < now - CHANGE_WINDOW || seen.has(l.itemId)) continue;
    const item = byId.get(l.itemId);
    if (!item) continue;
    const c = l.changes;
    let text = "";
    if (c.status?.[1] === "cancelled") text = "cancelada";
    else if (c.status?.[1] === "suspended") text = "suspensa";
    else if (l.action === "create") continue;
    else if (c.dayId && typeof c.dayId[0] === "string") text = `mudou para ${dayLabel.get(item.dayId)}, às ${hhmm(item.start)}`;
    else if (c.start && typeof c.start[0] === "number") text = `mudou de ${hhmm(c.start[0])} para ${hhmm(item.start)}`;
    else if (c.end && typeof c.end[0] === "number") text = `agora termina às ${hhmm(item.end)}`;
    else if (c.venues) text = item.venues.length ? `agora em ${item.venues.join(", ")}` : "";
    // Mudou e voltou ao que era: não há o que avisar.
    if (!text || (c.start && c.start[0] === item.start && !c.dayId && !c.status)) continue;
    seen.add(l.itemId);
    out.push({ at: l.at, title: item.title, text });
  }
  return out;
}

/** Recorte para o telão: das últimas 12 h às próximas 36 h, no máximo 80 linhas. */
export function screenSchedule(p: PublicSchedule, now: number) {
  return {
    flow: p.flow,
    timezone: p.timezone,
    items: p.items
      .filter((i) => i.type !== "block" && i.to > now - 12 * 3_600_000 && i.from < now + 36 * 3_600_000)
      .slice(0, 80)
      .map((i) => ({ id: i.id, type: i.type, title: i.title, from: i.from, to: i.to, start: i.start, venues: i.venues, status: i.status, delay: i.delay, tracked: i.tracked })),
  };
}
export type ScreenSchedule = ReturnType<typeof screenSchedule> & { slug: string };

/* ----------------------------------------------------------- calendário */

export const icsText = (v: string) => v.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
export const icsDate = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");
/** Linhas de iCalendar têm no máximo 75 bytes; o resto continua na seguinte. */
export function fold(line: string) {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = "";
  let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > 73) {
      out.push(cur);
      cur = " ";
      size = 1;
    }
    cur += ch;
    size += n;
  }
  return [...out, cur].join("\r\n");
}

/** Arquivo .ics para a agenda do celular ou do computador. */
export function toIcs(p: PublicSchedule, eventName: string, url: string, filter: (i: PublicItem) => boolean = () => true): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//RoboStage//ShowLive//PT-BR", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${icsText(eventName)}`];
  for (const i of p.items) {
    if (i.type === "block" || !filter(i)) continue;
    const details = [i.description, i.teams.length ? `Equipes: ${i.teams.join(", ")}` : null, i.statusNote].filter(Boolean).join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${i.id.replace(":", "-")}@showlive.robostage.com.br`,
      `DTSTAMP:${icsDate(p.updatedAt)}`,
      `DTSTART:${icsDate(i.from)}`,
      `DTEND:${icsDate(i.to)}`,
      `SUMMARY:${icsText(i.title)}`,
      ...(i.venues.length ? [`LOCATION:${icsText(i.venues.join(", "))}`] : []),
      ...(details ? [`DESCRIPTION:${icsText(details)}`] : []),
      `STATUS:${i.status === "cancelled" ? "CANCELLED" : "CONFIRMED"}`,
      `URL:${url}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
