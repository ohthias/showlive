import { hhmm, longDate } from "@/lib/schedule/time";
import type { PublicItem, PublicSchedule } from "@/lib/schedule/public";
import { STATUS_LABEL } from "@/lib/schedule/types";

/** De uma equipe: o que é dela mais o que é de todos. */
export const ofTeam = (items: PublicItem[], team: string) => items.filter((i) => !i.teams.length || i.teams.includes(team));

/**
 * Folha para imprimir ou salvar em PDF. Estilos em app/schedule.css.
 * Com `teams`, sai uma folha por equipe, com todos os dias dela.
 */
export function ScheduleSheet({ eventName, schedule, items, subtitle, teams }: { eventName: string; schedule: PublicSchedule; items: PublicItem[]; subtitle?: string; teams?: string[] }) {
  const stamp = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: schedule.timezone }).format(schedule.updatedAt);
  const head = (title: string, note: string) => (
    <>
      <h1 className="text-xl font-black">{title}</h1>
      <p className="mb-4 text-xs">
        {note} · atualizada em {stamp}
      </p>
    </>
  );
  if (teams)
    return (
      <div className="schedule-sheet">
        {teams.map((t) => (
          <article key={t} className="mb-10">
            {head(t, `${eventName} · programação da equipe${subtitle ? ` · ${subtitle}` : ""}`)}
            <Days schedule={schedule} items={ofTeam(items, t)} team={t} />
          </article>
        ))}
        {!teams.length && <p>Nenhuma equipe com atividades marcadas.</p>}
      </div>
    );
  return (
    <div className="schedule-sheet">
      {head(eventName, `Programação${subtitle ? ` · ${subtitle}` : ""}`)}
      <Days schedule={schedule} items={items} />
    </div>
  );
}

function Days({ schedule, items, team }: { schedule: PublicSchedule; items: PublicItem[]; team?: string }) {
  const days = schedule.days.filter((d) => items.some((i) => i.dayId === d.id));
  return (
    <>
      {days.map((d) => (
        <section key={d.id} className="mb-8">
          <h2 className="mb-1 text-base font-bold first-letter:uppercase">
            {longDate(d.date)}
            {d.label && ` · ${d.label}`}
            <span className="ml-2 text-xs font-normal">
              {hhmm(d.open)}–{hhmm(d.close)}
            </span>
          </h2>
          <table>
            <thead>
              <tr>
                <th scope="col" style={{ width: "6.5rem" }}>Horário</th>
                <th scope="col">Atividade</th>
                <th scope="col" style={{ width: "24%" }}>Local</th>
                <th scope="col" style={{ width: "28%" }}>{team ? "Com" : "Equipes"}</th>
              </tr>
            </thead>
            <tbody>
              {items
                .filter((i) => i.dayId === d.id)
                .map((i) => (
                  <tr key={i.id} data-type={i.type} data-status={i.status}>
                    <td style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                      {hhmm(i.start)}–{hhmm(i.end)}
                    </td>
                    <td>
                      <b className="sheet-title">{i.title}</b>
                      {i.category && ` · ${i.category}`}
                      {(i.status === "cancelled" || i.status === "suspended") && ` (${STATUS_LABEL[i.status].toLowerCase()})`}
                      {i.description && <span className="block whitespace-pre-line">{i.description}</span>}
                    </td>
                    <td>{i.venues.join(", ")}</td>
                    <td>{i.teams.filter((t) => t !== team).join(", ")}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      ))}
      {!days.length && <p>Nada marcado com esses filtros.</p>}
    </>
  );
}
