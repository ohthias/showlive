import Link from "next/link";
import { ClipboardCheck, Tv } from "lucide-react";
import { Panel } from "@/components/ui/brand";
import type { LiveSnapshot } from "@/lib/live/live-types";
import { CopyChip } from "../CopyChip";

export type MesaCode = { id: string; code: string | null; label: string; active: boolean };

export function CodesBlock({ s, codes, site }: { s: LiveSnapshot; codes: MesaCode[]; site: string }) {
  return (
    <Panel title="Códigos de acesso">
      {!s.event.code ? (
        <div className="space-y-2 text-sm">
          <p className="font-medium">Nenhum código ativo.</p>
          <p className="text-base-content/60">
            Os códigos do telão e das mesas são gerados quando você colocar o evento <b>Ao vivo</b> e deixam de valer quando ele sair do ar.
          </p>
          <Link href={`/hub/${s.event.id}/previa`} target="_blank" className="btn btn-sm btn-outline mt-1">
            <Tv size={14} /> Prévia do telão
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <p className="mb-1 flex items-center gap-1.5 text-xs text-base-content/60">
              <Tv size={13} /> Público (telão)
            </p>
            <CopyChip value={`${site}/e/${s.event.code}`} display={s.event.code} />
          </div>
          <div>
            <p className="mb-1 flex items-center gap-1.5 text-xs text-base-content/60">
              <ClipboardCheck size={13} /> Mesas de arbitragem
            </p>
            <div className="flex flex-wrap gap-2">
              {codes
                .filter((c) => c.active && c.code)
                .map((c) => (
                  <CopyChip key={c.id} label={c.label.toUpperCase()} value={c.code!} />
                ))}
              {!codes.some((c) => c.active && c.code) && <span className="text-sm text-base-content/55">Nenhuma mesa ativa.</span>}
            </div>
          </div>
          <p className="text-xs text-base-content/50">
            Os dois tipos de código entram em <b>{site.replace(/^https?:\/\//, "")}/entrar</b>.
          </p>
        </div>
      )}
    </Panel>
  );
}
