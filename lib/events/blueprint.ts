import { asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  accessCodes,
  activity,
  eventConduct,
  eventMap,
  eventMembers,
  eventPage,
  eventRegistration,
  eventSettings,
  events,
  judgingRooms,
  prizes,
  rounds,
  rubrics,
  teams,
  type EventRow,
} from "@/db/schema";
import { linkSlug } from "@/lib/codes/link-slug";
import type { EventBlueprint } from "./blueprint-types";

export type { EventBlueprint } from "./blueprint-types";

/** Lê a configuração de um evento. `judging: false` deixa rubricas e salas de fora. */
export async function snapshotEvent(db: Db, source: EventRow, { judging = true }: { judging?: boolean } = {}): Promise<EventBlueprint> {
  const id = source.id;
  const [[settings], roundRows, codeRows, rubricRows, roomRows, [reg], [conduct], [page], [map], prizeRows] = await Promise.all([
    db.select().from(eventSettings).where(eq(eventSettings.eventId, id)).limit(1),
    db.select().from(rounds).where(eq(rounds.eventId, id)).orderBy(asc(rounds.position)),
    db.select().from(accessCodes).where(eq(accessCodes.eventId, id)).orderBy(asc(accessCodes.createdAt)),
    judging ? db.select().from(rubrics).where(eq(rubrics.eventId, id)).orderBy(asc(rubrics.position)) : Promise.resolve([]),
    judging ? db.select().from(judgingRooms).where(eq(judgingRooms.eventId, id)).orderBy(asc(judgingRooms.createdAt)) : Promise.resolve([]),
    db.select().from(eventRegistration).where(eq(eventRegistration.eventId, id)).limit(1),
    db.select().from(eventConduct).where(eq(eventConduct.eventId, id)).limit(1),
    db.select().from(eventPage).where(eq(eventPage.eventId, id)).limit(1),
    db.select().from(eventMap).where(eq(eventMap.eventId, id)).limit(1),
    db.select().from(prizes).where(eq(prizes.eventId, id)).orderBy(asc(prizes.position)),
  ]);

  const hasRound = (key: string) => roundRows.some((r) => r.id === key);
  const hasRubric = (key: string) => rubricRows.some((r) => r.id === key);
  const { eventId: _event, updatedAt: _updated, ...rest } = settings ?? {};

  return {
    version: 1,
    format: source.format,
    season: source.season,
    challenge: source.challenge,
    challengeTemplateId: source.templateId,
    league: source.league,
    location: source.location,
    theme: source.theme,
    timerDurationSec: source.timerDurationSec,
    settings: settings
      ? {
          ...rest,
          // O que é do dia do evento não se repete.
          screenMessage: null,
          mesaNotice: null,
          submissionsPaused: false,
          judgingLocked: false,
          camera: settings.camera ? { ...settings.camera, enabled: false } : null,
          scenes: settings.scenes ? { ...settings.scenes, activeId: null } : null,
        }
      : {},
    rounds: roundRows.map((r) => ({ key: r.id, name: r.name, position: r.position, kind: r.kind, meta: r.meta })),
    mesas: codeRows.map((c) => ({ label: c.label, active: c.active, rounds: c.allowedRoundIds?.length ? c.allowedRoundIds.filter(hasRound) : null })),
    rubrics: rubricRows.map((r) => ({ key: r.id, name: r.name, description: r.description, definition: r.definition, weight: r.weight })),
    rooms: roomRows.map((r) => ({ name: r.name, active: r.active, rubrics: r.rubricIds.filter(hasRubric) })),
    registration: reg ? { autoApprove: reg.autoApprove, maxTeams: reg.maxTeams, info: reg.info, rulesUrl: reg.rulesUrl, contact: reg.contact, form: reg.form } : null,
    conduct: conduct ? { enabled: conduct.enabled, body: conduct.body, contact: conduct.contact } : null,
    page: page ? { ...page.config, notices: [], show: { ...page.config.show, result: false, winners: false } } : null,
    // A planta vai sem as ligações: mesas, salas e equipes do evento novo têm outros ids.
    map: map
      ? {
          floors: map.config.floors.map((f) => ({
            ...f,
            items: f.items.map((i) => ({ ...i, teamId: null, venueId: i.venueId?.startsWith("arena:") ? i.venueId : null, label: i.teamId ? "Pit" : i.label })),
          })),
        }
      : null,
    prizes: prizeRows.map(({ config }) => ({
      ...config,
      source: config.source?.startsWith("rubric:") && !hasRubric(config.source.slice(7)) ? null : config.source,
      excluded: [],
      nominees: [],
    })),
  };
}

export interface BlueprintExtras {
  name: string;
  owner: { userId: string; email?: string; name?: string | null };
  startsAt?: Date | null;
  robostageEventId?: string | null;
  /** Abre as inscrições já na criação. Sem isto, o formulário vai fechado. */
  openRegistration?: { maxTeams: number | null } | null;
  teams?: { name: string; number: string | null; organization: string | null }[];
  members?: { userId: string | null; email: string; name: string | null; status: "active" | "pending"; role: "admin" | "scorer" }[];
}

/**
 * Cria o evento, em preparação, a partir da configuração. Formulário, página
 * e planta nascem com endereço novo e fora do ar. Devolve null se o vínculo
 * com o RoboStage já existir. O Neon por HTTP não tem transação interativa:
 * se algo falhar no meio, o evento incompleto é apagado.
 */
export async function createFromBlueprint(db: Db, bp: EventBlueprint, x: BlueprintExtras): Promise<string | null> {
  const [event] = await db
    .insert(events)
    .values({
      // Sem código: ele só é gerado quando o evento ficar ao vivo.
      code: null,
      name: x.name,
      ownerId: x.owner.userId,
      format: bp.format,
      season: bp.season,
      challenge: bp.challenge,
      templateId: bp.challengeTemplateId,
      league: bp.league,
      startsAt: x.startsAt ?? null,
      location: bp.location,
      robostageEventId: x.robostageEventId ?? null,
      theme: bp.theme,
      timerDurationSec: bp.timerDurationSec,
    })
    .onConflictDoNothing()
    .returning({ id: events.id });
  if (!event) return null;
  const eventId = event.id;

  try {
    const ids = new Map<string, string>();
    const idFor = (key: string) => {
      if (!ids.has(key)) ids.set(key, crypto.randomUUID());
      return ids.get(key)!;
    };
    // Datas espaçadas mantêm a ordem de criação, que as telas usam para listar.
    const at = Date.now();
    const when = (i: number) => new Date(at + i);
    const prizeSource = (s: string | null) => s?.replace(/^(rubric|extra):(.+)$/, (_, kind: string, key: string) => `${kind}:${idFor(key)}`) ?? null;

    const inserts: Promise<unknown>[] = [];
    const add = (q: () => PromiseLike<unknown>) => inserts.push((async () => q())());

    add(() => db.insert(eventSettings).values({ ...bp.settings, eventId }));
    add(
      () => db.insert(eventMembers).values([
        { eventId, userId: x.owner.userId, email: x.owner.email || `${x.owner.userId}@clerk`, name: x.owner.name ?? null, role: "owner" as const },
        ...(x.members ?? []).map((m) => ({ ...m, eventId, invitedBy: x.owner.userId })),
      ]),
    );
    add(() => db.insert(activity).values({ eventId, kind: "event_created", payload: { by: x.owner.name ?? undefined } }));

    if (bp.rounds.length) add(() => db.insert(rounds).values(bp.rounds.map(({ key, ...r }) => ({ ...r, id: idFor(key), eventId }))));
    if (bp.mesas.length)
      add(
        () => db.insert(accessCodes).values(
          bp.mesas.map((m, i) => ({ eventId, label: m.label, active: m.active, code: null, allowedRoundIds: m.rounds ? m.rounds.map(idFor) : null, createdAt: when(i) })),
        ),
      );
    if (bp.rubrics.length) add(() => db.insert(rubrics).values(bp.rubrics.map(({ key, ...r }, i) => ({ ...r, id: idFor(key), eventId, position: i + 1 }))));
    if (bp.rooms.length)
      add(() => db.insert(judgingRooms).values(bp.rooms.map((r, i) => ({ eventId, name: r.name, active: r.active, code: null, rubricIds: r.rubrics.map(idFor), createdAt: when(i) }))));

    // Constantes: dentro das funções o TypeScript perde a checagem de null.
    const { registration, conduct, page, map } = bp;
    const teamRows = x.teams ?? [];
    const open = x.openRegistration;
    if (registration || open)
      add(() => db.insert(eventRegistration).values({ ...registration, ...(open ? { maxTeams: open.maxTeams } : {}), eventId, slug: linkSlug(), open: !!open }));
    if (conduct) add(() => db.insert(eventConduct).values({ ...conduct, eventId }));
    if (page) add(() => db.insert(eventPage).values({ eventId, slug: linkSlug(), published: false, config: page }));
    if (map) add(() => db.insert(eventMap).values({ eventId, public: false, config: map }));
    if (bp.prizes.length) add(() => db.insert(prizes).values(bp.prizes.map((config, i) => ({ eventId, position: i, config: { ...config, source: prizeSource(config.source) } }))));
    if (teamRows.length) add(() => db.insert(teams).values(teamRows.map((t, i) => ({ eventId, name: t.name, number: t.number, organization: t.organization, createdAt: when(i) }))));

    // Espera todos antes de apagar: um que chegasse depois ficaria órfão.
    const failed = (await Promise.allSettled(inserts)).find((r) => r.status === "rejected");
    if (failed) throw failed.reason;
    return eventId;
  } catch (err) {
    await db
      .delete(events)
      .where(eq(events.id, eventId))
      .catch(() => undefined);
    throw err;
  }
}
