/** Datas e horários do cronograma. Funções puras, sem depender do fuso do aparelho. */

export const DEFAULT_TIMEZONE = "America/Sao_Paulo";
export const DAY_MIN = 1440;

export const TIMEZONES: { id: string; label: string }[] = [
  { id: "America/Sao_Paulo", label: "Brasília (GMT-3)" },
  { id: "America/Noronha", label: "Fernando de Noronha (GMT-2)" },
  { id: "America/Manaus", label: "Manaus (GMT-4)" },
  { id: "America/Cuiaba", label: "Cuiabá (GMT-4)" },
  { id: "America/Rio_Branco", label: "Rio Branco (GMT-5)" },
  { id: "Europe/Lisbon", label: "Lisboa" },
  { id: "UTC", label: "UTC" },
];

export function isTimezone(tz: unknown): tz is string {
  if (typeof tz !== "string" || !tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(tz: string) {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(tz, f);
  }
  return f;
}

/** Instante → data e minutos no fuso do evento. */
export function toWall(ms: number, tz: string): { date: string; min: number } {
  const p: Record<string, string> = {};
  for (const part of formatter(tz).formatToParts(ms)) p[part.type] = part.value;
  return { date: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}

/** Data e minutos no fuso do evento → instante. */
export function toInstant(date: string, min: number, tz: string): number {
  const guess = Date.parse(`${date}T00:00:00Z`) + min * 60_000;
  const offset = (t: number) => {
    const w = toWall(t, tz);
    return Date.parse(`${w.date}T00:00:00Z`) + w.min * 60_000 - Math.floor(t / 60_000) * 60_000;
  };
  // Duas passadas: a segunda acerta os dias em que o horário de verão muda.
  const first = guess - offset(guess);
  return guess - offset(first);
}

export function isDate(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function hhmm(min: number | null | undefined): string {
  if (min === null || min === undefined) return "--:--";
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

/** Valor para <input type="time">, que não aceita 24:00. */
export const timeValue = (min: number) => hhmm(Math.min(min, DAY_MIN - 1));

/** "08:30" → 510. "24:00" é aceito como fim do dia. */
export function parseHhmm(v: string): number | null {
  const m = v.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const n = Number(m[1]) * 60 + Number(m[2]);
  return Number(m[2]) < 60 && n <= DAY_MIN ? n : null;
}

export function duration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}h${m ? String(m).padStart(2, "0") : ""}` : `${m} min`;
}

const part = (date: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("pt-BR", { ...o, timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
/** "sáb., 12/03" */
export const shortDate = (date: string) => part(date, { weekday: "short", day: "2-digit", month: "2-digit" });
/** "sábado, 12 de março" */
export const longDate = (date: string) => part(date, { weekday: "long", day: "numeric", month: "long" });
export const monthName = (date: string) => part(date, { month: "long", year: "numeric" });
export const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();

export const PERIODS = [
  { id: "morning", label: "Manhã", from: 0, to: 720 },
  { id: "afternoon", label: "Tarde", from: 720, to: 1080 },
  { id: "evening", label: "Noite", from: 1080, to: DAY_MIN + 1 },
] as const;
