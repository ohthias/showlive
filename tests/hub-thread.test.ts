import { describe, expect, it } from "vitest";
import type { HubFacts } from "@/lib/hub/facts-types";
import { activeFunctions, setFunction } from "@/lib/hub/functions";
import { judgingFacts, type SessionLike } from "@/lib/hub/judging-facts";
import { liveBlockers, rulesProblem } from "@/lib/hub/readiness";
import { buildThread, pickFocus, sequence, type Thread } from "@/lib/hub/thread";
import { relativeDay } from "@/lib/hub/when";
import type { LiveSnapshot } from "@/lib/live/live-types";
import { defaultLeague } from "@/lib/obr/obr";

const facts = (over: Partial<HubFacts> = {}): HubFacts => ({
  rulesProblem: null,
  mesas: 1,
  mesasTotal: 1,
  screenTouched: false,
  judging: judgingFacts(0, [], [], 0),
  awards: { slides: 0, live: false },
  recapNotes: 0,
  registration: { open: false, pending: 0, waitlist: 0 },
  checkin: { arrived: 0, ready: 0 },
  schedule: { exists: false, published: false },
  page: false,
  ...over,
});

type Over = { status?: "draft" | "live" | "finished"; teams?: number; rounds?: number; scored?: [number, number][]; pending?: [number, number][]; settings?: object; matches?: object[] };
function snap({ status = "live", teams = 2, rounds = 2, scored = [], pending = [], settings = {}, matches }: Over = {}) {
  const score = (p: boolean) => ([t, r]: [number, number]) => ({ teamId: `t${t}`, roundId: `r${r}`, points: 100 + t, at: 0, ...(p ? { pending: true } : {}) });
  return {
    event: { id: "e1", status, format: matches ? "alliance" : "fll", seasonLabel: "BioGlow" },
    settings: { rankingMode: "best", enablePlayoffs: false, playoffFormat: "final", requireApproval: false, ...settings },
    teams: Array.from({ length: teams }, (_, i) => ({ id: `t${i}`, name: `Equipe ${i}`, number: null, organization: null })),
    rounds: [
      ...Array.from({ length: rounds }, (_, i) => ({ id: `r${i}`, name: `Round ${i + 1}`, position: i, kind: "qualifying" })),
      { id: "final", name: "Final", position: 1001, kind: "final" },
    ],
    scores: [...scored.map(score(false)), ...pending.map(score(true))],
    matches: matches ?? [],
    alliance: matches ? { config: {}, groups: [] } : null,
  } as unknown as LiveSnapshot;
}
const build = (over: Over, f: Partial<HubFacts> = {}, who = { isAdmin: true, canEditScores: true }) => buildThread({ snapshot: snap(over), facts: facts(f), ...who });
const turn = (t: Thread) => t.steps.filter((s) => s.state === "vez").map((s) => s.id);
const step = (t: Thread, id: string) => t.steps.find((s) => s.id === id)!;
const ALL: [number, number][] = [[0, 0], [1, 0], [0, 1], [1, 1]];

describe("prontidão: uma regra só para o fio e para o servidor", () => {
  it("equipe e regras do formato impedem; o resto não", () => {
    expect(liveBlockers(0, null).map((b) => b.step)).toEqual(["teams"]);
    expect(liveBlockers(3, "x").map((b) => b.step)).toEqual(["rules"]);
    expect(liveBlockers(3, null)).toEqual([]);
  });
  it("cada formato exige o que é dele", () => {
    const base = { challenge: null, league: null };
    expect(rulesProblem({ ...base, format: "fll" })).toBeNull();
    expect(rulesProblem({ ...base, format: "fll_fe" })).toBeNull();
    expect(rulesProblem({ ...base, format: "custom" })).toMatch(/desafio/);
    expect(rulesProblem({ ...base, format: "alliance" })).toMatch(/alianças/);
    expect(rulesProblem({ ...base, format: "obr" })).toMatch(/arenas/);
    expect(rulesProblem({ ...base, format: "obr", league: defaultLeague() })).toBeNull();
  });
});

describe("sequence", () => {
  const d = (id: string, done: boolean, optional = false) => ({ id, label: id, detail: "", done, optional });
  it("só uma na vez, e nunca uma opcional", () => {
    expect(sequence([d("a", true), d("b", false, true), d("c", false), d("e", false)]).map((s) => s.state)).toEqual(["feita", "livre", "vez", "falta"]);
  });
});

describe("fio da preparação", () => {
  it("sem equipes: equipes na vez e nada de botão para ir ao vivo", () => {
    const t = build({ status: "draft", teams: 0 });
    expect(turn(t)).toEqual(["teams"]);
    expect(step(t, "live").action).toBeUndefined();
    expect(t.progress).toEqual({ done: 1, total: 2 });
  });
  it("obrigatórias prontas: ir ao vivo na vez, mesmo sem mesas, avaliação ou premiação", () => {
    const t = build({ status: "draft" }, { mesas: 0, mesasTotal: 0 });
    expect(turn(t)).toEqual(["live"]);
    expect(step(t, "live").action).toMatchObject({ run: "live" });
    expect(step(t, "mesas").warn).toBe(false);
  });
  it("o que não impede avisa: sem rodadas, mesas desligadas, avaliação pela metade", () => {
    const t = build({ status: "draft", rounds: 0 }, { mesas: 0, mesasTotal: 2, judging: judgingFacts(3, [], [], 0) });
    expect(turn(t)).toEqual(["live"]);
    for (const id of ["rounds", "mesas", "judging"]) expect(step(t, id).warn).toBe(true);
    expect(step(t, "judging").detail).toBe("Falta: salas, horários.");
  });
  it("apurador só abre o que é de todo membro", () => {
    const t = build({ status: "draft" }, {}, { isAdmin: false, canEditScores: false });
    expect(t.steps.filter((s) => s.action).map((s) => s.id)).toEqual(["schedule", "checkin"]);
  });
  it("inscrição esperando leva às inscrições, sem travar o ir ao vivo", () => {
    const t = build({ status: "draft" }, { registration: { open: true, pending: 2, waitlist: 0 } });
    expect(step(t, "teams")).toMatchObject({ warn: true, action: { href: "/hub/e1/inscricoes" } });
    expect(turn(t)).toEqual(["live"]);
    expect(step(build({ status: "draft", teams: 0 }, { registration: { open: true, pending: 0, waitlist: 0 } }), "teams").action).toMatchObject({ label: "Ver inscrições" });
  });
  it("credenciamento só fecha com todas conferidas", () => {
    expect(step(build({ status: "draft" }, { checkin: { arrived: 2, ready: 1 } }), "checkin").state).toBe("livre");
    expect(step(build({ status: "draft" }, { checkin: { arrived: 2, ready: 2 } }), "checkin").state).toBe("feita");
  });
});

describe("fio ao vivo", () => {
  it("as casas nunca mudam de lugar", () => {
    const order = ["now", "approve", "next", "awards", "finish"];
    for (const o of [{}, { scored: ALL }, { pending: ALL }, { teams: 0 }] as Over[]) expect(build(o).steps.map((s) => s.id)).toEqual(order);
  });
  it("rodada em andamento", () => {
    const t = build({ scored: [[0, 0]] });
    expect(turn(t)).toEqual(["now"]);
    expect(step(t, "now")).toMatchObject({ label: "Round 1", detail: "1 de 2 notas" });
    expect(step(t, "next").label).toBe("Próxima: Round 2");
    expect(step(t, "finish").action).toBeUndefined();
  });
  it("nota pendente passa a vez para quem pode aprovar", () => {
    expect(turn(build({ pending: [[0, 0]] }))).toEqual(["approve"]);
    expect(turn(build({ pending: [[0, 0]] }, {}, { isAdmin: false, canEditScores: false }))).toEqual(["now"]);
  });
  it("última rodada com nota pendente ainda não libera encerrar", () => {
    const t = build({ scored: ALL.slice(0, 3), pending: [[1, 1]] });
    expect(turn(t)).toEqual(["approve"]);
    expect(step(t, "finish").action).toBeUndefined();
  });
  it("tudo lançado: encerrar na vez, com aviso se a premiação está pronta", () => {
    expect(turn(build({ scored: ALL }))).toEqual(["finish"]);
    expect(step(build({ scored: ALL }), "finish").warn).toBe(false);
    expect(step(build({ scored: ALL }, { awards: { slides: 9, live: false } }), "finish")).toMatchObject({ warn: true, action: { run: "finish" } });
  });
  it("com mata-mata, só encerra depois da final", () => {
    const settings = { enablePlayoffs: true };
    const t = build({ scored: ALL, settings });
    expect(turn(t)).toEqual(["now"]);
    expect(step(t, "now").label).toBe("Final");
    const s = snap({ scored: ALL, settings });
    s.scores.push({ teamId: "t0", roundId: "final", points: 9, at: 0 }, { teamId: "t1", roundId: "final", points: 5, at: 0 });
    expect(turn(buildThread({ snapshot: s, facts: facts(), isAdmin: true, canEditScores: true }))).toEqual(["finish"]);
  });
  it("alianças: vem das partidas", () => {
    const m = (number: number, status: string) => ({ id: `m${number}`, number, status, red: [{ teamId: "t0" }], blue: [{ teamId: "t1" }] });
    const t = build({ matches: [m(1, "final"), m(2, "scheduled")] });
    expect(step(t, "now").detail).toBe("1 de 2 com resultado");
    expect(step(t, "next")).toMatchObject({ label: "Próxima: Q2", detail: "Equipe 0 × Equipe 1" });
    expect(turn(build({ matches: [m(1, "final"), m(2, "pending")] }))).toEqual(["approve"]);
    expect(turn(build({ matches: [m(1, "final")] }))).toEqual(["finish"]);
    expect(turn(build({ matches: [] }))).toEqual(["now"]);
  });
});

describe("fio do encerramento", () => {
  it("pendências primeiro, depois o resumo", () => {
    const j = judgingFacts(1, [], [{ id: "s", teamName: "A", roomId: null, startsAt: null, durationMin: 30, status: "in_progress", sheets: [{ status: "draft" }] }], 0);
    expect(turn(build({ status: "finished", scored: ALL }, { judging: j }))).toEqual(["check"]);
    expect(turn(build({ status: "finished", scored: ALL }))).toEqual(["recap"]);
    expect(turn(build({ status: "finished", scored: ALL }, { recapNotes: 2 }))).toEqual([]);
  });
  it("encerrado com notas faltando avisa, mas não prende o fio", () => {
    const t = build({ status: "finished", scored: ALL.slice(0, 3) });
    expect(step(t, "result")).toMatchObject({ warn: true, detail: "1 resultado não foi lançado." });
    expect(turn(t)).toEqual(["recap"]);
  });
  it("folhas de retorno só existem com rubricas", () => {
    expect(build({ status: "finished" }).steps.some((s) => s.id === "feedback")).toBe(false);
    expect(build({ status: "finished" }, { judging: judgingFacts(1, [], [], 0) }).steps.some((s) => s.id === "feedback")).toBe(true);
  });
});

describe("funções", () => {
  it("de saída: dono e admin com as três; apurador só apura; avaliar segue as rubricas", () => {
    expect(activeFunctions("owner", undefined, false)).toEqual(["conduzir", "apurar", "transmitir"]);
    expect(activeFunctions("scorer", undefined, false)).toEqual(["apurar"]);
    expect(activeFunctions("scorer", undefined, true)).toEqual(["apurar", "avaliar"]);
  });
  it("a escolha vale por cargo e vence o automático", () => {
    const saved = setFunction(undefined, "admin", "avaliar", false)!;
    expect(activeFunctions("admin", saved, true)).not.toContain("avaliar");
    expect(activeFunctions("owner", saved, true)).toContain("avaliar");
  });
  it("não liga o que o cargo não tem nem desliga a principal", () => {
    expect(setFunction(undefined, "scorer", "transmitir", true)).toBeNull();
    expect(setFunction(undefined, "owner", "conduzir", false)).toBeNull();
    expect(setFunction(undefined, "owner", "__proto__", true)).toBeNull();
    expect(activeFunctions("scorer", { scorer: { transmitir: true, apurar: false } }, false)).toEqual(["apurar"]);
  });
});

describe("avaliação e datas", () => {
  it("separa atrasadas da próxima de cada sala", () => {
    const at = (min: number) => new Date(min * 60_000).toISOString();
    const s = (id: string, roomId: string, min: number, status: SessionLike["status"] = "scheduled"): SessionLike => ({ id, teamName: id, roomId, startsAt: at(min), durationMin: 30, status, sheets: [] });
    const j = judgingFacts(1, [{ id: "a", name: "Sala A" }, { id: "b", name: "Sala B" }], [s("1", "a", 0), s("2", "a", 90), s("3", "a", 120), s("4", "b", 95), s("5", "b", 0, "done")], 80 * 60_000);
    expect(j.late.map((x) => x.id)).toEqual(["1"]);
    expect(j.next.map((x) => x.id)).toEqual(["2", "4"]);
    expect(j.done).toBe(1);
  });
  it("conta dias do calendário, não 24 h", () => {
    expect(relativeDay(new Date(2027, 0, 2, 8), new Date(2027, 0, 1, 23))).toBe("amanhã");
    expect(relativeDay(new Date(2027, 0, 1, 23), new Date(2027, 0, 1, 8))).toBe("hoje");
    expect(relativeDay(new Date(2027, 0, 6), new Date(2027, 0, 1, 8))).toBe("em 5 dias");
  });
  it("o ao vivo abre primeiro; sem ele, a preparação mais recente", () => {
    const e = (id: string, status: "draft" | "live" | "finished") => ({ id, status });
    const all = [e("d1", "draft"), e("d2", "draft"), e("l", "live"), e("f", "finished")];
    expect(pickFocus(all)?.id).toBe("l");
    expect(pickFocus(all, "f")?.id).toBe("f");
    expect(pickFocus(all, "de-outra-pessoa")?.id).toBe("l");
    expect(pickFocus(all.slice(0, 2))?.id).toBe("d1");
    expect(pickFocus([all[3]])).toBeNull();
  });
});
