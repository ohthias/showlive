"use client";

import { Copy, Plus, Trash2 } from "lucide-react";
import type { EventTheme } from "@/db/schema";
import {
  BLOCKS,
  defaultScene,
  FREE_TEMPLATES,
  MAX_BLOCKS,
  newBlock,
  newSceneId,
  SCENE_BOARDS,
  SCENE_LAYOUTS,
  sceneTheme,
  TEXT_VARS,
  TRANSITIONS,
  type Block,
  type BlockKind,
  type Scene,
  type SceneBoard,
  type SceneLayout,
  type SceneToggle,
  type TransitionKind,
} from "@/lib/live/scenes";
import { Check, Choice, Range, Section, Segmented, TextField } from "./fields";
import { LookEditor } from "./LookEditor";

const TOGGLES: { id: SceneToggle; label: string }[] = [
  { id: "auto", label: "Do evento" },
  { id: "on", label: "Mostrar" },
  { id: "off", label: "Esconder" },
];
const VARS = Object.keys(TEXT_VARS).map((k) => `{${k}}`).join(" ");

type Patch = (p: Partial<Scene>, tag?: string) => void;

export function SceneEditor({ scene, theme, onChange, block, onBlock }: { scene: Scene; theme: EventTheme; onChange: (s: Scene, tag: string) => void; block: string | null; onBlock: (id: string | null) => void }) {
  const set: Patch = (p, tag = Object.keys(p).join()) => onChange({ ...scene, ...p }, `${scene.id}:${tag}`);
  const setLayout = (layout: SceneLayout) => {
    if (layout === scene.layout) return;
    const base = defaultScene(layout, scene.id);
    // Nome automático acompanha a disposição até a pessoa escrever outro.
    const auto = Object.values(SCENE_LAYOUTS).some((l) => l.name === scene.name);
    const { look, transition, inRotation, durationSec } = scene;
    onChange({ ...base, look, transition, inRotation, durationSec, name: auto ? base.name : scene.name }, `${scene.id}:layout`);
    onBlock(null);
  };

  return (
    <div>
      {/* Na cena livre os blocos vêm primeiro, colados na prévia onde são arrastados. */}
      {scene.layout === "free" && <FreeOptions scene={scene} set={set} block={block} onBlock={onBlock} />}
      <Section title="Cena" first={scene.layout !== "free"}>
        <div className="max-w-sm">
          <TextField label="Nome da cena" max={30} value={scene.name} onChange={(v) => set({ name: v })} />
        </div>
        <p className="mb-2 mt-4 text-sm font-medium">Disposição</p>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {(Object.keys(SCENE_LAYOUTS) as SceneLayout[]).map((l) => (
            <Choice key={l} active={scene.layout === l} onClick={() => setLayout(l)} label={SCENE_LAYOUTS[l].label} hint={SCENE_LAYOUTS[l].hint} />
          ))}
        </div>
      </Section>

      {scene.layout !== "free" && <LayoutOptions scene={scene} set={set} />}

      <Section title="Visual desta cena">
        <Segmented
          label="Cores e fundo"
          value={scene.look ? "own" : "event"}
          options={[
            { id: "event", label: "Do evento" },
            { id: "own", label: "Só desta cena" },
          ]}
          onChange={(v) => {
            if (v === "event") return set({ look: null });
            const { colors, secondary, background, blur, bgStyle, pattern, patternOpacity } = theme;
            set({ look: { colors, secondary, background, blur, bgStyle, pattern, patternOpacity } });
          }}
        />
        {scene.look && (
          <div className="mt-4">
            <LookEditor
              scope="scene"
              theme={sceneTheme(theme, scene)}
              onChange={({ colors, secondary, background, blur, bgStyle, pattern, patternOpacity }, tag) => set({ look: { colors, secondary, background, blur, bgStyle, pattern, patternOpacity } }, `look:${tag}`)}
            />
          </div>
        )}
      </Section>

      <Section title="Entrada e rodízio">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block">
            <span className="text-sm font-medium">Como esta cena entra</span>
            <select className="select select-bordered select-sm mt-1 w-full" value={scene.transition} onChange={(e) => set({ transition: e.target.value as Scene["transition"] })}>
              <option value="default">Transição padrão do evento</option>
              {(Object.keys(TRANSITIONS) as TransitionKind[]).map((k) => (
                <option key={k} value={k}>
                  {TRANSITIONS[k].label}
                </option>
              ))}
            </select>
          </label>
          <div className="space-y-3">
            <Check label="Entra no rodízio" hint="No rodízio, o telão troca de cena sozinho." checked={scene.inRotation} onChange={(v) => set({ inRotation: v })} />
            {scene.inRotation && <Range label="Tempo na tela" min={5} max={180} step={5} unit="s" value={scene.durationSec} onChange={(v) => set({ durationSec: v })} />}
          </div>
        </div>
      </Section>
    </div>
  );
}

function LayoutOptions({ scene, set }: { scene: Scene; set: Patch }) {
  const l = scene.layout;
  return (
    <Section title="O que aparece">
      <div className="grid gap-4 md:grid-cols-2">
        {l === "ranking" && (
          <label className="block">
            <span className="text-sm font-medium">Estilo da tabela</span>
            <select className="select select-bordered select-sm mt-1 w-full" value={scene.board} onChange={(e) => set({ board: e.target.value as SceneBoard })}>
              {(Object.keys(SCENE_BOARDS) as SceneBoard[]).map((b) => (
                <option key={b} value={b}>
                  {SCENE_BOARDS[b]}
                </option>
              ))}
            </select>
          </label>
        )}
        {(l === "leaders" || l === "spotlight" || l === "camera") && (
          <Segmented label="Quantas equipes" value={scene.topN} options={([3, 5, 8, 10] as const).map((n) => ({ id: n, label: `Top ${n}` }))} onChange={(v) => set({ topN: v })} />
        )}
        {l === "title" && (
          <>
            <TextField label="Título" hint="Vazio usa o nome do evento" max={60} value={scene.title} onChange={(v) => set({ title: v })} />
            <TextField label="Texto de apoio" max={140} value={scene.subtitle} onChange={(v) => set({ subtitle: v })} />
          </>
        )}
        <Segmented label="Cronômetro" value={scene.showTimer} options={TOGGLES} onChange={(v) => set({ showTimer: v })} />
        <Segmented label="Letreiro de resultados" value={scene.showTicker} options={TOGGLES} onChange={(v) => set({ showTicker: v })} />
        <Segmented label="QR code de acesso" value={scene.showQr} options={TOGGLES} onChange={(v) => set({ showQr: v })} />
        {(l === "ranking" || l === "leaders") && (
          <Segmented
            label="Janela da câmera"
            value={scene.camera}
            options={[
              { id: "auto", label: "Se ligada" },
              { id: "off", label: "Nunca" },
            ]}
            onChange={(v) => set({ camera: v })}
          />
        )}
        <Check label="Cabeçalho" hint="Nome do evento, status e cronômetro no topo" checked={scene.showHeader} onChange={(v) => set({ showHeader: v })} />
      </div>
    </Section>
  );
}

function FreeOptions({ scene, set, block, onBlock }: { scene: Scene; set: Patch; block: string | null; onBlock: (id: string | null) => void }) {
  const full = scene.blocks.length >= MAX_BLOCKS;
  const cur = scene.blocks.find((b) => b.id === block) ?? null;
  const add = (b: Block) => {
    set({ blocks: [...scene.blocks, b] }, `add:${b.id}`);
    onBlock(b.id);
  };
  const setBlock = (p: Partial<Block>) => cur && set({ blocks: scene.blocks.map((b) => (b.id === cur.id ? { ...b, ...p } : b)) }, `bloco:${cur.id}:${Object.keys(p).join()}`);
  const reorder = (to: "front" | "back") => {
    if (!cur) return;
    const rest = scene.blocks.filter((b) => b.id !== cur.id);
    set({ blocks: to === "front" ? [...rest, cur] : [cur, ...rest] }, `ordem:${to}`);
  };

  return (
    <Section title={`Blocos (${scene.blocks.length} de ${MAX_BLOCKS})`} first>
      {scene.blocks.length === 0 && (
        <div className="mb-4">
          <p className="mb-2 text-sm font-medium">Começar de um modelo</p>
          <div className="flex flex-wrap gap-2">
            {FREE_TEMPLATES.filter((t) => t.id !== "blank").map((t) => (
              <button key={t.id} type="button" className="btn btn-sm btn-outline" onClick={() => set({ blocks: t.blocks() }, `modelo:${t.id}`)}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <p className="mb-2 text-sm font-medium">Adicionar bloco</p>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(BLOCKS) as BlockKind[]).map((k) => (
          <button key={k} type="button" disabled={full} className="btn btn-sm" onClick={() => add(newBlock(k))}>
            <Plus size={13} /> {BLOCKS[k].label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-base-content/65">Arraste os blocos na prévia. No teclado: setas movem, Shift + setas mudam o tamanho, Delete apaga.</p>

      {cur && (
        <div className="mt-4 rounded-tl-xl rounded-br-xl border-2 border-warning/60 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold">{BLOCKS[cur.kind].label}</p>
            <div className="flex flex-wrap gap-1">
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => reorder("front")}>
                Trazer para frente
              </button>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => reorder("back")}>
                Mandar para trás
              </button>
              <button type="button" className="btn btn-ghost btn-xs" disabled={full} onClick={() => add({ ...cur, id: newSceneId(), x: Math.min(cur.x + 3, 100 - cur.w), y: Math.min(cur.y + 3, 100 - cur.h) })}>
                <Copy size={12} /> Duplicar
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-xs text-error"
                onClick={() => {
                  set({ blocks: scene.blocks.filter((b) => b.id !== cur.id) }, `apagar:${cur.id}`);
                  onBlock(null);
                }}
              >
                <Trash2 size={12} /> Apagar
              </button>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {cur.kind === "text" && (
              <label className="block md:col-span-2">
                <span className="text-sm font-medium">Texto</span>
                <textarea rows={2} maxLength={200} value={cur.text} onChange={(e) => setBlock({ text: e.target.value })} className="textarea textarea-bordered mt-1 w-full" />
                <span className="mt-1 block text-xs text-base-content/65">Preenchidos na hora: {VARS}</span>
              </label>
            )}
            {(cur.kind === "ranking" || cur.kind === "results") && <TextField label="Título do bloco" hint="Vazio esconde a faixa" max={60} value={cur.text} onChange={(v) => setBlock({ text: v })} />}
            {cur.kind === "image" && (
              <>
                <TextField url label="Link da imagem" value={cur.url} onChange={(v) => setBlock({ url: v })} placeholder="https://…/logo.png" />
                <TextField label="Descrição da imagem" hint="Lida por leitores de tela" max={120} value={cur.text} onChange={(v) => setBlock({ text: v })} />
              </>
            )}
            {(cur.kind === "ranking" || cur.kind === "results") && <Range label="Linhas" min={1} max={cur.kind === "ranking" ? 20 : 8} unit="" value={cur.topN} onChange={(v) => setBlock({ topN: v })} />}
            {cur.kind === "text" && (
              <Segmented
                label="Tamanho"
                value={cur.size}
                options={[
                  { id: "s", label: "Pequeno" },
                  { id: "m", label: "Médio" },
                  { id: "l", label: "Grande" },
                  { id: "xl", label: "Gigante" },
                ]}
                onChange={(v) => setBlock({ size: v })}
              />
            )}
            {["text", "timer", "clock", "round"].includes(cur.kind) && (
              <Segmented
                label="Alinhamento"
                value={cur.align}
                options={[
                  { id: "left", label: "Esquerda" },
                  { id: "center", label: "Centro" },
                  { id: "right", label: "Direita" },
                ]}
                onChange={(v) => setBlock({ align: v })}
              />
            )}
            {["text", "shape", "timer", "clock"].includes(cur.kind) && (
              <Segmented
                label="Cor"
                value={cur.color}
                options={[
                  { id: "text", label: "Texto" },
                  { id: "accent", label: "Destaque" },
                  { id: "secondary", label: "Secundária" },
                ]}
                onChange={(v) => setBlock({ color: v })}
              />
            )}
            {!["shape", "qr", "camera"].includes(cur.kind) && <Check label="Painel atrás do bloco" checked={cur.panel} onChange={(v) => setBlock({ panel: v })} />}
          </div>
        </div>
      )}
      <div className="mt-4 max-w-md">
        <Segmented label="Letreiro de resultados" value={scene.showTicker} options={TOGGLES} onChange={(v) => set({ showTicker: v })} />
      </div>
    </Section>
  );
}
