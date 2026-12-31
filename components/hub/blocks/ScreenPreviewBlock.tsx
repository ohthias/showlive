import Link from "next/link";
import { Palette, Tv } from "lucide-react";
import { Panel } from "@/components/ui/brand";
import { readableOn } from "@/lib/live/themes";
import type { LiveSnapshot } from "@/lib/live/live-types";

/** Na preparação: as cores e o nome como vão ao telão, e quando os códigos nascem. */
export function ScreenPreviewBlock({ s, isAdmin }: { s: LiveSnapshot; isAdmin: boolean }) {
  const [bg, accent, text] = s.event.theme.colors;
  const rows = s.teams.slice(0, 3).map((t) => t.name);
  const names = rows.length ? rows : ["Sua primeira equipe", "Mais uma equipe", "E outra"];
  return (
    <Panel
      title="Telão"
      action={
        isAdmin && (
          <Link href={`/hub/${s.event.id}/creator`} className="btn btn-ghost btn-xs">
            <Palette size={13} /> Mudar visual
          </Link>
        )
      }
    >
      <div className="grid items-center gap-5 sm:grid-cols-[17rem_minmax(0,1fr)]">
        <Link
          href={`/hub/${s.event.id}/previa`}
          target="_blank"
          aria-label="Abrir a prévia do telão"
          className="group relative block aspect-video overflow-hidden rounded-tl-xl rounded-br-xl border border-base-300 p-[6%] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          style={{ background: bg, color: readableOn(bg, text) }}
        >
          <span aria-hidden className="block truncate text-sm font-black tracking-tight">
            {s.event.name}
          </span>
          <span aria-hidden className="mt-[5%] block space-y-1.5">
            {names.map((n, i) => (
              <span key={n + i} className="flex items-center gap-2 text-[11px]">
                <span className="grid size-4 shrink-0 place-items-center rounded-sm font-mono text-[9px] font-bold" style={{ background: accent, color: readableOn(accent, "#ffffff") }}>
                  {i + 1}
                </span>
                <span className="truncate">{n}</span>
              </span>
            ))}
          </span>
        </Link>
        <div className="max-w-md space-y-3 text-sm">
          <p>
            Os códigos do telão e das mesas nascem quando o evento fica <b>ao vivo</b> e param de valer quando ele sai do ar.
          </p>
          <Link href={`/hub/${s.event.id}/previa`} target="_blank" className="btn btn-sm btn-outline">
            <Tv size={14} /> Prévia do telão
          </Link>
        </div>
      </div>
    </Panel>
  );
}
