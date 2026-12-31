import { and, asc, eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { activity, judgingSessions, matches, recapNotes, rubricEvaluations, rubrics, scores, teams, type EventRow, type ScoreResponses } from "@/db/schema";
import { allCriteria } from "../judging/rubric";
import { missionUse } from "./missions";
import { isArea, NOTE_KINDS, type NoteKind, type RecapInput, type RecapMatch, type RecapNote } from "./recap";

/**
 * Junta o que ficou registrado no evento. Cronograma, credenciamento e
 * chamados são recursos opcionais: a consulta é em SQL direto e só acontece se
 * a tabela existir, então o resumo funciona em qualquer combinação deles.
 */

const TZ = "America/Sao_Paulo";
const rowsOf = async <T>(db: Db, q: ReturnType<typeof sql>) => ((await db.execute(q)) as unknown as { rows: T[] }).rows;
const ms = (v: unknown) => (v === null || v === undefined ? null : Number(v));

const HELP_LABEL: Record<string, string> = { referee: "Dúvida de regra", tech: "Problema técnico", supplies: "Falta material", health: "Saúde ou segurança", other: "Outro pedido" };

type Collected = Omit<RecapInput, "format" | "teams" | "rounds">;

export async function collect(db: Db, event: EventRow): Promise<Collected> {
  const id = event.id;
  const alliance = event.format === "alliance";
  const [has] = await rowsOf<{ sched: boolean; checkin: boolean; help: boolean }>(
    db,
    sql`SELECT to_regclass('schedule_items') IS NOT NULL AS sched, to_regclass('team_checkins') IS NOT NULL AS checkin, to_regclass('help_calls') IS NOT NULL AS help`,
  );
  const [scoreRows, matchRows, teamRows, log, rubricRows, sheetRows, absent, sched, checkins, calls] = await Promise.all([
    alliance ? Promise.resolve([]) : db.select().from(scores).where(eq(scores.eventId, id)),
    alliance ? db.select().from(matches).where(eq(matches.eventId, id)).orderBy(asc(matches.number)) : Promise.resolve([]),
    db.select({ id: teams.id, name: teams.name }).from(teams).where(eq(teams.eventId, id)),
    db.select().from(activity).where(eq(activity.eventId, id)).orderBy(asc(activity.id)),
    db.select().from(rubrics).where(eq(rubrics.eventId, id)).orderBy(asc(rubrics.position)),
    db.select().from(rubricEvaluations).where(eq(rubricEvaluations.eventId, id)),
    db.select({ name: teams.name }).from(judgingSessions).innerJoin(teams, eq(teams.id, judgingSessions.teamId)).where(and(eq(judgingSessions.eventId, id), eq(judgingSessions.status, "absent"))),
    has.sched ? loadSchedule(db, id) : Promise.resolve({ timezone: TZ, items: [] }),
    has.checkin ? loadCheckins(db, id) : Promise.resolve(null),
    has.help
      ? rowsOf<{ caller: string; kind: string; note: string; status: string; created: unknown; taken: unknown }>(
          db,
          sql`SELECT caller_label AS caller, kind, note, status, extract(epoch from created_at) * 1000 AS created, extract(epoch from taken_at) * 1000 AS taken FROM help_calls WHERE event_id = ${id}::uuid ORDER BY created_at`,
        )
      : Promise.resolve([]),
  ]);

  // Zerar as notas apaga os testes de antes: as correções daquela fase também não contam.
  const reset = log.findLastIndex((a) => a.kind === "scores_reset");
  const acts = log.slice(reset + 1).map((a) => ({ kind: a.kind, at: a.createdAt.getTime(), ...a.payload }));
  const team = new Map(teamRows.map((t) => [t.id, t.name]));
  const nameOf = (tid: string) => team.get(tid) ?? "Equipe removida";

  // O horário da partida é o do primeiro lançamento depois da última repetição.
  const doneAt = new Map<string, number>();
  for (const a of acts) {
    const again = a.kind === "message" && a.message?.match(/^(.+) será repetida$/)?.[1];
    if (again) doneAt.delete(again);
    if ((a.kind === "match" || a.kind === "match_pending") && a.round && !doneAt.has(a.round)) doneAt.set(a.round, a.at);
  }
  const side = (slots: { teamId: string }[], r: { score: number; penalty: number } | null | undefined) => (r ? { teams: slots.map((s) => nameOf(s.teamId)), score: r.score, penalty: r.penalty } : null);
  const flagged = (flags: Record<string, string> | undefined, f: string) => Object.entries(flags ?? {}).filter(([, v]) => v === f).map(([t]) => nameOf(t));
  const recapMatches: RecapMatch[] = matchRows.map((m) => ({
    number: m.number,
    at: m.scheduledAt?.getTime() ?? null,
    doneAt: m.result ? (doneAt.get(`Q${m.number}`) ?? m.updatedAt.getTime()) : null,
    final: m.status === "final",
    confirmed: m.confirmedByTeams,
    by: m.submittedByLabel ?? "",
    red: side(m.red, m.result?.red),
    blue: side(m.blue, m.result?.blue),
    noshow: flagged(m.result?.flags, "noshow"),
    dq: flagged(m.result?.flags, "dq"),
  }));

  const sheets = alliance
    ? matchRows.flatMap((m) => (m.status === "final" && m.result ? [m.result.red.responses, ...(m.result.blue ? [m.result.blue.responses] : [])] : []))
    : scoreRows.filter((s) => s.status === "approved").map((s) => s.responses);

  return {
    timezone: sched.timezone,
    scores: scoreRows.map((s) => ({ teamId: s.teamId, roundId: s.roundId, points: s.points, at: s.createdAt.getTime(), by: s.submittedByLabel, confirmed: s.confirmedByTeam, pending: s.status === "pending" })),
    matches: alliance ? recapMatches : null,
    missions: missionUse(event, sheets as ScoreResponses[]),
    activity: acts,
    rubrics: rubricRows.map((r) => ({ id: r.id, name: r.name, criteria: allCriteria(r.definition).map((c) => ({ id: c.id, label: c.label })), max: Math.max(0, ...r.definition.levels.map((l) => l.value)) })),
    sheets: sheetRows.map((s) => ({ teamId: s.teamId, rubricId: s.rubricId, percent: s.maxTotal > 0 ? (s.total / s.maxTotal) * 100 : 0, scores: s.scores, submitted: s.status === "submitted" })),
    absentSessions: absent.map((a) => a.name),
    schedule: sched.items,
    checkins,
    calls: calls.map((c) => ({ caller: c.caller, kind: HELP_LABEL[c.kind] ?? HELP_LABEL.other, note: c.note, status: c.status, createdAt: ms(c.created)!, takenAt: ms(c.taken) })),
  };
}

async function loadSchedule(db: Db, id: string): Promise<{ timezone: string; items: RecapInput["schedule"] }> {
  const [row] = await rowsOf<{ tz: string | null }>(db, sql`SELECT config->>'timezone' AS tz FROM event_schedule WHERE event_id = ${id}::uuid`);
  const timezone = validZone(row?.tz) ? row!.tz! : TZ;
  const items = await rowsOf<{ title: string; status: string; delay: number; note: string | null; type: string; from: unknown; to: unknown }>(
    db,
    sql`SELECT i.title, i.status, i.delay_min AS delay, i.status_note AS note, i.type,
        extract(epoch from ((d->>'date')::timestamp + make_interval(mins => i.start_min)) AT TIME ZONE ${timezone}) * 1000 AS "from",
        extract(epoch from ((d->>'date')::timestamp + make_interval(mins => i.end_min)) AT TIME ZONE ${timezone}) * 1000 AS "to"
      FROM schedule_items i
      JOIN event_schedule s ON s.event_id = i.event_id
      LEFT JOIN LATERAL jsonb_array_elements(s.config->'days') d ON d->>'id' = i.day_id
      WHERE i.event_id = ${id}::uuid AND i.type <> 'block'
      ORDER BY 6 NULLS LAST`,
  );
  return { timezone, items: items.map((i) => ({ title: i.title, status: i.status, delay: Number(i.delay), note: i.note, isBreak: i.type === "break", from: ms(i.from), to: ms(i.to) })) };
}

function validZone(tz: string | null | undefined) {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat("pt-BR", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

async function loadCheckins(db: Db, id: string): Promise<RecapInput["checkins"]> {
  const [conf] = await rowsOf<{ steps: { id: string; label: string }[] }>(db, sql`SELECT steps FROM event_checkin WHERE event_id = ${id}::uuid`);
  // Sem ajuste salvo, valem os itens padrão do credenciamento.
  const steps = conf?.steps ?? [
    { id: "forms", label: "Autorizações entregues" },
    { id: "kit", label: "Kit e crachás entregues" },
    { id: "robot", label: "Robô inspecionado" },
  ];
  const rows = await rowsOf<{ name: string; arrived: unknown; people: number | null; done: Record<string, boolean> | null }>(
    db,
    sql`SELECT t.name, extract(epoch from c.arrived_at) * 1000 AS arrived, c.people, c.done FROM teams t LEFT JOIN team_checkins c ON c.team_id = t.id WHERE t.event_id = ${id}::uuid ORDER BY t.name`,
  );
  return rows.map((r) => ({ name: r.name, arrivedAt: ms(r.arrived), people: r.people, pending: steps.filter((s) => !r.done?.[s.id]).map((s) => s.label) }));
}

/* ----------------------------------------------------------- anotações */

export async function loadNotes(db: Db, eventId: string): Promise<RecapNote[]> {
  const rows = await db.select().from(recapNotes).where(eq(recapNotes.eventId, eventId)).orderBy(asc(recapNotes.createdAt));
  return rows.map((r) => ({ id: r.id, area: isArea(r.area) ? r.area : "geral", kind: Object.hasOwn(NOTE_KINDS, r.kind) ? (r.kind as NoteKind) : "next", text: r.text, by: r.byLabel }));
}
