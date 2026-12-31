import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import { CONDUCT_TEMPLATE } from "@/lib/conduct/conduct";
import { addReport, deleteReport, listReports, loadConduct, publicConduct, saveConduct } from "@/lib/conduct/store";
import { podiumOf } from "@/lib/competition/podium";
import { duplicateEvent } from "@/lib/events/duplicate";
import type { LiveSnapshot } from "@/lib/live/live-types";
import { DEFAULT_PAGE, httpsUrl, sanitizePage } from "@/lib/page/page";
import { loadPageSettings, loadPublicEvent, savePageSettings } from "@/lib/page/store";
import { answerText, FIELD_PRESETS, membersOf, newField, readAnswers, sanitizeForm, type FormConfig } from "@/lib/registration/form";
import { readRegistration } from "@/lib/registration/registration";
import { listRegistrations, loadRegistration, publicRegistration, register, saveRegistration } from "@/lib/registration/store";

let db: Db;
let ev: schema.EventRow;
const theme = { preset: "x", colors: ["#000000", "#ff0000", "#ffffff"] as [string, string, string], background: null, blur: false };
const none = { podium: async () => [], schedule: async () => null };

beforeAll(async () => {
  const p = drizzle(new PGlite(), { schema });
  await migrate(p, { migrationsFolder: "./drizzle" });
  db = p as unknown as Db;
}, 60_000);
beforeEach(async () => {
  [ev] = await db.insert(schema.events).values({ name: "Copa", ownerId: "u", season: "bioglow", theme }).returning();
});

const people = newField({ type: "members", label: "Participantes", required: true, options: ["Competidor", "Técnico"], extra: "Camiseta", max: 3 });
const size = newField({ type: "choice", label: "Categoria", options: ["A", "B"], required: true });
const food = newField({ type: "multi", label: "Comida", options: ["Vegano", "Sem glúten"] });
const form: FormConfig = { core: { organization: "required", number: "off", people: "optional", contactPhone: "off", note: "optional" }, custom: [people, size, food] };
const base = { name: "Alfa", contactName: "Ana", contactEmail: "a@b.c", organization: "Escola", peopleConsent: true };
const good = { [people.id]: [{ name: " Bia  Souza ", role: "Técnico", extra: "M" }, { name: "" }], [size.id]: "A", [food.id]: ["Vegano", "Pedra"] };

describe("formulário personalizado", () => {
  it("limpa o que vem da tela e recusa pergunta incompleta", () => {
    const f = sanitizeForm({ core: { number: "off", note: "talvez", hack: "x" }, custom: [{ id: "<x>", type: "choice", label: " Cor ", options: ["Azul", "Azul", " ", "Verde"] }] });
    expect(f.core).toMatchObject({ number: "off", note: "optional" });
    expect(f.core).not.toHaveProperty("hack");
    expect(f.custom[0]).toMatchObject({ label: "Cor", options: ["Azul", "Verde"], id: expect.stringMatching(/^[a-z0-9]+$/) });
    expect(() => sanitizeForm({ custom: [{ type: "choice", label: "Cor", options: ["Azul"] }] })).toThrow("2 opções");
    expect(() => sanitizeForm({ custom: [{ type: "short", label: " " }] })).toThrow("sem texto");
    expect(() => sanitizeForm({ custom: [{ type: "file", label: "x" }] })).toThrow("desconhecido");
    expect(() => sanitizeForm({ custom: Array.from({ length: 21 }, () => ({ type: "short", label: "x" })) })).toThrow("20");
  });
  it("todas as perguntas prontas são válidas", () => {
    expect(sanitizeForm({ custom: FIELD_PRESETS.map((p) => newField(p.field)) }).custom).toHaveLength(FIELD_PRESETS.length);
  });
  it("respostas: descarta opção inventada, pessoa sem nome e pergunta que não existe", () => {
    const { answers, problems } = readAnswers(form, { ...good, estranho: "x" });
    expect(problems).toEqual({});
    expect(membersOf(answers)).toEqual([{ name: "Bia Souza", role: "Técnico", extra: "M" }]);
    expect(answers.map(answerText)).toEqual(["Bia Souza · Técnico, M", "A", "Vegano"]);
  });
  it("obrigatória vazia aponta a pergunta certa", () => {
    expect(Object.keys(readAnswers(form, {}).problems)).toEqual([people.id, size.id]);
    const consent = newField({ type: "consent", label: "Ok" });
    expect(readAnswers({ ...form, custom: [sanitizeForm({ custom: [consent] }).custom[0]] }, { [consent.id]: "não" }).problems[consent.id]).toMatch("concordar");
  });
  it("campos comuns seguem o modo; nomes exigem autorização", () => {
    expect(readRegistration({ ...base, organization: "", answers: good }, form).problems).toEqual({ organization: expect.any(String) });
    expect(readRegistration({ ...base, number: "99", answers: good }, form).data.number).toBeNull();
    expect(readRegistration({ ...base, peopleConsent: false, answers: good }, form).problems).toHaveProperty("peopleConsent");
  });
  it("grava as respostas e elas sobrevivem à mudança do formulário", async () => {
    await saveRegistration(db, ev.id, { open: true, form });
    const { data, problems } = readRegistration({ ...base, answers: good }, form);
    expect(problems).toEqual({});
    expect((await register(db, ev.id, data)).ok).toBe(true);
    await saveRegistration(db, ev.id, { form: { ...form, custom: [] } });
    const [row] = await listRegistrations(db, ev.id);
    expect(row.answers.map((a) => a.label)).toEqual(["Participantes", "Categoria", "Comida"]);
    expect(row.conductVersion).toBeNull();
  });
});

describe("conduta", () => {
  it("começa desligado, com o modelo; a versão só sobe quando o texto muda", async () => {
    expect(await publicConduct(db, ev.id)).toBeNull();
    expect((await loadConduct(db, ev.id)).body).toBe(CONDUCT_TEMPLATE);
    const save = (body: string, contact = "") => saveConduct(db, ev.id, { enabled: true, body, contact });
    await save("Texto um");
    await save("Texto um", "Bia");
    expect((await publicConduct(db, ev.id))?.version).toBe(1);
    await save("Texto dois", "Bia");
    expect((await publicConduct(db, ev.id))?.version).toBe(2);
  });
  it("a inscrição exige o aceite da versão atual e guarda qual foi", async () => {
    await saveRegistration(db, ev.id, { open: true });
    await saveConduct(db, ev.id, { enabled: true, body: "Texto", contact: "" });
    const { slug } = await loadRegistration(db, ev.id);
    const page = (await publicRegistration(db, slug!))!;
    const v = page.conduct!.version;
    expect(readRegistration(base, page.form, v).problems.conduct).toMatch("aceite");
    expect(readRegistration({ ...base, conduct: v + 5 }, page.form, v).problems.conduct).toMatch("mudou");
    const { data, problems } = readRegistration({ ...base, conduct: v }, page.form, v);
    expect(problems).toEqual({});
    await register(db, ev.id, data);
    expect((await listRegistrations(db, ev.id))[0].conductVersion).toBe(v);
  });
  it("ocorrência é do evento, e o histórico fica se a equipe sair", async () => {
    const [t] = await db.insert(schema.teams).values({ eventId: ev.id, name: "Beta" }).returning();
    const [other] = await db.insert(schema.events).values({ name: "Outra", ownerId: "u", season: "s", theme }).returning();
    const r = { teamId: t.id, kind: "safety", action: "inventada", note: "Correu na arena" };
    expect(await addReport(db, other.id, r, "x")).toBe(false);
    expect(await addReport(db, ev.id, r, "Bia")).toBe(true);
    await db.delete(schema.teams).where(eq(schema.teams.id, t.id));
    const [row] = await listReports(db, ev.id);
    expect(row).toMatchObject({ about: "Beta", teamId: null, action: "guidance", kind: "safety" });
    await deleteReport(db, other.id, row.id);
    expect(await listReports(db, ev.id)).toHaveLength(1);
  });
});

describe("página do evento", () => {
  const publish = async (over = {}) => {
    await savePageSettings(db, ev.id, { published: true, config: { ...DEFAULT_PAGE, ...over } });
    return (await loadPageSettings(db, ev.id)).slug!;
  };
  it("só links https entram", () => {
    expect(httpsUrl(" ", "x")).toBeNull();
    for (const bad of ["javascript:alert(1)", "http://a.b", "data:text/html,x"]) expect(() => httpsUrl(bad, "o mapa")).toThrow("o mapa");
    expect(sanitizePage({ faq: [{ q: "a", a: "" }, { q: "a", a: "b" }], show: { result: true, x: true } })).toMatchObject({ faq: [{ q: "a", a: "b" }], show: { result: true, teams: true } });
  });
  it("fora do ar não existe; tirar e voltar mantém o endereço", async () => {
    const slug = await publish();
    expect(await loadPublicEvent(db, slug, none)).not.toBeNull();
    await savePageSettings(db, ev.id, { published: false, config: DEFAULT_PAGE });
    expect(await loadPublicEvent(db, slug, none)).toBeNull();
    expect(await publish()).toBe(slug);
  });
  it("cada fase mostra o que pode", async () => {
    const slug = await publish({ show: { ...DEFAULT_PAGE.show, result: true } });
    await saveRegistration(db, ev.id, { open: true });
    await saveConduct(db, ev.id, { enabled: true, body: "Texto", contact: "" });
    const podium = vi.fn(async () => [{ name: "Alfa", value: "10" }]);
    expect(await loadPublicEvent(db, slug, { ...none, podium })).toMatchObject({ registration: { closesAt: null }, live: { liveCode: null }, result: [], conduct: { body: "Texto" } });
    await db.update(schema.events).set({ status: "live", code: "PAG234" }).where(eq(schema.events.id, ev.id));
    expect(await loadPublicEvent(db, slug, { ...none, podium })).toMatchObject({ registration: null, live: { liveCode: "PAG234" }, result: [] });
    expect(podium).not.toHaveBeenCalled();
    await db.update(schema.events).set({ status: "finished", code: null }).where(eq(schema.events.id, ev.id));
    expect(await loadPublicEvent(db, slug, { ...none, podium })).toMatchObject({ live: { liveCode: null }, result: [{ name: "Alfa" }] });
  });
  it("resultado e ao vivo desligados não saem do servidor", async () => {
    const slug = await publish({ show: { ...DEFAULT_PAGE.show, live: false, teams: false, conduct: false } });
    await db.insert(schema.teams).values({ eventId: ev.id, name: "Segredo" });
    await saveConduct(db, ev.id, { enabled: true, body: "Oculto", contact: "" });
    await db.update(schema.events).set({ status: "live", code: "PAG235" }).where(eq(schema.events.id, ev.id));
    expect(JSON.stringify(await loadPublicEvent(db, slug, none))).not.toMatch(/PAG235|Segredo|Oculto/);
  });
  it("nunca leva contato, resposta ou ocorrência", async () => {
    const slug = await publish();
    await saveRegistration(db, ev.id, { open: true, form, autoApprove: true });
    await register(db, ev.id, readRegistration({ ...base, contactName: "Contato Sigiloso", contactEmail: "sigilo@x.br", answers: good }, form).data);
    await addReport(db, ev.id, { teamId: null, kind: "other", action: "warning", note: "Ocorrência sigilosa" }, "x");
    const text = JSON.stringify(await loadPublicEvent(db, slug, none));
    expect(text).toContain("Alfa");
    expect(text).not.toMatch(/sigil|Bia Souza|Vegano/i);
  });
  it("duplicar leva formulário, conduta e página, sem publicar nada", async () => {
    const slug = await publish({ about: "Sobre", show: { ...DEFAULT_PAGE.show, result: true } });
    await saveRegistration(db, ev.id, { open: true, form, closesAt: new Date() });
    await saveConduct(db, ev.id, { enabled: true, body: "Texto", contact: "" });
    const id = await duplicateEvent(db, ev, { userId: "u", email: "", name: null }, { name: "Cópia", teams: false, judging: false, members: false });
    const [page, reg, conduct] = [await loadPageSettings(db, id), await loadRegistration(db, id), await loadConduct(db, id)];
    expect(page).toMatchObject({ published: false, config: { about: "Sobre", show: { result: false } } });
    expect(page.slug).not.toBe(slug);
    expect(reg).toMatchObject({ open: false, closesAt: null, form });
    expect(conduct.enabled).toBe(true);
  });
});

describe("pódio", () => {
  const snap = (points: (number | null)[], status = "finished") =>
    ({
      event: { status, scoring: { direction: "higher", unit: "pts", decimals: 0 } },
      settings: { rankingMode: "best", enablePlayoffs: false, playoffFormat: "final" },
      teams: points.map((_, i) => ({ id: `t${i}`, name: `T${i}`, number: null, organization: null })),
      rounds: [{ id: "r", name: "R", position: 1, kind: "qualifying" }],
      scores: points.map((p, i) => ({ teamId: `t${i}`, roundId: "r", points: p, at: 0 })),
      matches: [],
      alliance: null,
    }) as unknown as LiveSnapshot;
  it("três primeiros, sem nota oculta", () => {
    expect(podiumOf(snap([10, 40, 20, 30])).map((r) => r.name)).toEqual(["T1", "T3", "T2"]);
    expect(podiumOf(snap([null, null]))).toEqual([]);
  });
});
