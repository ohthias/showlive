"use client";

import { useState } from "react";
import { Segmented, ToolInput } from "@/components/stage";
import { ARTS, type ArtId, type SpeechColors, type SpeechPrint } from "@/lib/speeches/speech";
import { SpeechArt } from "./SpeechArt";

const row = "flex flex-wrap items-center justify-between gap-2";

/** Arte, posição, papel e letra. Cada escolha já aparece na prévia. */
export function PrintOptions({ value, onChange, colors, event }: { value: SpeechPrint; onChange: (p: SpeechPrint) => void; colors: SpeechColors; event: string }) {
  const [link, setLink] = useState(value.image);
  const set = (p: Partial<SpeechPrint>) => onChange({ ...value, ...p });
  const okLink = /^https:\/\/[^\s"'()\\]+$/i.test(link);
  return (
    <div className="space-y-4 text-[13px]">
      <fieldset>
        <legend className="mb-1.5 text-xs font-medium text-base-content/70">Arte</legend>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-7 lg:grid-cols-4">
          {(Object.keys(ARTS) as ArtId[]).map((a) => (
            <button key={a} type="button" aria-pressed={value.art === a} onClick={() => set({ art: a })} className="group text-left">
              <span className={`block aspect-[148/210] overflow-hidden rounded-md border-2 bg-white ${value.art === a ? "border-primary" : "border-base-300 group-hover:border-base-content/40"}`}>
                {a === "image" ? (
                  value.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={value.image} alt="" className="size-full object-cover" />
                  ) : (
                    <span className="grid size-full place-items-center bg-base-200 px-1 text-center text-[11px] text-base-content/70">Cole o link abaixo</span>
                  )
                ) : (
                  <SpeechArt plain print={{ ...value, art: a }} colors={colors} event={event} title="" className="size-full" />
                )}
              </span>
              <span className="mt-0.5 block truncate text-xs">{ARTS[a]}</span>
            </button>
          ))}
        </div>
      </fieldset>
      {value.art === "image" && (
        <div>
          <ToolInput aria-label="Link da imagem" placeholder="https://… (retrato, proporção A5)" value={link} onChange={(e) => setLink(e.target.value)} onBlur={() => okLink && set({ image: link.trim() })} />
          <p className="mt-1 text-[11px] text-base-content/60">{link && !okLink ? "O link precisa começar com https://" : "Boa impressão pede pelo menos 1240 × 1748 pixels."}</p>
        </div>
      )}
      <div className={row}>
        <span>Onde fica a arte</span>
        <Segmented size="xs" label="Onde fica a arte" value={value.side} onChange={(side) => set({ side })} options={[{ value: "back", label: "No verso" }, { value: "behind", label: "Atrás do texto" }, { value: "none", label: "Sem arte" }]} />
      </div>
      <div className={row}>
        <span>Cores</span>
        <Segmented size="xs" label="Cores da arte" value={value.ink} onChange={(ink) => set({ ink })} options={[{ value: "event", label: "Do evento" }, { value: "light", label: "Fundo branco" }]} />
      </div>
      <div className={row}>
        <span>Letra</span>
        <Segmented size="xs" label="Tamanho da letra" value={String(value.size) as "12" | "14" | "16"} onChange={(s) => set({ size: Number(s) as SpeechPrint["size"] })} options={[{ value: "12", label: "Menor" }, { value: "14", label: "Média" }, { value: "16", label: "Maior" }]} />
      </div>
      <div className={row}>
        <span>Papel na impressora</span>
        <Segmented size="xs" label="Papel na impressora" value={value.paper} onChange={(paper) => set({ paper })} options={[{ value: "a5", label: "A5" }, { value: "a4", label: "2 por folha A4" }]} />
      </div>
    </div>
  );
}
