"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitRegistration } from "@/app/actions/registration";
import { LocalTime } from "@/components/judging/shared";
import { cornerBtn } from "@/components/ui/brand";
import { plural } from "@/lib/hub/thread";
import { readRegistration, type RegistrationField } from "@/lib/registration/registration";

const EMPTY = { name: "", number: "", organization: "", people: "", contactName: "", contactEmail: "", contactPhone: "", note: "", site: "" };

export function RegistrationForm({ slug, vacancies, closesAt }: { slug: string; vacancies: number | null; closesAt: string | null }) {
  const [form, setForm] = useState(EMPTY);
  const [problems, setProblems] = useState<Partial<Record<RegistrationField, string>>>({});
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const found = readRegistration(form).problems;
    setProblems(found);
    setError("");
    const first = Object.keys(found)[0];
    if (first) return document.getElementById(`f-${first}`)?.focus();
    start(async () => {
      try {
        const r = await submitRegistration(slug, form);
        if (!r.ok) return setError(r.error);
        router.push(`/inscricao/${slug}/${r.data.token}`);
      } catch {
        setError("Sem conexão com o servidor. O que você escreveu continua aqui: tente de novo.");
      }
    });
  };

  const field = (id: RegistrationField, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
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
        <div className="grid gap-4 sm:grid-cols-2">
          {field("number", "Número da equipe", { inputMode: "numeric", maxLength: 12 })}
          {field("people", "Quantas pessoas vão", { inputMode: "numeric", maxLength: 3 }, "Conte também técnicos e acompanhantes.")}
        </div>
        {field("organization", "Escola ou organização", { maxLength: 80, autoComplete: "organization" })}
      </fieldset>

      <fieldset className="mt-6 min-w-0 space-y-4 border-t border-base-300 pt-5">
        <legend className="float-left w-full font-bold">Quem responde pela equipe</legend>
        <p className="clear-left text-sm text-base-content/70">Um adulto. Só a organização deste evento vê estes dados, para falar sobre a inscrição.</p>
        {field("contactName", "Nome", { required: true, maxLength: 60, autoComplete: "name" })}
        <div className="grid gap-4 sm:grid-cols-2">
          {field("contactEmail", "E-mail", { required: true, type: "email", maxLength: 120, autoComplete: "email" })}
          {field("contactPhone", "Telefone", { type: "tel", maxLength: 30, autoComplete: "tel" })}
        </div>
        {field("note", "Algo que a organização precisa saber", { maxLength: 300 }, "Acessibilidade, alimentação, horário de chegada.")}
      </fieldset>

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
        <button className={`btn btn-primary min-h-11 max-sm:w-full ${cornerBtn}`} disabled={pending}>
          {pending && <span className="loading loading-spinner loading-sm" />}
          {vacancies === 0 ? "Entrar na lista de espera" : "Enviar inscrição"}
        </button>
      </div>
    </form>
  );
}
