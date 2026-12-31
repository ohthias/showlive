"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, TriangleAlert } from "lucide-react";
import { LocalTime } from "@/components/judging/shared";
import { Panel } from "@/components/ui/brand";
import type { JudgingFacts } from "@/lib/hub/facts-types";
import { plural } from "@/lib/hub/thread";

/**
 * Avaliação nunca entra no snapshot ao vivo (é confidencial), então este é o
 * único bloco que busca à parte: a página se atualiza a cada minuto.
 */
export function JudgingBlock({ eventId, j, live }: { eventId: string; j: JudgingFacts; live: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => document.visibilityState === "visible" && router.refresh(), 60_000);
    return () => clearInterval(id);
  }, [live, router]);

  return (
    <Panel
      title="Avaliação"
      action={
        <Link href={`/hub/${eventId}/avaliacao`} className="btn btn-ghost btn-xs">
          Abrir <ArrowRight size={13} />
        </Link>
      }
    >
      {!j.sessions ? (
        <p className="text-sm text-base-content/60">{j.rubrics ? "Nenhuma sessão no cronograma de avaliação ainda." : "Este evento ainda não tem rubricas."}</p>
      ) : (
        <div className="space-y-4 text-sm">
          <div>
            <p className="flex justify-between gap-3">
              <span className="font-medium">
                {j.done} de {plural(j.sessions, "sessão concluída", "sessões concluídas")}
              </span>
              <span className="text-base-content/60">{plural(j.drafts, "ficha aberta", "fichas abertas")}</span>
            </p>
            <progress className="progress progress-primary mt-1.5 h-2" value={j.done} max={j.sessions} aria-label="Sessões concluídas" />
          </div>
          {j.late.length > 0 && (
            <div>
              <p className="flex items-center gap-1.5 font-medium">
                <TriangleAlert size={14} aria-hidden className="text-warning" /> {plural(j.late.length, "sessão atrasada", "sessões atrasadas")}
              </p>
              <Sessions eventId={eventId} items={j.late.slice(0, 4)} />
            </div>
          )}
          {live && j.next.length > 0 && (
            <div>
              <p className="font-medium">Próximas</p>
              <Sessions eventId={eventId} items={j.next.slice(0, 4)} />
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

function Sessions({ eventId, items }: { eventId: string; items: JudgingFacts["late"] }) {
  return (
    <ul className="mt-1 divide-y divide-base-300">
      {items.map((x) => (
        <li key={x.id}>
          <Link href={`/hub/${eventId}/avaliacao/sessao/${x.id}`} className="flex min-h-11 items-center gap-3 py-1.5 hover:text-primary">
            <span className="w-12 shrink-0 font-mono text-xs">
              <LocalTime iso={x.startsAt} />
            </span>
            <span className="min-w-0 flex-1 truncate">{x.team}</span>
            <span className="shrink-0 text-xs text-base-content/60">{x.room ?? "Sem sala"}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
