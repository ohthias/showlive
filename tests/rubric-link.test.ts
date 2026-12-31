import { readdirSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import { linkSlug } from "@/lib/codes/link-slug";
import { loadAnswers, loadLinkSheet, reopenSheet, rubricOfSlug, sessionForLink, SheetError, writeSheet, type LinkContext } from "@/lib/judging/sheets";

const { events, eventSettings, teams, rubrics, rubricLinks, rubricEvaluations, judgingRooms, judgingSessions } = schema;
const theme = { preset: "x", colors: ["#000000", "#ff0000", "#ffffff"] as [string, string, string], background: null, blur: false };
const definition = { levels: [{ value: 1, label: "Inicial" }, { value: 2, label: "Bom" }], sections: [{ id: "s", title: "S", criteria: [{ id: "a", label: "A" }, { id: "b", label: "B" }] }], commentFromLevel: null, requireFeedback: false };
const full = { scores: { a: 2, b: 1 }, comments: {}, feedback: {}, submit: true };
const bia = { by: "link:x", label: "Bia · Voluntário" };
const caio = { by: "link:x", label: "Caio · Voluntário" };

let db: Db;
let ev: schema.EventRow;
let ctx: LinkContext;
let slug: string;
const team = async (name: string) => (await db.insert(teams).values({ eventId: ev.id, name }).returning())[0];
const sheetsOf = (teamId: string) => db.select().from(rubricEvaluations).where(eq(rubricEvaluations.teamId, teamId));
const answer = async (teamId: string) => (await loadAnswers(db, ev.id, [ctx.rubric.id]))[ctx.rubric.id].find((a) => a.teamId === teamId)!;

beforeAll(async () => {
  const pg = drizzle(new PGlite(), { schema });
  await migrate(pg, { migrationsFolder: "./drizzle" });
  db = pg as unknown as Db;
  [ev] = await db.insert(events).values({ name: "Regional", ownerId: "dono", season: "s", theme }).returning();
  await db.insert(eventSettings).values({ eventId: ev.id });
  const [rb] = await db.insert(rubrics).values({ eventId: ev.id, name: "Projeto", definition }).returning();
  slug = linkSlug();
  await db.insert(rubricLinks).values({ rubricId: rb.id, slug, shared: true });
  ctx = (await rubricOfSlug(db, slug))!;
}, 60000);

describe("rubrica por link", () => {
  it("vale em preparação e ao vivo; desativado, encerrado ou errado não abre", async () => {
    expect(ctx.rubric.name).toBe("Projeto");
    expect(await rubricOfSlug(db, linkSlug())).toBeNull();
    expect(await rubricOfSlug(db, "' or 1=1 --")).toBeNull();
    await db.update(rubricLinks).set({ shared: false });
    expect(await rubricOfSlug(db, slug)).toBeNull();
    await db.update(rubricLinks).set({ shared: true });
    await db.update(events).set({ status: "finished" }).where(eq(events.id, ev.id));
    expect(await rubricOfSlug(db, slug)).toBeNull();
    await db.update(events).set({ status: "live" }).where(eq(events.id, ev.id));
    expect(await rubricOfSlug(db, slug)).not.toBeNull();
  });

  it("uma resposta por equipe: a segunda é recusada até o admin reabrir", async () => {
    const t = await team("Alfa");
    const s = (await sessionForLink(db, ctx, t.id))!;
    expect(s).toMatchObject({ roomId: null, startsAt: null });
    await writeSheet(db, s, ctx.rubric, { ...full, submit: false, scores: { a: 1 } }, bia);
    expect(await answer(t.id)).toMatchObject({ state: "draft" });
    await writeSheet(db, s, ctx.rubric, full, bia);
    for (const submit of [true, false]) await expect(writeSheet(db, s, ctx.rubric, { ...full, scores: { a: 1, b: 1 }, submit }, caio)).rejects.toThrow(/já tem uma resposta.*Bia/);
    expect((await sheetsOf(t.id)).map((e) => [e.total, e.submittedByLabel])).toEqual([[3, bia.label]]);

    // O link diz quem enviou, mas não devolve as notas.
    expect(await loadLinkSheet(db, ctx, t.id)).toMatchObject({ sentBy: bia.label, draft: null });

    const a = await answer(t.id);
    const [other] = await db.insert(events).values({ name: "Outro", ownerId: "z", season: "s", theme }).returning();
    expect(await reopenSheet(db, other.id, a.evaluationId!)).toBe(false);
    expect(await reopenSheet(db, ev.id, a.evaluationId!)).toBe(true);
    expect((await loadLinkSheet(db, ctx, t.id))!.draft!.scores).toEqual({ a: 2, b: 1 });
    await writeSheet(db, s, ctx.rubric, { ...full, scores: { a: 1, b: 1 } }, caio);
    expect((await sheetsOf(t.id)).map((e) => [e.total, e.status, e.submittedByLabel])).toEqual([[2, "submitted", caio.label]]);
  });

  it("incompleta não envia", async () => {
    const t = await team("Beta");
    const s = (await sessionForLink(db, ctx, t.id))!;
    await expect(writeSheet(db, s, ctx.rubric, { ...full, scores: { a: 1 } }, bia)).rejects.toBeInstanceOf(SheetError);
    expect(await sheetsOf(t.id)).toHaveLength(0);
  });

  it("dois envios ao mesmo tempo deixam uma resposta e uma sessão só", async () => {
    const t = await team("Gama");
    const r = await Promise.allSettled([bia, caio].map(async (w) => writeSheet(db, (await sessionForLink(db, ctx, t.id))!, ctx.rubric, full, w)));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(await sheetsOf(t.id)).toHaveLength(1);
    expect(await db.select().from(judgingSessions).where(eq(judgingSessions.teamId, t.id))).toHaveLength(1);
  });

  it("vale também entre sessões diferentes, e o banco recusa sozinho", async () => {
    const t = await team("Delta");
    const [s1, s2] = await db.insert(judgingSessions).values([{ eventId: ev.id, teamId: t.id }, { eventId: ev.id, teamId: t.id }]).returning();
    await writeSheet(db, s1, ctx.rubric, full, bia);
    await expect(writeSheet(db, s2, ctx.rubric, full, caio)).rejects.toThrow(/já tem uma resposta/);
    await expect(
      db.insert(rubricEvaluations).values({ eventId: ev.id, sessionId: s2.id, teamId: t.id, rubricId: ctx.rubric.id, status: "submitted", sealed: true, submittedBy: "x", submittedByLabel: "x" }),
    ).rejects.toThrow();
  });

  it("usa a sessão da sala que aplica a rubrica e a conclui", async () => {
    const t = await team("Zeta");
    const [r2] = await db.insert(rubrics).values({ eventId: ev.id, name: "Robô", definition }).returning();
    const [outra, certa] = await db.insert(judgingRooms).values([{ eventId: ev.id, name: "A", rubricIds: [r2.id] }, { eventId: ev.id, name: "B", rubricIds: [ctx.rubric.id] }]).returning();
    await db.insert(judgingSessions).values([{ eventId: ev.id, teamId: t.id, roomId: outra.id }, { eventId: ev.id, teamId: t.id, roomId: certa.id }]);
    const s = (await sessionForLink(db, ctx, t.id))!;
    expect(s.roomId).toBe(certa.id);
    await writeSheet(db, s, ctx.rubric, full, bia);
    expect((await db.select().from(judgingSessions).where(eq(judgingSessions.id, s.id)))[0].status).toBe("done");
  });

  it("não aceita equipe de outro evento", async () => {
    const [other] = await db.insert(events).values({ name: "O", ownerId: "z", season: "s", theme }).returning();
    const [t] = await db.insert(teams).values({ eventId: other.id, name: "X" }).returning();
    expect(await sessionForLink(db, ctx, t.id)).toBeNull();
    expect(await loadLinkSheet(db, ctx, t.id)).toBeNull();
    expect(await sessionForLink(db, ctx, "x")).toBeNull();
  });
});

it("a migração aceita bancos que já têm duas fichas enviadas da mesma equipe", async () => {
  const pg = new PGlite();
  const files = readdirSync("drizzle").filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort();
  const at = files.findIndex((f) => f.startsWith("0015_rubric_links"));
  for (const f of files.slice(0, at)) await pg.exec(readFileSync(`drizzle/${f}`, "utf8"));
  await pg.exec(`
    INSERT INTO events (id, name, owner_id, season, theme) VALUES ('00000000-0000-4000-8000-000000000001', 'e', 'u', 's', '{}');
    INSERT INTO teams (id, event_id, name) VALUES ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 't');
    INSERT INTO rubrics (id, event_id, name, definition) VALUES ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', 'r', '{}');
    INSERT INTO judging_sessions (id, event_id, team_id) SELECT i::uuid, '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002' FROM unnest(ARRAY['00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000005']) i;
    INSERT INTO rubric_evaluations (event_id, session_id, team_id, rubric_id, status, submitted_by, submitted_by_label, total, updated_at)
      SELECT s.event_id, s.id, s.team_id, '00000000-0000-4000-8000-000000000003', 'submitted', 'x', 'x', right(s.id::text, 1)::int, now() + (right(s.id::text, 1) || ' minutes')::interval FROM judging_sessions s;
  `);
  await pg.exec(readFileSync(`drizzle/${files[at]}`, "utf8"));
  const { rows } = await pg.query("SELECT total, status, sealed FROM rubric_evaluations ORDER BY total");
  expect(rows).toEqual([
    { total: 4, status: "submitted", sealed: false },
    { total: 5, status: "submitted", sealed: true },
  ]);
}, 60000);
