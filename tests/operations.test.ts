import { describe, expect, it } from "vitest";
import { problems, referees, venueHealth, overall } from "@/lib/ops/health";
import { insights, report } from "@/lib/ops/insights";
import { buildQueue, queueTotals } from "@/lib/ops/queue";
import type { OpsData, OpsEntry } from "@/lib/ops/types";
import { readOutbox, putOutbox, dropOutbox, withOutbox } from "@/lib/offline/outbox";
import type { OutboxItem } from "@/lib/offline/types";
import type { LiveSnapshot } from "@/lib/live/live-types";
import { candidates, newPrize, NO_RULES, objections, prizeSources, sanitizePrize, suggest, type Prize, type PrizeFacts } from "@/lib/prizes/prizes";
import { applyOp, type OpContext } from "@/lib/schedule/ops";
import { DEFAULT_CONFIG, project } from "@/lib/schedule/schedule";
import type { ScheduleItem, ScheduleState } from "@/lib/schedule/types";
import { boxInside, innerBox, pathOf, rebox, simplify, toShape, type Point } from "@/lib/venue/shape";
import { addPits, fit, layerOf, MAP_LIMITS, resize, newFloor, overlaps, sanitizeMap, starterMap } from "@/lib/venue/map";
import { cleanOrder, BLOCK_ORDER, sanitizePage } from "@/lib/page/page";

const T0 = Date.UTC(2026, 9, 10, 13, 0);
const at = (min: number) => T0 + min * 60_000;
const entry = (id: string, from: number, over: Partial<OpsEntry> = {}): OpsEntry => ({
  id,
  title: id.toUpperCase(),
  kind: "match",
  isBreak: false,
  venueIds: ["a1"],
  teamIds: ["t1"],
  from: at(from),
  to: at(from + 10),
  status: "scheduled",
  doneAt: null,
  movable: true,
  ...over,
});
const data = (over: Partial<OpsData> = {}): OpsData => ({
  event: { id: "e", name: "Copa", status: "live", code: "X" },
  now: T0,
  timezone: "America/Sao_Paulo",
  hasSchedule: true,
  minGap: 10,
  entries: [],
  closesAt: null,
  teams: ["t1", "t2", "t3", "t4"].map((id) => ({ id, name: `Equipe ${id}`, number: null })),
  arrived: null,
  calls: [],
  venues: [
    { id: "a1", name: "Arena 1", kind: "arena", state: null, note: "", by: "", since: null },
    { id: "a2", name: "Arena 2", kind: "arena", state: null, note: "", by: "", since: null },
  ],
  stations: [],
  help: [],
  helpClosed: [],
  pending: { count: 0, oldest: null },
  conflicts: [],
  conduct: null,
  progress: { done: 0, total: 0, label: "Notas lançadas" },
  ...over,
});
const call = (entryId: string, teamId: string, status: "called" | "here" | "absent", min = 0) => ({
  entryId,
  teamId,
  status,
  times: 1,
  calledAt: at(min),
  by: "Ana",
});

describe("fila", () => {
  it("chama só dentro da antecedência e pede de novo depois de 5 min sem resposta", () => {
    const d = data({
      entries: [entry("a", 10), entry("b", 30, { teamIds: ["t2"] }), entry("c", 12, { teamIds: ["t3", "t4"], venueIds: ["a2"] })],
      calls: [call("c", "t3", "called", -6), call("c", "t4", "called", -1)],
    });
    const rows = buildQueue(d, 15);
    expect(rows.map((r) => [r.id, r.advice, r.callIds])).toEqual([
      ["a", "call", ["t1"]],
      ["c", "recall", ["t3"]],
      ["b", "later", []],
    ]);
  });
  it("sem credenciamento ninguém é dado como ausente; com ele, quem não chegou aparece", () => {
    const entries = [entry("a", 5)];
    expect(buildQueue(data({ entries }))[0].teams[0].state).toBe("ready");
    const r = buildQueue(data({ entries, arrived: ["t2"] }))[0];
    expect([r.teams[0].state, r.advice]).toEqual(["not_arrived", "search"]);
    // Marcar na fila vale mais que o credenciamento esquecido.
    expect(buildQueue(data({ entries, arrived: ["t2"], calls: [call("a", "t1", "here")] }))[0].advice).toBe("start");
  });
  it("aponta conflito de horário e quem está em outro lugar agora", () => {
    const d = data({
      entries: [
        entry("a", 5),
        entry("b", 8, { venueIds: ["a2"] }),
        entry("c", -5, { status: "running", teamIds: ["t2"], kind: "judging" }),
        entry("d", 3, { teamIds: ["t2"], venueIds: ["a2"] }),
      ],
    });
    const rows = buildQueue(d);
    expect(rows.find((r) => r.id === "a")!.teams[0].clash).toMatchObject({ title: "B", overlap: true });
    expect(rows.find((r) => r.id === "d")!.teams[0].state).toBe("busy");
    expect(queueTotals(rows).clashes).toBe(2);
  });
  it("oferece adiantar só um compromisso do mesmo local com todas prontas", () => {
    const base = { entries: [entry("a", 5), entry("b", 20, { teamIds: ["t2"] }), entry("c", 35, { teamIds: ["t3"] })] };
    expect(buildQueue(data({ ...base, arrived: ["t3"] }))[0].swap?.id).toBe("c");
    expect(buildQueue(data({ ...base, arrived: ["t1", "t2", "t3"] }))[0].swap).toBeNull();
    expect(buildQueue(data({ entries: [entry("a", 5), entry("b", 20, { teamIds: ["t2"], venueIds: ["a2"] })], arrived: ["t2"] }))[0].swap).toBeNull();
  });
  it("vencido há horas sem registro sai da fila e do atraso, e vira um aviso só", () => {
    const d = data({ entries: [entry("a", -200, { status: "late" }), entry("b", -180, { status: "late" }), entry("c", 10)] });
    expect(buildQueue(d).map((r) => r.id)).toEqual(["c"]);
    expect(venueHealth(d)[0].behind).toBe(0);
    expect(problems(d, []).map((p) => p.id)).toEqual(["stale"]);
    expect(insights(d, []).map((i) => i.id)).toEqual(["stale"]);
  });
  it("concluído, cancelado e pausa ficam fora", () => {
    expect(
      buildQueue(data({ entries: [entry("a", 5, { status: "done" }), entry("b", 5, { status: "cancelled" }), entry("c", 5, { isBreak: true })] })),
    ).toEqual([]);
  });
});

describe("saúde", () => {
  it("mede atraso pelo que já devia ter resultado, e a folga absorve o que passou", () => {
    const late = venueHealth(data({ entries: [entry("a", -30, { status: "late" }), entry("b", 10)] }))[0];
    expect([late.behind, late.tone]).toEqual([20, "attention"]);
    const spill = data({ entries: [entry("a", -30, { status: "done", doneAt: at(-2) }), entry("b", -10, { status: "running" })] });
    expect(venueHealth(spill)[0].behind).toBe(8);
    const slack = data({ entries: [entry("a", -30, { status: "done", doneAt: at(-2) }), entry("b", 10)] });
    expect(venueHealth(slack)[0].behind).toBe(0);
  });
  it("sem nada errado diz que está tudo bem; parada e saúde são urgentes", () => {
    const ok = data({ entries: [entry("a", 60)] });
    expect(overall(problems(ok, buildQueue(ok)))).toBe("ok");
    const bad = data({ help: [{ id: "h", caller: "Mesa 1", callerId: "code:1", kind: "health", kindLabel: "Saúde", note: "", taken: null, at: T0 }] });
    expect(overall(problems(bad, []))).toBe("critical");
  });
  it("mesa que nunca entrou não é problema; a que sumiu é", () => {
    const s = (whoId: string, seenAt: number | null, busy = false) => ({ whoId, label: whoId, kind: "mesa" as const, seenAt, busy, detail: "", queued: 1 });
    const d = data({ stations: [s("nunca", null), s("sumiu", at(-5)), s("livre", at(0)), s("ocupada", at(-1), true)] });
    expect(problems(d, []).map((p) => p.id)).toEqual(["off:sumiu"]);
    expect(referees(d)).toEqual({ online: 2, free: 1, total: 4, queued: 4 });
  });
});

const item = (id: string, start: number, over: Partial<ScheduleItem> = {}): ScheduleItem => ({
  id,
  trackId: "geral",
  dayId: "d1",
  type: "activity",
  kind: "match",
  parentId: null,
  seriesId: null,
  title: id,
  description: null,
  notes: null,
  start,
  end: start + 10,
  venues: ["v:1"],
  category: null,
  teamIds: [],
  people: [],
  scope: null,
  roundId: null,
  status: "scheduled",
  statusNote: null,
  delay: 0,
  public: true,
  version: 1,
  ...over,
});
const state = (items: ScheduleItem[]): ScheduleState => ({
  config: {
    ...DEFAULT_CONFIG,
    days: [{ id: "d1", date: "2026-10-10", label: "", open: 480, start: 480, close: 1080 }],
    venues: [
      { id: "v:1", name: "A", kind: "arena" },
      { id: "v:2", name: "B", kind: "arena" },
    ],
  },
  items,
  matches: [],
  sessions: [],
  eventVenues: [],
  teams: [],
});
const ctx: OpContext = { newId: () => "n", memberIds: new Set(), roundIds: new Set(), by: "x", now: 0 };

describe("assistente", () => {
  it("atraso: propõe adiar o local e levar a próxima para a arena livre", () => {
    const d = data({ entries: [entry("a", -30, { status: "late" }), entry("b", 10, { teamIds: ["t2"] })] });
    const i = insights(d, buildQueue(d)).find((x) => x.id === "behind:a1")!;
    expect(i.options.map((o) => o.op)).toEqual([
      { op: "delay", id: "a", min: 20, cascade: "venue", keepBreaks: true, extend: false },
      { op: "venue", id: "b", from: "a1", to: "a2" },
    ]);
  });
  it("não sugere local parado nem ocupado, e sem cronograma não oferece mudança", () => {
    const entries = [entry("a", 10)];
    const venues = data().venues.map((v) => ({ ...v, state: "down" as const, note: "Sem energia" }));
    const d = data({ entries, venues });
    expect(insights(d, buildQueue(d))[0].options.map((o) => o.id)).toEqual(["delay"]);
    const none = data({ entries, venues, hasSchedule: false });
    expect(insights(none, buildQueue(none))[0].options).toEqual([]);
  });
  it("avisa quando o dia não cabe no horário", () => {
    const d = data({ entries: [entry("a", 100)], closesAt: at(95) });
    expect(insights(d, []).find((x) => x.id === "close")!.title).toContain("15 min");
  });
  it("relatório não cita nome em ocorrência de conduta", () => {
    const d = data({
      conduct: [{ about: "Equipe t1", kind: "Falta de respeito", action: "Advertência", at: T0 }],
      entries: [entry("a", -20, { status: "done" })],
    });
    const text = report(d, [], insights(d, []));
    expect(text).toContain("1 ocorrência registrada");
    expect(text).toContain("1 de 1 compromissos");
    expect(text).not.toContain("Equipe t1");
  });
  it("trocar horários mantém a duração de cada um; trocar local mantém o horário", () => {
    const s = state([item("a", 600), item("b", 640, { end: 660 })]);
    const swapped = applyOp(s, { op: "swap", a: "a", b: "b" }, ctx).items;
    expect(swapped.map((i) => [i.id, i.start, i.end])).toEqual([
      ["a", 640, 650],
      ["b", 600, 620],
    ]);
    const moved = project(applyOp(s, { op: "venue", id: "a", from: "v:1", to: "v:2" }, ctx))[0];
    expect([moved.start, moved.venues]).toEqual([600, ["v:2"]]);
    expect(() => applyOp(s, { op: "venue", id: "a", from: "v:9", to: "v:2" }, ctx)).toThrow("mudou");
    expect(() => applyOp(s, { op: "swap", a: "a", b: "a" }, ctx)).toThrow();
  });
});

describe("caixa de saída", () => {
  const mem = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
      key: (i: number) => [...m.keys()][i] ?? null,
      get length() {
        return m.size;
      },
    };
  };
  const o = (id: string, madeAt: number): OutboxItem => ({
    id,
    madeAt,
    title: "x",
    value: "1",
    points: 1,
    payload: { kind: "score", teamId: "t1", roundId: "r1", responses: {}, teamConfirmed: true },
  });
  it("guarda por evento, em ordem, e um registro quebrado não esconde os outros", () => {
    const s = mem();
    putOutbox(s, "e1", o("b", 2));
    putOutbox(s, "e1", o("a", 1));
    putOutbox(s, "e2", o("c", 1));
    s.setItem("showlive:fila:e1:z", "{");
    expect(readOutbox(s, "e1").map((i) => i.id)).toEqual(["a", "b"]);
    dropOutbox(s, "e1", "a");
    expect(readOutbox(s, "e1").map((i) => i.id)).toEqual(["b"]);
    expect(() => putOutbox({ ...mem(), getItem: () => null }, "e1", o("a", 1))).toThrow();
  });
  it("a nota guardada conta como feita, sem substituir a do servidor", () => {
    const s = { scores: [{ teamId: "t2", roundId: "r1", points: 5, at: 0 }], matches: [] } as unknown as LiveSnapshot;
    expect(withOutbox(s, [o("a", 1)]).scores).toHaveLength(2);
    const mine = { ...s, scores: [{ teamId: "t1", roundId: "r1", points: 9, at: 0 }] } as unknown as LiveSnapshot;
    expect(withOutbox(mine, [o("a", 1)]).scores).toEqual(mine.scores);
    expect(withOutbox(s, [])).toBe(s);
  });
});

describe("prêmios", () => {
  const prize = (id: string, over: object = {}, p: Partial<Prize> = {}): Prize => ({
    id,
    config: newPrize({ title: id, ...over }),
    winners: [],
    decided: false,
    reason: "",
    decidedBy: null,
    decidedAt: null,
    version: 1,
    ...p,
  });
  const facts: PrizeFacts = {
    teams: ["t1", "t2", "t3"].map((id) => ({ id, name: id, number: null })),
    arrived: ["t1", "t2"],
    played: { t1: 3, t2: 1 },
    evaluated: ["t1", "t2"],
    warned: ["t1"],
    rankings: {
      robot: [
        { teamId: "t1", rank: 1, note: "300" },
        { teamId: "t2", rank: 2, note: "200" },
        { teamId: "t3", rank: 3, note: "100" },
      ],
    },
  };
  it("a primeira inelegível dá lugar à seguinte", () => {
    const p = prize("p", { source: "robot", rules: { ...NO_RULES, noWarning: true } });
    const list = candidates(p, [p], facts);
    expect(list.map((c) => c.teamId)).toEqual(["t2", "t3", "t1"]);
    expect(suggest(p, list).winners).toEqual([{ place: 1, teamId: "t2" }]);
    expect(objections(p, [{ place: 1, teamId: "t2" }], list)).toEqual([]);
    expect(objections(p, [{ place: 1, teamId: "t1" }], list)[0]).toContain("advertência");
    expect(objections(p, [{ place: 1, teamId: "t3" }], list)).toEqual(["A escolha é diferente da classificação"]);
  });
  it("não acumula só entre prêmios que também não acumulam", () => {
    const rules = { ...NO_RULES, exclusive: true };
    const won = (ex: boolean) => prize("outro", { rules: { ...NO_RULES, exclusive: ex } }, { decided: true, winners: [{ place: 1, teamId: "t1" }] });
    const p = prize("p", { rules });
    const blocks = (o: Prize) => candidates(p, [p, o], facts).find((c) => c.teamId === "t1")!.blocks;
    expect(blocks(won(true))).toEqual(["Já venceu outro"]);
    expect(blocks(won(false))).toEqual([]);
  });
  it("empate não é resolvido pelo sistema", () => {
    const p = prize("p", { source: "robot" });
    const tied = {
      ...facts,
      rankings: {
        robot: [
          { teamId: "t1", rank: 1, note: "" },
          { teamId: "t2", rank: 1, note: "" },
        ],
      },
    };
    expect(suggest(p, candidates(p, [p], tied))).toEqual({ winners: [], tie: ["t1", "t2"] });
  });
  it("sem credenciamento em uso, a regra de chegada não elimina ninguém", () => {
    const p = prize("p", { rules: { ...NO_RULES, arrived: true, minPlayed: 2 } });
    const c = (f: PrizeFacts) => Object.fromEntries(candidates(p, [p], f).map((x) => [x.teamId, x.blocks.length]));
    expect(c(facts)).toEqual({ t1: 0, t2: 1, t3: 2 });
    expect(c({ ...facts, arrived: null })).toEqual({ t1: 0, t2: 1, t3: 1 });
  });
  it("limpa a entrada e só os decididos viram fonte da cerimônia", () => {
    expect(() => sanitizePrize({ title: " " }, new Set())).toThrow("nome");
    expect(
      sanitizePrize({ title: "A", source: "x y", places: 9, excluded: [{ teamId: "fora", reason: "" }], rules: { minPlayed: 99 } }, new Set(["t1"])),
    ).toMatchObject({ source: null, places: 1, excluded: [], rules: { minPlayed: 20, exclusive: false } });
    const id = "0f0e0d0c-1111-4222-8333-444455556666";
    const src = prizeSources([prize("aberto"), prize(id, {}, { decided: true, winners: [{ place: 1, teamId: "t1" }] })]);
    expect(src.map((s) => s.key)).toEqual([`prize:${id}`]);
    // O editor da cerimônia só aceita chaves neste formato.
    expect(src[0].key).toMatch(/^[a-z]+(:[0-9a-f-]{1,40})?$/i);
  });
});

describe("planta", () => {
  const venues = Array.from({ length: 12 }, (_, i) => ({ id: `v${i}`, name: `Arena ${i}`, kind: "arena" }));
  const teams = Array.from({ length: 40 }, (_, i) => ({ id: `t${i}`, name: `E${i}` }));
  it.each([
    [0, 0, 0],
    [1, 2, 12],
    [12, 3, 40],
    [30, 0, 60],
    [2, 28, 5],
  ])("planta inicial com %i arenas, %i salas e %i equipes: nada se sobrepõe nem sai do andar", (a, r, t) => {
    const list = [
      ...Array.from({ length: a }, (_, i) => ({ id: `a${i}`, name: `Arena ${i}`, kind: "arena" })),
      ...Array.from({ length: r }, (_, i) => ({ id: `r${i}`, name: `Sala ${i}`, kind: "room" })),
      { id: "p", name: "Palco", kind: "stage" },
    ];
    const people = Array.from({ length: t }, (_, i) => ({ id: `t${i}`, name: `E${i}` }));
    const f = starterMap(list, people, "obr").floors[0];
    const solid = f.items.filter((i) => layerOf(i.kind) === 1);
    for (const x of f.items) expect(x.x >= 0 && x.y >= 0 && x.x + x.w <= f.w && x.y + x.h <= f.h).toBe(true);
    for (const x of solid) for (const y of solid) if (x !== y) expect(overlaps(x, y), `${x.label} × ${y.label}`).toBe(false);
    expect(f.items.filter((i) => i.teamId)).toHaveLength(t);
    expect(addPits(f, people)).toEqual(f);
    // O que o servidor grava é o que o editor montou.
    expect(sanitizeMap({ floors: [f] }, { venues: new Set(list.map((v) => v.id)), teams: new Set(people.map((p) => p.id)) }).floors[0]).toEqual(f);
  });
  it("contorno livre: guarda pontos relativos e recusa o que não é área", () => {
    const l: Point[] = [
      [2, 2],
      [8, 2],
      [8, 5],
      [5, 5],
      [5, 9],
      [2, 9],
      [2, 2],
    ];
    const s = toShape(l)!;
    expect(s).toMatchObject({ x: 2, y: 2, w: 6, h: 7 });
    expect(s.points).toHaveLength(6);
    expect(
      toShape([
        [0, 0],
        [5, 0],
        [0, 0],
      ]),
    ).toBeNull();
    expect(
      toShape([
        [0, 0],
        [5, 0],
        [9, 0],
      ]),
    ).toBeNull();
    expect(
      toShape(
        [
          [1, 1],
          [6, 1],
        ],
        true,
      ),
    ).toMatchObject({ w: 5, h: 0.5 });
    // No L, a caixa que atravessa o canto de fora não serve.
    expect(boxInside({ x: 0, y: 0, w: 3, h: 7 }, s.points)).toBe(true);
    expect(boxInside({ x: 0, y: 0, w: 6, h: 7 }, s.points)).toBe(false);
    expect(innerBox(s.points, s.w, s.h)).toEqual({ x: 0, y: 0, w: 3, h: 7 });
  });
  it("mão livre vira poucos vértices; arrastar um vértice não perde os outros", () => {
    const circle = Array.from({ length: 90 }, (_, i): Point => [20 + 8 * Math.cos((i / 90) * 2 * Math.PI), 20 + 8 * Math.sin((i / 90) * 2 * Math.PI)]);
    const s = simplify([...circle, circle[0]]);
    expect(s.length).toBeGreaterThan(5);
    expect(s.length).toBeLessThan(20);
    expect(
      rebox([
        [3, 3],
        [3, 3],
        [6, 8],
      ]).points,
    ).toEqual([
      [0, 0],
      [0, 0],
      [3, 5],
    ]);
    expect(
      pathOf([
        [0, 0],
        [4, 0],
        [4, 4],
      ]),
    ).toBe("M0 0L4 0L4 4Z");
    expect(
      pathOf(
        [
          [0, 0],
          [4, 0],
          [4, 4],
        ],
        { soft: true },
      ),
    ).toMatch(/^M.*Q4 0/);
  });
  it("mudar o tamanho escala o contorno; servidor limpa pontos e desenhos inventados", () => {
    const f = newFloor();
    const z = {
      ...starterMap([], []).floors[0].items[0],
      x: 0,
      y: 0,
      w: 4,
      h: 4,
      points: [
        [0, 0],
        [4, 0],
        [2, 4],
      ] as Point[],
    };
    expect(resize(z, 8, 2, f)).toMatchObject({
      w: 8,
      h: 2,
      points: [
        [0, 0],
        [8, 0],
        [4, 2],
      ],
    });
    const raw = {
      ...z,
      art: "constructor",
      rot: 45,
      points: [
        [0, 0],
        ["x", 1],
        [900, 0],
        [2, 4],
      ],
    };
    const [c] = sanitizeMap({ floors: [{ ...f, items: [raw] }] }, { venues: new Set(), teams: new Set() }).floors[0].items;
    expect(c.points).toEqual([
      [0, 0],
      [4, 0],
      [2, 4],
    ]);
    expect(c).not.toHaveProperty("art");
    expect(c).not.toHaveProperty("rot");
  });
  it("peça nunca sai da planta", () => {
    expect(fit({ x: 99, y: -4, w: 500, h: 0 }, { w: 40, h: 26 })).toEqual({ x: 0, y: 0, w: 40, h: 1 });
  });
  it("servidor descarta tipo inventado, id de outro evento e excesso", () => {
    const f = {
      ...newFloor(),
      items: Array.from({ length: 200 }, () => ({ id: "aaaa", kind: "pit", label: "", x: 0, y: 0, w: 2, h: 2, teamId: "outro", venueId: "outro" })),
    };
    const m = sanitizeMap(
      { floors: [{ ...f, items: [{ kind: "bomba" }, ...f.items] }, ...Array(9).fill(newFloor())] },
      { venues: new Set(), teams: new Set() },
    );
    expect(m.floors).toHaveLength(MAP_LIMITS.floors);
    expect(m.floors[0].items).toHaveLength(MAP_LIMITS.items);
    expect(m.floors[0].items[0]).toMatchObject({ label: "Pits", teamId: null, venueId: null });
    expect(new Set(m.floors[0].items.map((i) => i.id)).size).toBe(MAP_LIMITS.items);
    expect(sanitizeMap(null, { venues: new Set(), teams: new Set() })).toEqual({ floors: [] });
  });
});

describe("página: blocos novos", () => {
  it("ordem sempre tem todos os blocos, uma vez", () => {
    expect(cleanOrder(["map", "map", "x"])).toEqual(["map", ...BLOCK_ORDER.filter((b) => b !== "map")]);
    expect(cleanOrder(undefined)).toEqual(BLOCK_ORDER);
  });
  it("aviso do mais novo para o mais antigo; foto só https", () => {
    const p = sanitizePage({ notices: [{ text: "velho", at: 1 }, { text: "novo", at: 2 }, { text: " " }], info: [{ label: "a", text: "" }] });
    expect(p.notices.map((n) => n.text)).toEqual(["novo", "velho"]);
    expect(p.info).toEqual([]);
    expect(() => sanitizePage({ gallery: [{ url: "http://x.y", alt: "" }] })).toThrow("foto 1");
  });
});
