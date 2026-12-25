import { describe, expect, it } from "vitest";
import type { LiveSettings } from "../lib/live/live-types";
import { publicSettings } from "../lib/live/public-settings";
import { defaultScene, EMPTY_SCENES } from "../lib/live/scenes";
import { DEFAULT_CAMERA } from "../lib/live/screen";
import { safeBackground, THEME_PRESETS } from "../lib/live/themes";

const settings = (over: Partial<LiveSettings>) =>
  ({ mesaNotice: "só mesas", camera: DEFAULT_CAMERA, scenes: EMPTY_SCENES, ...over }) as LiveSettings;

describe("dados do telão público", () => {
  it("não leva cenas fora do ar", () => {
    const items = [defaultScene("ranking", "aaaa"), { ...defaultScene("title", "bbbb"), title: "Campeã: Equipe X" }];
    expect(publicSettings(settings({ scenes: { ...EMPTY_SCENES, items, activeId: "aaaa" } })).scenes).toEqual({ ...EMPTY_SCENES, items: [items[0]], activeId: "aaaa" });
    expect(publicSettings(settings({ scenes: { ...EMPTY_SCENES, items, activeId: null } })).scenes.items).toEqual([]);
    // No rodízio vão só as cenas marcadas.
    items[1].inRotation = false;
    expect(publicSettings(settings({ scenes: { ...EMPTY_SCENES, items, rotation: { on: true, since: 0 } } })).scenes.items).toEqual([items[0]]);
  });

  it("não leva o link da câmera desligada nem o aviso das mesas", () => {
    const camera = { ...DEFAULT_CAMERA, source: "url" as const, url: "https://youtu.be/privado123" };
    expect(publicSettings(settings({ camera })).camera.url).toBe("");
    expect(publicSettings(settings({ camera: { ...camera, enabled: true } })).camera.url).toBe(camera.url);
    expect(publicSettings(settings({})).mesaNotice).toBeNull();
  });
});

describe("safeBackground", () => {
  it("não deixa o link sair do url() do CSS", () => {
    const out = safeBackground("https://x.br/a.png);position:fixed;background:url(https://y.br/b.png")!;
    expect(out).not.toMatch(/["'()\\;\s]/);
    expect(safeBackground("javascript:alert(1)")).toBeNull();
    expect(safeBackground("/images/a.png);color:red")).toBeNull();
  });

  it("mantém links normais e os fundos dos temas prontos", () => {
    expect(safeBackground("https://cdn.x.br/fundo.webp?w=1920&q=80")).toBe("https://cdn.x.br/fundo.webp?w=1920&q=80");
    for (const t of THEME_PRESETS) expect(safeBackground(t.theme.background)).toBe(t.theme.background);
  });
});
