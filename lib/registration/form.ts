/** Formulário de inscrição montado pela organização: tipos, limpeza e validação. Puro. */

export const FIELD_TYPES = {
  short: { label: "Texto curto", hint: "Uma linha" },
  long: { label: "Texto longo", hint: "Várias linhas" },
  number: { label: "Número", hint: "Só algarismos" },
  date: { label: "Data", hint: "Dia, mês e ano" },
  yesno: { label: "Sim ou não", hint: "Uma das duas" },
  choice: { label: "Escolher uma", hint: "Uma opção da lista" },
  multi: { label: "Escolher várias", hint: "Quantas quiser da lista" },
  members: { label: "Lista de participantes", hint: "Nome e função de cada pessoa" },
  consent: { label: "Declaração", hint: "Caixa que precisa ser marcada" },
} as const;
export type FieldType = keyof typeof FIELD_TYPES;

export interface FormField {
  id: string;
  type: FieldType;
  label: string;
  hint: string;
  required: boolean;
  /** Opções de choice e multi; funções de members. */
  options: string[];
  /** members: coluna a mais (ex.: "Tamanho da camiseta"). Vazio = não pede. */
  extra: string;
  /** members: máximo de pessoas. */
  max: number;
}

export type CoreMode = "off" | "optional" | "required";
/** Nome da equipe e nome e e-mail do responsável são sempre pedidos: sem eles não dá para responder. */
export const CORE_FIELDS = {
  organization: "Escola ou organização",
  number: "Número da equipe",
  people: "Quantas pessoas vão",
  contactPhone: "Telefone do responsável",
  note: "Algo que a organização precisa saber",
} as const;
export type CoreField = keyof typeof CORE_FIELDS;

export interface FormConfig {
  core: Record<CoreField, CoreMode>;
  custom: FormField[];
}

export const FORM_LIMITS = { fields: 20, options: 20, members: 60 } as const;
export const DEFAULT_FORM: FormConfig = {
  core: { organization: "optional", number: "optional", people: "optional", contactPhone: "optional", note: "optional" },
  custom: [],
};

/** Perguntas comuns, para não começar do zero. */
export const FIELD_PRESETS: { name: string; field: Partial<FormField> & Pick<FormField, "type" | "label"> }[] = [
  { name: "Participantes", field: { type: "members", label: "Participantes", required: true, options: ["Competidor", "Técnico", "Acompanhante"], max: 15 } },
  { name: "Cidade", field: { type: "short", label: "Cidade e estado", required: true } },
  { name: "Categoria", field: { type: "choice", label: "Categoria", required: true, options: ["Fundamental", "Médio", "Aberta"] } },
  {
    name: "Acessibilidade",
    field: {
      type: "long",
      label: "Alguém precisa de recurso de acessibilidade?",
      hint: "Rampa, intérprete de Libras, espaço silencioso. Não é preciso dizer o nome.",
    },
  },
  {
    name: "Alimentação",
    field: { type: "multi", label: "Restrições alimentares na equipe", options: ["Vegetariano", "Vegano", "Sem glúten", "Sem lactose", "Outra alergia"] },
  },
  { name: "Uso de imagem", field: { type: "yesno", label: "A equipe autoriza fotos e vídeos na divulgação do evento?", required: true } },
  { name: "Regulamento", field: { type: "consent", label: "Lemos o regulamento e concordamos com ele.", required: true } },
];

const line = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

export const newField = (over: Partial<FormField> & Pick<FormField, "type" | "label">): FormField => ({
  id: `q${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`,
  hint: "",
  required: false,
  options: [],
  extra: "",
  max: 15,
  ...over,
});

export const hasOptions = (t: FieldType) => t === "choice" || t === "multi" || t === "members";

/** Lança com uma mensagem para a tela quando uma pergunta está incompleta. */
export function sanitizeForm(raw: unknown): FormConfig {
  const r = (raw ?? {}) as Partial<FormConfig>;
  const core = { ...DEFAULT_FORM.core };
  for (const k of Object.keys(core) as CoreField[]) {
    const m = r.core?.[k];
    if (m === "off" || m === "optional" || m === "required") core[k] = m;
  }
  const seen = new Set<string>();
  const custom: FormField[] = [];
  for (const f of Array.isArray(r.custom) ? r.custom : []) {
    if (custom.length >= FORM_LIMITS.fields) throw new Error(`O formulário aceita até ${FORM_LIMITS.fields} perguntas.`);
    if (!f || !Object.hasOwn(FIELD_TYPES, f.type)) throw new Error("Tipo de pergunta desconhecido.");
    const label = line(f.label, 160);
    if (!label) throw new Error("Há uma pergunta sem texto.");
    const id = typeof f.id === "string" && /^[a-z0-9]{3,16}$/i.test(f.id) && !seen.has(f.id) ? f.id : newField({ type: f.type, label }).id;
    seen.add(id);
    const options = hasOptions(f.type)
      ? [...new Set((Array.isArray(f.options) ? f.options : []).map((o) => line(o, 60)).filter(Boolean))].slice(0, FORM_LIMITS.options)
      : [];
    if ((f.type === "choice" || f.type === "multi") && options.length < 2) throw new Error(`“${label}” precisa de pelo menos 2 opções.`);
    const max = Math.round(Number(f.max));
    custom.push({
      id,
      type: f.type,
      label,
      hint: line(f.hint, 200),
      required: f.type === "consent" || f.required === true,
      options,
      extra: f.type === "members" ? line(f.extra, 40) : "",
      max: Number.isFinite(max) ? Math.min(FORM_LIMITS.members, Math.max(1, max)) : 15,
    });
  }
  return { core, custom };
}

/* --------------------------------------------------------- respostas */

export interface Member {
  name: string;
  role: string;
  extra: string;
}
export type AnswerValue = string | string[] | Member[];
export interface Answer {
  id: string;
  type: FieldType;
  label: string;
  value: AnswerValue;
  /** members: nome da coluna a mais. */
  extra?: string;
}

const isEmpty = (v: AnswerValue) => (Array.isArray(v) ? v.length === 0 : v === "");

/**
 * Lê as respostas conforme o formulário ATUAL. O que não é pergunta dele é
 * descartado, e opção fora da lista não passa.
 */
export function readAnswers(form: FormConfig, raw: unknown): { answers: Answer[]; problems: Record<string, string> } {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const answers: Answer[] = [];
  const problems: Record<string, string> = {};
  for (const f of form.custom) {
    const v = Object.hasOwn(r, f.id) ? r[f.id] : undefined;
    let value: AnswerValue = "";
    if (f.type === "multi") {
      const list = Array.isArray(v) ? v.map(String) : [];
      value = f.options.filter((o) => list.includes(o));
    } else if (f.type === "members") {
      const people = (Array.isArray(v) ? v : []).slice(0, f.max).map((m) => {
        const x = (m ?? {}) as Partial<Member>;
        const role = f.options.includes(String(x.role)) ? String(x.role) : (f.options[0] ?? "");
        return { name: line(x.name, 80), role, extra: f.extra ? line(x.extra, 60) : "" };
      });
      value = people.filter((m) => m.name);
      if (people.some((m) => !m.name && m.extra)) problems[f.id] = "Há uma pessoa sem nome na lista.";
    } else if (f.type === "consent") value = v === true || v === "Sim" ? "Sim" : "";
    else if (f.type === "yesno") value = v === "Sim" || v === "Não" ? v : "";
    else if (f.type === "choice") value = f.options.includes(String(v)) ? String(v) : "";
    else if (f.type === "long")
      value = String(v ?? "")
        .replace(/\r\n/g, "\n")
        .trim()
        .slice(0, 1000);
    else value = line(v, 200);

    if (f.type === "number" && value && !/^\d+([.,]\d+)?$/.test(value as string)) problems[f.id] = "Use só números.";
    if (f.type === "date" && value && (!/^\d{4}-\d{2}-\d{2}$/.test(value as string) || Number.isNaN(Date.parse(value as string))))
      problems[f.id] = "Confira a data.";
    if (f.required && isEmpty(value))
      problems[f.id] =
        f.type === "consent" ? "É preciso concordar para se inscrever." : f.type === "members" ? "Coloque pelo menos uma pessoa." : "Responda esta pergunta.";
    if (!isEmpty(value)) answers.push({ id: f.id, type: f.type, label: f.label, value, ...(f.type === "members" && f.extra ? { extra: f.extra } : {}) });
  }
  return { answers, problems };
}

export const membersOf = (answers: Answer[]): Member[] => answers.filter((a) => a.type === "members").flatMap((a) => a.value as Member[]);
export const asksForPeople = (form: FormConfig) => form.custom.some((f) => f.type === "members");

/** Uma resposta em uma linha de texto, para a tela e o CSV. */
export function answerText(a: Answer): string {
  if (a.type === "members")
    return (a.value as Member[]).map((m) => [m.name, [m.role, m.extra].filter(Boolean).join(", ")].filter(Boolean).join(" · ")).join("; ");
  if (Array.isArray(a.value)) return (a.value as string[]).join(", ");
  if (a.type === "date") return (a.value as string).split("-").reverse().join("/");
  return a.value as string;
}
