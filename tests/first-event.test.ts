import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import { createEventFor } from "@/lib/events/create";
import { READY_TEMPLATES } from "@/lib/events/ready-templates";
import { chooseKind, emptyDraft, firstOpenStep, KINDS, nextSteps, readDraft, SAMPLE_TEAMS, stepProblem, toCreateInput, type Draft } from "@/lib/onboarding/first-event";

describe("primeiro evento com o Bit", () => {
  it("oferece todos os pré-prontos", () => {
    const offered = new Set(KINDS.flatMap((k) => k.options.map((o) => o.template)));
    expect([...offered].sort()).toEqual(READY_TEMPLATES.map((t) => t.id).sort());
  });

  it("o ensaio preenche nome e equipes, e desistir dele desfaz só isso", () => {
    const trial = chooseKind(emptyDraft(), "ensaio");
    expect(trial).toMatchObject({ name: "Evento de ensaio", teamsMode: "sample" });
    expect(chooseKind(trial, "obr")).toMatchObject({ name: "", teamsMode: null, template: "pronto:obr-etapa" });
    expect(chooseKind({ ...trial, name: "Meu torneio", teamsMode: "later" }, "obr")).toMatchObject({ name: "Meu torneio", teamsMode: "later" });
  });

  it("trava só no que falta: data e local são livres", () => {
    const d = emptyDraft();
    expect(firstOpenStep(d)).toBe("tipo");
    expect(stepProblem(d, "quando")).toBeNull();
    const named: Draft = { ...chooseKind(d, "fll"), name: "Copa" };
    expect(firstOpenStep(named)).toBe("equipes");
    expect(stepProblem({ ...named, teamsMode: "list", teamsText: " \n" }, "equipes")).toMatch(/pelo menos uma/);
    expect(firstOpenStep({ ...named, teamsMode: "later" })).toBe("conferir");
  });

  it("descarta rascunho estranho do navegador", () => {
    expect(readDraft("{")).toBeNull();
    expect(readDraft(null)).toBeNull();
    expect(readDraft('{"kind":"x","template":"y","teamsMode":"z","name":3}')).toEqual(emptyDraft());
    const d: Draft = { ...chooseKind(emptyDraft("Ginásio"), "escola"), template: "pronto:mostra", name: "Mostra", teamsMode: "signup", maxTeams: "20" };
    expect(readDraft(JSON.stringify(d))).toEqual(d);
  });

  describe("no banco", () => {
    let db: Db;
    beforeAll(async () => {
      const p = drizzle(new PGlite(), { schema });
      await migrate(p, { migrationsFolder: "./drizzle" });
      db = p as unknown as Db;
    }, 60_000);

    it("cria um evento em preparação com cada opção", async () => {
      for (const k of KINDS)
        for (const o of k.options) {
          const d: Draft = { ...chooseKind(emptyDraft(), k.id), template: o.template, name: `Teste ${o.label}`, teamsMode: "sample" };
          const format = READY_TEMPLATES.find((t) => t.id === o.template)!.input.format;
          const r = await createEventFor(db, { userId: "u1" }, toCreateInput(d, format, null));
          expect(r.format).toBe(format);
          const [e] = await db.select().from(schema.events).where(eq(schema.events.id, r.id));
          expect(e).toMatchObject({ status: "draft", code: null, name: d.name });
          expect(await db.select().from(schema.teams).where(eq(schema.teams.eventId, r.id))).toHaveLength(SAMPLE_TEAMS.length);
          expect(nextSteps(r.id, format, "sample")).toHaveLength(3);
        }
    }, 60_000);

    it("abre a inscrição com o limite de vagas", async () => {
      const d: Draft = { ...chooseKind(emptyDraft(), "fll"), name: "Copa", teamsMode: "signup", maxTeams: "16", teamsText: "Sobra de outra opção" };
      const r = await createEventFor(db, { userId: "u1" }, toCreateInput(d, "fll", null));
      const [reg] = await db.select().from(schema.eventRegistration).where(eq(schema.eventRegistration.eventId, r.id));
      expect(reg).toMatchObject({ open: true, maxTeams: 16 });
      expect(await db.select().from(schema.teams).where(eq(schema.teams.eventId, r.id))).toHaveLength(0);
    });
  });
});
