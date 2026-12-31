import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import { speechSlug } from "@/lib/speeches/slug";
import { a4Sheets, parseBody, readingLabel, readingSeconds, readySpeech, sanitizePrint, sanitizeSpeech, WINNER_BLANK, WINNER_HIDDEN, type Speech } from "@/lib/speeches/speech";
import { loadReading } from "@/lib/speeches/store";
import { templatesFor } from "@/lib/speeches/templates";

const ctx = { event: "Regional Sul", season: "BioGlow", teams: 12 };
const speech = (o: Partial<Speech> = {}): Speech => ({ id: "1", slug: "x", shared: true, version: 1, kind: "award", title: "Core Values", award: "Core Values", speaker: "Ana", winner: "Alfa, Beta Jr", reveal: false, tip: "", body: "{premio} do {evento}: **{vencedora}!**", ...o });

describe("discursos", () => {
  it("troca variáveis e controla a vencedora", () => {
    expect(readySpeech(speech(), ctx, "show").body).toBe("Core Values do Regional Sul: **Alfa e Beta Jr!**");
    expect(readySpeech(speech(), ctx, "hide").body).toBe(`Core Values do Regional Sul: **${WINNER_HIDDEN}!**`);
    expect(readySpeech(speech(), ctx, "blank").body).toContain(WINNER_BLANK);
    expect(readySpeech(speech({ winner: "" }), ctx, "show").body).toContain(WINNER_BLANK);
    expect(readySpeech(speech({ body: "{equipes} {nada}" }), ctx, "show").body).toBe("12 {nada}");
  });
  it("esconde a vencedora também quando o nome foi digitado no texto", () => {
    const r = readySpeech(speech({ title: "Prêmio da ALFA", tip: "Chame a Alfa", body: "Parabéns, Alfa! Alfabeto não muda. Beta Jr também." }), ctx, "hide");
    expect(JSON.stringify(r)).not.toMatch(/\balfa\b|beta jr/i);
    expect(r.body).toContain("Alfabeto não muda");
  });
  it("lê parágrafos, ênfase e orientações", () => {
    expect(parseBody("Oi, **muito obrigado**!\nSegue.\n\n[pausa]\n\nFim [olhe] já.")).toEqual([
      { type: "p", words: [{ t: "Oi," }, { t: "muito", b: true }, { t: "obrigado!", b: true }, { t: "Segue." }] },
      { type: "cue", text: "pausa" },
      { type: "p", words: [{ t: "Fim" }, { t: "olhe", cue: true }, { t: "já." }] },
    ]);
    expect(readingSeconds(Array(130).fill("a").join(" ") + "\n\n[aplausos]")).toBe(68);
    expect([readingLabel(0), readingLabel(42), readingLabel(68), readingLabel(119)]).toEqual(["0 min", "40 s", "1 min 10 s", "2 min"]);
  });
  it("limpa o que vem do navegador", () => {
    const s = sanitizeSpeech({ kind: "general", title: "  A \n b ", winner: "X", reveal: true, body: "a\r\n\r\n\r\n\r\nb  c " });
    expect(s).toMatchObject({ title: "A b", winner: "", reveal: false, body: "a\n\nb c" });
    expect(sanitizePrint({ art: "nada" as never, image: "javascript:alert(1)", size: 99 as never })).toMatchObject({ art: "trophy", image: "", size: 14, side: "back", paper: "a5" });
  });
  it("na A4, o verso fica atrás da própria folha", () => {
    expect(a4Sheets(["a", "b", "c"], true)).toEqual([
      { side: "front", left: "a", right: "b" },
      { side: "back", left: "b", right: "a" },
      { side: "front", left: "c", right: null },
      { side: "back", left: null, right: "c" },
    ]);
  });
  it("todo modelo tem texto nos dois tons, sem variável desconhecida", () => {
    for (const f of ["fll", "alliance", "obr", "custom"])
      for (const t of templatesFor(f, ["Rubrica X"]))
        for (const tone of ["warm", "formal"] as const) {
          const m = t.make(tone);
          const out = readySpeech(speech({ ...m, winner: "" }), ctx, "show");
          expect(out.body.length, t.id).toBeGreaterThan(120);
          expect(out.body, t.id).not.toMatch(/\{\w+\}/);
          expect(sanitizeSpeech(m).body).toBe(m.body);
        }
    const ids = templatesFor("fll", ["Core Values", "Rubrica X"]).map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("own:Rubrica X");
    expect(ids).not.toContain("own:Core Values");
  });
});

describe("link de leitura", () => {
  let db: Db;
  let ev: schema.EventRow;
  const slugs = { a: speechSlug(), b: speechSlug(), all: speechSlug() };
  beforeAll(async () => {
    const pg = drizzle(new PGlite(), { schema });
    await migrate(pg, { migrationsFolder: "./drizzle" });
    db = pg as unknown as Db;
    [ev] = await db.insert(schema.events).values({ name: "Regional", ownerId: "user_dono", season: "bioglow", theme: { preset: "x", colors: ["#000000", "#ff0000", "#ffffff"], background: null, blur: false } }).returning();
    const base = { eventId: ev.id, kind: "award" as const, body: "{vencedora}" };
    await db.insert(schema.speeches).values([
      { ...base, title: "A", winner: "Alfa", slug: slugs.a, shared: true, position: 1 },
      { ...base, title: "B", winner: "Beta", slug: slugs.b, shared: false, position: 2 },
    ]);
    await db.insert(schema.eventSpeechSettings).values({ eventId: ev.id, slug: slugs.all, shared: true });
  }, 60000);
  it("só entrega o liberado e nunca o nome sob sigilo", async () => {
    const one = (await loadReading(db, slugs.a))!;
    expect(one).toMatchObject({ list: false, speeches: [{ title: "A", body: WINNER_HIDDEN }] });
    expect(await loadReading(db, slugs.b)).toBeNull();
    expect(await loadReading(db, "' or 1=1 --")).toBeNull();
    const all = (await loadReading(db, slugs.all))!;
    expect(all.speeches.map((s) => s.title)).toEqual(["A"]);
    expect(JSON.stringify([one, all])).not.toMatch(/Alfa|Beta|user_dono|winner/);
    expect(JSON.stringify([one, all])).not.toContain(ev.id);
    await db.update(schema.speeches).set({ reveal: true }).where(eq(schema.speeches.slug, slugs.a));
    expect((await loadReading(db, slugs.a))!.speeches[0].body).toBe("Alfa");
  });
  it("não mexe no telão e some com o evento", async () => {
    const [{ r }] = await db.select({ r: schema.events.revision }).from(schema.events);
    await db.update(schema.speeches).set({ title: "Z" });
    expect((await db.select({ r: schema.events.revision }).from(schema.events))[0].r).toBe(r);
    await db.delete(schema.events).where(eq(schema.events.id, ev.id));
    expect(await db.select().from(schema.speeches)).toHaveLength(0);
  });
});
