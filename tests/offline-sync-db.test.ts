import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import type { OutboxItem } from "@/lib/offline/types";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));
const h = vi.hoisted(() => ({ db: null as unknown, scorer: null as unknown }));
vi.mock("@/db/client", () => ({ getDb: async () => h.db }));
vi.mock("@/lib/live/live-hub", async () => {
  const { buildSnapshot, getEventById } = await import("@/lib/live/snapshot");
  return { nudge: () => {}, getSnapshot: async (id: string, a: "staff") => buildSnapshot((await getEventById(id))!, a) };
});
vi.mock("@/lib/auth/access", () => ({
  AccessError: class extends Error {},
  getScorer: async () => h.scorer,
  getIdentity: async () => ({ name: "Bia" }),
  hasRole: () => true,
  requireScoreEditor: async (id: string) => ({
    userId: "u",
    role: "admin",
    event: (await (h.db as Db).select().from(schema.events).where(eq(schema.events.id, id)))[0],
  }),
  requireEventRole: async (id: string) => ({
    userId: "u",
    role: "admin",
    event: (await (h.db as Db).select().from(schema.events).where(eq(schema.events.id, id)))[0],
  }),
}));

const { syncOutbox } = await import("@/lib/offline/sync");
const { resolveOffline } = await import("@/app/actions/ops");
const { createPrizes, decide, sendToCeremony, updatePrize } = await import("@/app/actions/prizes");
const { loadPrizes } = await import("@/lib/prizes/store");
const { loadAwards } = await import("@/lib/awards/store");
const { beat, callTeams, loadCalls, markTeam, publicCalls } = await import("@/lib/ops/store");
const { loadOps } = await import("@/lib/ops/load");
const { applyCheckin, loadCheckin } = await import("@/lib/checkin/store");
const { newPrize } = await import("@/lib/prizes/prizes");

let db: Db;
let ev: schema.EventRow;
let t1: string, t2: string, r1: string, r2: string;
const theme = { preset: "x", colors: ["#000000", "#ff0000", "#ffffff"] as [string, string, string], background: null, blur: false };
const mesa = (n: string) => ({ by: `code:${n}`, label: `Mesa ${n}`, via: "code", allowedRoundIds: null });

beforeAll(async () => {
  const p = drizzle(new PGlite(), { schema });
  await migrate(p, { migrationsFolder: "./drizzle" });
  h.db = db = p as unknown as Db;
}, 60_000);
beforeEach(async () => {
  h.scorer = mesa("1");
  [ev] = await db.insert(schema.events).values({ name: "Copa", ownerId: "u", season: "custom", format: "fll", status: "live", theme }).returning();
  await db.insert(schema.eventSettings).values({ eventId: ev.id, enablePlayoffs: false, requireTeamConfirmation: false });
  [t1, t2] = (
    await db
      .insert(schema.teams)
      .values([
        { eventId: ev.id, name: "Alfa" },
        { eventId: ev.id, name: "Beta" },
      ])
      .returning()
  ).map((t) => t.id);
  [r1, r2] = (
    await db
      .insert(schema.rounds)
      .values([
        { eventId: ev.id, name: "Round 1", position: 1, kind: "qualifying" },
        { eventId: ev.id, name: "Round 2", position: 2, kind: "qualifying" },
      ])
      .returning()
  ).map((r) => r.id);
});
const item = (teamId: string, roundId: string, responses: unknown = {}): OutboxItem => ({
  id: crypto.randomUUID(),
  madeAt: Date.now() - 60_000,
  title: "x",
  value: "0",
  points: 0,
  payload: { kind: "score", teamId, roundId, responses, teamConfirmed: true },
});
const scoresOf = () => db.select().from(schema.scores).where(eq(schema.scores.eventId, ev.id));

describe("envio guardado sem internet", () => {
  it("grava uma vez, mesmo chegando repetido", async () => {
    const i = item(t1, r1);
    expect(await syncOutbox(ev.id, [i])).toMatchObject([{ status: "applied" }]);
    expect(await syncOutbox(ev.id, [i])).toMatchObject([{ status: "applied" }]);
    // A resposta se perdeu e a mesa guardou com outro id: a mesma súmula não vira conflito.
    expect(await syncOutbox(ev.id, [item(t1, r1)])).toMatchObject([{ status: "applied" }]);
    expect(await scoresOf()).toHaveLength(1);
  });
  it("outra mesa chegou antes: nada é sobrescrito e a organização decide", async () => {
    h.scorer = mesa("2");
    await syncOutbox(ev.id, [item(t1, r1)]);
    h.scorer = mesa("1");
    const i = item(t1, r1);
    expect(await syncOutbox(ev.id, [i])).toMatchObject([{ status: "conflict", message: "Alfa, Round 1" }]);
    expect((await scoresOf())[0].submittedBy).toBe("code:2");
    expect((await loadOps(ev, true)).conflicts).toMatchObject([{ id: i.id, by: "Mesa 1" }]);
    expect(await resolveOffline(ev.id, i.id, "use")).toMatchObject({ ok: true });
    expect((await scoresOf())[0]).toMatchObject({ submittedBy: "code:1", status: "approved" });
    expect(await resolveOffline(ev.id, i.id, "keep")).toMatchObject({ ok: false });
    expect((await loadOps(ev, true)).conflicts).toEqual([]);
  });
  it("evento pausado ou encerrado: espera no aparelho, não some", async () => {
    await db.update(schema.eventSettings).set({ submissionsPaused: true }).where(eq(schema.eventSettings.eventId, ev.id));
    const i = item(t1, r1);
    expect(await syncOutbox(ev.id, [i])).toMatchObject([{ status: "waiting" }]);
    await db.update(schema.eventSettings).set({ submissionsPaused: false }).where(eq(schema.eventSettings.eventId, ev.id));
    await db.update(schema.events).set({ status: "finished" }).where(eq(schema.events.id, ev.id));
    expect(await syncOutbox(ev.id, [i])).toMatchObject([{ status: "waiting" }]);
    await db.update(schema.events).set({ status: "live" }).where(eq(schema.events.id, ev.id));
    expect(await syncOutbox(ev.id, [i])).toMatchObject([{ status: "applied" }]);
  });
  it("sem sessão devolve null; lixo e equipe de fora não derrubam o resto", async () => {
    const bad = item(crypto.randomUUID(), r1);
    expect((await syncOutbox(ev.id, [{ id: "x" } as OutboxItem, bad, item(t2, r1)]))!.map((r) => r.status)).toEqual(["conflict", "applied"]);
    h.scorer = null;
    expect(await syncOutbox(ev.id, [item(t1, r2)])).toBeNull();
  });
  it("credenciamento guarda a hora em que a equipe chegou", async () => {
    const when = Date.now() - 40 * 60_000;
    await applyCheckin(db, ev.id, t1, { arrived: true }, "Ana", when);
    await applyCheckin(db, ev.id, t2, { arrived: true }, "Ana", Date.now() + 9e9);
    const list = (await loadCheckin(db, ev.id))!.teams;
    expect(Math.abs(list[0].arrivedAt! - when)).toBeLessThan(1000);
    expect(list[1].arrivedAt!).toBeLessThanOrEqual(Date.now() + 1000);
  });
});

describe("fila e presença", () => {
  const e = { entryId: "round:x", title: "Round 1", place: "Arena 1" };
  it("dois toques são uma chamada; quem chegou não volta a ser chamado; equipe de outro evento é ignorada", async () => {
    const [other] = await db.insert(schema.events).values({ name: "Outro", ownerId: "u", season: "x", theme }).returning();
    const [alien] = await db.insert(schema.teams).values({ eventId: other.id, name: "Intrusa" }).returning();
    expect(await callTeams(db, ev.id, e, [t1, t2, alien.id], "Ana")).toBe(2);
    await callTeams(db, ev.id, e, [t1], "Bia");
    expect((await loadCalls(db, ev.id)).find((c) => c.teamId === t1)!.times).toBe(1);
    expect(await publicCalls(db, ev.id)).toHaveLength(2);
    await markTeam(db, ev.id, e, t1, "here", "Ana");
    expect(await callTeams(db, ev.id, e, [t1], "Ana")).toBe(0);
    expect((await publicCalls(db, ev.id)).map((c) => c.team)).toEqual(["Beta"]);
    expect(await markTeam(db, ev.id, e, alien.id, "here", "Ana")).toBe(false);
  });
  it("sem cronograma a fila mostra quem falta na rodada, e a presença aparece na central", async () => {
    await beat(db, ev.id, { id: "u9", label: "Caio" }, "mesa", { busy: true, detail: "Avaliando Alfa", queued: 2 });
    const d = await loadOps(ev, false);
    expect(d.entries.map((x) => x.teamIds[0]).sort()).toEqual([t1, t2].sort());
    expect(d.stations).toMatchObject([{ label: "Caio", busy: true, queued: 2 }]);
    expect(d.conduct).toBeNull();
    expect(d.arrived).toBeNull();
  });
});

describe("prêmios até a cerimônia", () => {
  it("decisão fora da regra exige justificativa; mudar a regra reabre; cerimônia recebe só os decididos", async () => {
    expect(
      await createPrizes(ev.id, [
        newPrize({ title: "Espírito", rules: { arrived: false, minPlayed: 1, evaluated: false, noWarning: false, exclusive: false } }),
        newPrize({ title: "Aberto" }),
      ]),
    ).toMatchObject({ ok: true });
    let [p] = await loadPrizes(db, ev.id);
    const win = [{ place: 1 as const, teamId: t1 }];
    expect(await decide(ev.id, p.id, p.version, win, "")).toMatchObject({ ok: false, error: expect.stringContaining("justificativa") });
    expect(await decide(ev.id, p.id, p.version, win, "Decisão do júri")).toMatchObject({ ok: true });
    expect(await decide(ev.id, p.id, p.version, win, "De novo")).toMatchObject({ ok: false });
    expect(await sendToCeremony(ev.id)).toMatchObject({ ok: true, data: { added: 1, updated: 0 } });
    expect(await sendToCeremony(ev.id)).toMatchObject({ ok: true, data: { added: 0, updated: 1 } });
    const { deck } = await loadAwards(ev.id);
    expect(deck.slides).toMatchObject([{ title: "Espírito", source: `prize:${p.id}`, winners: [{ teamId: t1, place: 1 }] }]);
    [p] = await loadPrizes(db, ev.id);
    expect(await updatePrize(ev.id, p.id, p.version, { ...p.config, title: "Novo nome" })).toMatchObject({ data: { reopened: false } });
    [p] = await loadPrizes(db, ev.id);
    expect(await updatePrize(ev.id, p.id, p.version, { ...p.config, places: 3 })).toMatchObject({ data: { reopened: true } });
    expect((await loadPrizes(db, ev.id))[0].decided).toBe(false);
  });
});
