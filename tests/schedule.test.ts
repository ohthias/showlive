import { describe, expect, it } from "vitest";
import { applyOp, diffState, issuesOf, newBlockers, settleExceptions, suggestDays, type ItemInput, type Op, type OpContext } from "@/lib/schedule/ops";
import { publicSchedule, screenSchedule, toIcs } from "@/lib/schedule/public";
import { canNest, clocked, daySummary, DEFAULT_CONFIG, freeSlots, nested, project, shownStatuses } from "@/lib/schedule/schedule";
import { eventVenues } from "@/lib/schedule/store";
import { hhmm, parseHhmm, toInstant, toWall } from "@/lib/schedule/time";
import type { LogEntry, ScheduleState } from "@/lib/schedule/types";

const TZ = "America/Sao_Paulo";
let seq = 0;
const ctx: OpContext = { newId: () => `id${++seq}-aaaa`, memberIds: new Set(["m1"]), roundIds: new Set(["r1"]), by: "Ana", now: Date.UTC(2027, 2, 12, 12) };

const day = (id: string, date: string, open = 480, close = 1080, start = open) => ({ id, date, label: "", open, start, close });
const base = (): ScheduleState => ({
  config: { ...structuredClone(DEFAULT_CONFIG), days: [day("d1", "2027-03-12"), day("d2", "2027-03-13", 450, 1140), day("d3", "2027-03-20", 480, 960)] },
  items: [],
  matches: [],
  sessions: [],
  eventVenues: [
    { id: "table:1", name: "Mesa 1", kind: "table" },
    { id: "table:2", name: "Mesa 2", kind: "table" },
    { id: "room:a", name: "Sala A", kind: "room" },
  ],
  teams: ["Alfa", "Beta", "Gama", "Delta", "Épsilon"].map((name, i) => ({ id: `t${i + 1}`, name, number: i === 0 ? "101" : null })),
});
const act = (o: Partial<ItemInput> = {}): ItemInput => ({ trackId: "geral", dayId: "d1", type: "activity", kind: "match", title: "Partida", start: 600, end: 630, ...o });
const pause = (o: Partial<ItemInput> = {}): ItemInput => act({ type: "break", kind: "lunch", title: "Almoço", start: 720, end: 780, ...o });
const go = (s: ScheduleState, ...ops: Op[]) => ops.reduce((x, op) => applyOp(x, op, ctx), s);
const add = (s: ScheduleState, ...items: ItemInput[]) => go(s, ...items.map((item): Op => ({ op: "create", item })));
const rules = (s: ScheduleState) => issuesOf(s).map((i) => i.rule);
const byTitle = (s: ScheduleState, t: string) => s.items.find((i) => i.title === t)!;

describe("horários e fuso", () => {
  it("converte entre horário do evento e instante", () => {
    expect(new Date(toInstant("2027-03-12", 510, TZ)).toISOString()).toBe("2027-03-12T11:30:00.000Z");
    expect(toWall(Date.UTC(2027, 2, 13, 1, 30), TZ)).toEqual({ date: "2027-03-12", min: 1350 });
    // Meio-dia do dia em que Lisboa adianta o relógio.
    expect(new Date(toInstant("2027-03-28", 720, "Europe/Lisbon")).toISOString()).toBe("2027-03-28T11:00:00.000Z");
    expect(new Date(toInstant("2027-03-28", 30, "Europe/Lisbon")).toISOString()).toBe("2027-03-28T00:30:00.000Z");
    expect([hhmm(455), parseHhmm("07:35"), parseHhmm("24:00"), parseHhmm("24:01"), parseHhmm("x")]).toEqual(["07:35", 455, 1440, null, null]);
  });
  it("sugere os dias a partir do que já tem horário", () => {
    const at = (d: string, m: number) => toInstant(d, m, TZ);
    expect(suggestDays([{ at: at("2027-03-13", 1100), min: 30 }, { at: at("2027-03-12", 445), min: 30 }, { at: null, min: 5 }], TZ)).toEqual([
      { date: "2027-03-12", open: 420, close: 1080 },
      { date: "2027-03-13", open: 480, close: 1140 },
    ]);
  });
});

describe("dias do evento", () => {
  it("cada dia tem funcionamento próprio e não há datas repetidas", () => {
    const s = go(base(), { op: "saveDay", day: { date: "2027-03-14", label: "Finais", open: 480, start: 540, close: 960 } });
    expect(s.config.days.map((d) => d.date)).toEqual(["2027-03-12", "2027-03-13", "2027-03-14", "2027-03-20"]);
    expect(() => go(s, { op: "saveDay", day: { date: "2027-03-13" } })).toThrow(/Já existe um dia/);
    expect(() => go(s, { op: "saveDay", day: { date: "2027-02-30" } })).toThrow(/Data inválida/);
    expect(() => go(s, { op: "saveDay", day: { date: "2027-03-15", open: 600, close: 500 } })).toThrow(/encerramento/);
  });
  it("trocar dois dias leva a programação, as partidas e as sessões junto", () => {
    let s = add(base(), act({ title: "Abertura" }));
    s = { ...s, matches: [{ id: "x", number: 1, field: null, at: toInstant("2027-03-12", 600, TZ), teamIds: [], status: "scheduled" }], sessions: [{ id: "y", teamId: "t1", roomId: null, at: toInstant("2027-03-13", 660, TZ), min: 30, status: "scheduled", notes: null }] };
    const n = go(s, { op: "swapDays", a: "d1", b: "d2" });
    expect(n.config.days.map((d) => [d.id, d.date])).toEqual([["d2", "2027-03-12"], ["d1", "2027-03-13"], ["d3", "2027-03-20"]]);
    const e = project(n);
    expect(e.map((x) => [x.source, x.dayId, x.start])).toEqual([["item", "d1", 600], ["match", "d1", 600], ["session", "d2", 660]]);
  });
  it("remover um dia manda as atividades para outro ou para “sem dia”", () => {
    const s = add(base(), act());
    expect(go(s, { op: "removeDay", id: "d1", moveTo: "d2" }).items[0].dayId).toBe("d2");
    expect(rules(go(s, { op: "removeDay", id: "d1", moveTo: null }))).toEqual(["no_time"]);
    expect(() => go(s, { op: "removeDay", id: "d1", moveTo: "d1" })).toThrow();
  });
  it("diz se o dia está vazio, parcial ou completo", () => {
    let s = base();
    const sum = (x: ScheduleState) => daySummary(x.config.days[0], project(x));
    expect(sum(s).state).toBe("empty");
    s = add(s, act({ title: "A", start: 480, end: 720 }), pause());
    expect(sum(s)).toMatchObject({ state: "partial", activities: 1, gaps: [{ start: 780, end: 1080 }] });
    s = add(s, act({ title: "B", start: 800, end: 1080 }));
    expect(sum(s)).toMatchObject({ state: "full", first: { title: "A" }, last: { title: "B" }, gaps: [{ start: 780, end: 800 }] });
  });
});

describe("conflitos", () => {
  it("local ocupado, equipe em dois lugares e horários encostados", () => {
    const a = act({ title: "A", venues: ["table:1"], teamIds: ["t1"] });
    expect(rules(add(base(), a, act({ title: "B", start: 620, end: 650, venues: ["table:1"], teamIds: ["t1"] })))).toEqual(["venue_overlap", "team_overlap"]);
    // Encostado não sobrepõe, mas é intervalo curto para a equipe.
    const touch = issuesOf(add(base(), a, act({ title: "B", start: 630, end: 650, venues: ["table:1"], teamIds: ["t1"] })));
    expect(touch.map((i) => [i.rule, i.severity])).toEqual([["short_gap", "warn"]]);
    expect(rules(add(base(), a, act({ title: "B", dayId: "d2", venues: ["table:1"], teamIds: ["t1"] })))).toEqual([]);
  });
  it("uma dupla com vários locais em comum vira um aviso só", () => {
    const v = ["table:1", "table:2"];
    const i = issuesOf(add(base(), act({ title: "A", venues: v }), act({ title: "B", venues: v })));
    expect(i).toHaveLength(1);
    expect(i[0].message).toContain("Mesa 1, Mesa 2");
  });
  it("compara com partidas e sessões que já existem no evento", () => {
    const s = { ...add(base(), act({ title: "Treino", teamIds: ["t2"], venues: ["table:1"] })), sessions: [{ id: "y", teamId: "t2", roomId: "a", at: toInstant("2027-03-12", 615, TZ), min: 30, status: "scheduled" as const, notes: null }] };
    expect(rules(s)).toEqual(["team_overlap"]);
    expect(rules({ ...s, sessions: [{ ...s.sessions[0], status: "absent" as const }] })).toEqual([]);
  });
  it("funcionamento do dia: impede depois do encerramento, avisa antes do início", () => {
    const late = issuesOf(add(base(), act({ start: 1060, end: 1100, venues: ["table:1"] })));
    expect(late.map((i) => [i.rule, i.severity])).toEqual([["outside_hours", "block"]]);
    const s = go(base(), { op: "saveDay", day: { ...base().config.days[0], start: 540 } });
    expect(rules(add(s, act({ start: 500, end: 530, venues: ["table:1"] })))).toEqual(["before_start"]);
    expect(rules(add(s, act({ kind: "checkin", start: 500, end: 530, venues: ["table:1"] })))).toEqual([]);
  });
  it("pausa geral para tudo; pausa parcial só os espaços ou categorias dela", () => {
    const during = act({ title: "X", start: 700, end: 730, venues: ["table:1"], category: "FLL" });
    expect(rules(add(base(), during, pause()))).toEqual(["break_overlap"]);
    const some = (venues: string[], categories: string[]) => rules(add(base(), during, pause({ scope: { mode: "some", venues, categories } })));
    expect(some(["table:2"], [])).toEqual([]);
    expect(some(["table:1"], [])).toEqual(["break_overlap"]);
    expect(some([], ["fll"])).toEqual(["break_overlap"]);
    expect(some([], ["OBR"])).toEqual([]);
    expect(() => add(base(), pause({ scope: { mode: "some", venues: [], categories: [] } }))).toThrow(/afeta/);
  });
  it("mover uma pausa aponta as atividades que passam a conflitar", () => {
    const s = add(base(), act({ start: 780, end: 810, venues: ["table:1"] }), pause());
    const p = byTitle(s, "Almoço");
    const n = go(s, { op: "move", id: p.id, dayId: "d1", start: 750, end: 810 });
    expect(newBlockers(s, n).map((i) => i.rule)).toEqual(["break_overlap"]);
  });
  it("exceção justificada libera e é esquecida quando o conflito some", () => {
    const s0 = add(base(), act({ title: "A", venues: ["table:1"] }));
    const s1 = add(s0, act({ title: "B", venues: ["table:1"] }));
    const found = newBlockers(s0, s1);
    expect(found).toHaveLength(1);
    const ok = settleExceptions(s1, found, "A mesa comporta as duas", ctx);
    expect(issuesOf(ok)[0].excused).toMatchObject({ reason: "A mesa comporta as duas", by: "Ana" });
    expect(newBlockers(s1, ok)).toEqual([]);
    // Empurrar as duas juntas mantém a exceção.
    const ids = ok.items.map((i) => i.id);
    expect(issuesOf(go(ok, { op: "bulk", ids, action: { kind: "shift", min: 15 } }))[0].excused).toBeTruthy();
    const away = settleExceptions(go(ok, { op: "move", id: ids[1], dayId: "d2", start: 600, end: 630 }), [], null, ctx);
    expect(away.config.exceptions).toEqual({});
  });
  it("responsável em dois lugares e informações faltando", () => {
    const s = add(base(), act({ title: "A", people: [{ id: "m1", name: "Rui" }] }), act({ title: "B", people: [{ id: "m1", name: "Rui" }], venues: ["table:1"] }), act({ title: "C", start: null, end: null }));
    expect(rules(s).sort()).toEqual(["no_time", "no_venue", "person_overlap"]);
  });
  it("canceladas não contam", () => {
    let s = add(base(), act({ title: "A", venues: ["table:1"] }), act({ title: "B", venues: ["table:1"] }));
    s = go(s, { op: "status", id: byTitle(s, "B").id, status: "cancelled", note: "Falta de energia" });
    expect(issuesOf(s)).toEqual([]);
    expect(byTitle(s, "B").statusNote).toBe("Falta de energia");
  });
});

describe("edição", () => {
  it("limpa o que vem do navegador", () => {
    const s = add(base(), act({ title: "  Treino \n livre ", trackId: "nada", venues: ["table:1", "falso", "table:1"], teamIds: ["t1", "zz"], people: [{ id: "invasor", name: "Zé" }, { name: "zé" }], roundId: "outra", scope: { mode: "all", venues: [], categories: [] } }));
    expect(s.items[0]).toMatchObject({ title: "Treino livre", trackId: "geral", venues: ["table:1"], teamIds: ["t1"], people: [{ name: "Zé" }], roundId: null, scope: null });
    expect(() => add(base(), act({ start: 600, end: 600 }))).toThrow(/término/);
    expect(() => add(base(), act({ start: 600, end: null }))).toThrow(/término/);
    expect(() => add(base(), act({ dayId: "nope" }))).toThrow(/dia não existe/);
  });
  it("recusa salvar por cima da edição de outra pessoa", () => {
    const s = add(base(), act());
    expect(() => go(s, { op: "update", id: s.items[0].id, version: 7, item: act() })).toThrow(/Outra pessoa/);
  });
  it("pausa em vários dias: edita um dia ou a série inteira", () => {
    const s = go(base(), { op: "create", item: pause(), dayIds: ["d1", "d2", "d3"] });
    expect(new Set(s.items.map((i) => i.seriesId)).size).toBe(1);
    const [a, b] = s.items;
    const one = go(s, { op: "update", id: b.id, version: 0, item: pause({ dayId: "d2", start: 690, end: 750 }) });
    expect(one.items.map((i) => i.start)).toEqual([720, 690, 720]);
    const all = go(s, { op: "update", id: a.id, version: 0, series: true, item: pause({ start: 700, end: 760, title: "Almoço geral" }) });
    expect(all.items.map((i) => [i.dayId, i.start, i.title])).toEqual([["d1", 700, "Almoço geral"], ["d2", 700, "Almoço geral"], ["d3", 700, "Almoço geral"]]);
  });
  it("copia pausas para outros dias como série", () => {
    const s = add(base(), pause());
    const n = go(s, { op: "bulk", ids: [s.items[0].id], action: { kind: "copy", dayIds: ["d2", "d3"] } });
    expect(n.items.map((i) => i.dayId)).toEqual(["d1", "d2", "d3"]);
    expect(n.items[0].seriesId).toBeTruthy();
    expect(new Set(n.items.map((i) => i.seriesId)).size).toBe(1);
  });
  it("bloco leva o conteúdo ao mover e respeita 3 níveis sem ciclos", () => {
    let s = add(base(), act({ type: "block", kind: "stage", title: "Etapa", start: 540, end: 720 }));
    const top = s.items[0].id;
    s = add(s, act({ type: "block", kind: "session", title: "Sessão", start: 540, end: 660, parentId: top }));
    const mid = byTitle(s, "Sessão").id;
    s = add(s, act({ title: "Dentro", start: 600, end: 630, parentId: mid }));
    expect(nested(project(s)).map((x) => [x.entry.title, x.depth])).toEqual([["Etapa", 0], ["Sessão", 1], ["Dentro", 2]]);
    expect(canNest(s.items, top, "block", mid)).toBe(false);
    const n = go(s, { op: "move", id: top, dayId: "d2", start: 570, end: 750 });
    expect(n.items.map((i) => [i.dayId, i.start])).toEqual([["d2", 570], ["d2", 570], ["d2", 630]]);
    // Selecionar bloco e conteúdo não empurra o conteúdo duas vezes.
    const b = go(s, { op: "bulk", ids: s.items.map((i) => i.id), action: { kind: "shift", min: 10 } });
    expect(b.items.map((i) => i.start)).toEqual([550, 550, 610]);
    // Editar o bloco pelo formulário também leva o conteúdo.
    const u = go(s, { op: "update", id: top, version: 0, item: act({ type: "block", kind: "stage", title: "Etapa 1", start: 600, end: 780 }) });
    expect(u.items.map((i) => [i.title, i.start])).toEqual([["Etapa 1", 600], ["Sessão", 600], ["Dentro", 660]]);
    expect(rules(go(s, { op: "move", id: byTitle(s, "Dentro").id, dayId: "d1", start: 650, end: 680 }))).toContain("outside_block");
    const del = go(s, { op: "bulk", ids: [mid], action: { kind: "delete" } });
    expect(byTitle(del, "Dentro").parentId).toBeNull();
  });
  it("mover partida ou sessão altera o registro de origem, não cria cópia", () => {
    const s: ScheduleState = {
      ...base(),
      matches: [{ id: "x", number: 3, field: "Campo 1", at: toInstant("2027-03-12", 600, TZ), teamIds: ["t1", "t2"], status: "scheduled" }],
      sessions: [{ id: "y", teamId: "t1", roomId: "a", at: null, min: 30, status: "scheduled", notes: null }],
    };
    const n = go(s, { op: "move", id: "match:x", dayId: "d2", start: 660, end: 665, venue: { from: "field:Campo 1", to: "table:2" } }, { op: "move", id: "session:y", dayId: "d1", start: 540, end: 580 });
    const d = diffState(s, n);
    expect(d.upserts).toEqual([]);
    expect(d.matches).toEqual([{ id: "x", at: toInstant("2027-03-13", 660, TZ), field: "Mesa 2" }]);
    expect(d.sessions[0]).toMatchObject({ id: "y", at: toInstant("2027-03-12", 540, TZ), min: 40, roomId: "a" });
    expect(() => go(s, { op: "move", id: "session:y", dayId: "d1", start: 540, end: 580, venue: { from: null, to: "table:1" } })).toThrow(/sala de avaliação/);
    expect(() => go(s, { op: "bulk", ids: ["match:x"], action: { kind: "delete" } })).toThrow(/só podem mudar de horário/);
    expect(() => go(s, { op: "status", id: "match:x", status: "done" })).toThrow(/resultado/);
  });
  it("arrastar entre equipes troca só a equipe da faixa", () => {
    const s = add(base(), act({ title: "A", teamIds: ["t1", "t2"] }), pause());
    const id = byTitle(s, "A").id;
    const move = (from: string | null, to: string | null, x = id): Op => ({ op: "move", id: x, dayId: "d1", start: 600, end: 630, team: { from, to } });
    expect(byTitle(go(s, move("t1", "t3")), "A").teamIds).toEqual(["t2", "t3"]);
    const named = add(base(), act({ title: "Round 1 · Alfa · Mesa 1", teamIds: ["t1"] }));
    expect(go(named, move("t1", "t2", named.items[0].id)).items[0]).toMatchObject({ title: "Round 1 · Beta · Mesa 1", teamIds: ["t2"] });
    expect(byTitle(go(s, move("t1", "t2")), "A").teamIds).toEqual(["t2"]);
    expect(byTitle(go(s, move("t1", null)), "A").teamIds).toEqual(["t2"]);
    expect(() => go(s, move("t1", "zz"))).toThrow(/não encontrada/);
    expect(() => go(s, move(null, "t1", byTitle(s, "Almoço").id))).toThrow(/Só atividades/);
    const m: ScheduleState = { ...s, matches: [{ id: "x", number: 1, field: null, at: toInstant("2027-03-12", 900, TZ), teamIds: ["t1"], status: "scheduled" }] };
    expect(() => go(m, move("t1", "t2", "match:x"))).toThrow(/Partidas/);
    // Trocar só a equipe não apaga o atraso registrado.
    const late = go(s, { op: "delay", id, min: 10, cascade: "one" });
    expect(byTitle(go(late, { op: "move", id, dayId: "d1", start: 610, end: 640, team: { from: "t1", to: "t3" } }), "A").delay).toBe(10);
  });
  it("sequência distribui equipes, pula a pausa e quem está ocupado", () => {
    const s = add(
      { ...base(), sessions: [{ id: "y", teamId: "t1", roomId: "a", at: toInstant("2027-03-12", 690, TZ), min: 20, status: "scheduled", notes: null }] },
      pause(),
    );
    const n = go(s, { op: "sequence", input: { base: act({ title: "Round 1 · {equipe} · {local}", start: 690, end: 700, venues: ["table:1", "table:2"] }), gap: 5, count: 0, teamIds: ["t1", "t2", "t3", "t4", "t5"], perSlot: 1 } });
    const made = n.items.filter((i) => i.kind === "match");
    expect(made).toHaveLength(5);
    expect(new Set(made.flatMap((i) => i.teamIds)).size).toBe(5);
    expect(made[0].title).toBe("Round 1 · Beta · Mesa 1");
    expect(made.map((i) => i.start)).toEqual([690, 690, 705, 705, 780]);
    expect(issuesOf(n)).toEqual([]);
    expect(() => go(s, { op: "sequence", input: { base: act({ start: 1060, end: 1070 }), gap: 0, count: 5, teamIds: [], perSlot: 1 } })).toThrow(/Não coube/);
  });
  it("atraso em cadeia guarda o horário original", () => {
    const s = add(base(), act({ title: "A", start: 540, end: 570, venues: ["table:1"] }), act({ title: "B", start: 600, end: 630, venues: ["table:1"] }), act({ title: "C", start: 600, end: 630, venues: ["table:2"] }), pause({ start: 640, end: 700 }));
    const start = (x: ScheduleState) => Object.fromEntries(x.items.map((i) => [i.title, i.start]));
    const id = byTitle(s, "A").id;
    expect(start(go(s, { op: "delay", id, min: 15, cascade: "one" }))).toEqual({ A: 555, B: 600, C: 600, Almoço: 640 });
    expect(start(go(s, { op: "delay", id, min: 15, cascade: "venue" }))).toEqual({ A: 555, B: 615, C: 600, Almoço: 640 });
    expect(start(go(s, { op: "delay", id, min: 15, cascade: "day", keepBreaks: true }))).toEqual({ A: 555, B: 615, C: 615, Almoço: 640 });
    const d = go(s, { op: "delay", id, min: 15, cascade: "day", note: "Queda de energia" });
    expect(d.items.map((i) => i.delay)).toEqual([15, 15, 15, 15]);
    expect(byTitle(d, "A").statusNote).toBe("Queda de energia");
    // Já começou: só o término muda.
    const run = go(s, { op: "delay", id, min: 15, cascade: "one", extend: true });
    expect(byTitle(run, "A")).toMatchObject({ start: 540, end: 585 });
  });
  it("cronogramas e locais: nomes únicos e destino ao remover", () => {
    let s = go(base(), { op: "saveTrack", track: { name: "Equipes", visibility: "internal" } });
    const t = s.config.tracks.at(-1)!.id;
    s = add(s, act({ trackId: t }));
    expect(() => go(s, { op: "saveTrack", track: { name: "equipes", visibility: "public" } })).toThrow(/Já existe/);
    expect(() => go(s, { op: "removeTrack", id: "partidas", moveTo: "geral" })).toThrow(/vem do evento/);
    expect(go(s, { op: "removeTrack", id: t, moveTo: "geral" }).items[0].trackId).toBe("geral");
    s = go(s, { op: "saveVenue", venue: { name: "Auditório", kind: "stage" } });
    expect(() => go(s, { op: "saveVenue", venue: { name: "mesa 1", kind: "table" } })).toThrow(/Já existe/);
    const v = s.config.venues[0].id;
    s = add(s, act({ title: "Palestra", venues: [v], start: 700, end: 760 }));
    expect(byTitle(go(s, { op: "removeVenue", id: v }), "Palestra").venues).toEqual([]);
  });
});

describe("acompanhamento", () => {
  const at = (m: number) => toInstant("2027-03-12", m, TZ);
  const shown = (s: ScheduleState, now: number, flow: "auto" | "manual" = "auto") => {
    const e = project(s);
    const m = shownStatuses(clocked(e, s.config), now, flow);
    return Object.fromEntries(e.map((x) => [x.title, m.get(x.id)]));
  };
  it("automático: o relógio inicia e conclui; manual: vira atrasada", () => {
    const s = add(base(), act({ title: "A" }), act({ title: "B", start: 660, end: 690 }), act({ title: "C", start: 660, end: 690 }), act({ title: "D", start: 700, end: 710 }));
    expect(shown(s, at(590))).toEqual({ A: "next", B: "scheduled", C: "scheduled", D: "scheduled" });
    expect(shown(s, at(610))).toEqual({ A: "running", B: "next", C: "next", D: "scheduled" });
    expect(shown(s, at(640))).toMatchObject({ A: "done", B: "next" });
    expect(shown(s, at(610), "manual")).toMatchObject({ A: "late", B: "next" });
    const run = go(s, { op: "status", id: byTitle(s, "A").id, status: "running" });
    expect(shown(run, at(650), "manual")).toMatchObject({ A: "running" });
  });
  it("atraso registrado aparece antes de começar; partida sem resultado fica atrasada", () => {
    const s = add(base(), act({ title: "A" }));
    expect(shown(go(s, { op: "delay", id: s.items[0].id, min: 20, cascade: "one" }), at(605))).toEqual({ A: "late" });
    const m: ScheduleState = { ...base(), matches: [{ id: "x", number: 1, field: null, at: at(600), teamIds: [], status: "scheduled" }] };
    expect(shown(m, at(602))).toEqual({ "Partida Q1": "running" });
    expect(shown(m, at(630))).toEqual({ "Partida Q1": "late" });
  });
});

describe("público", () => {
  const at = (m: number) => toInstant("2027-03-12", m, TZ);
  const build = () => {
    let s = add(
      base(),
      act({ title: "Abertura, geral", notes: "SEGREDO interno", people: [{ name: "Responsável X" }], venues: ["table:1"], teamIds: ["t1"], description: "Traga o crachá" }),
      act({ title: "Reunião fechada", public: false }),
      act({ title: "Sem hora", start: null, end: null }),
    );
    s = { ...s, sessions: [{ id: "y", teamId: "t2", roomId: "a", at: at(700), min: 30, status: "scheduled", notes: "nota da banca" }] };
    s.config.exceptions = { x: { reason: "JUSTIFICATIVA", by: "Fulano", at: 0 } };
    return s;
  };
  it("não vaza nada interno", () => {
    const s = build();
    const p = publicSchedule(s, [], at(500), at(400));
    expect(p.items.map((i) => i.title)).toEqual(["Abertura, geral"]);
    expect(p.items[0]).toMatchObject({ venues: ["Mesa 1"], teams: ["Alfa #101"], from: at(600) });
    const json = JSON.stringify(p);
    for (const word of ["SEGREDO", "Responsável X", "fechada", "banca", "JUSTIFICATIVA", "Fulano", "Avaliações"]) expect(json).not.toContain(word);
    const open = go(s, { op: "saveTrack", track: { id: "avaliacao", name: "Avaliações", visibility: "public" } });
    const q = publicSchedule(open, [], at(500), at(400));
    expect(q.items.map((i) => i.title)).toContain("Avaliação · Beta");
    expect(JSON.stringify(q)).not.toContain("nota da banca");
  });
  it("avisa mudanças só depois de publicado e só do que é público", () => {
    const s = build();
    const [open, closed] = s.items;
    const log = (id: number, itemId: string, when: number, changes: LogEntry["changes"]): LogEntry => ({ id, itemId, action: "move", title: "velho", changes, reason: null, by: "Ana", at: when });
    const entries = [log(1, open.id, at(100), { start: [480, 600] }), log(2, open.id, at(450), { start: [570, 600] }), log(3, closed.id, at(460), { start: [570, 600] })];
    expect(publicSchedule(s, entries, at(500), at(400)).changes).toEqual([{ at: at(450), title: "Abertura, geral", text: "mudou de 09:30 para 10:00" }]);
    expect(publicSchedule(s, entries, at(500), null).changes).toEqual([]);
  });
  it("gera calendário válido e o recorte do telão", () => {
    const s = build();
    const p = publicSchedule(s, [], at(500), null);
    const ics = toIcs(p, "Regional; Sul", "https://x/programacao/abc");
    expect(ics).toContain("SUMMARY:Abertura\\, geral\r\n");
    expect(ics).toContain("DTSTART:20270312T130000Z");
    expect(ics).toContain("X-WR-CALNAME:Regional\\; Sul");
    for (const l of ics.split("\r\n")) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    expect(screenSchedule(p, at(610)).items).toHaveLength(1);
    expect(screenSchedule(p, at(600) + 40 * 3_600_000).items).toHaveLength(0);
  });
});

describe("locais do evento", () => {
  it("vêm do próprio evento, sem nomes repetidos", () => {
    const v = eventVenues({ format: "obr", league: { version: 1, extras: [], arenas: [{ id: "a1", name: "Arena A" }] as never } }, [{ id: "r", name: "Sala 1" }], [{ id: "1", label: "Mesa" }, { id: "2", label: "Mesa" }], [], []);
    expect(v.map((x) => [x.id, x.name])).toEqual([["arena:a1", "Arena A"], ["table:1", "Mesa"], ["table:2", "Mesa (2)"], ["room:r", "Sala 1"]]);
  });
  it("períodos livres", () => {
    expect(freeSlots([{ start: 500, end: 560 }, { start: 540, end: 600 }, { start: 610, end: 700 }], 480, 720, 15)).toEqual([{ start: 480, end: 500 }, { start: 700, end: 720 }]);
  });
});
