/** Inscrição de equipes: tipos e regras puras, usadas pela página pública e pelo Hub. */

import { asksForPeople, DEFAULT_FORM, readAnswers, type Answer, type CoreField, type FormConfig } from "./form";

export type RegistrationStatus = "pending" | "approved" | "waitlist" | "rejected" | "withdrawn";

export const REGISTRATION_STATUS: Record<RegistrationStatus, { label: string; team: string }> = {
  pending: { label: "Para conferir", team: "Recebemos a inscrição. A organização ainda vai conferir." },
  approved: { label: "Confirmada", team: "A equipe está confirmada no evento." },
  waitlist: { label: "Lista de espera", team: "As vagas acabaram. Se abrir uma, a organização confirma a equipe por ordem de escolha dela." },
  rejected: { label: "Recusada", team: "A organização não confirmou esta inscrição." },
  withdrawn: { label: "Cancelada pela equipe", team: "Esta inscrição foi cancelada." },
};

export interface RegistrationInput {
  name: string;
  number: string | null;
  organization: string | null;
  contactName: string;
  contactEmail: string;
  contactPhone: string | null;
  people: number | null;
  note: string;
  answers: Answer[];
  /** Versão do código de conduta aceita (null = o evento não pede). */
  conductVersion: number | null;
}

const clean = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/** Frase que acompanha a lista de participantes: há nomes de menores de idade nela. */
export const PEOPLE_CONSENT = "Tenho autorização dos participantes, e dos responsáveis pelos menores de idade, para enviar estes nomes à organização.";

/**
 * Limpa e valida o formulário conforme o que a organização pede. A tela mostra
 * cada problema no campo certo; a chave é o campo fixo ou o id da pergunta.
 */
export function readRegistration(
  raw: Record<string, unknown>,
  form: FormConfig = DEFAULT_FORM,
  conductVersion: number | null = null,
): { data: RegistrationInput; problems: Record<string, string> } {
  const asked = (f: CoreField) => (form.core[f] === "off" ? "" : raw[f]);
  const people = clean(asked("people"), 6);
  const n = Number(people);
  const { answers, problems: answerProblems } = readAnswers(form, raw.answers);
  const data: RegistrationInput = {
    name: clean(raw.name, 60),
    number: clean(asked("number"), 12) || null,
    organization: clean(asked("organization"), 80) || null,
    contactName: clean(raw.contactName, 60),
    contactEmail: clean(raw.contactEmail, 120).toLowerCase(),
    contactPhone: clean(asked("contactPhone"), 30) || null,
    people: people ? n : null,
    note: clean(asked("note"), 300),
    answers,
    conductVersion,
  };
  const problems: Record<string, string> = {};
  for (const k of Object.keys(form.core) as CoreField[]) if (form.core[k] === "required" && !data[k]) problems[k] = "Preencha este campo.";
  if (data.name.length < 2) problems.name = "Escreva o nome da equipe.";
  if (data.number && !/^\d+$/.test(data.number)) problems.number = "Use só números.";
  if (data.contactName.length < 2) problems.contactName = "Escreva o nome de quem responde pela equipe.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.contactEmail)) problems.contactEmail = "Confira o e-mail.";
  if (people && (!Number.isInteger(n) || n < 1 || n > 200)) problems.people = "Use um número de 1 a 200.";
  Object.assign(problems, answerProblems);
  if (asksForPeople(form) && answers.some((a) => a.type === "members") && raw.peopleConsent !== true)
    problems.peopleConsent = "Confirme a autorização para enviar os nomes.";
  // O texto pode ter mudado com a página aberta: vale o aceite da versão atual.
  if (conductVersion !== null && raw.conduct !== conductVersion)
    problems.conduct = raw.conduct ? "O código de conduta mudou. Leia de novo e aceite." : "Leia e aceite o código de conduta.";
  return { data, problems };
}

export interface RegistrationSettings {
  open: boolean;
  autoApprove: boolean;
  maxTeams: number | null;
  closesAt: string | null;
  info: string;
  rulesUrl: string | null;
  contact: string;
}

/** Só https: o endereço vira um link em página pública. */
export function readRulesUrl(v: unknown): string | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    throw new Error("Confira o link do regulamento. Ele precisa começar com https://");
  }
  if (u.protocol !== "https:" || s.length > 500) throw new Error("O link do regulamento precisa começar com https://");
  return u.toString();
}

export type ClosedReason = "off" | "deadline" | "event" | null;

/** Por que a página não aceita inscrições agora (null = aceita). */
export function closedReason(r: { open: boolean; closesAt: Date | null }, eventStatus: string, now: number): ClosedReason {
  if (eventStatus !== "draft") return "event";
  if (r.closesAt && r.closesAt.getTime() <= now) return "deadline";
  return r.open ? null : "off";
}

/** Vagas livres, contando quem espera conferência. null = sem limite definido. */
export const vacancies = (maxTeams: number | null, teams: number, pending: number) => (maxTeams === null ? null : Math.max(0, maxTeams - teams - pending));

/** Célula de CSV. O texto vem de desconhecidos: sem isto, "=…" viraria fórmula na planilha. */
export const csvCell = (v: unknown) => {
  const s = String(v ?? "");
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};
