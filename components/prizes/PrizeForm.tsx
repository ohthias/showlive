"use client";

import { useState } from "react";
import { Trash2, X } from "lucide-react";
import { deletePrize, updatePrize } from "@/app/actions/prizes";
import { cornerBtn } from "@/components/ui/brand";
import { useConfirm } from "@/components/ui/Confirm";
import { useToast } from "@/components/ui/Toast";
import type { Prize, PrizeConfig, PrizeRules } from "@/lib/prizes/prizes";
import type { Act } from "./PrizeManager";

export function PrizeForm({
  eventId,
  prize,
  sources,
  teams,
  usesCheckin,
  act,
  pending,
  onClose,
}: {
  eventId: string;
  prize: Prize;
  sources: { key: string; title: string; ranked: number }[];
  teams: { id: string; name: string }[];
  usesCheckin: boolean;
  act: Act;
  pending: boolean;
  onClose: () => void;
}) {
  const [c, setC] = useState(prize.config);
  const set = (p: Partial<PrizeConfig>) => setC((x) => ({ ...x, ...p }));
  const rule = (p: Partial<PrizeRules>) => set({ rules: { ...c.rules, ...p } });
  const { addToast } = useToast();
  const confirm = useConfirm();
  const check = (k: "arrived" | "evaluated" | "noWarning" | "exclusive", label: string, hint: string) => (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
      <input type="checkbox" className="checkbox checkbox-sm mt-0.5" checked={c.rules[k]} onChange={(e) => rule({ [k]: e.target.checked })} />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-sm text-base-content/70">{hint}</span>
      </span>
    </label>
  );
  return (
    <form
      className="space-y-5 border-t border-base-300 p-4 sm:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        act(
          () => updatePrize(eventId, prize.id, prize.version, c),
          (d) => {
            addToast(d.reopened ? "Salvo. A regra mudou, então a decisão foi reaberta." : "Prêmio salvo.", d.reopened ? "warning" : "success", 6000);
            onClose();
          },
        );
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium">Nome do prêmio</span>
          <input required maxLength={80} className="input input-bordered mt-1 w-full" value={c.title} onChange={(e) => set({ title: e.target.value })} />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Quem classifica</span>
          <select className="select select-bordered mt-1 w-full" value={c.source ?? ""} onChange={(e) => set({ source: e.target.value || null })}>
            <option value="">O júri decide</option>
            {sources.map((s) => (
              <option key={s.key} value={s.key}>
                {s.title} ({s.ranked ? `${s.ranked} classificadas` : "sem resultado ainda"})
              </option>
            ))}
            {c.source && !sources.some((s) => s.key === c.source) && <option value={c.source}>Resultado que não existe mais</option>}
          </select>
        </label>
      </div>
      <label className="block">
        <span className="text-sm font-medium">Descrição</span>
        <input maxLength={200} className="input input-bordered mt-1 w-full" value={c.description} onChange={(e) => set({ description: e.target.value })} />
        <span className="mt-1 block text-xs text-base-content/70">Aparece na cerimônia e, se você ligar, na página do evento.</span>
      </label>
      <label className="block">
        <span className="text-sm font-medium">Como o júri decide</span>
        <textarea
          rows={3}
          maxLength={1500}
          className="textarea textarea-bordered mt-1 w-full"
          value={c.criteria}
          onChange={(e) => set({ criteria: e.target.value })}
        />
        <span className="mt-1 block text-xs text-base-content/70">Só a organização vê.</span>
      </label>
      <fieldset>
        <legend className="text-sm font-medium">Colocações</legend>
        <div className="mt-1 flex gap-2">
          {([1, 3] as const).map((n) => (
            <label
              key={n}
              className={`btn min-h-11 has-focus-visible:outline-2 has-focus-visible:outline-primary ${c.places === n ? "btn-neutral" : "btn-outline"}`}
            >
              <input type="radio" name={`places-${prize.id}`} className="sr-only" checked={c.places === n} onChange={() => set({ places: n })} />
              {n === 1 ? "Só o 1º lugar" : "1º, 2º e 3º"}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="font-bold">Quem pode concorrer</legend>
        <div className="mt-1 grid gap-x-6 sm:grid-cols-2">
          {check("arrived", "Fez o credenciamento", usesCheckin ? "Chegou ao evento." : "Ninguém foi credenciado ainda: por enquanto não elimina ninguém.")}
          {check("evaluated", "Passou pela avaliação", "Tem ao menos uma ficha enviada.")}
          {check("noWarning", "Sem advertência", "Pelo registro em Conduta.")}
          {check("exclusive", "Não acumula", "Quem vencer este prêmio não leva outro que também não acumula.")}
        </div>
        <label className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          Participou de pelo menos
          <input
            type="number"
            min={0}
            max={20}
            aria-label="Mínimo de rodadas ou partidas"
            className="input input-bordered w-20"
            value={c.rules.minPlayed}
            onChange={(e) => rule({ minPlayed: Number(e.target.value) })}
          />
          rodadas ou partidas
        </label>
      </fieldset>
      <TeamList
        label="Fora da disputa"
        hint="Retiradas à mão, com o motivo."
        noteLabel="Motivo"
        teams={teams}
        rows={c.excluded.map((x) => ({ teamId: x.teamId, text: x.reason }))}
        onChange={(r) => set({ excluded: r.map((x) => ({ teamId: x.teamId, reason: x.text })) })}
      />
      <TeamList
        label="Indicadas pelo júri"
        hint="Aparecem primeiro na hora de decidir."
        noteLabel="Por quê"
        teams={teams}
        rows={c.nominees.map((x) => ({ teamId: x.teamId, text: x.note }))}
        onChange={(r) => set({ nominees: r.map((x) => ({ teamId: x.teamId, note: x.text })) })}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button className={`btn btn-primary min-h-11 ${cornerBtn}`} disabled={pending}>
          Salvar prêmio
        </button>
        <button type="button" className="btn btn-ghost min-h-11" onClick={onClose}>
          Cancelar
        </button>
        <span className="flex-1" />
        <button
          type="button"
          className="btn btn-ghost min-h-11 text-error"
          disabled={pending}
          onClick={async () => {
            const ok = await confirm({
              title: `Apagar ${prize.config.title}?`,
              message: "O critério e a decisão são apagados. Um slide que já esteja na cerimônia continua lá.",
              confirmLabel: "Apagar prêmio",
              danger: true,
            });
            if (ok !== false) act(() => deletePrize(eventId, prize.id), onClose);
          }}
        >
          <Trash2 size={16} aria-hidden /> Apagar
        </button>
      </div>
    </form>
  );
}

function TeamList({
  label,
  hint,
  noteLabel,
  teams,
  rows,
  onChange,
}: {
  label: string;
  hint: string;
  noteLabel: string;
  teams: { id: string; name: string }[];
  rows: { teamId: string; text: string }[];
  onChange: (r: { teamId: string; text: string }[]) => void;
}) {
  const left = teams.filter((t) => !rows.some((r) => r.teamId === t.id));
  return (
    <fieldset>
      <legend className="font-bold">{label}</legend>
      <p className="text-sm text-base-content/70">{hint}</p>
      <ul className="mt-2 space-y-2">
        {rows.map((r) => {
          const name = teams.find((t) => t.id === r.teamId)?.name ?? "Equipe removida";
          return (
            <li key={r.teamId} className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 basis-40 break-words font-semibold">{name}</span>
              <input
                aria-label={`${noteLabel}: ${name}`}
                placeholder={noteLabel}
                maxLength={160}
                className="input input-bordered min-w-0 flex-[2] basis-52"
                value={r.text}
                onChange={(e) => onChange(rows.map((x) => (x.teamId === r.teamId ? { ...x, text: e.target.value } : x)))}
              />
              <button
                type="button"
                className="btn btn-ghost btn-square"
                aria-label={`Tirar ${name}`}
                onClick={() => onChange(rows.filter((x) => x.teamId !== r.teamId))}
              >
                <X size={17} />
              </button>
            </li>
          );
        })}
      </ul>
      {left.length > 0 && (
        <select
          aria-label={`Adicionar em ${label}`}
          className="select select-bordered mt-2 w-full max-w-xs"
          value=""
          onChange={(e) => e.target.value && onChange([...rows, { teamId: e.target.value, text: "" }])}
        >
          <option value="">Adicionar equipe</option>
          {left.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      )}
    </fieldset>
  );
}
