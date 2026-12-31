import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import { cleanSteps, DEFAULT_STEPS, stateOf } from "@/lib/checkin/checkin";
import { applyCheckin, eventOfSlug, loadCheckin } from "@/lib/checkin/store";
import { linkSlug } from "@/lib/codes/link-slug";
import { duplicateEvent } from "@/lib/events/duplicate";
import { averageResponse, queueOrder, waited, type HelpCall } from "@/lib/help/help";
import { activeCalls, cancelCall, closeCall, closedCalls, myCall, openCall, takeCall } from "@/lib/help/store";

const { events, eventSettings, eventMembers, rounds, accessCodes, teams, rubrics, judgingRooms, scores, judgingSessions, eventCheckin, teamCheckins, helpCalls } = schema;
let db: Db;
let ev: schema.EventRow;
let team: schema.TeamRow;
const theme = { preset: "x", colors: ["#000000", "#ff0000", "#ffffff"] as [string, string, string], background: null, blur: false };

beforeAll(async () => {
  const pg = drizzle(new PGlite(), { schema });
  await migrate(pg, { migrationsFolder: "./drizzle" });
  db = pg as unknown as Db;
  [ev] = await db.insert(events).values({ name: "Regional", code: "ABC234", status: "live", ownerId: "dono", season: "bioglow", theme, timerDurationSec: 200 }).returning();
  await db.insert(eventSettings).values({ eventId: ev.id, rankingMode: "sum", submissionsPaused: true, mesaNotice: "hoje", screenMessage: { text: "oi", tone: "info", at: 1, until: null } });
  await db.insert(eventMembers).values([
    { eventId: ev.id, userId: "dono", email: "d@x", role: "owner" },
    { eventId: ev.id, userId: "adm", email: "a@x", role: "admin" },
  ]);
  const [r1] = await db.insert(rounds).values([{ eventId: ev.id, name: "R1", position: 1, meta: { arenaId: "a1" } }, { eventId: ev.id, name: "R2", position: 2 }]).returning();
  await db.insert(accessCodes).values({ eventId: ev.id, label: "Mesa 1", code: "MESA22", allowedRoundIds: [r1.id] });
  [team] = await db.insert(teams).values({ eventId: ev.id, name: "Alfa", number: "1" }).returning();
  const [rb] = await db.insert(rubrics).values({ eventId: ev.id, name: "Projeto", definition: { version: 1 } as never, weight: 2 }).returning();
  const [room] = await db.insert(judgingRooms).values({ eventId: ev.id, name: "Sala 1", code: "SALA22", rubricIds: [rb.id] }).returning();
  await db.insert(judgingSessions).values({ eventId: ev.id, teamId: team.id, roomId: room.id });
  await db.insert(scores).values({ eventId: ev.id, teamId: team.id, roundId: r1.id, points: 10, submittedBy: "x", submittedByLabel: "x" });
}, 60000);

describe("duplicar evento", () => {
  it("copia a configuração e religa rodadas e rubricas aos ids novos", async () => {
    const id = await duplicateEvent(db, ev, { userId: "adm", email: "a@x", name: "Ana" }, { name: "Nova", teams: true, judging: true, members: true });
    const [n] = await db.select().from(events).where(eq(events.id, id));
    expect(n).toMatchObject({ name: "Nova", status: "draft", code: null, ownerId: "adm", timerDurationSec: 200 });
    expect((await db.select().from(eventSettings).where(eq(eventSettings.eventId, id)))[0]).toMatchObject({ rankingMode: "sum", submissionsPaused: false, mesaNotice: null, screenMessage: null });
    const rs = await db.select().from(rounds).where(eq(rounds.eventId, id));
    expect(rs.map((r) => r.name).sort()).toEqual(["R1", "R2"]);
    const r1 = rs.find((r) => r.name === "R1")!;
    expect(r1.meta).toEqual({ arenaId: "a1" });
    expect((await db.select().from(accessCodes).where(eq(accessCodes.eventId, id)))[0]).toMatchObject({ label: "Mesa 1", code: null, allowedRoundIds: [r1.id] });
    const [rb] = await db.select().from(rubrics).where(eq(rubrics.eventId, id));
    expect((await db.select().from(judgingRooms).where(eq(judgingRooms.eventId, id)))[0]).toMatchObject({ code: null, rubricIds: [rb.id] });
    const members = await db.select().from(eventMembers).where(eq(eventMembers.eventId, id));
    expect(members.map((m) => [m.userId, m.role]).sort()).toEqual([["adm", "owner"], ["dono", "admin"]]);
    expect(await db.select().from(teams).where(eq(teams.eventId, id))).toHaveLength(1);
    // Nada do que aconteceu no original.
    expect(await db.select().from(scores).where(eq(scores.eventId, id))).toHaveLength(0);
    expect(await db.select().from(judgingSessions).where(eq(judgingSessions.eventId, id))).toHaveLength(0);
    expect((await db.select().from(events).where(eq(events.id, ev.id)))[0]).toMatchObject({ code: "ABC234", status: "live" });
  });
  it("respeita o que não foi pedido e não deixa sobra se falhar", async () => {
    const id = await duplicateEvent(db, ev, { userId: "dono", email: "d@x", name: null }, { name: "Só base", teams: false, judging: false, members: false });
    for (const t of [teams, rubrics, judgingRooms] as const) expect(await db.select().from(t).where(eq(t.eventId, id))).toHaveLength(0);
    expect(await db.select().from(eventMembers).where(eq(eventMembers.eventId, id))).toHaveLength(1);
    const before = (await db.select().from(events)).length;
    const bad = { ...db, select: db.select.bind(db), delete: db.delete.bind(db), insert: (t: unknown) => (t === rounds ? { values: () => Promise.reject(new Error("falhou")) } : db.insert(t as typeof events)) } as unknown as Db;
    await expect(duplicateEvent(bad, ev, { userId: "dono", email: "d@x", name: null }, { name: "Quebra", teams: true, judging: true, members: true })).rejects.toThrow("falhou");
    expect((await db.select().from(events)).length).toBe(before);
  });
});

describe("credenciamento", () => {
  it("marca chegada, itens e não atropela quem mexe junto", async () => {
    const get = async () => (await loadCheckin(db, ev.id))!.teams[0];
    expect(stateOf(await get(), DEFAULT_STEPS)).toBe("missing");
    await Promise.all([applyCheckin(db, ev.id, team.id, { step: { id: "forms", on: true } }, "Ana"), applyCheckin(db, ev.id, team.id, { step: { id: "kit", on: true } }, "Rui")]);
    const a = await get();
    expect(a.done).toEqual({ forms: true, kit: true });
    expect(a.arrivedAt).not.toBeNull();
    expect(stateOf(a, DEFAULT_STEPS)).toBe("pending");
    await applyCheckin(db, ev.id, team.id, { step: { id: "robot", on: true } }, "Ana");
    await applyCheckin(db, ev.id, team.id, { people: 7 }, "Ana");
    await applyCheckin(db, ev.id, team.id, { note: "  falta  crachá " }, "Ana");
    const b = await get();
    expect(b).toMatchObject({ people: 7, note: "falta crachá", arrivedAt: a.arrivedAt });
    expect(stateOf(b, DEFAULT_STEPS)).toBe("ready");
    await applyCheckin(db, ev.id, team.id, { arrived: false }, "Ana");
    expect(await get()).toMatchObject({ arrivedAt: null, people: 7, done: { forms: true } });
  });
  it("recusa equipe de outro evento, item inventado e link desativado", async () => {
    const [other] = await db.insert(events).values({ name: "O", ownerId: "x", season: "s", theme }).returning();
    expect(await applyCheckin(db, other.id, team.id, { arrived: true }, "x")).toBe(false);
    expect(await applyCheckin(db, ev.id, "x' or 1=1", { arrived: true }, "x")).toBe(false);
    await applyCheckin(db, ev.id, team.id, { step: { id: "hack", on: true } }, "x");
    expect((await db.select().from(teamCheckins))[0].done).not.toHaveProperty("hack");
    const slug = linkSlug();
    await db.insert(eventCheckin).values({ eventId: ev.id, slug, shared: true, steps: DEFAULT_STEPS });
    expect(await eventOfSlug(db, slug)).toBe(ev.id);
    await db.update(eventCheckin).set({ shared: false });
    expect(await eventOfSlug(db, slug)).toBeNull();
    let n = 0;
    expect(cleanSteps([{ id: "forms", label: " A " }, { label: "a" }, { label: "" }, { id: "forms", label: "B" }, { id: "../x", label: "C" }], () => `n${++n}`)).toEqual([{ id: "forms", label: "A" }, { id: "n1", label: "B" }, { id: "n2", label: "C" }]);
  });
});

describe("chamados", () => {
  const mesa = { id: "code:1", label: "Mesa 1 · Bia" };
  it("um ativo por mesa, um só assume, e só quem pediu cancela", async () => {
    const two = await Promise.all([openCall(db, ev.id, mesa, "tech", "tablet"), openCall(db, ev.id, mesa, "referee", "")]);
    expect(two.filter(Boolean)).toHaveLength(1);
    const c = (await myCall(db, ev.id, mesa.id))!;
    expect(await myCall(db, ev.id, "code:2")).toBeNull();
    await cancelCall(db, ev.id, "code:2");
    expect(await activeCalls(db, ev.id)).toHaveLength(1);
    const took = await Promise.all([takeCall(db, ev.id, c.id, "Ana"), takeCall(db, ev.id, c.id, "Rui")]);
    expect(took.filter(Boolean)).toHaveLength(1);
    await closeCall(db, ev.id, c.id, "Leo");
    expect((await closedCalls(db, ev.id))[0].takenBy).toMatch(/Ana|Rui/);
    expect(await openCall(db, ev.id, mesa, "nada" as never, "x")).toBe(true);
    expect((await myCall(db, ev.id, mesa.id))!.kind).toBe("other");
    await cancelCall(db, ev.id, mesa.id);
    expect(await activeCalls(db, ev.id)).toHaveLength(0);
  });
  it("ordena a fila e não mexe no telão", async () => {
    const c = (id: string, o: Partial<HelpCall>): HelpCall => ({ id, caller: "", kind: "tech", note: "", status: "open", takenBy: null, createdAt: 0, takenAt: null, closedAt: null, ...o });
    expect([c("a", { createdAt: 1, status: "taken" }), c("b", { createdAt: 3 }), c("c", { createdAt: 2 }), c("d", { createdAt: 9, kind: "health" })].sort(queueOrder).map((x) => x.id)).toEqual(["d", "c", "b", "a"]);
    expect([waited(0, 59_000), waited(0, 5 * 60_000), waited(0, 65 * 60_000)]).toEqual(["agora", "5 min", "1h05"]);
    expect(averageResponse([c("a", { takenAt: 60_000 }), c("b", { takenAt: 120_000 }), c("c", {})])).toBe(1.5);
    const rev = async () => (await db.select({ r: events.revision }).from(events).where(eq(events.id, ev.id)))[0].r;
    const before = await rev();
    await openCall(db, ev.id, mesa, "health", "");
    await applyCheckin(db, ev.id, team.id, { arrived: true }, "x");
    expect(await rev()).toBe(before);
    await db.delete(events).where(eq(events.id, ev.id));
    expect(await db.select().from(helpCalls)).toHaveLength(0);
    expect(await db.select().from(teamCheckins)).toHaveLength(0);
  });
});
