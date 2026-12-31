import { describe, expect, it } from "vitest";
import { awardsView, EMPTY_DECK, sanitizeDeck } from "@/lib/awards/awards";
import { modelFor, PROGRAMS, SEASON_LOOKS, SEASON_MODELS, seasonItems } from "@/lib/awards/seasons";
import { buildCeremony, type AwardSource } from "@/lib/awards/suggest";
import { contrastRatio, readableOn } from "@/lib/live/themes";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const src = (key: string, title: string, n: number): AwardSource => ({ key, title, description: "", winners: [{ place: 1, teamId: uuid(n), note: "" }] });

describe("modelos das temporadas da FIRST", () => {
  it("cada modelo monta uma cerimônia válida, que sobrevive à gravação", () => {
    expect(SEASON_MODELS.map((m) => m.id).sort()).toEqual(Object.keys(SEASON_LOOKS).sort());
    for (const m of SEASON_MODELS)
      for (const template of ["full", "sections", "awards"] as const) {
        // Todos os prêmios, opcionais inclusive: o maior caso tem de caber no limite de slides.
        const deck = buildCeremony(EMPTY_DECK, template, seasonItems(m, []), 3, m);
        expect(sanitizeDeck(deck)).toEqual(deck);
        expect(deck).toMatchObject({ palette: m.id, layout: m.layout });
        const v = awardsView(deck, { slideId: deck.slides[0].id, step: 0, at: 0 }, [], "Regional");
        expect(v?.palette).toBe(m.id);
      }
  });

  it("texto e etiquetas têm contraste de leitura", () => {
    for (const { colors: [bg, accent, text] } of Object.values(SEASON_LOOKS)) {
      expect(contrastRatio(bg, text)).toBeGreaterThan(7);
      expect(contrastRatio(accent, readableOn(accent, bg))).toBeGreaterThan(4.5);
    }
  });

  it("preenche os prêmios da FLL com as rubricas certas e termina no Champion's", () => {
    const sources = [
      src("rubric:1", "Projeto de Inovação", 1),
      src("rubric:2", "Design do Robô", 2),
      src("rubric:3", "Gracious Professionalism (box e mesas)", 3),
      src("rubric:4", "Valores Fundamentais", 4),
      src("extra:5", "Desafio design", 5),
      src("robot", "Desempenho do Robô", 6),
      src("overall", "Campeã do torneio", 7),
    ];
    const items = seasonItems(modelFor("bioglow")!, sources);
    const got = Object.fromEntries(items.filter((i) => i.source).map((i) => [i.key.slice(6), i.source]));
    expect(got).toEqual({ project: "rubric:1", design: "rubric:2", values: "rubric:4", performance: "robot", champion: "overall" });
    expect(items.at(-1)?.key).toBe("first:champion");
    expect(items.filter((i) => !i.optional)).toHaveLength(6);
  });

  it("cada programa tem os seus prêmios, sem chave repetida", () => {
    for (const p of Object.values(PROGRAMS)) expect(new Set(p.awards.map((a) => a.key)).size).toBe(p.awards.length);
    expect(modelFor("masterpiece")).toBeNull();
  });
});
