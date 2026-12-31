import { asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { eventMembers, teams, type EventRow } from "@/db/schema";
import { createFromBlueprint, snapshotEvent } from "./blueprint";

export interface DuplicateOptions {
  name: string;
  teams: boolean;
  /** Rubricas e salas de avaliação. */
  judging: boolean;
  /** Admins e apuradores do evento original. */
  members: boolean;
}

/**
 * Cria um evento novo, em preparação, com a mesma configuração. Resultados,
 * partidas, sessões, histórico, data e códigos nunca vão junto.
 */
export async function duplicateEvent(db: Db, source: EventRow, owner: { userId: string; email: string; name: string | null }, o: DuplicateOptions): Promise<string> {
  const [blueprint, teamRows, memberRows] = await Promise.all([
    snapshotEvent(db, source, { judging: o.judging }),
    o.teams ? db.select().from(teams).where(eq(teams.eventId, source.id)).orderBy(asc(teams.createdAt)) : Promise.resolve([]),
    o.members ? db.select().from(eventMembers).where(eq(eventMembers.eventId, source.id)) : Promise.resolve([]),
  ]);
  // O template é da conta de quem criou; para outra pessoa a origem não existe.
  if (source.ownerId !== owner.userId) blueprint.challengeTemplateId = null;

  const id = await createFromBlueprint(db, blueprint, {
    name: o.name,
    owner,
    teams: teamRows,
    members: memberRows
      .filter((m) => m.userId !== owner.userId && m.email !== owner.email)
      .map((m) => ({ userId: m.userId, email: m.email, name: m.name, status: m.status, role: m.role === "owner" ? "admin" : m.role })),
  });
  if (!id) throw new Error("O evento não foi criado.");
  return id;
}
