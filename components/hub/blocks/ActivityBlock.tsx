import { Activity } from "lucide-react";
import { Panel } from "@/components/ui/brand";
import type { LiveActivity, LiveSnapshot } from "@/lib/live/live-types";
import { formatScore, type ScoreFormat } from "@/lib/competition/format";

export function ActivityBlock({ s }: { s: LiveSnapshot }) {
  return (
    <Panel title="Atividade" action={<Activity size={16} className="text-base-content/40" />}>
      <ActivityFeed items={s.activity} f={s.event.scoring} />
    </Panel>
  );
}

const fmt = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });

function ActivityFeed({ items, f }: { items: LiveActivity[]; f: ScoreFormat }) {
  const v = (n?: number) => (n === undefined ? "?" : formatScore(n, f));
  if (!items.length) return <p className="text-sm text-base-content/55">Nada por aqui ainda.</p>;
  return (
    <ol className="space-y-2.5">
      {items.slice(0, 12).map((a) => {
        const p = a.payload;
        let text: string;
        switch (a.kind) {
          case "score":
            text = `${p.team} · ${p.round}: ${v(p.points)}`;
            break;
          case "score_edit":
            text = `Correção ${p.team} · ${p.round}: ${v(p.previous)} → ${v(p.points)}`;
            break;
          case "score_void":
            text = `Nota apagada ${p.team} · ${p.round} (era ${v(p.previous)})`;
            break;
          case "scores_reset":
            text = "Todas as notas foram zeradas";
            break;
          case "event_created":
            text = "Evento criado";
            break;
          case "message":
            text = `• ${p.message}`;
            break;
          case "announcement":
            text = `📣 Aviso no telão: ${p.message}`;
            break;
          case "score_pending":
            text = `⏳ ${p.team} · ${p.round}: ${v(p.points)} (aguardando aprovação)`;
            break;
          case "score_rejected":
            text = `✕ Nota rejeitada ${p.team} · ${p.round} (era ${v(p.previous)})`;
            break;
          case "challenge_edit":
            text = `✎ ${p.message}`;
            break;
          case "match":
            text = `⚔ ${p.message}`;
            break;
          case "match_pending":
            text = `⏳ ${p.message} (aguardando aprovação)`;
            break;
          default:
            text = a.kind;
        }
        return (
          <li key={a.id} className="flex gap-3 text-sm">
            <span className="w-11 shrink-0 font-mono text-xs text-base-content/45">{fmt.format(a.at)}</span>
            <span className="min-w-0">
              <span className="block">{text}</span>
              {p.by && a.kind !== "message" && <span className="block text-xs text-base-content/50">{p.by}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
