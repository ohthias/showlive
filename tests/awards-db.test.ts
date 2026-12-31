import { describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import { EMPTY_DECK, newAward, newWinner } from "@/lib/awards/awards";

vi.mock("server-only", () => ({}));
const holder = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/db/client", () => ({ getDb: async () => holder.db }));

/** Do banco ao que o telão recebe. */
describe("cerimônia no snapshot", () => {
  it("o público recebe só o passo atual e cada passo sobe a revisão", async () => {
    const db = drizzle(new PGlite(), { schema });
    await migrate(db, { migrationsFolder: "./drizzle" });
    holder.db = db;
    const { buildSnapshot } = await import("@/lib/live/snapshot");
    const { events, teams, eventAwards } = schema;
    const [ev] = await db
      .insert(events)
      .values({ code: "ABC234", name: "Teste", ownerId: "u", season: "bioglow", status: "live", theme: { preset: "x", colors: ["#000000", "#111111", "#ffffff"], background: null, blur: false } })
      .returning();
    const [t] = await db.insert(teams).values({ eventId: ev.id, name: "Equipe Alfa" }).returning();
    const row = async () => (await db.select().from(events).where(eq(events.id, ev.id)))[0];
    const slide = newAward({ title: "Projeto", winners: [newWinner(1, { teamId: t.id, note: "nota secreta" })] });

    const before = (await row()).revision;
    await db.insert(eventAwards).values({ eventId: ev.id, deck: { ...EMPTY_DECK, slides: [slide] } });
    expect((await row()).revision).toBe(before + 1);
    expect((await buildSnapshot(await row(), "public")).awards).toBeNull();

    const go = async (step: number) => {
      await db.update(eventAwards).set({ live: { slideId: slide.id, step, at: 1 } }).where(eq(eventAwards.eventId, ev.id));
      return buildSnapshot(await row(), "public");
    };
    const hold = await go(1);
    expect(hold.awards).toMatchObject({ kind: "award", phase: "suspense", shown: [] });
    expect(JSON.stringify(hold)).not.toContain("nota secreta");
    expect((await go(2)).awards).toMatchObject({ phase: "reveal", shown: [{ name: "Equipe Alfa", note: "nota secreta" }] });
    expect((await row()).revision).toBe(before + 3);
    // O recorte não vai nem para a organização: lá, a cerimônia só aparece na página de admins.
    expect((await buildSnapshot(await row(), "staff")).awards).toBeNull();
  }, 30000);
});
