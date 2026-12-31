"use client";

import { Plus, X } from "lucide-react";
import type { FormField, Member } from "@/lib/registration/form";

export type Raw = string | boolean | string[] | Member[] | undefined;

/** Uma pergunta da organização. O id do primeiro campo é `f-<id>`, para o foco ir até o problema. */
export function CustomField({ field: f, value, onChange, problem }: { field: FormField; value: Raw; onChange: (v: Raw) => void; problem?: string }) {
  const id = `f-${f.id}`;
  const help = problem || f.hint;
  const aria = { "aria-invalid": !!problem, "aria-describedby": help ? `h-${f.id}` : undefined };
  const label = (
    <>
      {f.label}
      {!f.required && <span className="font-normal text-base-content/60"> (opcional)</span>}
    </>
  );
  const note = help && (
    <span id={`h-${f.id}`} className={`mt-1 block text-xs ${problem ? "font-medium text-error" : "text-base-content/65"}`}>
      {help}
    </span>
  );
  const box = `mt-1 w-full ${problem ? "border-error" : ""}`;
  const text = typeof value === "string" ? value : "";

  if (f.type === "consent")
    return (
      <div>
        <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1 text-sm">
          <input
            id={id}
            type="checkbox"
            className="checkbox border-base-content/45 checked:border-primary checked:bg-primary checked:text-primary-content mt-0.5"
            checked={value === true}
            onChange={(e) => onChange(e.target.checked)}
            {...aria}
          />
          <span className="font-medium">{f.label}</span>
        </label>
        {note}
      </div>
    );

  if (f.type === "yesno" || f.type === "choice" || f.type === "multi") {
    const many = f.type === "multi";
    const options = f.type === "yesno" ? ["Sim", "Não"] : f.options;
    if (f.type === "choice" && options.length > 6)
      return (
        <label className="block" htmlFor={id}>
          <span className="text-sm font-medium">{label}</span>
          <select id={id} className={`select select-bordered ${box}`} value={text} onChange={(e) => onChange(e.target.value)} {...aria}>
            <option value="">Escolha</option>
            {options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
          {note}
        </label>
      );
    const list = Array.isArray(value) ? (value as string[]) : [];
    return (
      <fieldset className="min-w-0" {...aria}>
        <legend className="text-sm font-medium">{label}</legend>
        <div className="mt-1 flex flex-wrap gap-x-5">
          {options.map((o, i) => (
            <label key={o} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input
                id={i ? undefined : id}
                type={many ? "checkbox" : "radio"}
                name={id}
                className={
                  many
                    ? "checkbox border-base-content/45 checked:border-primary checked:bg-primary checked:text-primary-content"
                    : "radio border-base-content/45 checked:border-primary checked:text-primary"
                }
                checked={many ? list.includes(o) : text === o}
                onChange={(e) => onChange(many ? (e.target.checked ? [...list, o] : list.filter((x) => x !== o)) : o)}
              />
              {o}
            </label>
          ))}
        </div>
        {note}
      </fieldset>
    );
  }

  if (f.type === "members") {
    const rows = (Array.isArray(value) && value.length ? value : [{ name: "", role: f.options[0] ?? "", extra: "" }]) as Member[];
    const set = (i: number, p: Partial<Member>) => onChange(rows.map((r, k) => (k === i ? { ...r, ...p } : r)));
    return (
      <fieldset className="min-w-0" {...aria}>
        <legend className="text-sm font-medium">{label}</legend>
        <ol className="mt-1 divide-y divide-base-300 border-y border-base-300">
          {rows.map((r, i) => (
            <li key={i} className="flex items-start gap-2 py-2.5">
              <span aria-hidden className="w-5 pt-3 text-right font-mono text-xs text-base-content/60">
                {i + 1}
              </span>
              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                <input
                  id={i ? undefined : id}
                  aria-label={`Nome da pessoa ${i + 1}`}
                  placeholder="Nome"
                  autoComplete="off"
                  maxLength={80}
                  className="input input-bordered w-full"
                  value={r.name}
                  onChange={(e) => set(i, { name: e.target.value })}
                />
                {f.options.length > 1 && (
                  <select
                    aria-label={`Função da pessoa ${i + 1}`}
                    className="select select-bordered w-full"
                    value={r.role}
                    onChange={(e) => set(i, { role: e.target.value })}
                  >
                    {f.options.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                )}
                {f.extra && (
                  <input
                    aria-label={`${f.extra} da pessoa ${i + 1}`}
                    placeholder={f.extra}
                    autoComplete="off"
                    maxLength={60}
                    className="input input-bordered w-full"
                    value={r.extra}
                    onChange={(e) => set(i, { extra: e.target.value })}
                  />
                )}
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-square"
                aria-label={`Tirar pessoa ${i + 1}`}
                disabled={rows.length === 1}
                onClick={() => onChange(rows.filter((_, k) => k !== i))}
              >
                <X size={16} />
              </button>
            </li>
          ))}
        </ol>
        <button
          type="button"
          className="btn btn-outline btn-sm mt-2 min-h-11"
          disabled={rows.length >= f.max}
          onClick={() => onChange([...rows, { name: "", role: f.options[0] ?? "", extra: "" }])}
        >
          <Plus size={15} aria-hidden /> {rows.length >= f.max ? `Máximo de ${f.max} pessoas` : "Mais uma pessoa"}
        </button>
        {note}
      </fieldset>
    );
  }

  return (
    <label className="block" htmlFor={id}>
      <span className="text-sm font-medium">{label}</span>
      {f.type === "long" ? (
        <textarea
          id={id}
          rows={3}
          maxLength={1000}
          className={`textarea textarea-bordered ${box}`}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          {...aria}
        />
      ) : (
        <input
          id={id}
          type={f.type === "date" ? "date" : "text"}
          inputMode={f.type === "number" ? "decimal" : undefined}
          maxLength={200}
          className={`input input-bordered ${box}`}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          {...aria}
        />
      )}
      {note}
    </label>
  );
}
