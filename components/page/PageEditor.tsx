"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Download, ExternalLink, Plus, Trash2 } from "lucide-react";
import { saveEventPage } from "@/app/actions/event-page";
import { QrCode } from "@/components/live/QrBadge";
import { cornerBtn, Panel } from "@/components/ui/brand";
import { useToast } from "@/components/ui/Toast";
import { PAGE_LIMITS, PAGE_SECTIONS, type PageConfig, type PageSection } from "@/lib/page/page";

export function PageEditor({
  eventId,
  eventName,
  slug,
  published,
  saved,
  site,
  conductOn,
  sponsors,
  hasWhen,
}: {
  eventId: string;
  eventName: string;
  slug: string | null;
  published: boolean;
  saved: PageConfig;
  site: string;
  conductOn: boolean;
  sponsors: number;
  hasWhen: boolean;
}) {
  const [c, setC] = useState(saved);
  // O último conteúdo salvo daqui: o banco devolve as chaves em outra ordem.
  const [base, setBase] = useState(saved);
  const [pending, start] = useTransition();
  const { addToast } = useToast();
  const router = useRouter();
  const set = (p: Partial<PageConfig>) => setC((x) => ({ ...x, ...p }));
  const url = `${site || (typeof window === "undefined" ? "" : window.location.origin)}/evento/${slug}`;
  const changed = JSON.stringify(c) !== JSON.stringify(base);

  const save = (on: boolean, msg: string) =>
    start(async () => {
      try {
        const r = await saveEventPage(eventId, { published: on, config: c });
        if (!r.ok) return addToast(r.error, "error", 6000);
        setBase(c);
        addToast(msg, "success");
        router.refresh();
      } catch {
        addToast("Sem conexão com o servidor. Nada foi alterado.", "error");
      }
    });
  const downloadQr = async () => {
    const { default: QRCode } = await import("qrcode");
    const svg = await QRCode.toString(url, { type: "svg", margin: 2, errorCorrectionLevel: "M" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    a.download = `${eventName} - QR.svg`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const input = (
    label: string,
    key: "tagline" | "cover" | "coverAlt" | "mapUrl" | "organizer" | "contact",
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
    hint?: string,
  ) => (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <input {...props} value={c[key] ?? ""} onChange={(e) => set({ [key]: e.target.value })} className="input input-bordered mt-1 w-full" />
      {hint && <span className="mt-1 block text-xs text-base-content/65">{hint}</span>}
    </label>
  );
  const note: Partial<Record<PageSection, string>> = {
    ...(conductOn ? {} : { conduct: "O código está desligado em Conduta: nada aparece." }),
    ...(sponsors ? {} : { sponsors: "Nenhum patrocinador no Creator: nada aparece." }),
    result: "Deixe para ligar depois da premiação, se houver uma.",
  };

  return (
    <div className="space-y-6">
      <Panel
        title={published ? "Página no ar" : "Página fora do ar"}
        action={
          published ? (
            <button
              type="button"
              className="btn btn-outline min-h-11"
              disabled={pending}
              onClick={() => save(false, "Página fora do ar. O endereço continua o mesmo.")}
            >
              Tirar do ar
            </button>
          ) : (
            <button type="button" className={`btn btn-primary min-h-11 ${cornerBtn}`} disabled={pending} onClick={() => save(true, "Página no ar.")}>
              Publicar
            </button>
          )
        }
      >
        {published && slug ? (
          <div className="flex flex-wrap items-center gap-5">
            <QrCode code="" path={`/evento/${slug}`} fg="#000000" bg="#ffffff" className="size-28 shrink-0 rounded-md bg-white p-2" />
            <div className="min-w-0 flex-1 basis-64 space-y-2">
              <input readOnly aria-label="Endereço da página" className="input input-bordered w-full" value={url} onFocus={(e) => e.target.select()} />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() =>
                    navigator.clipboard.writeText(url).then(
                      () => addToast("Endereço copiado.", "success"),
                      () => addToast("Selecione o endereço e copie.", "warning"),
                    )
                  }
                >
                  <Copy size={15} aria-hidden /> Copiar
                </button>
                <a href={url} target="_blank" rel="noreferrer" className="btn btn-outline">
                  <ExternalLink size={15} aria-hidden /> Abrir
                </a>
                <button type="button" className="btn btn-outline" onClick={downloadQr}>
                  <Download size={15} aria-hidden /> QR para cartaz
                </button>
              </div>
            </div>
          </div>
        ) : (
          <p className="max-w-prose text-sm text-base-content/70">
            Um endereço só, do convite ao resultado: antes do evento, mostra as informações e a inscrição; no dia, leva ao vivo; depois, ao resultado. Nome,
            data, local e cores vêm do evento.
          </p>
        )}
        {!hasWhen && (
          <p className="mt-4 text-sm">
            Falta a data ou o local.{" "}
            <Link href={`/hub/${eventId}/configuracoes`} className="link font-semibold">
              Preencher em Configurações
            </Link>
          </p>
        )}
      </Panel>

      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          save(published, published ? "Salvo. A página já mostra a mudança." : "Salvo.");
        }}
      >
        <Panel title="Conteúdo">
          <div className="space-y-4">
            {input("Frase de abertura", "tagline", { maxLength: 140, placeholder: "Ex.: Um sábado de robótica aberto a toda a cidade" })}
            <label className="block">
              <span className="text-sm font-medium">Sobre o evento</span>
              <textarea
                rows={6}
                maxLength={3000}
                value={c.about}
                onChange={(e) => set({ about: e.target.value })}
                className="textarea textarea-bordered mt-1 w-full"
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              {input("Imagem de capa", "cover", { type: "url", maxLength: 500, placeholder: "https://" }, "Link de uma foto ou cartaz que você pode usar.")}
              {input("Descrição da imagem", "coverAlt", { maxLength: 160 }, "Para quem usa leitor de tela.")}
              {input("Quem organiza", "organizer", { maxLength: 80 })}
              {input("Contato", "contact", { maxLength: 120, placeholder: "E-mail, telefone ou rede social" })}
            </div>
            {input("Link do mapa", "mapUrl", { type: "url", maxLength: 500, placeholder: "https://" })}
          </div>
        </Panel>

        <Panel title="Perguntas frequentes">
          <ul className="space-y-3">
            {c.faq.map((x, i) => (
              <li key={i} className="flex gap-2">
                <div className="min-w-0 flex-1 space-y-2">
                  <input
                    aria-label={`Pergunta ${i + 1}`}
                    placeholder="Pergunta"
                    maxLength={160}
                    className="input input-bordered w-full"
                    value={x.q}
                    onChange={(e) => set({ faq: c.faq.map((y, k) => (k === i ? { ...y, q: e.target.value } : y)) })}
                  />
                  <textarea
                    aria-label={`Resposta ${i + 1}`}
                    placeholder="Resposta"
                    rows={2}
                    maxLength={800}
                    className="textarea textarea-bordered w-full"
                    value={x.a}
                    onChange={(e) => set({ faq: c.faq.map((y, k) => (k === i ? { ...y, a: e.target.value } : y)) })}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-square text-error"
                  aria-label={`Tirar pergunta ${i + 1}`}
                  onClick={() => set({ faq: c.faq.filter((_, k) => k !== i) })}
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="btn btn-outline btn-sm mt-3"
            disabled={c.faq.length >= PAGE_LIMITS.faq}
            onClick={() => set({ faq: [...c.faq, { q: "", a: "" }] })}
          >
            <Plus size={14} aria-hidden /> Pergunta
          </button>
        </Panel>

        <Panel title="Links">
          <ul className="space-y-3">
            {c.links.map((x, i) => (
              <li key={i} className="flex gap-2">
                <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_1.6fr]">
                  <input
                    aria-label={`Nome do link ${i + 1}`}
                    placeholder="Regulamento"
                    maxLength={60}
                    className="input input-bordered w-full"
                    value={x.label}
                    onChange={(e) => set({ links: c.links.map((y, k) => (k === i ? { ...y, label: e.target.value } : y)) })}
                  />
                  <input
                    aria-label={`Endereço do link ${i + 1}`}
                    type="url"
                    placeholder="https://"
                    maxLength={500}
                    className="input input-bordered w-full"
                    value={x.url}
                    onChange={(e) => set({ links: c.links.map((y, k) => (k === i ? { ...y, url: e.target.value } : y)) })}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-square text-error"
                  aria-label={`Tirar link ${i + 1}`}
                  onClick={() => set({ links: c.links.filter((_, k) => k !== i) })}
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="btn btn-outline btn-sm mt-3"
            disabled={c.links.length >= PAGE_LIMITS.links}
            onClick={() => set({ links: [...c.links, { label: "", url: "" }] })}
          >
            <Plus size={14} aria-hidden /> Link
          </button>
        </Panel>

        <Panel title="O que mostrar">
          <ul className="divide-y divide-base-300">
            {(Object.keys(PAGE_SECTIONS) as PageSection[]).map((k) => (
              <li key={k}>
                <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 py-2">
                  <span>
                    <span className="block text-sm font-medium">{PAGE_SECTIONS[k].label}</span>
                    <span className="block text-xs text-base-content/65">
                      {PAGE_SECTIONS[k].hint} {note[k]}
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    className="toggle toggle-primary"
                    checked={c.show[k]}
                    onChange={(e) => set({ show: { ...c.show, [k]: e.target.checked } })}
                  />
                </label>
              </li>
            ))}
          </ul>
        </Panel>

        <button className={`btn min-h-11 ${changed ? `btn-primary ${cornerBtn}` : "btn-outline"}`} disabled={pending || !changed}>
          {changed ? "Salvar página" : "Tudo salvo"}
        </button>
      </form>
    </div>
  );
}
