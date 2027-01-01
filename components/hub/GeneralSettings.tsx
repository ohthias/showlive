"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, Building2, CalendarPlus, ClipboardCheck, LayoutDashboard, MonitorPlay, RotateCcw, Save, UserRound, type LucideIcon } from "lucide-react";
import { savePreferences } from "@/app/actions/challenges";
import { Field, FieldGroup, ToggleRow } from "@/components/stage/core/FormDialog";
import { cornerBtn, Panel } from "@/components/ui/brand";
import { ThemeController } from "@/components/ui/ThemeController";
import { useToast } from "@/components/ui/Toast";
import { DEFAULT_PREFS, type UserPrefs } from "@/lib/auth/prefs";
import { SEASONS } from "@/lib/competition/seasons";
import { plural } from "@/lib/hub/thread";
import { THEME_PRESETS } from "@/lib/live/themes";

const SECTIONS: { id: string; label: string; icon: LucideIcon }[] = [
  { id: "organizacao", label: "Organização", icon: Building2 },
  { id: "eventos", label: "Eventos novos", icon: CalendarPlus },
  { id: "telao", label: "Telão", icon: MonitorPlay },
  { id: "mesas", label: "Mesas e voluntários", icon: ClipboardCheck },
  { id: "painel", label: "Painel", icon: LayoutDashboard },
  { id: "conta", label: "Conta", icon: UserRound },
];
type Keys<T> = { [K in keyof UserPrefs]-?: UserPrefs[K] extends T ? K : never }[keyof UserPrefs];

export function GeneralSettings({
  initial,
  eventTemplates,
  readyTemplates,
  account,
  robostage,
}: {
  initial: UserPrefs;
  eventTemplates: { id: string; name: string }[];
  readyTemplates: { id: string; name: string }[];
  account: { name: string | null; email: string; eventTemplates: number; rubricTemplates: number; challengeTemplates: number };
  robostage: string;
}) {
  const [p, setP] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [pending, start] = useTransition();
  const { addToast } = useToast();
  const dirty = JSON.stringify(p) !== JSON.stringify(saved);
  const set = <K extends keyof UserPrefs>(k: K, v: UserPrefs[K]) => setP((x) => ({ ...x, [k]: v }));

  // Recarregar ou fechar a aba com mudança não salva pede confirmação.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const text = (k: Keys<string>, label: string, max: number, placeholder: string, hint?: string) => (
    <Field label={label} optional hint={hint}>
      <input value={p[k] as string} maxLength={max} placeholder={placeholder} onChange={(e) => set(k, e.target.value as never)} className="input input-bordered w-full" />
    </Field>
  );
  const number = (k: Keys<number>, label: string, min: number, max: number, hint?: string) => (
    <Field label={label} hint={hint}>
      <NumberInput value={p[k] as number} min={min} max={max} onChange={(v) => set(k, v as never)} />
    </Field>
  );
  const select = (k: Keys<string>, label: string, options: (readonly [string, string])[], hint?: string) => (
    <Field label={label} hint={hint}>
      <select value={p[k] as string} onChange={(e) => set(k, e.target.value as never)} className="select select-bordered w-full">
        {options.map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
    </Field>
  );
  const toggle = (k: Keys<boolean>, title: string, description?: string) => (
    <ToggleRow checked={p[k] as boolean} onChange={(v) => set(k, v as never)} title={title} description={description} />
  );

  const save = () =>
    start(async () => {
      try {
        const r = await savePreferences(p);
        if (!r.ok) return addToast(r.error, "error");
        setSaved(p);
        addToast("Configurações salvas.", "success");
      } catch {
        addToast("Sem conexão com o servidor. Nada foi salvo.", "error");
      }
    });

  return (
    <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <nav aria-label="Seções das configurações" className="no-scrollbar flex gap-1 overflow-x-auto lg:sticky lg:top-20 lg:flex-col lg:self-start">
        {SECTIONS.map(({ id, label, icon: Icon }) => (
          <a key={id} href={`#${id}`} className="flex min-h-10 shrink-0 items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-base-content/75 hover:bg-base-200 hover:text-base-content">
            <Icon size={16} aria-hidden /> {label}
          </a>
        ))}
      </nav>

      <div className="min-w-0 space-y-6">
        <Block id="organizacao" title="Organização">
          <div className="grid gap-4 sm:grid-cols-2">
            {text("organizer", "Quem organiza", 80, "Ex.: Clube de Robótica SESI")}
            {text("contact", "Contato para as equipes", 120, "E-mail ou telefone")}
            {text("defaultLocation", "Local de sempre", 120, "Ex.: Ginásio da escola", "Já vem preenchido em Novo evento.")}
          </div>
          <p className="text-xs text-base-content/65">Quem organiza e o contato entram na página do evento. O público só vê quando você publicar a página.</p>
        </Block>

        <Block id="eventos" title="Eventos novos">
          <div className="grid gap-4 sm:grid-cols-2">
            {select(
              "defaultEventTemplate",
              "Começar",
              [["", "Do zero"], ...eventTemplates.map((t) => [t.id, `Do template “${t.name}”`] as const), ...readyTemplates.map((t) => [t.id, `Do pré-pronto “${t.name}”`] as const)],
              "Um template tem as próprias regras: as opções abaixo valem para quem começa do zero.",
            )}
            {select("defaultFormat", "Liga", [
              ["fll", "FLL Challenge"],
              ["fll_fe", "FLL Future Edition"],
              ["obr", "OBR Resgate"],
              ["alliance", "Alianças (FTC e similares)"],
              ["custom", "Personalizado"],
            ])}
            {select("defaultSeason", "Temporada FLL", SEASONS.map((s) => [s.id, `${s.label} · ${s.year}`] as const))}
            {select("defaultRankingMode", "Critério do ranking", [
              ["best", "Melhor nota (FLL)"],
              ["sum", "Soma das rodadas"],
            ])}
            {number("defaultRounds", "Rodadas classificatórias", 1, 8)}
            {select("defaultPlayoffs", "Depois das classificatórias", [
              ["off", "Sem mata-mata"],
              ["final", "Final direta"],
              ["semifinal", "Semifinal e final"],
            ])}
            {number("defaultTimerSec", "Cronômetro (segundos)", 10, 3600, "OBR e alianças usam o tempo da liga.")}
          </div>
          {toggle("defaultRequireApproval", "Aprovar notas antes do telão", "As notas das mesas esperam por você no painel.")}
        </Block>

        <Block id="telao" title="Telão">
          <div className="grid gap-4 sm:grid-cols-2">
            {select("defaultTheme", "Tema", [["season", "O da temporada (FLL)"], ...THEME_PRESETS.map((t) => [t.id, t.name] as const)])}
            {number("defaultRowsPerPage", "Equipes por página", 5, 30)}
          </div>
          {toggle("defaultShowTimer", "Mostrar o cronômetro")}
          {toggle("defaultHideScores", "Esconder notas até a rodada terminar")}
          {toggle("defaultCelebrate", "Comemorar cada nota")}
          {toggle("defaultTeamDetails", "Mostrar número e escola das equipes")}
          {toggle("defaultShowQrCode", "Mostrar o QR code de acesso", "O público aponta o celular e acompanha a classificação.")}
        </Block>

        <Block id="mesas" title="Mesas e voluntários">
          <div className="grid gap-4 sm:grid-cols-2">
            {number("defaultMesaCount", "Mesas de arbitragem", 1, 10, "Um código por mesa, gerado quando o evento fica ao vivo.")}
            {number("defaultEditWindowMin", "Minutos para corrigir a nota", 0, 60, "Com 0, a mesa não corrige: só a organização.")}
          </div>
          {toggle("defaultTeamConfirmation", "Equipe confere a súmula antes do envio")}
          {toggle("defaultVolunteersTimer", "Voluntários controlam o cronômetro")}
          {toggle("defaultVolunteersRanking", "Mesa vê a classificação")}
          {toggle("defaultMissionImages", "Mesa vê a imagem das missões (FLL)")}
          <FieldGroup legend="Quando você arbitra" hint="Vale na hora, em qualquer evento." className="border-t border-base-300 pt-5">
            <div className="space-y-4 pt-2">
              {toggle("mesaConfirmBeforeSend", "Confirmar antes de enviar a nota", "Desligue se você revisa a súmula antes de tocar em Enviar.")}
              {toggle("mesaKeepScreenOn", "Manter a tela ligada", "O aparelho não apaga enquanto a mesa estiver aberta.")}
            </div>
          </FieldGroup>
        </Block>

        <Block id="painel" title="Painel">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Tema claro ou escuro</p>
              <p className="text-xs text-base-content/65">Fica neste aparelho e muda na hora.</p>
            </div>
            <ThemeController />
          </div>
        </Block>

        <Block id="conta" title="Conta">
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-xs text-base-content/65">Conta RoboStage</dt>
              <dd className="truncate font-medium">{account.name ?? account.email}</dd>
              {account.name && <dd className="truncate text-xs text-base-content/65">{account.email}</dd>}
            </div>
            <div>
              <dt className="text-xs text-base-content/65">Templates salvos</dt>
              <dd className="flex flex-wrap gap-x-3">
                <Link className="link" href="/hub/templates?tipo=eventos">
                  {plural(account.eventTemplates, "evento", "eventos")}
                </Link>
                <Link className="link" href="/hub/templates?tipo=rubricas">
                  {plural(account.rubricTemplates, "rubrica", "rubricas")}
                </Link>
                <Link className="link" href="/hub/templates?tipo=desafios">
                  {plural(account.challengeTemplates, "desafio", "desafios")}
                </Link>
              </dd>
            </div>
          </dl>
          <a href={`${robostage}/dashboard/settings`} className="btn btn-outline btn-sm gap-1.5 rounded-lg">
            Nome, e-mail e senha no RoboStage <ArrowUpRight size={14} />
          </a>
        </Block>

        <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-end gap-2 rounded-tl-2xl rounded-br-2xl border border-base-300 bg-base-100/95 p-3 backdrop-blur">
          <p role="status" className="mr-auto pl-1 text-xs text-base-content/65">
            {dirty ? "Há mudanças não salvas." : ""}
          </p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setP(DEFAULT_PREFS)} disabled={pending}>
            <RotateCcw size={15} /> Voltar ao padrão
          </button>
          <button type="button" disabled={!dirty || pending} className={`btn btn-primary btn-sm ${cornerBtn}`} onClick={save}>
            {pending ? <span className="loading loading-spinner loading-sm" /> : <Save size={15} />} Salvar
          </button>
        </div>
      </div>
    </div>
  );
}

function Block({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div id={id} className="scroll-mt-20">
      <Panel title={title}>
        <div className="space-y-5">{children}</div>
      </Panel>
    </div>
  );
}

/** Deixa apagar e digitar à vontade; o limite entra ao sair do campo. */
function NumberInput({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="number"
      min={min}
      max={max}
      value={draft ?? value}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = Math.round(Number(e.target.value));
        if (e.target.value !== "" && n >= min && n <= max) onChange(n);
      }}
      onBlur={() => {
        if (draft) onChange(Math.min(max, Math.max(min, Math.round(Number(draft)) || min)));
        setDraft(null);
      }}
      className="input input-bordered w-full"
    />
  );
}
