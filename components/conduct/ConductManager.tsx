"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { removeConductReport, reportConduct, saveConductCode } from "@/app/actions/conduct";
import { LocalTime } from "@/components/judging/shared";
import { cornerBtn, Panel } from "@/components/ui/brand";
import { useConfirm } from "@/components/ui/Confirm";
import { useToast } from "@/components/ui/Toast";
import { CONDUCT_ACTIONS, CONDUCT_KINDS, CONDUCT_MAX, CONDUCT_TEMPLATE, type ConductAction, type ConductKind } from "@/lib/conduct/conduct";
import { plural } from "@/lib/hub/thread";
import { ConductText } from "./ConductText";

type Report = { id: string; teamId: string | null; about: string; kind: ConductKind; action: ConductAction; note: string; by: string; at: string };
const BLANK = { teamId: "", kind: "respect", action: "guidance", note: "" };

export function ConductManager({
  eventId,
  code,
  teams,
  reports,
}: {
  eventId: string;
  code: { enabled: boolean; body: string; contact: string; version: number };
  teams: { id: string; name: string }[];
  reports: Report[];
}) {
  const [body, setBody] = useState(code.body);
  const [contact, setContact] = useState(code.contact);
  const [reading, setReading] = useState(code.enabled);
  const [form, setForm] = useState(BLANK);
  const [pending, start] = useTransition();
  const { addToast } = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const changed = body !== code.body || contact !== code.contact;

  const act = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, ok: string, then?: () => void) =>
    start(async () => {
      try {
        const r = await fn();
        if (!r.ok) return addToast(r.error, "error", 6000);
        addToast(ok, "success");
        then?.();
        router.refresh();
      } catch {
        addToast("Sem conexão com o servidor. Nada foi alterado.", "error");
      }
    });
  const save = (enabled: boolean, msg: string) => act(() => saveConductCode(eventId, { enabled, body, contact }), msg);
  // Quem já recebeu advertência: a próxima conversa parte daí.
  const warned = reports.filter((r) => r.action === "warning" && r.teamId && r.teamId === form.teamId).length;

  return (
    <div className="space-y-6">
      <Panel
        title={code.enabled ? "Código de conduta ligado" : "Código de conduta desligado"}
        action={
          code.enabled ? (
            <button
              type="button"
              className="btn btn-outline min-h-11"
              disabled={pending}
              onClick={() => save(false, "Código desligado. As equipes não precisam mais aceitar.")}
            >
              Desligar
            </button>
          ) : (
            <button
              type="button"
              className={`btn btn-primary min-h-11 ${cornerBtn}`}
              disabled={pending}
              onClick={() => save(true, "Código ligado. A inscrição passa a pedir o aceite.")}
            >
              Ligar
            </button>
          )
        }
      >
        <p className="max-w-prose text-sm text-base-content/70">
          Ligado, a equipe lê e aceita o texto ao se inscrever, e ele aparece na página do evento. Mudar o texto cria uma nova versão; quem já aceitou continua
          com a anterior.
        </p>
        {reading ? (
          <div className="mt-4 rounded-md border border-base-300 bg-base-200/40 p-4">
            <ConductText body={body} contact={contact} />
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <label className="block">
              <span className="text-sm font-medium">Texto</span>
              <textarea
                className="textarea textarea-bordered mt-1 w-full text-sm leading-6"
                rows={18}
                maxLength={CONDUCT_MAX}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
              <span className="mt-1 block text-xs text-base-content/65">
                Comece uma linha com • para fazer uma lista. Uma linha curta, sem ponto no fim, vira título.
              </span>
            </label>
            <label className="block">
              <span className="text-sm font-medium">Quem procurar se algo acontecer</span>
              <input
                className="input input-bordered mt-1 w-full"
                maxLength={120}
                placeholder="Nome, telefone ou onde encontrar no dia"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
              />
            </label>
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn btn-outline" onClick={() => setReading(!reading)}>
            {reading ? "Editar texto" : "Ver como fica"}
          </button>
          {changed && (
            <button type="button" className={`btn btn-primary ${cornerBtn}`} disabled={pending} onClick={() => save(code.enabled, "Código salvo.")}>
              Salvar
            </button>
          )}
          {!reading && body !== CONDUCT_TEMPLATE && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={async () => {
                const ok = await confirm({
                  title: "Voltar ao texto do modelo?",
                  message: "O que você escreveu aqui é trocado. Só vale depois de salvar.",
                  confirmLabel: "Usar o modelo",
                });
                if (ok !== false) setBody(CONDUCT_TEMPLATE);
              }}
            >
              Usar o modelo
            </button>
          )}
        </div>
      </Panel>

      <Panel title="Registrar ocorrência">
        <p className="max-w-prose text-sm text-base-content/70">
          Um histórico para a organização agir do mesmo jeito com todos. Só admins veem. Não muda nota nem classificação e nunca vai ao telão.
        </p>
        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            act(
              () => reportConduct(eventId, { ...form, teamId: form.teamId || null }),
              "Ocorrência registrada.",
              () => setForm(BLANK),
            );
          }}
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-sm font-medium">Sobre</span>
              <select className="select select-bordered mt-1 w-full" value={form.teamId} onChange={(e) => setForm({ ...form, teamId: e.target.value })}>
                <option value="">Público ou outra pessoa</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-sm font-medium">O que foi</span>
              <select className="select select-bordered mt-1 w-full" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                {Object.entries(CONDUCT_KINDS).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-sm font-medium">O que foi feito</span>
              <select className="select select-bordered mt-1 w-full" value={form.action} onChange={(e) => setForm({ ...form, action: e.target.value })}>
                {Object.entries(CONDUCT_ACTIONS).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {warned > 0 && (
            <p role="status" className="rounded-md border border-warning/60 bg-warning/15 px-3 py-2 text-sm">
              Esta equipe já tem {plural(warned, "advertência", "advertências")} neste evento.
            </p>
          )}
          <label className="block">
            <span className="text-sm font-medium">O que aconteceu</span>
            <textarea
              required
              rows={3}
              maxLength={1000}
              className="textarea textarea-bordered mt-1 w-full"
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
            />
            <span className="mt-1 block text-xs text-base-content/65">
              Escreva só os fatos. Evite nome de criança ou adolescente: a equipe e o horário costumam bastar.
            </span>
          </label>
          <button className="btn btn-outline" disabled={pending || form.note.trim().length < 5}>
            Registrar
          </button>
        </form>
      </Panel>

      <Panel title={reports.length ? plural(reports.length, "ocorrência", "ocorrências") : "Ocorrências"}>
        {!reports.length ? (
          <p className="text-sm text-base-content/70">Nada registrado.</p>
        ) : (
          <ul className="divide-y divide-base-300">
            {reports.map((r) => (
              <li key={r.id} className="flex items-start gap-3 py-3 text-sm first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold">{r.about}</p>
                  <p className="text-base-content/70">
                    {CONDUCT_KINDS[r.kind] ?? "Outro"}. {CONDUCT_ACTIONS[r.action] ?? "Orientação"}.
                  </p>
                  <p className="mt-1 whitespace-pre-line break-words">{r.note}</p>
                  <p className="mt-1 text-xs text-base-content/60">
                    <LocalTime iso={r.at} withDay />, por {r.by}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-square text-error"
                  aria-label={`Apagar ocorrência sobre ${r.about}`}
                  disabled={pending}
                  onClick={async () => {
                    const ok = await confirm({
                      title: "Apagar esta ocorrência?",
                      message: "Ela some do histórico para todos os admins. Não dá para desfazer.",
                      confirmLabel: "Apagar",
                      danger: true,
                    });
                    if (ok !== false) act(() => removeConductReport(eventId, r.id), "Ocorrência apagada.");
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
