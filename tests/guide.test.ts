import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SECTIONS } from "@/components/hub/EventNav";
import { FEATURES, GUIDE, matches } from "@/lib/guide/features";
import { guideAnchor } from "@/lib/guide/links";

describe("página de recursos", () => {
  it("explica toda seção do menu do evento, na âncora que o menu abre", () => {
    for (const { href } of SECTIONS) {
      const f = FEATURES.find((x) => x.section === href);
      expect(f, `falta explicar "${href}" em lib/guide/features.ts`).toBeDefined();
      expect(f!.id).toBe(guideAnchor(href));
    }
  });

  it("tem imagem com descrição e passos em cada recurso, sem âncora repetida", () => {
    const ids = [...GUIDE.map((m) => m.id), ...FEATURES.map((f) => f.id)];
    expect(new Set(ids).size).toBe(ids.length);
    for (const f of FEATURES) {
      expect(f.steps.length).toBeGreaterThan(1);
      expect(f.images.length).toBeGreaterThan(0);
      for (const i of f.images) {
        expect(i.alt.length).toBeGreaterThan(10);
        expect(existsSync(`public${i.src}`), i.src).toBe(true);
      }
    }
  });

  it("busca sem ligar para acento e filtra por quem usa", () => {
    const found = (q: string, a: Parameters<typeof matches>[2] = null) => FEATURES.filter((f) => matches(f, q, a)).map((f) => f.id);
    expect(found("sumula")).toContain("mesa");
    expect(found("", null)).toHaveLength(FEATURES.length);
    expect(found("", "voluntarios")).toContain("mesa");
    expect(found("", "voluntarios")).not.toContain("acessos");
    expect(found("xyz inexistente")).toEqual([]);
  });
});
