"use client";

import Image from "next/image";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { Expand, Lightbulb, Search, X } from "lucide-react";
import { Bit } from "@/components/bit/Bit";
import { ChipGroup } from "@/components/stage/core/FormDialog";
import { AUDIENCES, GUIDE, matches, type Audience, type Feature, type GuideImage } from "@/lib/guide/features";

const audienceLabel = (f: Feature) => f.audience.map((a) => AUDIENCES.find((x) => x.id === a)!.label).join(", ");
const isPhone = (i: GuideImage) => i.height > i.width;

export function FeatureGuide() {
  const [query, setQuery] = useState("");
  const [audience, setAudience] = useState<Audience | "todos">("todos");
  const [active, setActive] = useState("");
  const [zoom, setZoom] = useState<GuideImage | null>(null);
  const q = useDeferredValue(query);
  const moments = GUIDE.map((m) => ({ ...m, features: m.features.filter((f) => matches(f, q, audience === "todos" ? null : audience)) })).filter((m) => m.features.length);
  const count = moments.reduce((n, m) => n + m.features.length, 0);
  const shown = moments.flatMap((m) => m.features.map((f) => f.id)).join();

  // Marca no índice o recurso que está sendo lido.
  useEffect(() => {
    const seen = new IntersectionObserver((list) => list.forEach((e) => e.isIntersecting && setActive(e.target.id)), { rootMargin: "-20% 0px -70% 0px" });
    shown.split(",").forEach((id) => {
      const el = id && document.getElementById(id);
      if (el) seen.observe(el);
    });
    return () => seen.disconnect();
  }, [shown]);

  const index = (
    <ol className="space-y-4">
      {moments.map((m) => (
        <li key={m.id}>
          <a href={`#${m.id}`} className="text-sm font-black hover:text-primary">
            {m.title}
          </a>
          <ol className="mt-1">
            {m.features.map((f) => (
              <li key={f.id}>
                <a
                  href={`#${f.id}`}
                  aria-current={active === f.id ? "location" : undefined}
                  className={`block rounded-sm py-1 text-sm transition-colors max-lg:py-2 ${active === f.id ? "font-semibold text-primary" : "text-base-content/70 hover:text-base-content"}`}
                >
                  {f.title}
                </a>
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="mx-auto max-w-7xl px-5 pb-24 sm:px-8">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-base-300 py-5">
        <label className="input input-bordered flex w-full items-center gap-2 sm:max-w-xs">
          <Search size={16} aria-hidden className="shrink-0 text-base-content/60" />
          <span className="sr-only">Buscar um recurso</span>
          <input type="search" className="min-w-0 grow" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ex.: atraso, inscrição, QR" />
        </label>
        <ChipGroup
          ariaLabel="Quem usa"
          value={audience}
          onChange={setAudience}
          options={[{ value: "todos" as const, label: "Todos" }, ...AUDIENCES.map((a) => ({ value: a.id, label: a.label }))]}
        />
        <p role="status" className="text-sm text-base-content/65">
          {count} {count === 1 ? "recurso" : "recursos"}
        </p>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 pt-8 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-14">
        <aside>
          <nav aria-label="Índice dos recursos" className="sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto pb-6 max-lg:hidden">
            {index}
          </nav>
          <details className="rounded-lg border border-base-300 px-4 lg:hidden">
            <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Índice dos recursos</summary>
            <nav aria-label="Índice dos recursos" className="pb-4">
              {index}
            </nav>
          </details>
        </aside>

        <div className="min-w-0 space-y-20">
          {moments.map((m) => (
            <section key={m.id} id={m.id} aria-labelledby={`${m.id}-titulo`} className="scroll-mt-20">
              <h2 id={`${m.id}-titulo`} className="stage-display text-4xl sm:text-5xl">
                {m.title}
              </h2>
              <p className="mt-2 text-lg text-base-content/70">{m.text}</p>
              <div className="mt-10 space-y-16">
                {m.features.map((f) => (
                  <FeatureBlock key={f.id} f={f} onZoom={setZoom} />
                ))}
              </div>
            </section>
          ))}
          {!count && (
            <div className="flex flex-wrap items-center gap-6 py-10">
              <Bit mood="pensando" size={96} />
              <div>
                <h2 className="text-xl font-black">Não achei nada com “{q.trim()}”</h2>
                <p className="mt-1 text-base-content/70">Tente outra palavra ou veja todos os recursos.</p>
                <button
                  type="button"
                  className="btn btn-outline btn-sm mt-3"
                  onClick={() => {
                    setQuery("");
                    setAudience("todos");
                  }}
                >
                  Ver todos
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      <Zoom image={zoom} onClose={() => setZoom(null)} />
    </div>
  );
}

function FeatureBlock({ f, onZoom }: { f: Feature; onZoom: (i: GuideImage) => void }) {
  // Tela de celular fica ao lado do texto; tela larga, acima dele.
  const phones = f.images.filter(isPhone);
  const wide = f.images.filter((i) => !isPhone(i));
  return (
    <article id={f.id} aria-labelledby={`${f.id}-titulo`} className="scroll-mt-20">
      <h3 id={`${f.id}-titulo`} className="text-2xl font-black tracking-tight sm:text-3xl">
        {f.title}
      </h3>
      <p className="mt-2 max-w-2xl text-base leading-relaxed text-base-content/75 [text-wrap:pretty]">{f.text}</p>
      {wide.map((i) => (
        <Shot key={i.src} image={i} onZoom={onZoom} className="mt-5 w-full" sizes="(min-width: 1280px) 900px, (min-width: 1024px) 68vw, 92vw" />
      ))}
      <div className={`mt-6 grid gap-8 ${phones.length ? "md:grid-cols-[auto_minmax(0,1fr)] md:gap-10" : ""}`}>
        {phones.length > 0 && (
          <div className="flex gap-4">
            {phones.map((i) => (
              <Shot key={i.src} image={i} onZoom={onZoom} className="w-1/2 max-w-56 md:w-52" sizes="224px" />
            ))}
          </div>
        )}
        <div className={phones.length ? "" : "grid gap-8 md:grid-cols-[minmax(0,1fr)_15rem] md:gap-10"}>
          <div>
            <h4 className="font-bold">Como usar</h4>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 leading-relaxed marker:font-bold marker:text-primary">
              {f.steps.map((s) => (
                <li key={s} className="pl-1">
                  {s}
                </li>
              ))}
            </ol>
            {f.tip && (
              <p className="mt-4 flex max-w-2xl items-start gap-2.5 rounded-lg bg-base-200/70 p-3 text-sm leading-relaxed">
                <Lightbulb size={17} aria-hidden className="mt-0.5 shrink-0" /> {f.tip}
              </p>
            )}
          </div>
          <dl className={`space-y-3 text-sm ${phones.length ? "mt-6" : ""}`}>
            <div>
              <dt className="text-base-content/65">Onde fica</dt>
              <dd className="font-semibold [overflow-wrap:anywhere]">{f.where}</dd>
            </div>
            <div>
              <dt className="text-base-content/65">Quem usa</dt>
              <dd className="font-semibold">{audienceLabel(f)}</dd>
            </div>
          </dl>
        </div>
      </div>
    </article>
  );
}

function Shot({ image, onZoom, className, sizes }: { image: GuideImage; onZoom: (i: GuideImage) => void; className: string; sizes: string }) {
  return (
    <button
      type="button"
      onClick={() => onZoom(image)}
      aria-label={`Ampliar imagem: ${image.alt}`}
      className={`group relative block overflow-hidden rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border border-base-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${className}`}
    >
      <Image {...image} sizes={sizes} className="block h-auto w-full" />
      <span aria-hidden className="absolute bottom-2 right-2 grid size-9 place-items-center rounded-lg bg-black/70 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        <Expand size={16} />
      </span>
    </button>
  );
}

function Zoom({ image, onClose }: { image: GuideImage | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (image) ref.current?.showModal();
  }, [image]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      aria-label={image?.alt}
      className="m-auto max-h-[94dvh] max-w-[94vw] overflow-auto rounded-tl-2xl rounded-br-2xl bg-base-100 p-0 backdrop:bg-black/75"
    >
      {image && (
        <>
          <form method="dialog" className="sticky top-0 z-10 flex h-0 justify-end">
            <button className="btn btn-neutral btn-square m-2" aria-label="Fechar">
              <X size={18} />
            </button>
          </form>
          <Image {...image} sizes="94vw" className={isPhone(image) ? "h-[90dvh] w-auto" : "h-auto w-full"} />
        </>
      )}
    </dialog>
  );
}
