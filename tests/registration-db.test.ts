import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import { closedReason, csvCell, readRegistration, readRulesUrl, vacancies } from "@/lib/registration/registration";
import { approveRegistration, decideRegistration, eraseRegistrations, listRegistrations, loadRegistration, publicRegistration, register, registrationByToken, saveRegistration, withdrawRegistration } from "@/lib/registration/store";

let db: Db;
let id: string;
const theme = { preset: "x", colors: ["#000000", "#ff0000", "#ffffff"] as [string, string, string], background: null, blur: false };
const form = (name: string, over = {}) => readRegistration({ name, contactName: "Ana Lima", contactEmail: "Ana@Escola.br", ...over }).data;
const teamsOf = () => db.select().from(schema.teams).where(eq(schema.teams.eventId, id));

beforeAll(async () => {
  const p = drizzle(new PGlite(), { schema });
  await migrate(p, { migrationsFolder: "./drizzle" });
  db = p as unknown as Db;
}, 60_000);
beforeEach(async () => {
  [{ id }] = await db.insert(schema.events).values({ name: "Copa", ownerId: "u", season: "bioglow", theme }).returning({ id: schema.events.id });
  await saveRegistration(db, id, { open: true });
});

describe("formulário", () => {
  it("aponta o problema no campo certo", () => {
    expect(Object.keys(readRegistration({}).problems).sort()).toEqual(["contactEmail", "contactName", "name"]);
    expect(readRegistration({ name: "Alfa", contactName: "Ana", contactEmail: "a@b.c", people: "0", number: "12a" }).problems).toMatchObject({ people: expect.any(String), number: expect.any(String) });
    expect(form("  Robôs   do Sertão ")).toMatchObject({ name: "Robôs do Sertão", contactEmail: "ana@escola.br", people: null });
  });
  it("regulamento só com https", () => {
    expect(readRulesUrl("")).toBeNull();
    expect(readRulesUrl("https://a.b/r.pdf")).toBe("https://a.b/r.pdf");
    for (const bad of ["javascript:alert(1)", "http://a.b", "regulamento"]) expect(() => readRulesUrl(bad)).toThrow("https://");
  });
  it("prazo, vagas e CSV", () => {
    const at = new Date(1000);
    expect(closedReason({ open: true, closesAt: null }, "draft", 5000)).toBeNull();
    expect(closedReason({ open: true, closesAt: at }, "draft", 5000)).toBe("deadline");
    expect(closedReason({ open: true, closesAt: null }, "live", 5000)).toBe("event");
    expect(closedReason({ open: false, closesAt: null }, "draft", 5000)).toBe("off");
    expect(vacancies(10, 8, 5)).toBe(0);
    expect(vacancies(null, 8, 5)).toBeNull();
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
  });
});

describe("inscrever", () => {
  it("entra para conferir e não cria equipe", async () => {
    expect(await register(db, id, form("Alfa", { people: "12", number: "77", organization: "Escola X" }))).toMatchObject({ ok: true, status: "pending" });
    expect(await teamsOf()).toHaveLength(0);
    expect((await listRegistrations(db, id))[0]).toMatchObject({ name: "Alfa", number: "77", organization: "Escola X", people: 12, contactEmail: "ana@escola.br", contactPhone: null });
  });
  it("com confirmação automática, a equipe já entra", async () => {
    await saveRegistration(db, id, { autoApprove: true });
    expect(await register(db, id, form("Alfa", { number: "77" }))).toMatchObject({ status: "approved" });
    const [team] = await teamsOf();
    expect(team).toMatchObject({ name: "Alfa", number: "77" });
    expect((await listRegistrations(db, id))[0].teamId).toBe(team.id);
  });
  it("vagas contam equipes e pedidos; depois é lista de espera", async () => {
    await saveRegistration(db, id, { maxTeams: 2 });
    await db.insert(schema.teams).values({ eventId: id, name: "Já estava" });
    const got = await Promise.all(["A", "B", "C"].map((n) => register(db, id, form(`Equipe ${n}`))));
    expect(got.map((r) => r.ok && r.status).sort()).toEqual(["pending", "waitlist", "waitlist"]);
  });
  it("nome repetido, em qualquer caixa, é recusado; desistir libera o nome", async () => {
    await db.insert(schema.teams).values({ eventId: id, name: "Beta" });
    expect(await register(db, id, form("BETA"))).toEqual({ ok: false, reason: "duplicate" });
    const a = await register(db, id, form("Alfa"));
    expect(await register(db, id, form("alfa"))).toEqual({ ok: false, reason: "duplicate" });
    const [row] = await listRegistrations(db, id);
    expect(await withdrawRegistration(db, row.id)).toBe(true);
    expect((await register(db, id, form("Alfa"))).ok).toBe(true);
    expect(a.ok).toBe(true);
  });
  it("fechada, vencida ou com o evento ao vivo: o banco recusa", async () => {
    await saveRegistration(db, id, { open: false });
    expect(await register(db, id, form("A1"))).toEqual({ ok: false, reason: "closed" });
    await saveRegistration(db, id, { open: true, closesAt: new Date(Date.now() - 1000) });
    expect(await register(db, id, form("A1"))).toEqual({ ok: false, reason: "closed" });
    await saveRegistration(db, id, { closesAt: null });
    await db.update(schema.events).set({ status: "live" }).where(eq(schema.events.id, id));
    expect(await register(db, id, form("A1"))).toEqual({ ok: false, reason: "closed" });
  });
});

describe("decidir", () => {
  const one = async (name = "Alfa") => {
    const r = await register(db, id, form(name));
    if (!r.ok) throw new Error(r.reason);
    const row = (await listRegistrations(db, id)).find((x) => x.name === name)!;
    return { ...row, token: r.token };
  };
  it("confirmar cria a equipe uma vez só", async () => {
    const r = await one();
    expect(await approveRegistration(db, id, r.id, "Bia")).toBe(true);
    expect(await approveRegistration(db, id, r.id, "Bia")).toBe(false);
    expect(await teamsOf()).toHaveLength(1);
    expect(await withdrawRegistration(db, r.id)).toBe(false);
    expect(await decideRegistration(db, id, r.id, "rejected", "Bia")).toBe(false);
  });
  it("nome já usado: nada muda no pedido", async () => {
    const r = await one();
    await db.insert(schema.teams).values({ eventId: id, name: "Alfa" });
    await expect(approveRegistration(db, id, r.id, "Bia")).rejects.toThrow();
    expect((await listRegistrations(db, id))[0].status).toBe("pending");
  });
  it("pedido de outro evento não passa", async () => {
    const r = await one();
    const [other] = await db.insert(schema.events).values({ name: "Outra", ownerId: "u", season: "s", theme }).returning();
    expect(await approveRegistration(db, other.id, r.id, "x")).toBe(false);
    expect(await decideRegistration(db, other.id, r.id, "rejected", "x")).toBe(false);
  });
  it("recusada pode ser confirmada depois", async () => {
    const r = await one();
    expect(await decideRegistration(db, id, r.id, "rejected", "Bia")).toBe(true);
    expect(await approveRegistration(db, id, r.id, "Bia")).toBe(true);
  });
  it("página pública e acompanhamento não mostram contato", async () => {
    const r = await one();
    const { slug } = await loadRegistration(db, id);
    const all = JSON.stringify([await publicRegistration(db, slug!), await registrationByToken(db, slug!, r.token)]);
    expect(all).toContain("Alfa");
    expect(all).not.toMatch(/ana|contactN|contactE/i);
    expect(await registrationByToken(db, slug!, "aaaaaaaaaaaaaa")).toBeNull();
    expect(await publicRegistration(db, "' or 1=1 --")).toBeNull();
  });
  it("apagar contatos mantém as equipes", async () => {
    const r = await one();
    await approveRegistration(db, id, r.id, "Bia");
    await eraseRegistrations(db, id);
    expect(await listRegistrations(db, id)).toHaveLength(0);
    expect(await teamsOf()).toHaveLength(1);
  });
});
