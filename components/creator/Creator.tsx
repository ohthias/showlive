"use client";

import "@/components/live/tv-fonts";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ExternalLink, Radio, Redo2, Repeat, Save, Undo2 } from "lucide-react";
import { publishCreator, setLiveScene, setRotation, type CreatorState } from "@/app/actions/creator";
import { Panel } from "@/components/ui/brand";
import { useToast } from "@/components/ui/Toast";
import { arrowNav } from "@/lib/a11y/keyboard";
import type { LiveSettings } from "@/lib/live/live-types";
import { defaultScene, rotationScenes, sceneAt, type Scene, type ScenesState } from "@/lib/live/scenes";
import { resolveTvStyle } from "@/lib/live/themes";
import { BlockCanvas } from "./BlockCanvas";
import { DisplayPanel } from "./DisplayPanel";
import { LookEditor } from "./LookEditor";
import { MobilePanel } from "./MobilePanel";
import { PhonePreview, TvPreview } from "./Preview";
import { SceneEditor } from "./SceneEditor";
import { ScenesPanel } from "./ScenesPanel";
import { TABS, type TabId } from "./tabs";
import { TransitionsPanel } from "./TransitionsPanel";
import { useHistory } from "./useHistory";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** No ar e rodízio são ações imediatas, fora do rascunho. */
const strip = ({ activeId: _a, rotation: _r, ...rest }: ScenesState) => rest;
const PARTS = ["theme", "mobile", "scenes"] as const;
const differs = (k: (typeof PARTS)[number], a: CreatorState, b: CreatorState) => (k === "scenes" ? !same(strip(a.scenes), strip(b.scenes)) : !same(a[k], b[k]));

/** Cena só para mostrar a transição quando o evento ainda não tem cenas. */
const DEMO: Scene = { ...defaultScene("title", "demo0"), title: "Transição", subtitle: "Assim a próxima cena entra", showQr: "off" };

/**
 * Creator: tudo o que o público vê, num lugar só. As abas mexem num único
 * rascunho; a prévia mostra o rascunho na página real e nada muda para o
 * público até Publicar.
 */
export function Creator({
  eventId,
  eventName,
  code,
  live,
  settings,
  initial,
  initialTab,
}: {
  eventId: string;
  eventName: string;
  code: string | null;
  live: boolean;
  settings: LiveSettings;
  initial: CreatorState;
  initialTab: TabId;
}) {
  const { now: draft, set, undo, redo, replace, canUndo, canRedo } = useHistory(initial);
  const [saved, setSaved] = useState(initial);
  const [tab, setTab] = useState<TabId>(initialTab);
  const [sceneId, setSceneId] = useState<string>(initial.scenes.activeId ?? "auto");
  const [blockId, setBlockId] = useState<string | null>(null);
  const [demo, setDemo] = useState(0);
  const [pending, start] = useTransition();
  const { addToast } = useToast();

  const dirtyParts = PARTS.filter((k) => differs(k, draft, saved));
  const dirty = dirtyParts.length > 0;

  /* A página recarrega os dados depois de cada ação. O que não foi mexido aqui
     acompanha; o que está em edição guarda a base antiga, e o servidor recusa
     a publicação se alguém tiver mudado a mesma parte. */
  const seen = useRef(initial);
  useEffect(() => {
    if (same(seen.current, initial)) return;
    seen.current = initial;
    const keep = Object.fromEntries(PARTS.filter((k) => differs(k, draft, saved)).map((k) => [k, true]));
    const merge = (cur: CreatorState): CreatorState => ({
      theme: keep.theme ? cur.theme : initial.theme,
      mobile: keep.mobile ? cur.mobile : initial.mobile,
      scenes: keep.scenes ? { ...cur.scenes, activeId: initial.scenes.activeId, rotation: initial.scenes.rotation } : initial.scenes,
    });
    setSaved(merge);
    replace(merge);
  }, [initial, draft, saved, replace]);

  useEffect(() => {
    if (!dirty) return;
    const on = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", on);
    return () => window.removeEventListener("beforeunload", on);
  }, [dirty]);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z") return;
      // Dentro de um campo de texto, o desfazer é o do próprio navegador.
      if ((e.target as HTMLElement).closest?.("textarea, input:not([type=range]):not([type=checkbox]):not([type=color])")) return;
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [undo, redo]);

  /* ------------------------------------------------------ edição */
  const { theme, mobile, scenes } = draft;
  const setScenes = useCallback((next: ScenesState, tag: string) => set((d) => ({ ...d, scenes: next }), tag), [set]);
  const scene = scenes.items.find((s) => s.id === sceneId) ?? null;
  const setScene = (s: Scene, tag: string) => setScenes({ ...scenes, items: scenes.items.map((x) => (x.id === s.id ? s : x)) }, tag);
  const pickScene = (id: string) => {
    setSceneId(id);
    setBlockId(null);
  };

  /* ------------------------------------------------------ prévia */
  const previewScene: Scene | null = useMemo(() => {
    if (tab === "cenas") return scene;
    if (tab === "transicoes") {
      const list = scenes.items.length >= 2 ? scenes.items : [null, scenes.items[0] ?? DEMO];
      const s = list[demo % list.length];
      // O teste mostra a transição padrão, não a própria de cada cena.
      return s && { ...s, transition: "default" as const };
    }
    return null;
  }, [tab, scene, scenes.items, demo]);

  const tv = useRef<HTMLIFrameElement>(null);
  const phone = useRef<HTMLIFrameElement>(null);
  const message = useMemo(() => ({ type: "showlive:draft", theme, mobile, scenes, scene: previewScene }), [theme, mobile, scenes, previewScene]);
  const push = useCallback(() => {
    for (const f of [tv.current, phone.current]) f?.contentWindow?.postMessage(message, window.location.origin);
  }, [message]);
  useEffect(push, [push, tab]);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.data?.type === "showlive:preview-ready") push();
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, [push]);
  // As opções de Exibição são gravadas na hora: a prévia recarrega com elas.
  const frameKey = JSON.stringify({ ...settings, scenes: null });

  /* ------------------------------------------------------ gravar */
  const publish = (goLive?: string) =>
    start(async () => {
      const pickParts = (s: CreatorState) => Object.fromEntries(dirtyParts.map((k) => [k, s[k]])) as Partial<CreatorState>;
      const r = await publishCreator(eventId, pickParts(draft), pickParts(saved), goLive ? { sceneId: goLive } : undefined);
      if (!r.ok) return addToast(r.error, "error", 6000);
      seen.current = r.data;
      setSaved(r.data);
      replace(() => r.data);
      addToast(goLive ? "Publicado. A cena está no telão." : "Publicado.", "success");
    });

  /** Colocar no ar uma cena com mudanças pendentes publica o rascunho junto. */
  const sceneDirty = !!scene && dirtyParts.includes("scenes");

  const applyLive = (next: ScenesState, text: string) => {
    const merge = (s: CreatorState) => ({ ...s, scenes: { ...s.scenes, activeId: next.activeId, rotation: next.rotation } });
    setSaved(merge);
    replace(merge);
    addToast(text, "success");
  };
  const cut = () =>
    start(async () => {
      if (scene && sceneDirty) return publish(scene.id);
      const r = await setLiveScene(eventId, scene?.id ?? null);
      if (!r.ok) return addToast(r.error, "error");
      applyLive(r.data, scene ? `“${scene.name}” está no telão.` : "Telão no modo automático.");
    });
  const rotate = () =>
    start(async () => {
      const r = await setRotation(eventId, !saved.scenes.rotation.on);
      if (!r.ok) return addToast(r.error, "error");
      applyLive(r.data, r.data.rotation.on ? "Rodízio ligado." : "Rodízio desligado.");
    });

  const rotating = saved.scenes.rotation.on;
  const onAirScene = rotating ? null : sceneAt(saved.scenes, 0).scene;
  const onAir = rotating ? null : (onAirScene?.id ?? "auto");
  const isOnAir = onAir === (scene?.id ?? "auto");
  const canRotate = rotationScenes(saved.scenes).length >= 2;

  const tvPanel = (
    <Panel
      kicker="/ PRÉVIA DO TELÃO"
      title={tab === "cenas" ? (scene ? scene.name || "Sem nome" : "Automática") : "Telão"}
      action={
        <a href={code ? `/e/${code}` : `/hub/${eventId}/previa`} target="_blank" className="btn btn-ghost btn-xs">
          Abrir <ExternalLink size={12} />
        </a>
      }
    >
      <TvPreview key={`tv-${frameKey}`} eventId={eventId} frameRef={tv}>
        {tab === "cenas" && scene?.layout === "free" && (
          <BlockCanvas
            blocks={scene.blocks}
            selected={blockId}
            onSelect={setBlockId}
            onChange={(b, tag) => setScene({ ...scene, blocks: scene.blocks.map((x) => (x.id === b.id ? b : x)) }, tag)}
            onRemove={(id) => {
              setScene({ ...scene, blocks: scene.blocks.filter((x) => x.id !== id) }, `apagar:${id}`);
              setBlockId(null);
            }}
          />
        )}
      </TvPreview>
      {tab === "cenas" && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-error btn-sm" disabled={pending || (isOnAir && !sceneDirty)} onClick={cut}>
            <Radio size={14} /> {isOnAir ? (sceneDirty ? "Atualizar no telão" : "Já está no ar") : sceneDirty ? "Publicar e colocar no ar" : "Colocar no ar"}
          </button>
          <button type="button" className={`btn btn-sm ${rotating ? "btn-error" : "btn-outline"}`} aria-pressed={rotating} disabled={pending || (!rotating && !canRotate)} onClick={rotate}>
            <Repeat size={14} /> {rotating ? "Parar rodízio" : "Ligar rodízio"}
          </button>
          <p className="text-xs text-base-content/70">
            {rotating
              ? "Rodízio no ar: as cenas marcadas trocam sozinhas."
              : !canRotate
                ? "O rodízio precisa de 2 cenas publicadas."
                : live
                  ? "Muda na hora em todos os telões abertos."
                  : "O evento está fora do ar: vale quando ele entrar."}
          </p>
        </div>
      )}
    </Panel>
  );
  const phonePanel = (
    <Panel kicker="/ PRÉVIA DO CELULAR" title="Visitante">
      <PhonePreview key={`cel-${frameKey}`} eventId={eventId} frameRef={phone} />
    </Panel>
  );

  return (
    <div className="space-y-5">
      <div className="sticky top-[6.75rem] z-20 flex flex-wrap items-center gap-2 rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border border-base-300 bg-base-100 p-2 shadow-sm lg:top-16">
        <div role="tablist" aria-label="Partes do Creator" onKeyDown={arrowNav} className="no-scrollbar flex min-w-0 flex-1 basis-full gap-1 overflow-x-auto sm:basis-0">
          {TABS.map((t) => (
            <button
              key={t.id}
              id={`aba-${t.id}`}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              aria-controls="creator-painel"
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => {
                setTab(t.id);
                window.history.replaceState(null, "", `?aba=${t.id}`);
              }}
              className={`min-h-9 shrink-0 cursor-pointer rounded-md px-3 text-sm font-semibold transition-colors ${tab === t.id ? "bg-base-content text-base-100" : "hover:bg-base-200"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <span className="text-xs text-base-content/70" role="status">
            {dirty ? "Rascunho não publicado" : "Tudo publicado"}
          </span>
          <button type="button" className="btn btn-ghost btn-sm btn-square" disabled={!canUndo} onClick={undo} aria-label="Desfazer" title="Desfazer (Ctrl+Z)">
            <Undo2 size={16} />
          </button>
          <button type="button" className="btn btn-ghost btn-sm btn-square" disabled={!canRedo} onClick={redo} aria-label="Refazer" title="Refazer (Ctrl+Shift+Z)">
            <Redo2 size={16} />
          </button>
          <button type="button" className="btn btn-primary btn-sm" disabled={!dirty || pending} onClick={() => publish()}>
            {pending ? <span className="loading loading-spinner loading-xs" /> : <Save size={14} />} Publicar
          </button>
        </div>
      </div>

      <div id="creator-painel" role="tabpanel" aria-labelledby={`aba-${tab}`} aria-label={`${TABS.find((t) => t.id === tab)?.label} de ${eventName}`}>
        {tab === "cenas" ? (
          <div className="space-y-5">
            <ScenesPanel scenes={scenes} onAir={onAir} selected={scene?.id ?? "auto"} onSelect={pickScene} onChange={setScenes} />
            {tvPanel}
            {scene ? (
              <Panel kicker="/ EDITAR CENA" title={scene.name || "Sem nome"}>
                <SceneEditor scene={scene} theme={theme} onChange={setScene} block={blockId} onBlock={setBlockId} />
              </Panel>
            ) : (
              <p className="px-1 text-sm text-base-content/70">A cena automática mostra a classificação em páginas, com o visual do evento. Crie uma cena nova para montar outra tela.</p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
            <div className="order-2 min-w-0 xl:order-1">
              {tab === "visual" && (
                <Panel kicker="/ EVENTO" title="Visual do evento">
                  <LookEditor scope="event" theme={theme} onChange={(t, tag) => set((d) => ({ ...d, theme: t }), `visual:${tag}`)} />
                </Panel>
              )}
              {tab === "transicoes" && <TransitionsPanel scenes={scenes} motionOff={resolveTvStyle(theme).motion === "off"} onChange={setScenes} onTest={() => setDemo((n) => n + 1)} />}
              {tab === "celular" && <MobilePanel mobile={mobile} theme={theme} onChange={(m, tag) => set((d) => ({ ...d, mobile: m }), tag)} />}
              {tab === "exibicao" && <DisplayPanel eventId={eventId} settings={settings} />}
            </div>
            <div className="order-1 min-w-0 space-y-5 xl:sticky xl:top-32 xl:order-2">
              {tab !== "celular" && tvPanel}
              {(tab === "celular" || tab === "visual") && phonePanel}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
