"use client";

import { useEffect, useState } from "react";

/** QR com o link do evento. Ocupa o tamanho que `className` der. */
export function QrCode({ code, path = `/e/${code}`, fg, bg, className = "size-24" }: { code: string; path?: string; fg: string; bg: string; className?: string }) {
  const [svg, setSvg] = useState("");
  const url = typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
  useEffect(() => {
    let active = true;
    // A biblioteca só é baixada quando há um QR na tela.
    import("qrcode")
      .then(({ default: QRCode }) =>
        QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: fg, light: bg } }),
      )
      .then((next) => active && setSvg(next))
      .catch(() => active && setSvg(""));
    return () => {
      active = false;
    };
  }, [url, fg, bg]);
  if (!svg) return null;
  return <div className={`[&>svg]:size-full ${className}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** Canto do telão: QR com o link do evento para o público acompanhar no celular. */
export function QrBadge({ code, fg, bg }: { code: string; fg: string; bg: string }) {
  return (
    <div className="hidden items-center gap-3 rounded-tl-2xl rounded-br-2xl p-3 shadow-lg md:flex" style={{ background: bg, color: fg }}>
      <QrCode code={code} fg={fg} bg={bg} />
      <div className="max-w-[9rem]">
        <p className="text-sm font-black leading-tight">Acompanhe no celular</p>
        <p className="mt-1 font-mono text-xs font-bold tracking-[0.2em] opacity-70">{code}</p>
      </div>
    </div>
  );
}
