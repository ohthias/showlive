import { describe, expect, it } from "vitest";
import { awardsView, checkDeck, move, moveSlide, newAward, newText, newWinner, sanitizeCursor, sanitizeDeck, stepsOf, type AwardsDeck, EMPTY_DECK } from "@/lib/awards/awards";
import { toSlidev } from "@/lib/awards/slidev";
import { buildCeremony, sourceChanged, type AwardSource } from "@/lib/awards/suggest";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const teams = ["Alfa", "Beta", "Gama", "Delta"].map((name, i) => ({ id: uuid(i + 1), name, number: String(100 + i), organization: null }));
const [A, B, C, D] = teams.map((t) => t.id);
const podium = newAward({ title: "Design", winners: [newWinner(1, { teamId: A, note: "98%" }), newWinner(2, { teamId: B }), newWinner(3, { teamId: C })], notes: "segredo" });
const deckOf = (over: Partial<AwardsDeck>): AwardsDeck => ({ ...EMPTY_DECK, ...over });
const at = (deck: AwardsDeck, slideId: string, step: number) => awardsView(deck, { slideId, step, at: 1000 }, teams, "Regional");

describe("passos do prêmio", () => {
  it("vai do 3º ao 1º, com suspense só antes do 1º", () => {
    const deck = deckOf({ slides: [podium] });
    expect(stepsOf(deck, podium)).toEqual([
      { phase: "intro" },
      { phase: "reveal", place: 3 },
      { phase: "reveal", place: 2 },
      { phase: "suspense", place: 1 },
      { phase: "reveal", place: 1 },
    ]);
    expect(stepsOf({ ...deck, suspense: "none" }, podium)).toHaveLength(4);
    expect(stepsOf(deck, newAward())).toEqual([{ phase: "intro" }]);
  });

  it("avança e volta entre slides sem pular", () => {
    const text = newText("section");
    const deck = deckOf({ slides: [text, podium] });
    expect(move(deck, { slideId: text.id, step: 0 }, 1)).toEqual({ slideId: podium.id, step: 0 });
    expect(move(deck, { slideId: podium.id, step: 0 }, -1)).toEqual({ slideId: text.id, step: 0 });
    expect(move(deck, { slideId: podium.id, step: 4 }, 1)).toBeNull();
    expect(moveSlide(deck, 1, 0).slides.map((s) => s.id)).toEqual([podium.id, text.id]);
  });
});

describe("sigilo do que vai ao telão", () => {
  it("cada passo só contém os nomes já revelados", () => {
    const deck = deckOf({ slides: [newText("cover"), podium, newAward({ title: "Outro", winners: [newWinner(1, { teamId: D })] })] });
    const seen = [0, 1, 2, 3, 4].map((step) => JSON.stringify(at(deck, podium.id, step)));
    const has = (s: string) => ["Alfa", "Beta", "Gama", "Delta"].filter((n) => s.includes(n));
    expect(seen.map(has)).toEqual([[], ["Gama"], ["Beta", "Gama"], ["Beta", "Gama"], ["Alfa", "Beta", "Gama"]]);
    for (const s of seen) for (const secret of ["segredo", D]) expect(s).not.toContain(secret);
    for (const s of seen.slice(0, 4)) for (const secret of [A, "98%", podium.winners[0].id]) expect(s).not.toContain(secret);
  });

  it("finalistas e sorteio não denunciam a vencedora", () => {
    const s = newAward({ winners: [newWinner(1, { teamId: A })], finalists: [B, C], suspense: "shuffle" });
    const deck = deckOf({ slides: [s] });
    const intro = at(deck, s.id, 0);
    const hold = at(deck, s.id, 1);
    // A vencedora entra na lista mesmo que a organização tenha esquecido dela, em ordem alfabética.
    expect(intro).toMatchObject({ finalists: ["Alfa", "Beta", "Gama"], shown: [] });
    expect(hold).toMatchObject({ phase: "suspense", pool: ["Alfa", "Beta", "Gama"], shown: [] });
  });

  it("se só sobra uma finalista, a lista some em vez de entregar o nome", () => {
    const s = newAward({ winners: [newWinner(1, { teamId: A }), newWinner(2, { teamId: B })], finalists: [A, B], suspense: "shuffle" });
    const v = at(deckOf({ slides: [s] }), s.id, 2);
    expect(v).toMatchObject({ phase: "suspense", finalists: [], pool: ["Alfa", "Delta", "Gama"] });
  });

  it("linhas de texto por clique só chegam no clique delas", () => {
    const s = newText("default", { body: "- um\n- dois\n- três", clicks: true });
    const deck = deckOf({ slides: [s] });
    expect(stepsOf(deck, s)).toHaveLength(4);
    expect(at(deck, s.id, 0)).toMatchObject({ body: "" });
    expect(at(deck, s.id, 2)).toMatchObject({ body: "- um\n- dois" });
  });

  it("slide apagado ou cursor inválido não mostra nada", () => {
    expect(at(deckOf({ slides: [podium] }), "naoexiste", 0)).toBeNull();
    expect(sanitizeCursor({ slideId: "<x>" })).toBeNull();
    // Passo além do fim (o slide foi encurtado) cai no último.
    expect(at(deckOf({ slides: [podium] }), podium.id, 99)).toMatchObject({ step: 4 });
  });
});

describe("limpeza e conferência", () => {
  it("dados estranhos viram uma cerimônia válida e limpar de novo não muda nada", () => {
    const deck = sanitizeDeck({ layout: "x", suspenseSec: 999, slides: [null, { kind: "award", title: "  A   B ", winners: [{ place: 9, teamId: "abc", name: "Ana" }] }, { kind: "text", layout: "image", image: "javascript:alert(1)" }] });
    expect(deck).toMatchObject({ layout: "spotlight", suspenseSec: 30 });
    expect(deck.slides[1]).toMatchObject({ kind: "award", title: "A B", winners: [{ place: 1, teamId: null, name: "Ana" }] });
    expect(deck.slides[2]).toMatchObject({ image: "" });
    expect(sanitizeDeck(deck)).toEqual(deck);
    expect(sanitizeDeck(undefined).slides).toEqual([]);
  });

  it("avisa prêmio sem vencedora, empate e equipe premiada duas vezes", () => {
    const deck = deckOf({ slides: [newAward({ title: "Vazio" }), newAward({ title: "X", winners: [newWinner(1, { teamId: A }), newWinner(1, { teamId: B })] }), newAward({ title: "Y", winners: [newWinner(1, { teamId: A })] })] });
    const texts = checkDeck(deck, teams).map((i) => i.text);
    expect(texts).toHaveLength(3);
    expect(texts[2]).toContain("Alfa vence X e Y");
  });
});

describe("montagem e exportação", () => {
  const src: AwardSource = { key: "robot", title: "Robô", description: "", winners: [{ place: 1, teamId: A, note: "" }, { place: 2, teamId: B, note: "" }] };

  it("monta na ordem escolhida e percebe quando o resultado mudou", () => {
    const deck = buildCeremony(EMPTY_DECK, "awards", [src, { ...src, key: "overall", title: "Campeã" }], 1);
    expect(deck.slides.map((s) => s.title)).toEqual(["Robô", "Campeã"]);
    const s = deck.slides[0];
    if (s.kind !== "award") throw new Error();
    expect(s.winners).toHaveLength(1);
    expect(sourceChanged(s, src)).toBe(false);
    expect(sourceChanged(s, { ...src, winners: [{ place: 1, teamId: C, note: "" }] })).toBe(true);
  });

  it("Slidev: um slide por página e texto livre não quebra a sintaxe", () => {
    const md = toSlidev(deckOf({ slides: [newText("default", { title: "{{ 1 }} <b>", body: "---\n**ok**", notes: "fala --> fim" }), podium] }), teams, "Regional");
    expect(md).not.toContain("{{");
    expect(md).not.toContain("<b>");
    expect(md.match(/^---$/gm)).toHaveLength(4);
    expect(md.match(/-->/g)).toHaveLength(2);
    expect(md).toContain('v-click="[3, 4]"');
  });
});
