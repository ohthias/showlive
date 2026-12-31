import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import { toApiEvent } from "@/lib/api/events";
import { parseTeamList } from "@/lib/competition/team-list";
import { duplicateEvent } from "@/lib/events/duplicate";
import { createEventFor, CreateEventError } from "@/lib/events/create";
import type { CreateEventInput } from "@/lib/events/input";
import type { MyEvent } from "@/lib/live/hub-data";

let db: Db;
const me = { userId: "user_1", email: "a@b.c", name: "Ana" };
beforeAll(async () => {
  const p = drizzle(new PGlite(), { schema });
  await migrate(p, { migrationsFolder: "./drizzle" });
  db = p as unknown as Db;
}, 60_000);

const make = (input: Partial<CreateEventInput>) => createEventFor(db, me, { name: "Torneio", format: "fll", ...input } as CreateEventInput);
const load = async (id: string) => {
  const [event] = await db.select().from(schema.events).where(eq(schema.events.id, id));
  const [settings] = await db.select().from(schema.eventSettings).where(eq(schema.eventSettings.eventId, id));
  const by = <T extends { eventId: string }>(rows: T[]) => rows.filter((r) => r.eventId === id);
  return {
    event,
    settings,
    rounds: by(await db.select().from(schema.rounds).orderBy(asc(schema.rounds.position))),
    teams: by(await db.select().from(schema.teams)),
    mesas: by(await db.select().from(schema.accessCodes)),
    rubrics: by(await db.select().from(schema.rubrics)),
    rooms: by(await db.select().from(schema.judgingRooms)),
    members: by(await db.select().from(schema.eventMembers)),
  };
};

describe("criar evento", () => {
  it("só nome e formato: usa as preferências padrão", async () => {
    const e = await load((await make({})).id);
    expect(e.event).toMatchObject({ season: "bioglow", status: "draft", code: null, startsAt: null, location: null });
    expect([e.rounds.length, e.mesas.length, e.teams.length, e.rubrics.length, e.rooms.length]).toEqual([3, 1, 0, 0, 0]);
    expect(e.members).toMatchObject([{ userId: "user_1", role: "owner" }]);
    expect(e.settings).toMatchObject({ requireApproval: false, enablePlayoffs: false });
  });

  it("completo: data, local, equipes, mesas, rubricas, salas, mata-mata e tema", async () => {
    const e = await load(
      (
        await make({
          startsAt: "2027-03-20T11:00:00.000Z",
          location: "  Ginásio   Central ",
          teamsText: "Alfa\n123 - Beta\n456; Gama; Escola X\nalfa",
          mesaCount: 3,
          roundCount: 2,
          rubricGroup: "fll",
          roomCount: 2,
          playoffs: "semifinal",
          requireApproval: true,
          themeId: "placar",
        })
      ).id,
    );
    expect(e.event.startsAt?.toISOString()).toBe("2027-03-20T11:00:00.000Z");
    expect(e.event.location).toBe("Ginásio Central");
    expect(e.event.theme.preset).toBe("placar");
    expect(e.teams.map((t) => t.name).sort()).toEqual(["Alfa", "Beta", "Gama"]);
    expect(e.mesas).toHaveLength(3);
    expect(e.mesas.every((m) => m.code === null)).toBe(true);
    expect(e.rounds.map((r) => r.kind)).toEqual(["qualifying", "qualifying", "semifinal", "final"]);
    // Só o conjunto recomendado, não todos os modelos do grupo.
    expect(e.rubrics).toHaveLength(3);
    expect(e.rooms.map((r) => r.name).sort()).toEqual(["Sala 1", "Sala 2"]);
    expect(e.settings).toMatchObject({ requireApproval: true, enablePlayoffs: true, playoffFormat: "semifinal" });
  });

  it("OBR tem 3 rodadas fixas e alianças não têm rodadas nem mata-mata", async () => {
    const obr = await load((await make({ format: "obr", roundCount: 8 })).id);
    expect(obr.rounds).toHaveLength(3);
    expect(obr.settings.rankingMode).toBe("best2");
    expect(obr.event.timerDurationSec).toBe(300);
    const ftc = await load((await make({ format: "alliance", playoffs: "final" })).id);
    expect(ftc.rounds).toHaveLength(0);
    expect(ftc.settings.enablePlayoffs).toBe(false);
    expect(ftc.event.challenge?.alliance).toBeTruthy();
  });

  it("limites valem no servidor", async () => {
    const e = await load((await make({ roundCount: 99, mesaCount: 99, rubricGroup: "fll", roomCount: 99 })).id);
    expect([e.rounds.length, e.mesas.length, e.rooms.length]).toEqual([8, 10, 10]);
  });

  it("recusa entrada ruim sem deixar evento para trás", async () => {
    const before = (await db.select().from(schema.events)).length;
    const many = Array.from({ length: 201 }, (_, i) => `Equipe ${i}`).join("\n");
    for (const bad of [
      { name: "ab" },
      { format: "vex" as never },
      { startsAt: "ontem" },
      { teamsText: many },
      { rubricGroup: "nada" },
      { themeId: "nada" },
      { format: "custom" as const, source: { kind: "template" as const, id: "' or 1=1" } },
      { format: "custom" as const, source: { kind: "preset" as const, id: "nada" } },
    ])
      await expect(make(bad), JSON.stringify(bad).slice(0, 60)).rejects.toBeInstanceOf(CreateEventError);
    expect((await db.select().from(schema.events)).length).toBe(before);
  });

  it("template de outra pessoa não serve", async () => {
    const [tpl] = await db.insert(schema.challengeTemplates).values({ ownerId: "outra", name: "x", type: "missions", definition: {} as never }).returning();
    await expect(make({ format: "custom", source: { kind: "template", id: tpl.id } })).rejects.toThrow("Template não encontrado");
  });

  it("falha no meio apaga o evento incompleto", async () => {
    const before = (await db.select().from(schema.events)).length;
    const broken = new Proxy(db, {
      get: (t, k) => (k === "insert" ? (table: unknown) => { if (table === schema.rubrics) throw new Error("rede"); return t.insert(table as never); } : Reflect.get(t, k).bind?.(t) ?? Reflect.get(t, k)),
    });
    await expect(createEventFor(broken, me, { name: "Pela metade", format: "fll", rubricGroup: "fll" })).rejects.toThrow("rede");
    expect((await db.select().from(schema.events)).length).toBe(before);
  });

  it("o mesmo evento do calendário não duplica, nem em pedidos simultâneos", async () => {
    const both = await Promise.all([make({ robostageEventId: "cal-1" }), make({ robostageEventId: "cal-1" })]);
    expect(both[0].id).toBe(both[1].id);
    expect(both.filter((r) => r.created)).toHaveLength(1);
    const other = await createEventFor(db, { userId: "user_2" }, { name: "Outro", format: "fll", robostageEventId: "cal-1" });
    expect(other.id).not.toBe(both[0].id);
  });
});

describe("duplicar um evento criado pelo RoboStage", () => {
  it("a cópia não herda o vínculo nem a data", async () => {
    const { id } = await make({ robostageEventId: "cal-2", startsAt: "2027-03-20T11:00:00Z", location: "Ginásio", rubricGroup: "fll", roomCount: 2 });
    const { event } = await load(id);
    const copy = await load(await duplicateEvent(db, event, me, { name: "Cópia", teams: true, judging: true, members: true }));
    expect(copy.event).toMatchObject({ status: "draft", robostageEventId: null, startsAt: null, location: "Ginásio" });
    expect([copy.rubrics.length, copy.rooms.length]).toEqual([3, 2]);
  });
});

describe("lista de equipes", () => {
  it("lê os três formatos e planilha colada, ignorando repetidas", () => {
    const r = parseTeamList("Alfa\r\n#12 – Beta\n34\tGama\tEscola\n\nALFA\nDelta; Colégio", ["delta"]);
    expect(r.teams).toEqual([
      { name: "Alfa", number: null, organization: null },
      { name: "Beta", number: "12", organization: null },
      { name: "Gama", number: "34", organization: "Escola" },
    ]);
    expect(r.skipped).toBe(2);
  });
});

describe("API do painel", () => {
  const row = (over: object) =>
    ({ id: "e1", name: "X", code: "ABC234", season: "bioglow", status: "live", format: "fll", challenge: null, theme: {}, updatedAt: new Date(0), startsAt: null, location: null, robostageEventId: null, role: "owner", teams: 2, scores: 5, pending: 2, ...over }) as unknown as MyEvent;
  it("não conta nem revela nota pendente", () => {
    const e = toApiEvent(row({}), "https://s");
    expect(e.scores).toBe(3);
    expect(Object.keys(e)).not.toContain("pending");
    expect(e).toMatchObject({ kind: "FLL", detail: "BioGlow", liveUrl: "https://s/e/ABC234", hubUrl: "https://s/hub/e1" });
  });
  it("fora do ar não há código nem link público", () => {
    expect(toApiEvent(row({ status: "finished" }), "https://s")).toMatchObject({ code: null, liveUrl: null });
  });
});
