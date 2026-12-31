"use client";

import { useEffect, useRef, useState } from "react";

/** Página real (/hub/:id/previa) em tamanho real, reduzida para caber na caixa. */
export function Frame({ src, title, w, h, frameRef, className, children }: { src: string; title: string; w: number; h: number; frameRef: React.Ref<HTMLIFrameElement>; className: string; children?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.3);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / w));
    ro.observe(el);
    return () => ro.disconnect();
  }, [w]);
  return (
    <div ref={box} className={`relative w-full overflow-hidden bg-black ${className}`} style={{ aspectRatio: `${w} / ${h}` }}>
      <iframe ref={frameRef} src={src} title={title} tabIndex={-1} className="absolute left-0 top-0 origin-top-left border-0" style={{ width: w, height: h, transform: `scale(${scale})` }} />
      {children}
    </div>
  );
}

export function TvPreview({ eventId, frameRef, children }: { eventId: string; frameRef: React.Ref<HTMLIFrameElement>; children?: React.ReactNode }) {
  return (
    <Frame src={`/hub/${eventId}/previa`} title="Prévia do telão" w={1600} h={900} frameRef={frameRef} className="rounded-tl-xl rounded-br-xl border border-base-300">
      {/* Sem `children` a prévia é só para olhar: um clique não deve rolar nem navegar o telão. */}
      <div className="absolute inset-0">{children}</div>
    </Frame>
  );
}

/** Celular: dá para rolar e tocar, como o visitante faria. */
export function PhonePreview({ eventId, frameRef }: { eventId: string; frameRef: React.Ref<HTMLIFrameElement> }) {
  return (
    <div className="mx-auto w-full max-w-[300px] rounded-[2.2rem] border border-base-300 bg-neutral p-2 shadow-lg">
      <Frame src={`/hub/${eventId}/previa`} title="Prévia do celular" w={390} h={800} frameRef={frameRef} className="rounded-[1.7rem]" />
    </div>
  );
}
