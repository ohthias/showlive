import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import { FLL_FORMAT } from "@/lib/competition/format";
import { buckets, buildRecap, clock, longestGap, recapText, type Area, type Recap, type RecapInput } from "@/lib/recap/recap";
import { missionUse } from "@/lib/recap/missions";
import { collect, loadNotes } from "@/lib/recap/store";

const TZ = "America/Sao_Paulo";
const at = (hm: string, day = "12") => Date.parse(`2026-12-${day}T${hm}:00-03:00`);
const base: RecapInput = { timezone: TZ, format: FLL_FORMAT, teams: [], rounds: [], scores: [], missions: [], matches: null, activity: [], rubrics: [], sheets: [], absentSessions: [], schedule: [], checkins: null, calls: [] };
const teams = ["Alfa", "Beta", "Gama"].map((name, i) => ({ id: `t${i}`, name }));
const rounds = [1, 2].map((n) => ({ id: `r${n}`, name: `Round ${n}`, qualifying: true }));
const score = (t: number, r: number, points: number, hm: string, by = "Mesa 1 · Bia") => ({ teamId: `t${t}`, roundId: `r${r}`, points, at: at(hm), by, confirmed: false, pending: false });
const find = (r: Recap, area: Area, title: string) => r.areas.find((a) => a.area === area)!.findings.find((f) => f.title === title);

describe("resumo: regras", () => {
  it("sem registro não vira ponto baixo", () => {
    const r = buildRecap(base);
    expect(r.areas.every((a) => !a.hasData && !a.findings.length)).toBe(true);
    expect(r.period).toBeNull();
  });

  it("arena: extremos, evolução, queda e notas que faltaram", () => {
    const r = buildRecap({ ...base, teams, rounds, scores: [score(0, 1, 100, "09:00"), score(1, 1, 200, "09:10"), score(2, 1, 0, "09:20"), score(0, 2, 300, "10:00"), score(1, 2, 150, "10:10")] });
    expect(find(r, "arena", "Maior nota")).toMatchObject({ value: "300 pts", detail: "Alfa, em Round 2" });
    expect(find(r, "arena", "Maior evolução")!.value).toBe("Alfa");
    expect(find(r, "arena", "Maior queda")!.value).toBe("Beta");
    expect(find(r, "arena", "Rodadas zeradas")!.detail).toBe("Gama");
    expect(find(r, "arena", "Notas da classificação que faltaram")).toMatchObject({ value: "1 de 6", detail: "Gama" });
    expect(r.period).toBe("12/12, das 09:00 às 10:10");
  });

  it("arena: em prova de tempo, menor é melhor", () => {
    const r = buildRecap({ ...base, format: { direction: "lower", unit: "s", decimals: 2 }, teams, rounds, scores: [score(0, 1, 40, "09:00"), score(1, 1, 25, "09:10"), score(0, 2, 30, "10:00"), score(1, 2, 28, "10:10")] });
    expect(find(r, "arena", "Melhor resultado")!.value).toBe("25.00 s");
    expect(find(r, "arena", "Maior evolução")!.value).toBe("Alfa");
    expect(find(r, "arena", "Rodadas zeradas")).toBeUndefined();
  });

  it("missões empatadas aparecem juntas", () => {
    const bar = (label: string, percent: number) => ({ label, percent, detail: "d" });
    const r = buildRecap({ ...base, teams, rounds, scores: [score(0, 1, 1, "09:00")], missions: [bar("M1", 90), bar("M2", 10), bar("M3", 10)] });
    expect(find(r, "arena", "Missão mais cumprida")!.value).toBe("M1");
    expect(find(r, "arena", "Missão que mais travou as equipes")).toMatchObject({ value: "2 missões empatadas", detail: "M2 e M3. d" });
  });

  it("ritmo: usa o fuso do evento, separa os dias e desconta as pausas sem contar em dobro", () => {
    const c = clock(TZ);
    const times = [at("09:05"), at("09:20"), at("11:30"), at("14:00"), at("08:00", "13")];
    const d = buckets(times, c);
    expect(d.map((x) => x.label)).toEqual(["12/12", "13/12"]);
    expect(d[0].buckets[0]).toEqual({ from: "09:00", count: 2 });
    expect(d[0].buckets.at(-1)).toEqual({ from: "14:00", count: 1 });
    // 11:30–14:00 tem 1h30 de almoço (duas pausas sobrepostas): sobra 1h; ganha 09:20–11:30.
    const almoco = [{ from: at("12:00"), to: at("13:30") }, { from: at("12:00"), to: at("13:00") }];
    expect(longestGap(times, almoco, c)).toMatchObject({ min: 130, paused: false });
    expect(longestGap(times, [], c)).toMatchObject({ min: 150 });
  });

  it("ritmo: empate no pico mostra todos, e lançamento em lote não conta", () => {
    const r = (hms: string[]) => buildRecap({ ...base, teams, rounds, scores: hms.map((h, i) => score(i % 3, 1 + (i % 2), 10, h)) });
    expect(find(r(["09:05", "09:40", "10:10"]), "ritmo", "Horários de pico")!.value).toBe("09:00, 09:30 e 10:00");
    expect(find(r(["09:05", "09:10", "10:10"]), "ritmo", "Horário de pico")!.value).toBe("09:00 às 09:30");
    expect(r(["20:19", "20:19", "20:20"]).areas.find((a) => a.area === "ritmo")!.hasData).toBe(false);
  });

  it("alianças: placar, equilíbrio, ausência e atraso", () => {
    const m = (number: number, red: number, blue: number, sched: string, done: string, noshow: string[] = []) => ({ number, at: at(sched), doneAt: at(done), final: true, confirmed: true, by: "Mesa 1", red: { teams: ["Alfa"], score: red, penalty: 0 }, blue: { teams: ["Beta"], score: blue, penalty: 5 }, noshow, dq: [] });
    const r = buildRecap({ ...base, teams, matches: [m(1, 50, 48, "09:00", "09:06"), m(2, 90, 10, "09:10", "09:50", ["Gama"]), m(3, 30, 20, "09:20", "09:55")] });
    expect(find(r, "arena", "Maior placar")).toMatchObject({ value: "90 pts", detail: "Alfa, na Q2" });
    expect(find(r, "arena", "Partida mais disputada")!.detail).toBe("Q1: 50 pts a 48 pts");
    expect(find(r, "arena", "Equipes que não apareceram na partida")!.detail).toBe("Gama");
    expect(find(r, "ritmo", "Partida mais atrasada")).toMatchObject({ value: "Q2" });
    expect(find(r, "arbitragem", "Equipes conferiram as súmulas")!.value).toBe("100%");
  });

  it("chamados: espera média, sem atendimento e cancelados fora da conta", () => {
    const call = (status: string, created: string, taken: string | null) => ({ caller: "Mesa 1 · Bia", kind: "Problema técnico", note: "Tablet", status, createdAt: at(created), takenAt: taken ? at(taken) : null });
    const r = buildRecap({ ...base, calls: [call("done", "09:00", "09:02"), call("done", "10:00", "10:20"), call("open", "11:00", null), call("cancelled", "11:30", null)] });
    expect(find(r, "chamados", "Atendimento demorado")!.value).toBe("11 min");
    expect(find(r, "chamados", "Chamados sem atendimento")!.value).toBe("1");
    expect(find(r, "chamados", "Maior espera")!.value).toBe("20 min");
    expect(r.areas.find((a) => a.area === "chamados")!.stats[0].value).toBe("3");
  });

  it("missões da FLL e itens do desafio", () => {
    const use = missionUse({ format: "fll", season: "bioglow", challenge: null }, [{ M01: { 0: 1 } }, { M01: { 0: 0 }, M03: { 0: 1 } }, {}]);
    expect(use.find((b) => b.label.startsWith("M01"))).toMatchObject({ percent: 50, detail: "Pontuou em 1 de 2 súmulas" });
    expect(use.some((b) => /^(GP|PT|EL) /.test(b.label))).toBe(false);
  });
});

describe("resumo: banco", () => {
  let db: Db;
  let ev: schema.EventRow;
  beforeAll(async () => {
    const pg = drizzle(new PGlite(), { schema });
    await migrate(pg, { migrationsFolder: "./drizzle" });
    db = pg as unknown as Db;
    [ev] = await db.insert(schema.events).values({ name: "E", ownerId: "u", season: "bioglow", theme: { preset: "x", colors: ["#000000", "#111111", "#ffffff"], background: null, blur: false } }).returning();
    const [t] = await db.insert(schema.teams).values({ eventId: ev.id, name: "Alfa" }).returning();
    const [r] = await db.insert(schema.rounds).values({ eventId: ev.id, name: "Round 1", position: 1 }).returning();
    await db.insert(schema.activity).values([
      { eventId: ev.id, kind: "score_edit", payload: { points: 1, previous: 2 } },
      { eventId: ev.id, kind: "scores_reset", payload: {} },
      { eventId: ev.id, kind: "score", payload: { points: 10 } },
    ]);
    await db.insert(schema.scores).values({ eventId: ev.id, teamId: t.id, roundId: r.id, points: 20, responses: { M01: { 0: 1 } }, submittedBy: "x", submittedByLabel: "Mesa 1" });
  }, 60000);

  it("ignora o que veio antes de zerar as notas e não mexe na revisão do telão", async () => {
    const rev = async () => (await db.select({ r: schema.events.revision }).from(schema.events).where(eq(schema.events.id, ev.id)))[0].r;
    const before = await rev();
    await db.insert(schema.recapNotes).values({ eventId: ev.id, area: "geral", kind: "high", text: "Público cheio", byLabel: "Ana" });
    const d = await collect(db, ev);
    expect(d.activity.map((a) => a.kind)).toEqual(["score"]);
    expect(d.scores).toHaveLength(1);
    expect(d.missions[0].percent).toBe(100);
    const notes = await loadNotes(db, ev.id);
    expect(recapText("Resumo: E", buildRecap({ ...base, ...d }), notes)).toContain("ESTRUTURA E PÚBLICO\nPontos altos\n- Público cheio");
    expect(await rev()).toBe(before);
  });

  it("lê cronograma, chegada e chamados quando existem, e segue sem eles", async () => {
    const has = async (t: string) => ((await db.execute(sql`SELECT to_regclass(${t}) IS NOT NULL AS ok`)) as unknown as { rows: { ok: boolean }[] }).rows[0].ok;
    if (await has("schedule_items")) {
      await db.execute(sql`INSERT INTO event_schedule (event_id, slug, config) VALUES (${ev.id}::uuid, 'abc', '{"timezone":"America/Manaus","days":[{"id":"d1","date":"2026-12-12"}]}')`);
      await db.execute(sql`INSERT INTO schedule_items (event_id, track_id, day_id, type, kind, title, start_min, end_min, delay_min) VALUES (${ev.id}::uuid, 'g', 'd1', 'break', 'lunch', 'Almoço', 720, 780, 15), (${ev.id}::uuid, 'g', NULL, 'activity', 'other', 'Solta', NULL, NULL, 0)`);
      const d = await collect(db, ev);
      expect(d.timezone).toBe("America/Manaus");
      expect(d.schedule[0]).toMatchObject({ title: "Almoço", isBreak: true, delay: 15, from: Date.parse("2026-12-12T12:00:00-04:00") });
      expect(d.schedule[1].from).toBeNull();
    }
    if (await has("help_calls")) {
      await db.execute(sql`INSERT INTO help_calls (event_id, caller_id, caller_label, kind) VALUES (${ev.id}::uuid, 'c', 'Mesa 1', 'tech')`);
      await db.execute(sql`INSERT INTO team_checkins (team_id, event_id, arrived_at, people, done) SELECT id, event_id, now(), 8, '{"forms":true}' FROM teams`);
      const d = await collect(db, ev);
      expect(d.calls[0]).toMatchObject({ caller: "Mesa 1", kind: "Problema técnico", takenAt: null });
      expect(d.checkins![0]).toMatchObject({ people: 8, pending: ["Kit e crachás entregues", "Robô inspecionado"] });
    }
    await db.execute(sql`DROP TABLE IF EXISTS help_calls, team_checkins, event_checkin, schedule_items, schedule_log, event_schedule CASCADE`);
    const d = await collect(db, ev);
    expect(d).toMatchObject({ timezone: TZ, schedule: [], checkins: null, calls: [] });
  });
});
