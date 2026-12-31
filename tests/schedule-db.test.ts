import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import { mutateSchedule } from "@/lib/schedule/mutate";
import { applyOp, diffState, type ItemInput, type Op } from "@/lib/schedule/ops";
import { DEFAULT_CONFIG } from "@/lib/schedule/schedule";
import { createSchedule, loadItems, loadLog, loadState, saveDiff, stateKey } from "@/lib/schedule/store";
import { toInstant } from "@/lib/schedule/time";

const { events, teams, judgingRooms, judgingSessions, matches, eventSchedule, scheduleItems, scheduleLog } = schema;
const TZ = "America/Sao_Paulo";
const theme = { preset: "x", colors: ["#000000", "#111111", "#ffffff"] as [string, string, string], background: null, blur: false };

describe("cronograma no banco", () => {
  let db: Db;
  let ev: schema.EventRow;
  let team: schema.TeamRow;
  const ctx = { newId: () => crypto.randomUUID(), memberIds: new Set<string>(), roundIds: new Set<string>(), by: "Ana", userId: "u1", now: 0 };
  const item = (o: Partial<ItemInput> = {}): ItemInput => ({ trackId: "geral", dayId: "d1", type: "activity", kind: "practice", title: "Treino", start: 600, end: 630, venues: ["v:palco"], ...o });
  const create = (o?: Partial<ItemInput>): Op => ({ op: "create", item: item(o) });
  const rev = async () => (await db.select({ r: events.revision }).from(events).where(eq(events.id, ev.id)))[0].r;

  beforeAll(async () => {
    const pg = drizzle(new PGlite(), { schema });
    await migrate(pg, { migrationsFolder: "./drizzle" });
    db = pg as unknown as Db;
    [ev] = await db.insert(events).values({ name: "T", ownerId: "u", season: "s", format: "alliance", theme }).returning();
    [team] = await db.insert(teams).values({ eventId: ev.id, name: "Alfa" }).returning();
    const config = { ...DEFAULT_CONFIG, venues: [{ id: "v:palco", name: "Palco", kind: "stage" as const }], days: [{ id: "d1", date: "2027-03-12", label: "", open: 480, start: 480, close: 1080 }] };
    expect(await createSchedule(db, ev.id, "abcdefgh2345", config)).toBe(true);
    // Montar duas vezes não apaga o que já existe.
    expect(await createSchedule(db, ev.id, "outroslug999", config)).toBe(false);
  }, 60000);

  it("grava, avisa o telão e registra o histórico numa instrução só", async () => {
    const before = await rev();
    const key = await stateKey(db, ev.id);
    expect(await mutateSchedule(db, ev, create(), ctx)).toMatchObject({ status: "saved" });
    expect(await rev()).toBe(before + 1);
    expect(await stateKey(db, ev.id)).not.toBe(key);
    const [i] = await loadItems(db, ev.id);
    expect(i).toMatchObject({ title: "Treino", start: 600, end: 630, venues: ["v:palco"], scope: null, version: 1 });
    expect((await loadLog(db, ev.id))[0]).toMatchObject({ action: "create", title: "Treino", by: "Ana", itemId: i.id });
  });

  it("conflito sem justificativa não grava nada; com justificativa grava a exceção", async () => {
    const n = (await loadItems(db, ev.id)).length;
    const r = await mutateSchedule(db, ev, create({ title: "Outro" }), ctx);
    expect(r).toMatchObject({ status: "conflict", issues: [{ rule: "venue_overlap" }] });
    expect(await loadItems(db, ev.id)).toHaveLength(n);
    await expect(mutateSchedule(db, ev, create({ title: "Outro" }), ctx, " ")).rejects.toThrow(/justificativa/);
    expect(await mutateSchedule(db, ev, create({ title: "Outro" }), ctx, "O palco comporta as duas")).toMatchObject({ status: "saved", excused: 1 });
    const { row } = (await loadState(db, ev))!;
    expect(Object.values(row.config.exceptions)).toMatchObject([{ reason: "O palco comporta as duas", by: "Ana" }]);
  });

  it("versão velha não grava", async () => {
    const { row, state } = (await loadState(db, ev))!;
    const diff = diffState(state, applyOp(state, create({ title: "Atrasada", start: 900, end: 930 }), ctx));
    const who = { by: "u", label: "u", reason: null };
    const v = await saveDiff(db, ev.id, row.version, diff, who);
    expect(v).toBe(row.version + 1);
    const again = diffState(state, applyOp(state, create({ title: "Fantasma", start: 900, end: 930 }), ctx));
    const logs = (await db.select().from(scheduleLog)).length;
    expect(await saveDiff(db, ev.id, row.version, again, who)).toBeNull();
    expect((await loadItems(db, ev.id)).some((i) => i.title === "Fantasma")).toBe(false);
    expect((await db.select().from(scheduleLog)).length).toBe(logs);
  });

  it("duas pessoas disputando o mesmo horário e local: só uma entra", async () => {
    const op = (title: string) => create({ title, start: 1000, end: 1030 });
    const res = await Promise.all([mutateSchedule(db, ev, op("P1"), ctx), mutateSchedule(db, ev, op("P2"), ctx)]);
    expect(res.map((r) => r.status).sort()).toEqual(["conflict", "saved"]);
    expect((await loadItems(db, ev.id)).filter((i) => i.start === 1000)).toHaveLength(1);
  });

  it("partidas e sessões mudam no registro de origem", async () => {
    const at = (m: number) => new Date(toInstant("2027-03-12", m, TZ));
    const [m] = await db.insert(matches).values({ eventId: ev.id, number: 1, field: "Campo 1", scheduledAt: at(800), red: [{ teamId: team.id }], blue: [] }).returning();
    const [room] = await db.insert(judgingRooms).values({ eventId: ev.id, name: "Sala 1" }).returning();
    const [s] = await db.insert(judgingSessions).values({ eventId: ev.id, teamId: team.id, roomId: room.id, startsAt: at(700), durationMin: 20 }).returning();
    expect(await mutateSchedule(db, ev, { op: "move", id: `match:${m.id}`, dayId: "d1", start: 860, end: 865 }, ctx)).toMatchObject({ status: "saved" });
    expect(await mutateSchedule(db, ev, { op: "move", id: `session:${s.id}`, dayId: "d1", start: 855, end: 885 }, ctx)).toMatchObject({ status: "conflict", issues: [{ rule: "team_overlap" }] });
    expect(await mutateSchedule(db, ev, { op: "move", id: `session:${s.id}`, dayId: "d1", start: 740, end: 770 }, ctx)).toMatchObject({ status: "saved" });
    expect((await db.select().from(matches))[0].scheduledAt).toEqual(at(860));
    expect((await db.select().from(judgingSessions))[0]).toMatchObject({ startsAt: at(740), durationMin: 30, roomId: room.id, status: "scheduled" });
  });

  it("bloco, conteúdo e exclusão em lote", async () => {
    await mutateSchedule(db, ev, create({ type: "block", kind: "session", title: "Bloco", start: 480, end: 590, venues: [] }), ctx);
    const block = (await loadItems(db, ev.id)).find((i) => i.title === "Bloco")!;
    await mutateSchedule(db, ev, create({ title: "Filha", start: 500, end: 520, parentId: block.id }), ctx);
    await mutateSchedule(db, ev, { op: "bulk", ids: [block.id], action: { kind: "delete" } }, ctx);
    const kid = (await loadItems(db, ev.id)).find((i) => i.title === "Filha")!;
    expect(kid.parentId).toBeNull();
    expect((await loadItems(db, ev.id)).some((i) => i.id === block.id)).toBe(false);
  });

  it("não altera atividade de outro evento", async () => {
    const [other] = await db.insert(events).values({ name: "O", ownerId: "u", season: "s", theme }).returning();
    await createSchedule(db, other.id, "outroevento2", { ...DEFAULT_CONFIG });
    const [mine] = await loadItems(db, ev.id);
    const { row, state } = (await loadState(db, other))!;
    await saveDiff(db, other.id, row.version, { ...diffState(state, state), upserts: [{ ...mine, title: "Invadida" }], deletes: [mine.id] }, { by: "x", label: "x", reason: null }).catch(() => null);
    expect((await loadItems(db, ev.id)).find((i) => i.id === mine.id)?.title).toBe(mine.title);
  });

  it("apagar o evento leva tudo junto", async () => {
    await db.delete(events).where(eq(events.id, ev.id));
    expect(await db.select().from(scheduleItems)).toHaveLength(0);
    expect((await db.select().from(eventSchedule)).some((r) => r.eventId === ev.id)).toBe(false);
    expect(await db.select().from(scheduleLog).where(eq(scheduleLog.eventId, ev.id))).toHaveLength(0);
  });
});
