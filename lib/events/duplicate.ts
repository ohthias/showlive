import { asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { linkSlug } from "@/lib/codes/link-slug";
import { accessCodes, eventConduct, eventMap, eventMembers, eventPage, prizes, eventRegistration, eventSettings, events, judgingRooms, rounds, rubrics, teams, type EventRow } from "@/db/schema";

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
 * partidas, sessões, histórico e códigos nunca vão junto. O Neon por HTTP não
 * tem transação: se algo falhar no meio, o evento incompleto é apagado.
 */
export async function duplicateEvent(db: Db, source: EventRow, owner: { userId: string; email: string; name: string | null }, o: DuplicateOptions): Promise<string> {
  const id = source.id;
  const [settings, roundRows, codeRows, teamRows, rubricRows, roomRows, memberRows, [reg], [conduct], [page], [map], prizeRows] = await Promise.all([
    db.select().from(eventSettings).where(eq(eventSettings.eventId, id)).limit(1),
    db.select().from(rounds).where(eq(rounds.eventId, id)).orderBy(asc(rounds.position)),
    db.select().from(accessCodes).where(eq(accessCodes.eventId, id)).orderBy(asc(accessCodes.createdAt)),
    o.teams ? db.select().from(teams).where(eq(teams.eventId, id)).orderBy(asc(teams.createdAt)) : Promise.resolve([]),
    o.judging ? db.select().from(rubrics).where(eq(rubrics.eventId, id)).orderBy(asc(rubrics.position)) : Promise.resolve([]),
    o.judging ? db.select().from(judgingRooms).where(eq(judgingRooms.eventId, id)).orderBy(asc(judgingRooms.createdAt)) : Promise.resolve([]),
    o.members ? db.select().from(eventMembers).where(eq(eventMembers.eventId, id)) : Promise.resolve([]),
    db.select().from(eventRegistration).where(eq(eventRegistration.eventId, id)).limit(1),
    db.select().from(eventConduct).where(eq(eventConduct.eventId, id)).limit(1),
    db.select().from(eventPage).where(eq(eventPage.eventId, id)).limit(1),
    db.select().from(eventMap).where(eq(eventMap.eventId, id)).limit(1),
    db.select().from(prizes).where(eq(prizes.eventId, id)).orderBy(asc(prizes.position)),
  ]);

  const [created] = await db
    .insert(events)
    .values({
      name: o.name,
      ownerId: owner.userId,
      code: null,
      status: "draft",
      format: source.format,
      season: source.season,
      challenge: source.challenge,
      // O template é da conta de quem criou; para outra pessoa a origem não existe.
      templateId: source.ownerId === owner.userId ? source.templateId : null,
      league: source.league,
      // O lugar costuma se repetir; a data e o vínculo com o RoboStage, não.
      location: source.location,
      theme: source.theme,
      timerDurationSec: source.timerDurationSec,
    })
    .returning({ id: events.id });
  const eventId = created.id;

  try {
    const newId = new Map<string, string>();
    const idFor = (old: string) => {
      if (!newId.has(old)) newId.set(old, crypto.randomUUID());
      return newId.get(old)!;
    };
    // Datas espaçadas mantêm a ordem de criação, que as telas usam para listar.
    const at = Date.now();
    const when = (i: number) => new Date(at + i);
    const inserts: Promise<unknown>[] = [
      db.insert(eventMembers).values([
        { eventId, userId: owner.userId, email: owner.email || `${owner.userId}@clerk`, name: owner.name, role: "owner" as const },
        ...memberRows
          .filter((m) => m.userId !== owner.userId && m.email !== owner.email)
          .map((m) => ({ eventId, userId: m.userId, email: m.email, name: m.name, status: m.status, invitedBy: owner.userId, role: m.role === "owner" ? ("admin" as const) : m.role })),
      ]),
    ];
    if (settings[0]) {
      const s = settings[0];
      inserts.push(
        db.insert(eventSettings).values({
          ...s,
          eventId,
          // O que é do dia do evento não se repete.
          screenMessage: null,
          mesaNotice: null,
          submissionsPaused: false,
          judgingLocked: false,
          camera: s.camera ? { ...s.camera, enabled: false } : null,
          scenes: s.scenes ? { ...s.scenes, activeId: null } : null,
          updatedAt: new Date(),
        }),
      );
    } else inserts.push(db.insert(eventSettings).values({ eventId }));
    // Formulário, conduta e página vão com endereço novo e fora do ar: nada é publicado sem querer.
    if (reg) inserts.push(db.insert(eventRegistration).values({ ...reg, eventId, slug: linkSlug(), open: false, closesAt: null }));
    if (conduct) inserts.push(db.insert(eventConduct).values({ ...conduct, eventId, version: 1 }));
    if (page) inserts.push(db.insert(eventPage).values({ eventId, slug: linkSlug(), published: false, config: { ...page.config, notices: [], show: { ...page.config.show, result: false, winners: false } } }));
    // A planta vai sem as ligações: mesas, salas e equipes do evento novo têm outros ids.
    if (map) inserts.push(db.insert(eventMap).values({ eventId, public: false, config: { floors: map.config.floors.map((f) => ({ ...f, items: f.items.map((i) => ({ ...i, teamId: null, venueId: i.venueId?.startsWith("arena:") ? i.venueId : null, label: i.teamId ? "Pit" : i.label })) })) } }));
    if (prizeRows.length)
      inserts.push(
        db.insert(prizes).values(
          prizeRows.map((p) => {
            const rubric = p.config.source?.startsWith("rubric:") ? p.config.source.slice(7) : null;
            const source = !rubric ? p.config.source : rubricRows.some((r) => r.id === rubric) ? `rubric:${idFor(rubric)}` : null;
            return { eventId, position: p.position, config: { ...p.config, source: p.config.source?.startsWith("extra:") ? `extra:${idFor(p.config.source.slice(6))}` : source, excluded: [], nominees: [] } };
          }),
        ),
      );
    if (roundRows.length) inserts.push(db.insert(rounds).values(roundRows.map((r) => ({ ...r, id: idFor(r.id), eventId }))));
    if (codeRows.length)
      inserts.push(
        db.insert(accessCodes).values(
          codeRows.map((c, i) => ({
            eventId,
            label: c.label,
            active: c.active,
            code: null,
            allowedRoundIds: c.allowedRoundIds?.length ? c.allowedRoundIds.filter((r) => roundRows.some((x) => x.id === r)).map(idFor) : null,
            createdAt: when(i),
          })),
        ),
      );
    if (teamRows.length) inserts.push(db.insert(teams).values(teamRows.map((t, i) => ({ eventId, name: t.name, number: t.number, organization: t.organization, createdAt: when(i) }))));
    if (rubricRows.length)
      inserts.push(db.insert(rubrics).values(rubricRows.map((r) => ({ id: idFor(r.id), eventId, name: r.name, description: r.description, definition: r.definition, weight: r.weight, position: r.position }))));
    if (roomRows.length)
      inserts.push(
        db.insert(judgingRooms).values(roomRows.map((r, i) => ({ eventId, name: r.name, active: r.active, code: null, rubricIds: r.rubricIds.filter((x) => rubricRows.some((y) => y.id === x)).map(idFor), createdAt: when(i) }))),
      );
    const failed = (await Promise.allSettled(inserts)).find((r) => r.status === "rejected");
    if (failed) throw failed.reason;
    return eventId;
  } catch (err) {
    await db.delete(events).where(eq(events.id, eventId)).catch(() => undefined);
    throw err;
  }
}
