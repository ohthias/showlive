import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { eventRegistration, events, teamRegistrations, teams } from "@/db/schema";
import { isLinkSlug, linkSlug } from "@/lib/codes/link-slug";
import { publicConduct } from "@/lib/conduct/store";
import { publishedSlug } from "@/lib/page/store";
import { MAX_TEAMS } from "@/lib/competition/team-list";
import { DEFAULT_FORM } from "./form";
import { closedReason, vacancies, type RegistrationInput, type RegistrationStatus } from "./registration";

export const DEFAULT_REGISTRATION = { open: false, autoApprove: false, maxTeams: null, closesAt: null, info: "", rulesUrl: null, contact: "" };

export async function loadRegistration(db: Db, eventId: string) {
  const [row] = await db.select().from(eventRegistration).where(eq(eventRegistration.eventId, eventId)).limit(1);
  return { ...(row ?? { eventId, slug: null as string | null, ...DEFAULT_REGISTRATION }), form: row?.form ?? DEFAULT_FORM };
}

type Values = Partial<Omit<typeof eventRegistration.$inferInsert, "eventId" | "slug">>;
export async function saveRegistration(db: Db, eventId: string, values: Values) {
  await db
    .insert(eventRegistration)
    .values({ eventId, slug: linkSlug(), ...values })
    .onConflictDoUpdate({ target: eventRegistration.eventId, set: values });
}

/** O que a página pública pode mostrar. Nenhum contato de equipe passa por aqui. */
export async function publicRegistration(db: Db, slug: string, now = Date.now()) {
  if (!isLinkSlug(slug)) return null;
  const [row] = await db
    .select({
      r: eventRegistration,
      event: { id: events.id, name: events.name, status: events.status, startsAt: events.startsAt, location: events.location },
      teams: sql<number>`(select count(*)::int from ${teams} where ${teams.eventId} = ${events.id})`,
      pending: sql<number>`(select count(*)::int from ${teamRegistrations} where ${teamRegistrations.eventId} = ${events.id} and ${teamRegistrations.status} = 'pending')`,
    })
    .from(eventRegistration)
    .innerJoin(events, eq(events.id, eventRegistration.eventId))
    .where(eq(eventRegistration.slug, slug))
    .limit(1);
  if (!row) return null;
  const { r, event } = row;
  const [conduct, pageSlug] = await Promise.all([publicConduct(db, event.id), publishedSlug(db, event.id)]);
  return {
    eventId: event.id,
    name: event.name,
    startsAt: event.startsAt?.toISOString() ?? null,
    location: event.location,
    form: r.form ?? DEFAULT_FORM,
    conduct,
    pageSlug,
    info: r.info,
    rulesUrl: r.rulesUrl,
    contact: r.contact,
    closesAt: r.closesAt?.toISOString() ?? null,
    closed: closedReason(r, event.status, now),
    vacancies: vacancies(r.maxTeams, row.teams, row.pending),
  };
}
export type PublicRegistration = NonNullable<Awaited<ReturnType<typeof publicRegistration>>>;

export type RegisterResult = { ok: true; token: string; status: RegistrationStatus } | { ok: false; reason: "closed" | "duplicate" | "full" };

export async function register(db: Db, eventId: string, data: RegistrationInput): Promise<RegisterResult> {
  const token = linkSlug();
  let status: string;
  try {
    const r = (await db.execute(
      sql`select showlive_register_team(${eventId}::uuid, ${token}, ${JSON.stringify(data)}::jsonb, ${MAX_TEAMS}::int) as status`,
    )) as unknown as { rows: { status: string }[] };
    status = r.rows[0].status;
  } catch (err) {
    // A organização cadastrou o mesmo nome neste instante.
    if (isUnique(err)) return { ok: false, reason: "duplicate" };
    throw err;
  }
  if (status === "closed" || status === "duplicate" || status === "full") return { ok: false, reason: status };
  return { ok: true, token, status: status as RegistrationStatus };
}

export function isUnique(err: unknown) {
  const e = err as { code?: string; cause?: { code?: string } };
  return (e?.code ?? e?.cause?.code) === "23505";
}

/** O pedido pelo endereço secreto da equipe. */
export async function registrationByToken(db: Db, slug: string, token: string) {
  if (!isLinkSlug(slug) || !isLinkSlug(token)) return null;
  const [row] = await db
    .select({
      id: teamRegistrations.id,
      name: teamRegistrations.name,
      status: teamRegistrations.status,
      createdAt: teamRegistrations.createdAt,
      teamId: teamRegistrations.teamId,
    })
    .from(teamRegistrations)
    .innerJoin(eventRegistration, eq(eventRegistration.eventId, teamRegistrations.eventId))
    .where(and(eq(teamRegistrations.token, token), eq(eventRegistration.slug, slug)))
    .limit(1);
  return row ?? null;
}

export const listRegistrations = (db: Db, eventId: string) =>
  db.select().from(teamRegistrations).where(eq(teamRegistrations.eventId, eventId)).orderBy(asc(teamRegistrations.createdAt));

/**
 * Confirma: cria a equipe e marca o pedido na MESMA instrução, então nunca
 * sobra equipe sem pedido nem pedido sem equipe. Repetir não duplica.
 * Lança erro de unicidade se já houver equipe com esse nome.
 */
export async function approveRegistration(db: Db, eventId: string, id: string, by: string): Promise<boolean> {
  const r = (await db.execute(sql`
    WITH t AS (
      INSERT INTO teams (event_id, name, number, organization)
      SELECT r.event_id, r.name, r.number, r.organization FROM team_registrations r
      WHERE r.id = ${id}::uuid AND r.event_id = ${eventId}::uuid AND r.status IN ('pending', 'waitlist', 'rejected')
        AND (SELECT count(*) FROM teams x WHERE x.event_id = ${eventId}::uuid) < ${MAX_TEAMS}::int
      RETURNING id
    )
    UPDATE team_registrations SET status = 'approved', team_id = (SELECT id FROM t), decided_by_label = ${by}, decided_at = now()
    WHERE id = ${id}::uuid AND EXISTS (SELECT 1 FROM t)
    RETURNING id`)) as unknown as { rows: unknown[] };
  return r.rows.length > 0;
}

/** Recusa ou põe na espera. Equipe já confirmada sai pela tela de Equipes. */
export async function decideRegistration(db: Db, eventId: string, id: string, status: "rejected" | "waitlist", by: string): Promise<boolean> {
  const rows = await db
    .update(teamRegistrations)
    .set({ status, decidedByLabel: by, decidedAt: new Date() })
    .where(
      and(
        eq(teamRegistrations.id, id),
        eq(teamRegistrations.eventId, eventId),
        inArray(teamRegistrations.status, status === "rejected" ? ["pending", "waitlist"] : ["pending"]),
      ),
    )
    .returning({ id: teamRegistrations.id });
  return rows.length > 0;
}

/** A própria equipe desiste, enquanto não foi confirmada. */
export async function withdrawRegistration(db: Db, id: string): Promise<boolean> {
  const rows = await db
    .update(teamRegistrations)
    .set({ status: "withdrawn", decidedAt: new Date() })
    .where(and(eq(teamRegistrations.id, id), inArray(teamRegistrations.status, ["pending", "waitlist"])))
    .returning({ id: teamRegistrations.id });
  return rows.length > 0;
}

/** Apaga os contatos de quem não vai participar mais ou do evento inteiro. */
export async function eraseRegistrations(db: Db, eventId: string) {
  await db.delete(teamRegistrations).where(eq(teamRegistrations.eventId, eventId));
}
