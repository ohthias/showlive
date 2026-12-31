"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, CheckCheck, Copy, Download, ExternalLink, Trash2, X } from "lucide-react";
import { approveRegistrations, declineRegistration, eraseContacts, saveRegistrationSettings } from "@/app/actions/registration";
import { fromLocalInput, LocalTime, toLocalInput } from "@/components/judging/shared";
import { cornerBtn, Panel } from "@/components/ui/brand";
import { useConfirm } from "@/components/ui/Confirm";
import { useToast } from "@/components/ui/Toast";
import { toolLinkClass } from "@/components/ui/tool";
import { MAX_TEAMS } from "@/lib/competition/team-list";
import { plural } from "@/lib/hub/thread";
import { answerText, membersOf, type Answer, type FormConfig } from "@/lib/registration/form";
import type { PublicConduct } from "@/lib/conduct/store";
import { FormBuilder } from "./FormBuilder";
import { csvCell, REGISTRATION_STATUS, vacancies, type RegistrationSettings, type RegistrationStatus } from "@/lib/registration/registration";

interface Row {
  id: string;
  name: string;
  number: string | null;
  organization: string | null;
  contactName: string;
  contactEmail: string;
  contactPhone: string | null;
  people: number | null;
  note: string;
  status: RegistrationStatus;
  teamId: string | null;
  decidedByLabel: string | null;
  createdAt: string;
  answers: Answer[];
  conductVersion: number | null;
}
const ORDER: RegistrationStatus[] = ["pending", "waitlist", "approved", "rejected", "withdrawn"];

export function RegistrationManager({
  eventId,
  eventName,
  draft,
  isOwner,
  site,
  slug,
  settings,
  form: savedForm,
  conduct,
  teams,
  rows,
}: {
  eventId: string;
  eventName: string;
  draft: boolean;
  isOwner: boolean;
  site: string;
  slug: string | null;
  settings: RegistrationSettings;
  form: FormConfig;
  conduct: PublicConduct | null;
  teams: number;
  rows: Row[];
}) {
  const [form, setForm] = useState({ ...settings, max: settings.maxTeams?.toString() ?? "", closes: "" });
  // O prazo vira horário local só no navegador (o servidor roda em UTC).
  useEffect(() => setForm((f) => ({ ...f, closes: toLocalInput(settings.closesAt) })), [settings.closesAt]);
  const [pending, start] = useTransition();
  const { addToast } = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const url = `${site || (typeof window === "undefined" ? "" : window.location.origin)}/inscricao/${slug}`;

  const act = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, ok: string) =>
    start(async () => {
      try {
        const r = await fn();
        if (!r.ok) return addToast(r.error, "error", 6000);
        addToast(ok, "success");
        router.refresh();
      } catch {
        addToast("Sem conexão com o servidor. Nada foi alterado.", "error");
      }
    });
  const save = (open: boolean, msg: string) =>
    act(
      () =>
        saveRegistrationSettings(eventId, {
          open,
          autoApprove: form.autoApprove,
          maxTeams: form.max.trim() ? Number(form.max) : null,
          closesAt: fromLocalInput(form.closes),
          info: form.info,
          rulesUrl: form.rulesUrl,
          contact: form.contact,
        }),
      msg,
    );

  const by = (s: RegistrationStatus) => rows.filter((r) => r.status === s);
  const waiting = by("pending");
  const left = vacancies(settings.maxTeams, teams, waiting.length);

  const download = (name: string, table: unknown[][]) => {
    const csv = table.map((l) => l.map(csvCell).join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = `${eventName} - ${name}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const exportCsv = () => {
    // Uma coluna por pergunta já respondida, inclusive as que saíram do formulário.
    const asked = new Map(rows.flatMap((r) => r.answers.map((x) => [x.id, x.label] as const)));
    download("inscricoes", [
      [
        "Situação",
        "Equipe",
        "Número",
        "Organização",
        "Pessoas",
        "Responsável",
        "E-mail",
        "Telefone",
        "Observação",
        ...asked.values(),
        "Aceitou a conduta",
        "Enviada em",
      ],
      ...rows.map((r) => [
        REGISTRATION_STATUS[r.status].label,
        r.name,
        r.number,
        r.organization,
        r.people,
        r.contactName,
        r.contactEmail,
        r.contactPhone,
        r.note,
        ...[...asked.keys()].map((id) => {
          const x = r.answers.find((y) => y.id === id);
          return x ? answerText(x) : "";
        }),
        r.conductVersion ? `Sim (versão ${r.conductVersion})` : "",
        new Date(r.createdAt).toLocaleString("pt-BR"),
      ]),
    ]);
  };
  const people = by("approved").flatMap((r) => membersOf(r.answers).map((m) => ({ ...m, team: r })));
  const exportPeople = () =>
    download("participantes", [
      ["Equipe", "Número", "Nome", "Função", "Informação extra"],
      ...people.map((p) => [p.team.name, p.team.number, p.name, p.role, p.extra]),
    ]);

  const requests = (
    <Panel
      title={rows.length ? `${plural(rows.length, "pedido", "pedidos")}${left !== null ? `, ${plural(left, "vaga livre", "vagas livres")}` : ""}` : "Pedidos"}
      action={
        rows.length > 0 && (
          <>
            <button type="button" className="btn btn-ghost btn-sm" onClick={exportCsv}>
              <Download size={15} aria-hidden /> CSV
            </button>
            {people.length > 0 && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={exportPeople} title="Uma linha por pessoa das equipes confirmadas, para crachás">
                <Download size={15} aria-hidden /> Participantes ({people.length})
              </button>
            )}
            {waiting.length > 1 && (
              <button
                type="button"
                className="btn btn-success btn-sm"
                disabled={pending}
                onClick={async () => {
                  const ok = await confirm({
                    title: `Confirmar ${waiting.length} equipes?`,
                    message: "Todas entram no evento agora e passam a contar na classificação.",
                    confirmLabel: "Confirmar todas",
                  });
                  if (ok !== false)
                    act(
                      () =>
                        approveRegistrations(
                          eventId,
                          waiting.map((r) => r.id),
                        ),
                      "Equipes confirmadas.",
                    );
                }}
              >
                <CheckCheck size={15} aria-hidden /> Confirmar todas
              </button>
            )}
          </>
        )
      }
    >
      {!rows.length && (
        <p className="text-sm text-base-content/70">
          {settings.open ? "Nenhuma equipe se inscreveu ainda. Divulgue o link acima." : "Abra as inscrições para receber pedidos das equipes."}
        </p>
      )}
      <div className="space-y-6">
        {ORDER.map((s) => {
          const list = by(s);
          if (!list.length) return null;
          return (
            <section key={s} aria-labelledby={`g-${s}`}>
              <h3 id={`g-${s}`} className="text-sm font-bold">
                {REGISTRATION_STATUS[s].label} <span className="font-mono font-medium text-base-content/60">{list.length}</span>
              </h3>
              <ul className="mt-1 divide-y divide-base-300">
                {list.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-3 text-sm">
                    <div className="min-w-0 flex-1 basis-60">
                      <p className="break-words font-semibold">
                        {r.name} {r.number && <span className="font-mono text-xs font-medium text-base-content/60">{r.number}</span>}
                      </p>
                      <p className="break-words text-base-content/70">
                        {[r.organization, r.people && plural(r.people, "pessoa", "pessoas")].filter(Boolean).join(", ")}
                      </p>
                      {r.note && <p className="mt-1 break-words text-base-content/80">“{r.note}”</p>}
                      {r.answers.length > 0 && (
                        <details className="mt-1.5">
                          <summary className="inline-flex min-h-8 cursor-pointer items-center font-semibold hover:underline">
                            {plural(r.answers.length, "resposta", "respostas")}
                          </summary>
                          <dl className="mt-1 space-y-2 border-l-2 border-base-300 pl-3">
                            {r.answers.map((x) => (
                              <div key={x.id}>
                                <dt className="text-xs text-base-content/65">{x.label}</dt>
                                <dd className="whitespace-pre-line break-words">
                                  {x.type === "members" ? (
                                    <ul>
                                      {membersOf([x]).map((m, i) => (
                                        <li key={i}>
                                          {m.name}
                                          {(m.role || m.extra) && (
                                            <span className="text-base-content/65"> ({[m.role, m.extra].filter(Boolean).join(", ")})</span>
                                          )}
                                        </li>
                                      ))}
                                    </ul>
                                  ) : (
                                    answerText(x)
                                  )}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </details>
                      )}
                      {conduct && !r.conductVersion && <p className="mt-1 text-xs text-base-content/65">Inscrita antes do código de conduta.</p>}
                      {conduct && r.conductVersion && r.conductVersion < conduct.version ? (
                        <p className="mt-1 text-xs text-base-content/65">Aceitou uma versão anterior do código de conduta.</p>
                      ) : null}
                    </div>
                    <div className="min-w-0 basis-52 text-base-content/75">
                      <p className="break-words">{r.contactName}</p>
                      <p className="break-all">
                        <a className="link" href={`mailto:${encodeURIComponent(r.contactEmail)}`}>
                          {r.contactEmail}
                        </a>
                      </p>
                      {r.contactPhone && <p>{r.contactPhone}</p>}
                      <p className="text-xs text-base-content/60">
                        <LocalTime iso={r.createdAt} withDay />
                        {r.decidedByLabel && `, por ${r.decidedByLabel}`}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      {(s === "pending" || s === "waitlist" || s === "rejected") && (
                        <button
                          type="button"
                          className="btn btn-success min-h-11"
                          disabled={pending}
                          aria-label={`Confirmar ${r.name}`}
                          onClick={() => act(() => approveRegistrations(eventId, [r.id]), `${r.name} está no evento.`)}
                        >
                          <Check size={16} aria-hidden /> Confirmar
                        </button>
                      )}
                      {s === "pending" && (
                        <button
                          type="button"
                          className="btn btn-ghost min-h-11"
                          disabled={pending}
                          aria-label={`Pôr ${r.name} na lista de espera`}
                          onClick={() => act(() => declineRegistration(eventId, r.id, "waitlist"), "Na lista de espera.")}
                        >
                          Espera
                        </button>
                      )}
                      {(s === "pending" || s === "waitlist") && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-square min-h-11 text-error"
                          disabled={pending}
                          aria-label={`Recusar ${r.name}`}
                          onClick={async () => {
                            const ok = await confirm({
                              title: `Recusar ${r.name}?`,
                              message: "A equipe vê a recusa na página de acompanhamento. Dá para confirmar depois, se mudar de ideia.",
                              confirmLabel: "Recusar",
                              danger: true,
                            });
                            if (ok !== false) act(() => declineRegistration(eventId, r.id, "rejected"), "Inscrição recusada.");
                          }}
                        >
                          <X size={18} aria-hidden />
                        </button>
                      )}
                      {s === "approved" &&
                        (r.teamId ? (
                          <Link href={`/hub/${eventId}/equipes`} className={toolLinkClass("ghost", "md")}>
                            Ver equipes
                          </Link>
                        ) : (
                          <span className="py-2 text-xs text-base-content/65">Equipe removida</span>
                        ))}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      {isOwner && rows.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-base-300 pt-4 text-sm">
          <p className="max-w-prose text-base-content/70">
            Contatos e respostas ficam guardados até você apagar ou excluir o evento. Depois do evento, apague o que não precisa mais.
          </p>
          <button
            type="button"
            className="btn btn-ghost text-error"
            disabled={pending}
            onClick={async () => {
              const ok = await confirm({
                title: "Apagar todos os pedidos e contatos?",
                message:
                  "As equipes confirmadas continuam no evento. Os links de acompanhamento param de funcionar e as inscrições fecham. Não dá para desfazer.",
                confirmLabel: "Apagar",
                danger: true,
                typeToConfirm: "APAGAR",
              });
              if (ok !== false) act(() => eraseContacts(eventId), "Pedidos e contatos apagados.");
            }}
          >
            <Trash2 size={15} aria-hidden /> Apagar contatos
          </button>
        </div>
      )}
    </Panel>
  );

  return (
    <div className="space-y-6">
      {/* Com pedido esperando, ele é o assunto; a configuração vem depois. */}
      {rows.length > 0 && requests}
      <Panel
        title={settings.open ? "Inscrições abertas" : "Inscrições fechadas"}
        action={
          settings.open ? (
            <button
              type="button"
              className="btn btn-outline min-h-11"
              disabled={pending}
              onClick={() => save(false, "Inscrições fechadas. O endereço continua o mesmo.")}
            >
              Fechar inscrições
            </button>
          ) : (
            <button
              type="button"
              className={`btn btn-primary min-h-11 ${cornerBtn}`}
              disabled={pending || !draft}
              onClick={() => save(true, "Inscrições abertas. Divulgue o link.")}
            >
              Abrir inscrições
            </button>
          )
        }
      >
        {!draft && (
          <p className="mb-4 text-sm text-base-content/70">
            As equipes só se inscrevem com o evento em preparação. Os pedidos que já chegaram ainda podem ser confirmados.
          </p>
        )}
        {settings.open && slug && (
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <input
              readOnly
              aria-label="Link de inscrição"
              className="input input-bordered min-w-0 flex-1 basis-60"
              value={url}
              onFocus={(e) => e.target.select()}
            />
            <button
              type="button"
              className="btn btn-outline"
              onClick={() =>
                navigator.clipboard.writeText(url).then(
                  () => addToast("Link copiado.", "success"),
                  () => addToast("Selecione o link e copie.", "warning"),
                )
              }
            >
              <Copy size={15} aria-hidden /> Copiar
            </button>
            <a href={url} target="_blank" rel="noreferrer" className="btn btn-outline">
              <ExternalLink size={15} aria-hidden /> Abrir
            </a>
          </div>
        )}
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save(settings.open, "Salvo.");
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm font-medium">Vagas no evento</span>
              <input
                inputMode="numeric"
                value={form.max}
                onChange={(e) => setForm({ ...form, max: e.target.value.replace(/\D/g, "") })}
                maxLength={3}
                placeholder={`Sem limite (até ${MAX_TEAMS})`}
                className="input input-bordered mt-1 w-full"
              />
              <span className="mt-1 block text-xs text-base-content/65">
                Conta as equipes já cadastradas ({teams}). Depois disso, a inscrição vai para a lista de espera.
              </span>
            </label>
            <label className="block">
              <span className="text-sm font-medium">Prazo</span>
              <input
                type="datetime-local"
                value={form.closes}
                onChange={(e) => setForm({ ...form, closes: e.target.value })}
                className="input input-bordered mt-1 w-full"
              />
              <span className="mt-1 block text-xs text-base-content/65">Em branco, fica aberta até você fechar ou ir ao vivo.</span>
            </label>
          </div>
          <label className="block">
            <span className="text-sm font-medium">Texto da página</span>
            <textarea
              value={form.info}
              onChange={(e) => setForm({ ...form, info: e.target.value })}
              rows={4}
              maxLength={1500}
              placeholder="O que é o evento, quem pode participar, o que levar."
              className="textarea textarea-bordered mt-1 w-full"
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm font-medium">Link do regulamento</span>
              <input
                type="url"
                value={form.rulesUrl ?? ""}
                onChange={(e) => setForm({ ...form, rulesUrl: e.target.value })}
                maxLength={500}
                placeholder="https://"
                className="input input-bordered mt-1 w-full"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium">Contato para dúvidas</span>
              <input
                value={form.contact}
                onChange={(e) => setForm({ ...form, contact: e.target.value })}
                maxLength={120}
                placeholder="E-mail ou telefone, visível na página"
                className="input input-bordered mt-1 w-full"
              />
            </label>
          </div>
          <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 border-t border-base-300 pt-3">
            <span>
              <span className="block text-sm font-medium">Confirmar sozinho enquanto houver vaga</span>
              <span className="block text-xs text-base-content/65">A equipe entra no evento na hora, sem passar por você.</span>
            </span>
            <input
              type="checkbox"
              className="toggle toggle-primary"
              checked={form.autoApprove}
              onChange={(e) => setForm({ ...form, autoApprove: e.target.checked })}
            />
          </label>
          <button className="btn btn-outline" disabled={pending}>
            Salvar ajustes
          </button>
        </form>
      </Panel>

      <FormBuilder key={JSON.stringify(savedForm)} eventId={eventId} eventName={eventName} saved={savedForm} conduct={conduct} />
      {!rows.length && requests}
    </div>
  );
}
