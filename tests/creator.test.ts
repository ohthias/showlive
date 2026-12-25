import { beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import { defaultMobile, mobileTheme, sanitizeMobile, SECTIONS } from "@/lib/live/mobile";
import { defaultScene, EMPTY_SCENES, fillVars, FREE_TEMPLATES, newBlock, sanitizeBlock, sanitizeScene, sanitizeScenes, sceneAt, sceneTheme, type ScenesState } from "@/lib/live/scenes";
import { DEFAULT_THEME, sanitizeTheme } from "@/lib/live/themes";

const ctx = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));
vi.mock("@/db/client", () => ({ getDb: async () => ctx.db }));
vi.mock("@/lib/live/live-hub", () => ({ nudge: () => {} }));
vi.mock("@/lib/auth/access", () => ({
  AccessError: class extends Error {},
  requireEventRole: async (id: string) => {
    const db = ctx.db as ReturnType<typeof drizzle<typeof schema>>;
    const [event] = await db.select().from(schema.events).where(eq(schema.events.id, id));
    return { event };
  },
}));

const settings = { showTimer: false, showTicker: true };
const three = (over: Partial<ScenesState> = {}): ScenesState => ({
  ...EMPTY_SCENES,
  items: [
    { ...defaultScene("ranking", "aaaa1"), durationSec: 10 },
    { ...defaultScene("title", "bbbb2"), durationSec: 20 },
    { ...defaultScene("podium", "cccc3"), inRotation: false },
  ],
  ...over,
});

describe("rodízio de cenas", () => {
  const st = three({ rotation: { on: true, since: 1000 } });
  it("todas as telas calculam a mesma cena pelo relógio do servidor", () => {
    expect(sceneAt(st, 1000)).toMatchObject({ scene: { id: "aaaa1" }, nextIn: 10_000 });
    expect(sceneAt(st, 12_000)).toMatchObject({ scene: { id: "bbbb2" }, nextIn: 19_000 });
    expect(sceneAt(st, 31_000)).toMatchObject({ scene: { id: "aaaa1" }, nextIn: 10_000 });
    // relógio um pouco atrasado não quebra
    expect(sceneAt(st, 0).scene?.id).toBe("aaaa1");
  });
  it("desligado, vale a cena no ar", () => {
    expect(sceneAt(three({ activeId: "cccc3" }), 99_999)).toMatchObject({ scene: { id: "cccc3" }, nextIn: null });
    expect(sceneAt(null, 0).scene).toBeNull();
  });
});

describe("cena livre", () => {
  it("bloco nunca sai da tela e só aceita imagem https", () => {
    const b = sanitizeBlock({ id: "bloco1", kind: "image", x: 90, y: -20, w: 40, h: 500, url: "javascript:alert(1)" });
    expect(b).toMatchObject({ x: 60, y: 0, w: 40, h: 100, url: "" });
    expect(sanitizeBlock({ kind: "image", url: "https://x.br/a.png" }).url).toBe("https://x.br/a.png");
  });
  it("blocos só existem na cena livre, sem ids repetidos", () => {
    const b = newBlock("timer");
    expect(sanitizeScene({ id: "aaaa1", layout: "free", blocks: [b, b] }).blocks).toHaveLength(1);
    expect(sanitizeScene({ id: "aaaa1", layout: "ranking", blocks: [b] }).blocks).toEqual([]);
  });
  it("os modelos prontos passam pela limpeza sem mudar", () => {
    for (const t of FREE_TEMPLATES) {
      const blocks = t.blocks();
      expect(blocks.map(sanitizeBlock)).toEqual(blocks);
    }
  });
  it("troca as variáveis e deixa o resto como está", () => {
    expect(fillVars("{evento}: {lider} {outra}", { evento: "Regional", lider: "Alfa", rodada: "", codigo: "" })).toBe("Regional: Alfa {outra}");
  });
  it("visual próprio só troca cor e fundo", () => {
    const scene = sanitizeScene({ id: "aaaa1", layout: "title", look: { colors: ["#000000", "#ff0000", "#ffffff"], font: "bebas" } });
    const t = sceneTheme({ ...DEFAULT_THEME, font: "sora" }, scene);
    expect(t.colors[1]).toBe("#ff0000");
    expect(t.font).toBe("sora");
  });
});

describe("tela do celular", () => {
  it("sem configuração, o padrão segue as opções do telão", () => {
    const m = sanitizeMobile(undefined, settings);
    expect(m).toEqual(defaultMobile(settings));
    expect(m.sections.find((s) => s.id === "timer")?.on).toBe(false);
    expect(m.sections.find((s) => s.id === "results")?.on).toBe(true);
  });
  it("guarda a ordem, ignora seção inventada e completa as que faltam desligadas", () => {
    const m = sanitizeMobile({ sections: [{ id: "links", on: true }, { id: "xpto", on: true }, { id: "links", on: false }] }, settings);
    expect(m.sections[0]).toEqual({ id: "links", on: true });
    expect(m.sections).toHaveLength(Object.keys(SECTIONS).length);
    expect(m.sections.slice(1).every((s) => !s.on)).toBe(true);
  });
  it("links e logos: só https", () => {
    const m = sanitizeMobile({ links: [{ label: "x", url: "javascript:alert(1)" }, { label: "Insta", url: "https://instagram.com/a" }], sponsors: [{ name: "A", image: "data:image/svg+xml,x", url: "http://a.br" }] }, settings);
    expect(m.links).toEqual([{ label: "Insta", url: "https://instagram.com/a" }]);
    expect(m.sponsors).toEqual([{ name: "A", image: "", url: "" }]);
  });
  it("visual próprio não muda o do telão", () => {
    const m = sanitizeMobile({ look: "own", theme: { ...DEFAULT_THEME, colors: ["#ffffff", "#0000ff", "#000000"] } }, settings);
    const tv = { ...DEFAULT_THEME, logoUrl: "https://x.br/l.png" };
    expect(mobileTheme(tv, m)).toMatchObject({ colors: ["#ffffff", "#0000ff", "#000000"], logoUrl: "https://x.br/l.png" });
    expect(mobileTheme(tv, { ...m, look: "tv" })).toBe(tv);
  });
  it("limpar duas vezes dá o mesmo resultado (o servidor compara versões assim)", () => {
    const m = sanitizeMobile({ look: "own", theme: { ...DEFAULT_THEME, background: "https://x.br/a (1).png" }, links: [{ label: " a ", url: "https://x.br" }] }, settings);
    expect(JSON.stringify(sanitizeMobile(JSON.parse(JSON.stringify(m)), settings))).toBe(JSON.stringify(m));
    const s = sanitizeScenes(three());
    expect(JSON.stringify(sanitizeScenes(JSON.parse(JSON.stringify(s))))).toBe(JSON.stringify(s));
  });
});

// Cada teste cria um Postgres embutido: em máquina ocupada passa dos 5 s padrão.
describe("publicar", { timeout: 30_000 }, () => {
  let id = "";
  let db: ReturnType<typeof drizzle<typeof schema>>;
  beforeEach(async () => {
    db = drizzle(new PGlite(), { schema });
    ctx.db = db;
    await migrate(db, { migrationsFolder: "./drizzle" });
    // tema antigo, sem os campos novos
    const theme = { preset: "x", colors: ["#101010", "#e04444", "#ffffff"] as [string, string, string], background: null, blur: false };
    const [ev] = await db.insert(schema.events).values({ name: "E", ownerId: "u", season: "s", theme, status: "live" }).returning();
    id = ev.id;
  }, 30_000);
  const event = async () => (await db.select().from(schema.events).where(eq(schema.events.id, id)))[0];

  it("grava, sobe a revisão e recusa quando outra pessoa publicou antes", async () => {
    const { publishCreator } = await import("@/app/actions/creator");
    const before = await event();
    const base = { theme: sanitizeTheme(before.theme, before.theme) };
    const mine = { theme: { ...base.theme, colors: ["#000000", "#00ff00", "#ffffff"] as [string, string, string] } };
    const a = await publishCreator(id, mine, base);
    expect(a.ok).toBe(true);
    const after = await event();
    expect(after.revision).toBeGreaterThan(before.revision);
    expect(after.theme.colors[1]).toBe("#00ff00");
    expect(after.theme.mobile).toBeUndefined();
    expect(await publishCreator(id, { theme: { ...base.theme, blur: true } }, base)).toMatchObject({ ok: false, error: expect.stringContaining("Outra pessoa") });
    // quem parte da versão nova publica normalmente
    if (a.ok) expect((await publishCreator(id, { theme: { ...a.data.theme, blur: true } }, { theme: a.data.theme })).ok).toBe(true);
  });

  it("visual do telão e celular não se apagam", async () => {
    const { publishCreator } = await import("@/app/actions/creator");
    const mobile = { ...defaultMobile(settings), title: "No celular" };
    const a = await publishCreator(id, { mobile }, { mobile: defaultMobile(settings) });
    if (!a.ok) throw new Error(a.error);
    const b = await publishCreator(id, { theme: { ...a.data.theme, blur: true } }, { theme: a.data.theme });
    expect(b.ok).toBe(true);
    expect((await event()).theme).toMatchObject({ blur: true, mobile: { title: "No celular" } });
  });

  it("trocar a cena no ar durante a edição não bloqueia nem é desfeito", async () => {
    const { publishCreator, setLiveScene, setRotation } = await import("@/app/actions/creator");
    const first = await publishCreator(id, { scenes: three() }, { scenes: EMPTY_SCENES });
    if (!first.ok) throw new Error(first.error);
    expect((await setRotation(id, true)).ok).toBe(true);
    expect(await setLiveScene(id, "cccc3")).toMatchObject({ ok: true, data: { activeId: "cccc3", rotation: { on: false } } });
    const edited = { ...first.data.scenes, transition: { kind: "wipe" as const, ms: 900 } };
    expect(await publishCreator(id, { scenes: edited }, { scenes: first.data.scenes })).toMatchObject({ ok: true, data: { scenes: { activeId: "cccc3", transition: { kind: "wipe" } } } });
    expect(await publishCreator(id, {}, {}, { sceneId: "naoexiste" })).toMatchObject({ ok: false });
  });

  it("rodízio precisa de 2 cenas", async () => {
    const { setRotation } = await import("@/app/actions/creator");
    expect(await setRotation(id, true)).toMatchObject({ ok: false });
  });
});
