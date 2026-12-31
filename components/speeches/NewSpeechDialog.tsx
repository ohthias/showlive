"use client";

import { useMemo, useState } from "react";
import { Segmented, ToolButton, ToolDialog } from "@/components/stage";
import type { SpeechInput } from "@/lib/speeches/speech";
import { BLANK, templatesFor, TONES, type Tone } from "@/lib/speeches/templates";

/** Escolhe um ou vários modelos de uma vez, ou começa em branco. */
export function NewSpeechDialog({ format, own, existing, busy, onCreate, onClose }: { format: string; own: string[]; existing: Set<string>; busy: boolean; onCreate: (list: Partial<SpeechInput>[]) => void; onClose: () => void }) {
  const [tone, setTone] = useState<Tone>("warm");
  const [picked, setPicked] = useState<string[]>([]);
  const templates = useMemo(() => templatesFor(format, own), [format, own]);
  const groups = [...new Set(templates.map((t) => t.group))];
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  return (
    <ToolDialog
      open
      onClose={onClose}
      size="lg"
      title="Novo discurso"
      description="Marque os modelos que quiser. O texto fica todo editável depois."
      footer={
        <>
          <ToolButton variant="ghost" disabled={busy} onClick={() => onCreate([BLANK.general])}>
            Geral em branco
          </ToolButton>
          <ToolButton variant="ghost" disabled={busy} onClick={() => onCreate([BLANK.award])}>
            Prêmio em branco
          </ToolButton>
          <span className="flex-1" />
          <ToolButton variant="primary" disabled={busy || !picked.length} onClick={() => onCreate(templates.filter((t) => picked.includes(t.id)).map((t) => t.make(tone)))}>
            {busy ? "Criando…" : picked.length > 1 ? `Criar ${picked.length} discursos` : "Criar discurso"}
          </ToolButton>
        </>
      }
    >
      <div className="space-y-4 pb-3">
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-base-content/70">Tom</span>
          <Segmented label="Tom" value={tone} onChange={setTone} options={(Object.keys(TONES) as Tone[]).map((t) => ({ value: t, label: TONES[t] }))} />
        </div>
        {groups.map((g) => {
          const list = templates.filter((t) => t.group === g);
          const on = list.every((t) => picked.includes(t.id));
          return (
            <fieldset key={g}>
              <legend className="mb-1 flex w-full items-center justify-between gap-2">
                <span className="font-semibold">{g}</span>
                <ToolButton size="xs" variant="ghost" onClick={() => setPicked((p) => (on ? p.filter((id) => !list.some((t) => t.id === id)) : [...new Set([...p, ...list.map((t) => t.id)])]))}>
                  {on ? "Desmarcar" : "Marcar todos"}
                </ToolButton>
              </legend>
              <div className="grid gap-x-4 sm:grid-cols-2">
                {list.map((t) => (
                  <label key={t.id} className="flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-1.5 hover:bg-base-content/[0.05]">
                    <input type="checkbox" className="checkbox checkbox-xs mt-0.5" checked={picked.includes(t.id)} onChange={() => toggle(t.id)} />
                    <span className="min-w-0">
                      <span className="block font-semibold">{t.title}</span>
                      <span className="block text-xs text-base-content/60">{existing.has(t.title.toLowerCase()) ? "Você já tem um com esse nome" : t.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          );
        })}
      </div>
    </ToolDialog>
  );
}
