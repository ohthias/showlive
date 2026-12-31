"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Copy, Download, ExternalLink, Megaphone, Plus, Trash2 } from "lucide-react";
import { saveEventPage } from "@/app/actions/event-page";
import { Frame } from "@/components/creator/Preview";
import { QrCode } from "@/components/live/QrBadge";
import { cornerBtn, Panel } from "@/components/ui/brand";
import { useToast } from "@/components/ui/Toast";
import { PAGE_BLOCKS, PAGE_LIMITS, PAGE_SECTIONS, type PageConfig, type PageSection } from "@/lib/page/page";
import { PREVIEW_MESSAGE } from "./PagePreview";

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
  map,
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
  /** Situação da planta: não desenhada, só interna ou pública. */
  map: "none" | "internal" | "public";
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

  const frame = useRef<HTMLIFrameElement>(null);
  const draft = useRef(c);
  draft.current = c;
  useEffect(() => {
    const send = () => frame.current?.contentWindow?.postMessage({ type: PREVIEW_MESSAGE, config: draft.current }, window.location.origin);
    const on = (e: MessageEvent) => e.origin === window.location.origin && e.data?.type === `${PREVIEW_MESSAGE}:pronta` && send();
    window.addEventListener("message", on);
    send();
    return () => window.removeEventListener("message", on);
  }, [c]);
  useEffect(() => {
    if (!changed) return;
    const on = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", on);
    return () => window.removeEventListener("beforeunload", on);
  }, [changed]);

  const [notice, setNotice] = useState("");
  /** Aviso do dia sai na hora, sem esperar o resto da página ser salvo. */
  const postNotice = (notices: PageConfig["notices"], msg: string) =>
    start(async () => {
      try {
        const r = await saveEventPage(eventId, { published, config: { ...base, notices } });
        if (!r.ok) return addToast(r.error, "error", 6000);
        setBase((b) => ({ ...b, notices }));
        set({ notices });
        setNotice("");
        addToast(msg, "success");
        router.refresh();
      } catch {
        addToast("Sem conexão com o servidor. O aviso não foi publicado.", "error");
      }
    });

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
    prizes: "Vem de Premiação, em Prêmios.",
    winners: "Ligue depois da cerimônia.",
    result: "Deixe para ligar depois da premiação, se houver uma.",
  };

  const swap = (i: number, dir: -1 | 1) => {
    const order = [...c.order];
    [order[i], order[i + dir]] = [order[i + dir], order[i]];
    set({ order });
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 space-y-6">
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

      <Panel title="Avisos do dia">
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const text = notice.trim();
            if (text) postNotice([{ id: crypto.randomUUID(), text, at: Date.now() }, ...base.notices].slice(0, PAGE_LIMITS.notices), published ? "Aviso publicado na página." : "Aviso salvo. Ele aparece quando a página estiver no ar.");
          }}
        >
          <input aria-label="Novo aviso" maxLength={240} placeholder="Ex.: o almoço começa às 12h30, no pátio" className="input input-bordered min-w-0 flex-1 basis-60" value={notice} onChange={(e) => setNotice(e.target.value)} />
          <button className={`btn btn-primary min-h-11 ${cornerBtn}`} disabled={pending || !notice.trim()}>
            <Megaphone size={16} aria-hidden /> Publicar aviso
          </button>
        </form>
        {base.notices.length > 0 && (
          <ul className="mt-3 divide-y divide-base-300">
            {base.notices.map((n) => (
              <li key={n.id} className="flex items-center gap-3 py-1.5">
                <span className="min-w-0 flex-1 break-words text-sm">{n.text}</span>
                <button type="button" className="btn btn-ghost btn-square" aria-label={`Tirar aviso: ${n.text}`} disabled={pending} onClick={() => postNotice(base.notices.filter((x) => x.id !== n.id), "Aviso retirado.")}>
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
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

        <Panel title="Bom saber">
          <ul className="space-y-3">
            {c.info.map((x, i) => (
              <li key={i} className="flex gap-2">
                <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_1.6fr]">
                  <input aria-label={`Assunto ${i + 1}`} placeholder="Estacionamento" maxLength={60} className="input input-bordered w-full" value={x.label} onChange={(e) => set({ info: c.info.map((y, k) => (k === i ? { ...y, label: e.target.value } : y)) })} />
                  <input aria-label={`Informação ${i + 1}`} placeholder="Gratuito, entrada pela rua de trás" maxLength={400} className="input input-bordered w-full" value={x.text} onChange={(e) => set({ info: c.info.map((y, k) => (k === i ? { ...y, text: e.target.value } : y)) })} />
                </div>
                <button type="button" className="btn btn-ghost btn-square text-error" aria-label={`Tirar informação ${i + 1}`} onClick={() => set({ info: c.info.filter((_, k) => k !== i) })}>
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-outline btn-sm mt-3 min-h-11" disabled={c.info.length >= PAGE_LIMITS.info} onClick={() => set({ info: [...c.info, { label: "", text: "" }] })}>
            <Plus size={14} aria-hidden /> Informação
          </button>
        </Panel>

        <Panel title="Fotos">
          <ul className="space-y-3">
            {c.gallery.map((x, i) => (
              <li key={i} className="flex gap-2">
                <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_1.6fr]">
                  <input aria-label={`Descrição da foto ${i + 1}`} placeholder="O que a foto mostra" maxLength={160} className="input input-bordered w-full" value={x.alt} onChange={(e) => set({ gallery: c.gallery.map((y, k) => (k === i ? { ...y, alt: e.target.value } : y)) })} />
                  <input aria-label={`Endereço da foto ${i + 1}`} placeholder="https://" maxLength={500} type="url" className="input input-bordered w-full" value={x.url} onChange={(e) => set({ gallery: c.gallery.map((y, k) => (k === i ? { ...y, url: e.target.value } : y)) })} />
                </div>
                <button type="button" className="btn btn-ghost btn-square text-error" aria-label={`Tirar foto ${i + 1}`} onClick={() => set({ gallery: c.gallery.filter((_, k) => k !== i) })}>
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-outline btn-sm mt-3 min-h-11" disabled={c.gallery.length >= PAGE_LIMITS.gallery} onClick={() => set({ gallery: [...c.gallery, { url: "", alt: "" }] })}>
            <Plus size={14} aria-hidden /> Foto
          </button>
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

        <Panel title="Ordem dos blocos">
          <p className="mb-2 text-sm text-base-content/70">Um bloco sem conteúdo não aparece.</p>
          <ol className="divide-y divide-base-300">
            {c.order.map((b, i) => (
              <li key={b} className="flex items-center gap-2 py-1">
                <span className="min-w-0 flex-1 text-sm font-medium">
                  {PAGE_BLOCKS[b]}
                  {b === "map" && map !== "public" && (
                    <Link href={`/hub/${eventId}/planta`} className="link ml-2 font-normal">
                      {map === "none" ? "Desenhar a planta" : "Tornar a planta pública"}
                    </Link>
                  )}
                </span>
                <button type="button" className="btn btn-ghost btn-square" aria-label={`Subir ${PAGE_BLOCKS[b]}`} disabled={!i} onClick={() => swap(i, -1)}>
                  <ArrowUp size={16} />
                </button>
                <button type="button" className="btn btn-ghost btn-square" aria-label={`Descer ${PAGE_BLOCKS[b]}`} disabled={i === c.order.length - 1} onClick={() => swap(i, 1)}>
                  <ArrowDown size={16} />
                </button>
              </li>
            ))}
          </ol>
        </Panel>

        <button className={`btn min-h-11 ${changed ? `btn-primary ${cornerBtn}` : "btn-outline"}`} disabled={pending || !changed}>
          {changed ? "Salvar página" : "Tudo salvo"}
        </button>
      </form>
      </div>
      <aside aria-label="Prévia" className="min-w-0 xl:sticky xl:top-24 xl:self-start">
        <h2 className="mb-2 font-bold">Como fica no celular</h2>
        <div className="mx-auto w-full max-w-[300px] rounded-[2.2rem] border border-base-300 bg-neutral p-2">
          <Frame src={`/hub/${eventId}/pagina/previa`} title="Prévia da página do evento" w={390} h={800} frameRef={frame} className="rounded-[1.7rem]" />
        </div>
        <p className="mt-2 text-center text-xs text-base-content/70">Acompanha o que você escreve, antes de salvar.</p>
      </aside>
    </div>
  );
}
