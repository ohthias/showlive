"use client";

import { useState, useTransition } from "react";
import { updateSettings } from "@/app/actions/settings";
import { CameraSettingsPanel } from "@/components/hub/CameraSettingsPanel";
import { SettingToggle } from "@/components/hub/SettingToggle";
import { Panel } from "@/components/ui/brand";
import { useToast } from "@/components/ui/Toast";
import type { LiveSettings } from "@/lib/live/live-types";

/** Opções do evento que já valiam antes do Creator: gravam na hora, sem Publicar. */
export function DisplayPanel({ eventId, settings }: { eventId: string; settings: LiveSettings }) {
  const [rows, setRows] = useState(settings.rowsPerPage);
  const [pending, start] = useTransition();
  const { addToast } = useToast();
  return (
    <div className="space-y-6">
      <Panel kicker="/ EXIBIÇÃO" title="O que aparece no telão">
        <p className="mb-4 text-sm text-base-content/70">Estas opções e a câmera valem na hora, sem precisar publicar.</p>
        <div className="grid gap-3">
          <SettingToggle eventId={eventId} name="hideScoresUntilRoundEnds" value={settings.hideScoresUntilRoundEnds} label="Ocultar notas até a rodada terminar" hint="O público vê só ✓ até todas as equipes jogarem. Vale também no celular." />
          <SettingToggle eventId={eventId} name="celebrateScores" value={settings.celebrateScores} label="Comemorar cada nota" hint="O efeito fica na aba Transições." />
          <SettingToggle eventId={eventId} name="highlightLeader" value={settings.highlightLeader} label="Destacar a líder" />
          <SettingToggle eventId={eventId} name="showTicker" value={settings.showTicker} label="Letreiro de resultados" hint="Últimas notas rolando no rodapé do telão." />
          <SettingToggle eventId={eventId} name="showTimer" value={settings.showTimer} label="Mostrar cronômetro" />
          <SettingToggle eventId={eventId} name="showBrackets" value={settings.showBrackets} label="Mostrar chave dos playoffs" />
          <SettingToggle eventId={eventId} name="showTeamDetails" value={settings.showTeamDetails} label="Mostrar número e escola das equipes" hint="Desligue para um telão mais limpo ou por privacidade." />
          <SettingToggle eventId={eventId} name="showQrCode" value={settings.showQrCode} label="QR code para acompanhar no celular" hint="Canto do telão com o link do evento. Some quando o evento sai do ar." />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-tl-xl rounded-br-xl bg-base-200/70 px-4 py-3">
          <span className="text-sm font-medium">Equipes por página</span>
          <input type="range" aria-label="Equipes por página" min={5} max={20} value={rows} onChange={(e) => setRows(Number(e.target.value))} className="range range-sm range-primary w-40" />
          <span className="w-6 font-mono font-bold">{rows}</span>
          <button
            type="button"
            className="btn btn-xs"
            disabled={rows === settings.rowsPerPage || pending}
            onClick={() =>
              start(async () => {
                const r = await updateSettings(eventId, { rowsPerPage: rows });
                if (!r.ok) addToast(r.error, "error");
              })
            }
          >
            Salvar
          </button>
        </div>
      </Panel>
      <CameraSettingsPanel eventId={eventId} initial={settings.camera} />
    </div>
  );
}
