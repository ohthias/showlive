"use client";

import { useEffect, useMemo, useState } from "react";
import { composePreview } from "@/lib/page/compose";
import type { PageConfig } from "@/lib/page/page";
import type { PublicEvent } from "@/lib/page/store";
import { EventLanding } from "./EventLanding";

export const PREVIEW_MESSAGE = "showlive:pagina";

export function PagePreview({ data, config }: { data: PublicEvent; config: PageConfig }) {
  const [draft, setDraft] = useState(config);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.source === window.parent && e.data?.type === PREVIEW_MESSAGE) setDraft(e.data.config);
    };
    window.addEventListener("message", on);
    if (window.parent !== window) window.parent.postMessage({ type: `${PREVIEW_MESSAGE}:pronta` }, window.location.origin);
    return () => window.removeEventListener("message", on);
  }, []);
  // Links da prévia não navegam: o editor perderia o rascunho de vista.
  return (
    <div
      onClickCapture={(e) => {
        const a = (e.target as HTMLElement).closest("a");
        if (a && !a.getAttribute("href")?.startsWith("#")) e.preventDefault();
      }}
    >
      <EventLanding e={useMemo(() => composePreview(data, draft), [data, draft])} slug={null} />
    </div>
  );
}
