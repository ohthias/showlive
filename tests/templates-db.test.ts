import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import { cleanPrefs, DEFAULT_PREFS, mergePrefs } from "@/lib/auth/prefs";
import { snapshotEvent } from "@/lib/events/blueprint";
import { blueprintFromInput, createEventFor } from "@/lib/events/create";
import type { CreateEventInput } from "@/lib/events/input";
import { insertEventTemplate, loadEventTemplate, loadEventTemplates, MAX_EVENT_TEMPLATES, removeEventTemplate, summarizeTemplate, updateEventTemplate } from "@/lib/events/templates";
import { READY_TEMPLATES } from "@/lib/events/ready-templates";
import { sanitizePrize } from "@/lib/prizes/prizes";
import { blankRubric } from "@/lib/judging/rubric";
import { loadRubricTemplates, loadRubricTemplatesById, removeRubricTemplate, rubricToTemplate, writeRubricTemplate } from "@/lib/judging/rubric-templates";
import { DEFAULT_PAGE } from "@/lib/page/page";

const { events, eventSettings, rounds, rubrics, accessCodes, judgingRooms, teams, eventRegistration, eventPage, eventMembers, prizes, scores, userPreferences } = schema;
let db: Db;
const ana = { userId: "ana", email: "a@b.c", name: "Ana" };
beforeAll(async () => {
  const p = drizzle(new PGlite(), { schema });
  await migrate(p, { migrationsFolder: "./drizzle" });
  db = p as unknown as Db;
}, 60_000);

const make = (input: Partial<CreateEventInput>, who = ana) => createEventFor(db, who, { name: "Torneio", format: "fll", ...input } as CreateEventInput);
const eventOf = async (id: string) => (await db.select().from(events).where(eq(events.id, id)))[0];
const settingsOf = async (id: string) => (await db.select().from(eventSettings).where(eq(eventSettings.eventId, id)))[0];
const rubric = (name: string) => ({ name, description: null, weight: 2, definition: blankRubric() });

describe("templates de rubrica", () => {
  it("são da conta: outra pessoa não lê, não usa, não muda e não apaga", async () => {
    const id = await writeRubricTemplate(db, "ana", null, rubric("Pitch"));
    expect(await loadRubricTemplates(db, "bia")).toHaveLength(0);
    expect(await loadRubricTemplatesById(db, "bia", [id])).toHaveLength(0);
    await expect(writeRubricTemplate(db, "bia", id, rubric("Roubada"))).rejects.toThrow("Template não encontrado");
    await removeRubricTemplate(db, "bia", id);
    await expect(make({ rubricTemplateIds: [id] }, { userId: "bia", email: "b@b.c", name: "Bia" })).rejects.toThrow("Template de rubrica não encontrado");
    expect((await loadRubricTemplates(db, "ana")).map((t) => t.name)).toEqual(["Pitch"]);
    await expect(writeRubricTemplate(db, "ana", "' or 1=1", rubric("x"))).rejects.toThrow("Template não encontrado");
  });

  it("entram no evento junto com o grupo pronto, sem repetir nome, e a cópia é independente", async () => {
    const own = await writeRubricTemplate(db, "ana", null, rubric("Torcida"));
    const { id } = await make({ rubricGroup: "fll", rubricTemplateIds: [own, own], roomCount: 2 });
    const list = await db.select().from(rubrics).where(eq(rubrics.eventId, id)).orderBy(asc(rubrics.position));
    expect(list).toHaveLength(4);
    expect(list[3]).toMatchObject({ name: "Torcida", weight: 2 });
    await removeRubricTemplate(db, "ana", own);
    expect(await db.select().from(rubrics).where(eq(rubrics.eventId, id))).toHaveLength(4);
  });

  it("guarda a rubrica do evento certo", async () => {
    const { id } = await make({ rubricGroup: "fll" });
    const { id: other } = await make({});
    const [r] = await db.select().from(rubrics).where(eq(rubrics.eventId, id)).orderBy(asc(rubrics.position));
    await expect(rubricToTemplate(db, "ana", other, r.id)).rejects.toThrow("Rubrica não encontrada");
    const t = await rubricToTemplate(db, "ana", id, r.id);
    expect((await loadRubricTemplatesById(db, "ana", [t]))[0]).toMatchObject({ name: r.name, weight: r.weight, definition: r.definition });
  });
});

describe("templates de evento", () => {
  it("guarda a configuração, não o que aconteceu, e religa os ids", async () => {
    const { id } = await make({ teamsText: "Alfa\nBeta", mesaCount: 2, roundCount: 2, playoffs: "final", rubricGroup: "fll", roomCount: 1, startsAt: "2027-03-20T11:00:00Z", location: "Ginásio", themeId: "placar", registration: { maxTeams: 24 } });
    const [r1] = await db.select().from(rounds).where(eq(rounds.eventId, id)).orderBy(asc(rounds.position));
    const [rb] = await db.select().from(rubrics).where(eq(rubrics.eventId, id)).orderBy(asc(rubrics.position));
    const [team] = await db.select().from(teams).where(eq(teams.eventId, id));
    await db.insert(scores).values({ eventId: id, teamId: team.id, roundId: r1.id, points: 10, submittedBy: "x", submittedByLabel: "x" });
    await db.update(accessCodes).set({ allowedRoundIds: [r1.id] }).where(eq(accessCodes.eventId, id));
    await db.update(judgingRooms).set({ rubricIds: [rb.id] }).where(eq(judgingRooms.eventId, id));
    await db.update(eventSettings).set({ mesaNotice: "hoje", requireApproval: true, submissionsPaused: true }).where(eq(eventSettings.eventId, id));
    await db.insert(eventPage).values({ eventId: id, slug: "aaaaaaaaaaaaaaaa", published: true, config: { ...DEFAULT_PAGE, about: "Sobre", notices: [{ id: "n", text: "Almoço", at: 1 }] } });
    await db.insert(prizes).values({ eventId: id, position: 1, config: { title: "Projeto", description: "", criteria: "", source: `rubric:${rb.id}`, places: 1, rules: {} as never, excluded: [{ teamId: team.id, reason: "x" }], nominees: [] }, decided: true });

    const blueprint = await snapshotEvent(db, await eventOf(id));
    const text = JSON.stringify(blueprint);
    for (const gone of ["Alfa", "a@b.c", "hoje", "Almoço", "2027-03-20", team.id]) expect(text, gone).not.toContain(gone);

    const tpl = await insertEventTemplate(db, "ana", { name: "Regional", description: null, blueprint });
    const saved = (await loadEventTemplate(db, "ana", tpl))!;
    expect(summarizeTemplate(saved)).toMatchObject({ format: "fll", rounds: 2, mesas: 2, playoffs: "final", rooms: 1, requireApproval: true, maxTeams: 24, location: "Ginásio" });

    const made = await make({ name: "Regional 2", format: "obr", eventTemplateId: tpl, teamsText: "Gama" });
    expect(made.format).toBe("fll");
    const e = await eventOf(made.id);
    expect(e).toMatchObject({ name: "Regional 2", status: "draft", code: null, startsAt: null, location: "Ginásio" });
    expect(e.theme.preset).toBe("placar");
    expect(await settingsOf(made.id)).toMatchObject({ requireApproval: true, submissionsPaused: false, mesaNotice: null, enablePlayoffs: true });

    const newRounds = await db.select().from(rounds).where(eq(rounds.eventId, made.id)).orderBy(asc(rounds.position));
    const newRubrics = await db.select().from(rubrics).where(eq(rubrics.eventId, made.id)).orderBy(asc(rubrics.position));
    expect(newRounds.map((r) => r.kind)).toEqual(["qualifying", "qualifying", "final"]);
    expect(newRounds[0].id).not.toBe(r1.id);
    expect((await db.select().from(accessCodes).where(eq(accessCodes.eventId, made.id))).every((c) => c.code === null && c.allowedRoundIds?.[0] === newRounds[0].id)).toBe(true);
    expect((await db.select().from(judgingRooms).where(eq(judgingRooms.eventId, made.id)))[0].rubricIds).toEqual([newRubrics[0].id]);
    expect((await db.select().from(prizes).where(eq(prizes.eventId, made.id)))[0]).toMatchObject({ decided: false, config: { source: `rubric:${newRubrics[0].id}`, excluded: [] } });
    expect((await db.select().from(teams).where(eq(teams.eventId, made.id))).map((t) => t.name)).toEqual(["Gama"]);
    expect((await db.select().from(eventMembers).where(eq(eventMembers.eventId, made.id))).map((m) => m.role)).toEqual(["owner"]);
    // Nada sai publicado sem querer.
    expect((await db.select().from(eventRegistration).where(eq(eventRegistration.eventId, made.id)))[0]).toMatchObject({ open: false, maxTeams: 24 });
    const [page] = await db.select().from(eventPage).where(eq(eventPage.eventId, made.id));
    expect(page).toMatchObject({ published: false, config: { about: "Sobre", notices: [] } });
    expect(page.slug).not.toBe("aaaaaaaaaaaaaaaa");

    // Usar duas vezes dá eventos separados, e o tema pode mudar na hora.
    const again = await make({ eventTemplateId: tpl, themeId: "robostage", registration: { maxTeams: 8 } });
    expect((await eventOf(again.id)).theme.preset).toBe("robostage");
    expect((await db.select().from(eventRegistration).where(eq(eventRegistration.eventId, again.id)))[0]).toMatchObject({ open: true, maxTeams: 8 });
  });

  it("são da conta e têm limite", async () => {
    const blueprint = await blueprintFromInput(db, "caio", "Treino", { name: "Treino", format: "obr" }, mergePrefs(null));
    const tpl = await insertEventTemplate(db, "caio", { name: "Treino", description: null, blueprint });
    await expect(make({ eventTemplateId: tpl })).rejects.toThrow("Template de evento não encontrado");
    await expect(make({ eventTemplateId: "' or 1=1" })).rejects.toThrow("Template de evento não encontrado");
    await expect(updateEventTemplate(db, "ana", tpl, { name: "Meu" })).rejects.toThrow("Template não encontrado");
    await removeEventTemplate(db, "ana", tpl);
    expect((await loadEventTemplates(db, "caio")).map((t) => t.name)).toEqual(["Treino"]);
    for (let i = 1; i < MAX_EVENT_TEMPLATES; i++) await insertEventTemplate(db, "caio", { name: `T${i}`, description: null, blueprint });
    await expect(insertEventTemplate(db, "caio", { name: "Mais um", description: null, blueprint })).rejects.toThrow("Limite");
  });

  it("cada formato montado do zero vira evento", async () => {
    for (const format of ["fll", "fll_fe", "obr", "custom", "alliance"] as const) {
      const input = { name: `Base ${format}`, format };
      const direct = await make(input);
      const tpl = await insertEventTemplate(db, "ana", { name: input.name, description: null, blueprint: await blueprintFromInput(db, "ana", input.name, input, mergePrefs(null)) });
      const viaTemplate = await make({ ...input, eventTemplateId: tpl });
      const strip = async (id: string) => {
        const { id: _i, createdAt: _c, updatedAt: _u, revision: _r, ...e } = await eventOf(id);
        const rs = await db.select().from(rounds).where(eq(rounds.eventId, id)).orderBy(asc(rounds.position));
        return { e, rs: rs.map((r) => [r.name, r.kind, r.meta]) };
      };
      expect(await strip(viaTemplate.id)).toEqual(await strip(direct.id));
    }
  });
});

describe("templates pré-prontos", () => {
  it("todos viram evento, com ids próprios, e nada nasce no ar", async () => {
    expect(new Set(READY_TEMPLATES.map((t) => t.id)).size).toBe(READY_TEMPLATES.length);
    for (const t of READY_TEMPLATES) {
      // Cabe na preferência "Começar" (40 caracteres).
      expect(t.id).toMatch(/^pronto:[a-z-]{3,33}$/);
      const { id, format } = await make({ name: t.name, format: "fll", eventTemplateId: t.id });
      expect(format, t.id).toBe(t.input.format);
      expect((await eventOf(id)).status).toBe("draft");
      const roundIds = (await db.select().from(rounds).where(eq(rounds.eventId, id))).map((r) => r.id);
      for (const m of await db.select().from(accessCodes).where(eq(accessCodes.eventId, id))) for (const r of m.allowedRoundIds ?? []) expect(roundIds).toContain(r);
      const rubricIds = (await db.select().from(rubrics).where(eq(rubrics.eventId, id))).map((r) => r.id);
      const list = await db.select().from(prizes).where(eq(prizes.eventId, id));
      expect(list).toHaveLength(t.prizes?.length ?? 0);
      for (const { config: c } of list) {
        expect(sanitizePrize(c, new Set())).toEqual(c);
        if (c.source?.startsWith("rubric:")) expect(rubricIds).toContain(c.source.slice(7));
      }
    }
  });

  it("OBR: cada arena tem a sua mesa e a sua rodada", async () => {
    const { id } = await make({ eventTemplateId: "pronto:obr-etapa" });
    const rs = await db.select().from(rounds).where(eq(rounds.eventId, id)).orderBy(asc(rounds.position));
    const ms = await db.select().from(accessCodes).where(eq(accessCodes.eventId, id)).orderBy(asc(accessCodes.createdAt));
    expect(ms.map((m) => [m.label, m.allowedRoundIds])).toEqual(rs.map((r, i) => [`Arena ${i + 1}`, [r.id]]));
    expect(await settingsOf(id)).toMatchObject({ rankingMode: "best2", requireApproval: true });
  });

  it("da conta entram só local, organização e temporada; id inventado é recusado", async () => {
    await db.insert(userPreferences).values({ userId: "edu", prefs: { defaultLocation: "Quadra", organizer: "Clube", defaultSeason: "submerged", defaultRounds: 7, defaultPlayoffs: "final" } });
    const { id } = await make({ eventTemplateId: "pronto:fll-amistoso" }, { userId: "edu", email: "e@e", name: "Edu" });
    expect(await eventOf(id)).toMatchObject({ location: "Quadra", season: "submerged" });
    expect(await db.select().from(rounds).where(eq(rounds.eventId, id))).toHaveLength(3);
    await expect(make({ eventTemplateId: "pronto:nada" })).rejects.toThrow("Template de evento não encontrado");
  });
});

describe("configurações gerais", () => {
  it("descarta chave desconhecida, tipo errado e escolha inválida, e respeita os limites", () => {
    expect(
      cleanPrefs({ hack: 1, hubFunctions: {}, defaultRounds: 99, defaultEditWindowMin: -5, defaultRowsPerPage: NaN, defaultPlayoffs: "x", defaultShowQrCode: "sim", organizer: `  Clube   ${"a".repeat(200)}`, defaultRequireApproval: true }),
    ).toEqual({ defaultRounds: 8, defaultEditWindowMin: 0, organizer: `Clube ${"a".repeat(74)}`, defaultRequireApproval: true });
    expect(cleanPrefs(null)).toEqual({});
    expect(cleanPrefs(DEFAULT_PREFS)).toEqual(DEFAULT_PREFS);
  });

  it("valem para o evento novo; o que foi escolhido na criação vence", async () => {
    await db.insert(userPreferences).values({
      userId: "dani",
      prefs: { organizer: "Clube", contact: "oi@clube", defaultLocation: "Quadra", defaultRequireApproval: true, defaultPlayoffs: "final", defaultEditWindowMin: 10, defaultShowQrCode: true, defaultVolunteersTimer: false, defaultRowsPerPage: 15 },
    });
    const dani = { userId: "dani", email: "d@d", name: "Dani" };
    const a = await make({}, dani);
    expect((await eventOf(a.id)).location).toBe("Quadra");
    expect(await settingsOf(a.id)).toMatchObject({ requireApproval: true, enablePlayoffs: true, refereeEditWindowMin: 10, showQrCode: true, volunteersControlTimer: false, rowsPerPage: 15 });
    expect((await db.select().from(eventPage).where(eq(eventPage.eventId, a.id)))[0]).toMatchObject({ published: false, config: { organizer: "Clube", contact: "oi@clube" } });
    const b = await make({ location: "", requireApproval: false, playoffs: "off" }, dani);
    expect((await eventOf(b.id)).location).toBeNull();
    expect(await settingsOf(b.id)).toMatchObject({ requireApproval: false, enablePlayoffs: false });
  });
});
