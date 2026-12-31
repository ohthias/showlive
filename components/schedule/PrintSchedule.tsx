"use client";

import "@/app/schedule.css";
import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { ToolButton, ToolSelect, ToolSwitch } from "@/components/stage";
import { toolLinkClass } from "@/components/ui/tool";
import type { PublicSchedule } from "@/lib/schedule/public";
import { shortDate } from "@/lib/schedule/time";
import { ScheduleSheet } from "./ScheduleSheet";

/** Impressão pela organização: por dia, local, equipe ou cronograma. */
export function PrintSchedule({ eventId, eventName, publicView, fullView }: { eventId: string; eventName: string; publicView: PublicSchedule; fullView: PublicSchedule }) {
  const [internal, setInternal] = useState(false);
  const [perTeam, setPerTeam] = useState(false);
  const [f, setF] = useState({ day: "", venue: "", team: "", track: "" });
  const view = internal ? fullView : publicView;
  const uniq = (l: string[]) => [...new Set(l)].sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
  const venues = uniq(view.items.flatMap((i) => i.venues));
  const teams = uniq(view.items.flatMap((i) => i.teams));
  const items = view.items.filter(
    (i) =>
      (!f.day || i.dayId === f.day) &&
      (!f.track || i.trackId === f.track) &&
      // Pausas gerais entram na folha de qualquer local ou equipe.
      (!f.venue || i.venues.includes(f.venue) || (i.type === "break" && !i.venues.length)) &&
      (!f.team || !i.teams.length || i.teams.includes(f.team)),
  );
  const pick = (k: keyof typeof f, all: string, options: [string, string][]) => (
    <span className="w-44">
      <ToolSelect aria-label={all} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}>
        <option value="">{all}</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </ToolSelect>
    </span>
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/hub/${eventId}/cronograma`} className={toolLinkClass("ghost")}>
          <ArrowLeft size={15} /> Cronograma
        </Link>
        {pick("day", "Todos os dias", view.days.map((d) => [d.id, shortDate(d.date)]))}
        {pick("track", "Todos os cronogramas", view.tracks.map((t) => [t.id, t.name]))}
        {pick("venue", "Todos os locais", venues.map((v) => [v, v]))}
        {pick("team", "Todas as equipes", teams.map((v) => [v, v]))}
        {teams.length > 0 && <ToolSwitch label="Uma folha por equipe" checked={perTeam} onChange={setPerTeam} />}
        <ToolSwitch label="Incluir o que é interno" checked={internal} onChange={setInternal} />
        <span className="flex-1" />
        <ToolButton variant="primary" icon={<Printer />} onClick={() => window.print()}>
          Imprimir ou salvar PDF
        </ToolButton>
      </div>
      <div className="overflow-x-auto rounded-lg border border-base-300">
        <div className="min-w-[40rem] bg-white p-6">
          <ScheduleSheet eventName={eventName} schedule={view} items={items} teams={perTeam ? (f.team ? [f.team] : uniq(items.flatMap((i) => i.teams))) : undefined} subtitle={[f.venue, perTeam ? "" : f.team, internal ? "uso interno" : ""].filter(Boolean).join(" · ")} />
        </div>
      </div>
    </div>
  );
}
