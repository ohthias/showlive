"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Panel } from "@/components/ui/brand";
import type { EventTheme } from "@/db/schema";
import { MAX_LINKS, MAX_SPONSORS, MOBILE_LISTS, SECTIONS, type MobileConfig, type MobileList } from "@/lib/live/mobile";
import { Check, Choice, Section, Segmented, TextField } from "./fields";
import { LookEditor } from "./LookEditor";

export function MobilePanel({ mobile: m, theme, onChange }: { mobile: MobileConfig; theme: EventTheme; onChange: (m: MobileConfig, tag: string) => void }) {
  const set = (p: Partial<MobileConfig>, tag = Object.keys(p).join()) => onChange({ ...m, ...p }, `cel:${tag}`);
  const move = (i: number, d: -1 | 1) => {
    const sections = [...m.sections];
    [sections[i], sections[i + d]] = [sections[i + d], sections[i]];
    set({ sections }, "ordem");
  };
  const edit = <T,>(list: T[], i: number, p: Partial<T>) => list.map((x, k) => (k === i ? { ...x, ...p } : x));
  const without = <T,>(list: T[], i: number) => list.filter((_, k) => k !== i);

  return (
    <Panel kicker="/ VISITANTE" title="Tela do celular">
      <Section title="Seções e ordem" first>
        <ol className="space-y-1.5">
          {m.sections.map((s, i) => (
            <li key={s.id} className={`flex items-center gap-2 rounded-tl-lg rounded-br-lg border border-base-300 px-3 py-2 ${s.on ? "bg-base-200/70" : ""}`}>
              <div className="min-w-0 flex-1">
                <Check label={SECTIONS[s.id].label} hint={SECTIONS[s.id].hint} checked={s.on} onChange={(on) => set({ sections: edit(m.sections, i, { on }) }, `on:${s.id}`)} />
              </div>
              <button type="button" className="btn btn-ghost btn-xs btn-square" aria-label={`Subir ${SECTIONS[s.id].label}`} disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp size={14} />
              </button>
              <button type="button" className="btn btn-ghost btn-xs btn-square" aria-label={`Descer ${SECTIONS[s.id].label}`} disabled={i === m.sections.length - 1} onClick={() => move(i, 1)}>
                <ArrowDown size={14} />
              </button>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Organização">
        <div className="space-y-4">
          <Segmented
            label="Navegação"
            value={m.nav}
            options={[
              { id: "scroll", label: "Tudo numa página" },
              { id: "tabs", label: "Abas embaixo" },
            ]}
            onChange={(v) => set({ nav: v })}
          />
          <div>
            <p className="mb-1.5 text-sm font-medium">Lista da classificação</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {(Object.keys(MOBILE_LISTS) as MobileList[]).map((k) => (
                <Choice key={k} active={m.list === k} onClick={() => set({ list: k })} label={MOBILE_LISTS[k].label} hint={MOBILE_LISTS[k].hint} />
              ))}
            </div>
          </div>
          <Check label="Comemorar nota nova no celular" checked={m.celebrate} onChange={(v) => set({ celebrate: v })} />
        </div>
      </Section>

      <Section title="Textos">
        <div className="space-y-3">
          <TextField label="Título" hint="Vazio usa o nome do evento" max={60} value={m.title} onChange={(v) => set({ title: v })} />
          <label className="block">
            <span className="text-sm font-medium">Boas-vindas</span>
            <textarea rows={4} maxLength={600} value={m.welcome} onChange={(e) => set({ welcome: e.target.value })} placeholder={"Abertura às 9h no ginásio.\nAlmoço das 12h às 13h."} className="textarea textarea-bordered mt-1 w-full" />
            {m.welcome && !m.sections.find((s) => s.id === "welcome")?.on && <span className="mt-1 block text-xs text-base-content/70">Ligue a seção Boas-vindas para o texto aparecer.</span>}
          </label>
        </div>
      </Section>

      <Section title={`Links (${m.links.length} de ${MAX_LINKS})`}>
        <ul className="space-y-3">
          {m.links.map((l, i) => (
            <li key={i} className="flex items-end gap-2">
              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                <TextField label="Texto do botão" max={40} value={l.label} onChange={(v) => set({ links: edit(m.links, i, { label: v }) }, `link${i}`)} />
                <TextField url label="Link" placeholder="https://…" value={l.url} onChange={(v) => set({ links: edit(m.links, i, { url: v }) }, `link${i}u`)} />
              </div>
              <button type="button" className="btn btn-ghost btn-sm btn-square text-error" aria-label={`Apagar link ${l.label || i + 1}`} onClick={() => set({ links: without(m.links, i) }, "link-")}>
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="btn btn-sm mt-3"
          disabled={m.links.length >= MAX_LINKS}
          onClick={() => set({ links: [...m.links, { label: "", url: "" }], sections: m.sections.map((s) => (s.id === "links" ? { ...s, on: true } : s)) }, "link+")}
        >
          <Plus size={14} /> Adicionar link
        </button>
      </Section>

      <Section title={`Patrocinadores (${m.sponsors.length} de ${MAX_SPONSORS})`}>
        <ul className="space-y-4">
          {m.sponsors.map((p, i) => (
            <li key={i} className="flex items-end gap-2">
              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-3">
                <TextField label="Nome" max={60} value={p.name} onChange={(v) => set({ sponsors: edit(m.sponsors, i, { name: v }) }, `sp${i}n`)} />
                <TextField url label="Link do logo" placeholder="https://…/logo.png" value={p.image} onChange={(v) => set({ sponsors: edit(m.sponsors, i, { image: v }) }, `sp${i}i`)} />
                <TextField url label="Site (opcional)" placeholder="https://…" value={p.url} onChange={(v) => set({ sponsors: edit(m.sponsors, i, { url: v }) }, `sp${i}u`)} />
              </div>
              <button type="button" className="btn btn-ghost btn-sm btn-square text-error" aria-label={`Apagar patrocinador ${p.name || i + 1}`} onClick={() => set({ sponsors: without(m.sponsors, i) }, "sp-")}>
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="btn btn-sm mt-3"
          disabled={m.sponsors.length >= MAX_SPONSORS}
          onClick={() => set({ sponsors: [...m.sponsors, { name: "", image: "", url: "" }], sections: m.sections.map((s) => (s.id === "sponsors" ? { ...s, on: true } : s)) }, "sp+")}
        >
          <Plus size={14} /> Adicionar patrocinador
        </button>
      </Section>

      <Section title="Visual do celular">
        <div className="space-y-4">
          <Segmented
            label="Cores, fundo e fontes"
            value={m.look}
            options={[
              { id: "tv", label: "Igual ao telão" },
              { id: "own", label: "Próprio do celular" },
            ]}
            onChange={(v) => set({ look: v, theme: v === "own" && !m.theme ? { ...theme, mobile: undefined, logoUrl: null } : m.theme })}
          />
          <Check label="Mostrar logo no topo" checked={m.showLogo} onChange={(v) => set({ showLogo: v })} />
        </div>
        {m.look === "own" && m.theme && (
          <div className="mt-6 border-t border-base-300 pt-5">
            <LookEditor scope="mobile" theme={m.theme} onChange={(t, tag) => set({ theme: t }, `look:${tag}`)} />
          </div>
        )}
      </Section>
    </Panel>
  );
}
