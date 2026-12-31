"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, CheckCircle2, Lock, Search } from "lucide-react";
import { arrowNav } from "@/lib/a11y/keyboard";

type Team = { teamId: string; teamName: string; teamNumber: string | null; teamOrg: string | null; state: "open" | "draft" | "submitted"; by: string };

/** Lista do link de voluntários: quem falta e quem já tem resposta. */
export function RubricTeamList({ slug, eventName, rubricName, locked, teams }: { slug: string; eventName: string; rubricName: string; locked: boolean; teams: Team[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"open" | "submitted">("open");

  // Outros voluntários respondem ao mesmo tempo, e um admin pode reabrir.
  useEffect(() => {
    const id = setInterval(() => router.refresh(), 15_000);
    return () => clearInterval(id);
  }, [router]);

  const sent = teams.filter((t) => t.state === "submitted").length;
  const term = q.trim().toLowerCase();
  const list = teams.filter((t) => (term ? `${t.teamNumber ?? ""} ${t.teamName} ${t.teamOrg ?? ""}`.toLowerCase().includes(term) : (t.state === "submitted") === (tab === "submitted")));

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="break-words text-2xl font-bold tracking-tight">{rubricName}</h1>
        <p className="text-sm text-base-content/70">{eventName}</p>
      </div>
      {locked && (
        <p className="flex items-center gap-2 rounded-tl-xl rounded-br-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
          <Lock size={16} className="shrink-0" /> As avaliações estão travadas pela organização.
        </p>
      )}
      <div>
        <p className="text-sm">
          <b>
            {sent} de {teams.length}
          </b>{" "}
          equipes avaliadas
        </p>
        <progress aria-label="Equipes avaliadas" className="progress progress-success mt-1 h-1.5 w-full" value={sent} max={teams.length || 1} />
      </div>
      <label className="input input-bordered flex w-full items-center gap-2">
        <Search size={16} className="text-base-content/50" />
        <input type="search" aria-label="Buscar equipe" className="grow" placeholder="Buscar equipe" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {!term && (
        <div role="tablist" aria-label="Situação" onKeyDown={arrowNav} className="flex gap-1">
          {(
            [
              ["open", `Faltam ${teams.length - sent}`],
              ["submitted", `Enviadas ${sent}`],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={`btn btn-sm ${tab === k ? "btn-neutral" : "btn-ghost"}`} onClick={() => setTab(k)}>
              {label}
            </button>
          ))}
        </div>
      )}
      {list.length === 0 ? (
        <p role="status" className="text-sm text-base-content/70">
          {term ? "Nenhuma equipe encontrada." : tab === "submitted" ? "Nenhuma ficha enviada ainda." : teams.length ? "Todas as equipes já foram avaliadas." : "O evento ainda não tem equipes."}
        </p>
      ) : (
        <ul className="divide-y divide-base-300 rounded-tl-2xl rounded-br-2xl border border-base-300 bg-base-100">
          {list.map((t) => {
            const done = t.state === "submitted";
            const body = (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-medium">
                    {t.teamNumber && <span className="mr-1.5 font-mono text-xs text-base-content/60">#{t.teamNumber}</span>}
                    {t.teamName}
                  </span>
                  <span className="block truncate text-xs text-base-content/70">{done ? `Enviada por ${t.by}` : t.state === "draft" ? `Rascunho de ${t.by}` : t.teamOrg}</span>
                </span>
                {done ? <CheckCircle2 size={18} className="shrink-0 text-success" aria-hidden /> : <ChevronRight size={18} className="shrink-0 text-base-content/50" aria-hidden />}
              </>
            );
            return (
              <li key={t.teamId}>
                {done || locked ? (
                  <div className="flex items-center gap-3 px-4 py-3">{body}</div>
                ) : (
                  <Link href={`/rubrica/${slug}/${t.teamId}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-base-200/60">
                    {body}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {sent > 0 && <p className="text-xs text-base-content/70">Cada equipe recebe uma resposta só. Enviou por engano? Peça a um admin do evento para reabrir a ficha.</p>}
    </div>
  );
}
