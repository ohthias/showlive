"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitRegistration } from "@/app/actions/registration";
import { ConductText } from "@/components/conduct/ConductText";
import { LocalTime } from "@/components/judging/shared";
import { cornerBtn } from "@/components/ui/brand";
import type { PublicConduct } from "@/lib/conduct/store";
import { plural } from "@/lib/hub/thread";
import { asksForPeople, type CoreField, type FormConfig } from "@/lib/registration/form";
import { PEOPLE_CONSENT, readRegistration } from "@/lib/registration/registration";
import { CustomField, type Raw } from "./fields";

const EMPTY = { name: "", number: "", organization: "", people: "", contactName: "", contactEmail: "", contactPhone: "", note: "", site: "" };
type Field = Exclude<keyof typeof EMPTY, "site">;

export function RegistrationForm({
  slug,
  eventName,
  vacancies,
  closesAt,
  config,
  conduct,
  preview = false,
}: {
  slug: string;
  eventName: string;
  vacancies: number | null;
  closesAt: string | null;
  config: FormConfig;
  conduct: PublicConduct | null;
  /** No Hub: mostra o formulário sem deixar enviar. */
  preview?: boolean;
}) {
  const [form, setForm] = useState(EMPTY);
  const [answers, setAnswers] = useState<Record<string, Raw>>({});
  const [peopleOk, setPeopleOk] = useState(false);
  const [conductOk, setConductOk] = useState(false);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const people = asksForPeople(config);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = { ...form, answers, peopleConsent: peopleOk, conduct: conductOk && conduct ? conduct.version : null };
    const found = readRegistration(raw, config, conduct?.version ?? null).problems;
    setProblems(found);
    setError("");
    if (Object.keys(found).length) {
      // O primeiro problema na ordem da tela, não na ordem da validação.
      const first = [...document.querySelectorAll<HTMLElement>("[id^='f-']")].find((el) => found[el.id.slice(2)]);
      return first?.focus();
    }
    if (preview) return setError("Isto é uma prévia: nada foi enviado. O formulário está completo.");
    start(async () => {
      try {
        const r = await submitRegistration(slug, raw);
        if (!r.ok) {
          setError(r.error);
          // Vagas, prazo ou código de conduta podem ter mudado com a página aberta.
          return router.refresh();
        }
        router.push(`/inscricao/${slug}/${r.data.token}`);
      } catch {
        setError("Sem conexão com o servidor. O que você escreveu continua aqui: tente de novo.");
      }
    });
  };

  const field = (id: Field, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
    <label className="block" htmlFor={`f-${id}`}>
      <span className="text-sm font-medium">
        {label}
        {!props.required && <span className="font-normal text-base-content/60"> (opcional)</span>}
      </span>
      <input
        {...props}
        id={`f-${id}`}
        value={form[id]}
        onChange={(e) => setForm({ ...form, [id]: e.target.value })}
        aria-invalid={!!problems[id]}
        aria-describedby={problems[id] || hint ? `h-${id}` : undefined}
        className={`input input-bordered mt-1 w-full ${problems[id] ? "input-error" : ""}`}
      />
      {(problems[id] || hint) && (
        <span id={`h-${id}`} className={`mt-1 block text-xs ${problems[id] ? "font-medium text-error" : "text-base-content/65"}`}>
          {problems[id] ?? hint}
        </span>
      )}
    </label>
  );
  const core = (id: CoreField, ...rest: [string, React.InputHTMLAttributes<HTMLInputElement>, string?]) =>
    config.core[id] !== "off" && field(id, rest[0], { ...rest[1], required: config.core[id] === "required" }, rest[2]);
  const check = (id: string, label: React.ReactNode, on: boolean, set: (v: boolean) => void) => (
    <div>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1 text-sm">
        <input
          id={`f-${id}`}
          type="checkbox"
          className="checkbox border-base-content/45 checked:border-primary checked:bg-primary checked:text-primary-content mt-0.5"
          checked={on}
          onChange={(e) => set(e.target.checked)}
          aria-invalid={!!problems[id]}
          aria-describedby={problems[id] ? `h-${id}` : undefined}
        />
        <span className="font-medium">{label}</span>
      </label>
      {problems[id] && (
        <span id={`h-${id}`} className="block text-xs font-medium text-error">
          {problems[id]}
        </span>
      )}
    </div>
  );

  return (
    <form onSubmit={submit} noValidate className="mt-6 rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border border-base-300 bg-base-100 p-5 sm:p-6">
      <h2 className="text-xl font-black tracking-tight">Inscrever equipe</h2>
      <p className="mt-1 text-sm text-base-content/70">
        {vacancies === 0
          ? "As vagas acabaram. A equipe entra na lista de espera."
          : vacancies !== null && `${plural(vacancies, "vaga livre", "vagas livres")}. `}
        {closesAt && (
          <>
            {" "}
            Inscrições até <LocalTime iso={closesAt} withDay />.
          </>
        )}
      </p>

      <fieldset className="mt-5 min-w-0 space-y-4">
        <legend className="sr-only">Equipe</legend>
        {field("name", "Nome da equipe", { required: true, maxLength: 60, autoComplete: "off" })}
        <div className="grid gap-4 empty:hidden sm:grid-cols-2">
          {core("number", "Número da equipe", { inputMode: "numeric", maxLength: 12 })}
          {core("people", "Quantas pessoas vão", { inputMode: "numeric", maxLength: 3 }, "Conte também técnicos e acompanhantes.")}
        </div>
        {core("organization", "Escola ou organização", { maxLength: 80, autoComplete: "organization" })}
      </fieldset>

      {config.custom.length > 0 && (
        <div className="mt-6 space-y-5 border-t border-base-300 pt-5">
          <h3 className="font-bold">Perguntas da organização</h3>
          {config.custom.map((f) => (
            <CustomField key={f.id} field={f} value={answers[f.id]} problem={problems[f.id]} onChange={(v) => setAnswers((a) => ({ ...a, [f.id]: v }))} />
          ))}
        </div>
      )}

      <fieldset className="mt-6 min-w-0 space-y-4 border-t border-base-300 pt-5">
        <legend className="float-left w-full font-bold">Quem responde pela equipe</legend>
        <p className="clear-left text-sm text-base-content/70">Um adulto. É com essa pessoa que a organização fala.</p>
        {field("contactName", "Nome", { required: true, maxLength: 60, autoComplete: "name" })}
        <div className="grid gap-4 sm:grid-cols-2">
          {field("contactEmail", "E-mail", { required: true, type: "email", maxLength: 120, autoComplete: "email" })}
          {core("contactPhone", "Telefone", { type: "tel", maxLength: 30, autoComplete: "tel" })}
        </div>
        {core("note", "Algo que a organização precisa saber", { maxLength: 300 }, "Por exemplo, o horário de chegada.")}
      </fieldset>

      {conduct && (
        <section className="mt-6 border-t border-base-300 pt-5">
          <h3 className="font-bold">Código de conduta</h3>
          <div
            tabIndex={0}
            role="region"
            aria-label="Texto do código de conduta"
            className="my-3 max-h-64 overflow-y-auto rounded-md border border-base-300 bg-base-200/50 p-4 focus-visible:outline-2 focus-visible:outline-primary"
          >
            <ConductText body={conduct.body} contact={conduct.contact} />
          </div>
          {check("conduct", "A equipe leu o código de conduta e se compromete a segui-lo.", conductOk, setConductOk)}
        </section>
      )}

      <section className="mt-6 space-y-3 border-t border-base-300 pt-5">
        {people && check("peopleConsent", PEOPLE_CONSENT, peopleOk, setPeopleOk)}
        <p className="max-w-prose text-xs leading-relaxed text-base-content/70">
          <b>Seus dados.</b> O que você escreve aqui vai só para a organização de {eventName}, para cuidar da inscrição e do evento. Não aparece no telão nem em
          página pública, a não ser o nome, o número e a escola da equipe confirmada. Para corrigir ou apagar, fale com a organização.
        </p>
      </section>

      {/* Isca para robôs: fora da tela e fora do Tab. */}
      <div aria-hidden className="absolute -left-[9999px]">
        <input tabIndex={-1} autoComplete="off" name="site" value={form.site} onChange={(e) => setForm({ ...form, site: e.target.value })} />
      </div>

      <div className="mt-6">
        {error && (
          <p role="alert" className="mb-3 rounded-md border border-error/50 bg-error/10 px-3 py-2 text-sm font-medium">
            {error}
          </p>
        )}
        {Object.keys(problems).length > 0 && (
          <p role="status" className="mb-3 text-sm font-medium text-error">
            {plural(Object.keys(problems).length, "campo precisa", "campos precisam")} de atenção.
          </p>
        )}
        <button className={`btn btn-primary min-h-11 max-sm:w-full ${cornerBtn}`} disabled={pending}>
          {pending && <span className="loading loading-spinner loading-sm" />}
          {vacancies === 0 ? "Entrar na lista de espera" : "Enviar inscrição"}
        </button>
      </div>
    </form>
  );
}
