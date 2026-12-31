import type { ReactNode } from "react";
import type { Box } from "@/lib/venue/shape";
import type { MapKind } from "@/lib/venue/map";

/**
 * Desenhos da planta, todos vistos de cima e na mesma escala (1 célula ≈ meio
 * metro). Nada estica: um espaço maior recebe mais mesas, cadeiras e boxes.
 * `fine` liga os detalhes que só aparecem de perto.
 */
export interface ArtProps {
  w: number;
  h: number;
  fine: boolean;
  /** Varia o desenho entre peças iguais. */
  seed: number;
  art?: string;
  /** Esta caixa cabe no contorno da área? */
  fits: (b: Box) => boolean;
  /** Maior retângulo livre dentro do contorno, para o que precisa de uma parede reta (o balcão da comida). */
  core?: Box;
}

const INK = "var(--m-ink)";
const v = (name: string) => `var(--m-${name})`;
const T = 0.06;
const r2 = (n: number) => Math.round(n * 1000) / 1000;
const at = (x: number, y: number, rot = 0) => `translate(${r2(x)} ${r2(y)})${rot ? ` rotate(${rot})` : ""}`;

/* ------------------------------------------------------------- peças */

function R({ x, y, w, h, fill, rx = 0.08, t = T }: { x: number; y: number; w: number; h: number; fill: string; rx?: number; t?: number }) {
  return <rect x={r2(x)} y={r2(y)} width={r2(Math.max(0, w))} height={r2(Math.max(0, h))} rx={rx} fill={v(fill)} stroke={INK} strokeWidth={t} />;
}
const L = ({ d, t = T, dash, stroke = INK, fill = "none" }: { d: string; t?: number; dash?: string; stroke?: string; fill?: string }) => (
  <path d={d} fill={fill} stroke={stroke} strokeWidth={t} strokeDasharray={dash} strokeLinecap="round" strokeLinejoin="round" />
);
const C = ({ x, y, r, fill, t = T }: { x: number; y: number; r: number; fill: string; t?: number }) => (
  <circle cx={r2(x)} cy={r2(y)} r={r} fill={v(fill)} stroke={INK} strokeWidth={t} />
);

/** Cadeira de frente para baixo; o encosto fica atrás. */
function Chair({ x, y, rot = 0, fill = "cloth" }: { x: number; y: number; rot?: number; fill?: string }) {
  return (
    <g transform={at(x, y, rot)}>
      <R x={-0.32} y={-0.26} w={0.64} h={0.6} fill={fill} rx={0.14} />
      <R x={-0.36} y={-0.42} w={0.72} h={0.18} fill={fill} rx={0.09} />
    </g>
  );
}
/** Robô de competição: chassi, duas rodas, controlador com tela e garra na frente (para cima). */
export function Robot({
  x,
  y,
  rot = 0,
  s = 1,
  color = "white",
  fine = true,
}: {
  x: number;
  y: number;
  rot?: number;
  s?: number;
  color?: string;
  fine?: boolean;
}) {
  return (
    <g transform={`${at(x, y, rot)} scale(${s})`}>
      <rect x={-0.52} y={-0.2} width={0.2} height={0.52} rx={0.07} fill={v("dark")} stroke={INK} strokeWidth={0.03} />
      <rect x={0.32} y={-0.2} width={0.2} height={0.52} rx={0.07} fill={v("dark")} stroke={INK} strokeWidth={0.03} />
      <L d="M-0.24 -0.4V-0.66H-0.12M0.24 -0.4V-0.66H0.12" t={0.09} />
      <R x={-0.34} y={-0.42} w={0.68} h={0.84} fill={color} rx={0.1} />
      {fine && <R x={-0.2} y={-0.22} w={0.4} h={0.28} fill="mat" rx={0.04} t={0.04} />}
      {fine && <circle cx={0} cy={0.24} r={0.06} fill={v("yellow")} stroke={INK} strokeWidth={0.03} />}
    </g>
  );
}
function Laptop({ x, y, rot = 0 }: { x: number; y: number; rot?: number }) {
  return (
    <g transform={at(x, y, rot)}>
      <R x={-0.4} y={-0.02} w={0.8} h={0.42} fill="steel" rx={0.05} t={0.04} />
      <R x={-0.42} y={-0.14} w={0.84} h={0.12} fill="dark" rx={0.03} t={0.04} />
      <L d="M-0.28 0.1H0.28M-0.28 0.2H0.28" t={0.03} />
    </g>
  );
}
/** Caixa organizadora aberta, com peças de encaixe. */
function PartsBox({ x, y, seed }: { x: number; y: number; seed: number }) {
  const c = ["red", "yellow", "blue", "green"];
  return (
    <g transform={at(x, y)}>
      <R x={0} y={0} w={0.95} h={0.62} fill="paper" rx={0.05} t={0.05} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect key={i} x={0.09 + (i % 3) * 0.28} y={0.08 + Math.floor(i / 3) * 0.25} width={0.21} height={0.19} fill={v(c[(i + seed) % 4])} />
      ))}
    </g>
  );
}
function Plant({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`${at(x, y)} scale(${s})`}>
      <C x={0} y={0} r={0.26} fill="plank" />
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <path
          key={a}
          d="M0 0C-0.2 -0.2 -0.16 -0.48 0 -0.62C0.16 -0.48 0.2 -0.2 0 0Z"
          transform={`rotate(${a})`}
          fill={v("leaf")}
          stroke={INK}
          strokeWidth={0.04}
        />
      ))}
    </g>
  );
}
function Toilet({ x, y }: { x: number; y: number }) {
  return (
    <g transform={at(x, y)}>
      <R x={-0.32} y={0} w={0.64} h={0.24} fill="white" rx={0.05} t={0.05} />
      <ellipse cx={0} cy={0.58} rx={0.27} ry={0.35} fill={v("white")} stroke={INK} strokeWidth={0.05} />
      <ellipse cx={0} cy={0.6} rx={0.15} ry={0.21} fill={v("tile")} stroke={INK} strokeWidth={0.03} />
    </g>
  );
}

/** Maior caixa com a proporção pedida, centralizada. */
function fitted(w: number, h: number, ratio: number) {
  const bw = Math.min(w, h * ratio);
  const bh = bw / ratio;
  return { x: (w - bw) / 2, y: (h - bh) / 2, w: bw, h: bh };
}
/** Posições em grade que cabem no contorno, centralizadas. Acima de `max`, a grade se abre. */
function spots(p: ArtProps, sx: number, sy: number, max = 60, y0 = 0): { x: number; y: number; i: number }[] {
  const H = p.h - y0;
  const cols = Math.max(0, Math.floor(p.w / sx));
  const rows = Math.max(0, Math.floor(H / sy));
  if (cols * rows > max * 3) return spots(p, sx * 1.4, sy * 1.4, max, y0);
  const ox = (p.w - cols * sx) / 2;
  const oy = y0 + (H - rows * sy) / 2;
  const out: { x: number; y: number; i: number }[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) if (p.fits({ x: ox + c * sx, y: oy + r * sy, w: sx, h: sy })) out.push({ x: ox + c * sx, y: oy + r * sy, i: r * cols + c });
  return out.slice(0, max);
}

/* ------------------------------------------------------------ arenas */

/** Mesa de missões: borda de madeira, tapete, duas áreas de lançamento e modelos. Percurso genérico. */
function TableMat({ w, h, fine, flip = false }: { w: number; h: number; fine: boolean; flip?: boolean }) {
  const b = w * 0.022;
  const u = w / 24;
  return (
    <g transform={flip ? `translate(${w} ${h}) rotate(180)` : undefined}>
      <R x={0} y={0} w={w} h={h} fill="wood" rx={0.05} t={0.08} />
      <R x={b * 1.6} y={b * 1.6} w={w - b * 3.2} h={h - b * 3.2} fill="mat" rx={0} t={0.04} />
      <g transform={`translate(${b * 1.6} ${h - b * 1.6}) scale(${u})`}>
        <path d="M0 0V-5.4A5.4 5.4 0 0 1 5.4 0Z" fill={v("red")} stroke={v("white")} strokeWidth={0.16} />
        <path d="M22.3 0V-5.4A5.4 5.4 0 0 0 16.9 0Z" fill={v("blue")} stroke={v("white")} strokeWidth={0.16} />
        <path d="M4.6 -4.4C7 -8 9.5 -6.6 11.2 -5.4S16 -4 17.8 -5" fill="none" stroke={v("white")} strokeWidth={0.55} />
        <path d="M4.6 -4.4C7 -8 9.5 -6.6 11.2 -5.4S16 -4 17.8 -5" fill="none" stroke={v("dark")} strokeWidth={0.26} />
        {fine && (
          <g stroke={INK} strokeWidth={0.13}>
            {/* ponte */}
            <path d="M8.6 -2.4h4.6v1.3H8.6z" fill={v("yellow")} />
            <path d="M9.4 -2.4v1.3M10.5 -2.4v1.3M11.6 -2.4v1.3M12.5 -2.4v1.3" fill="none" />
            {/* guindaste */}
            <circle cx={5.4} cy={-9} r={0.75} fill={v("red")} />
            <path d="M5.4 -9L8.4 -9.8" strokeWidth={0.34} />
            <rect x={8} y={-10.2} width={0.8} height={0.8} fill={v("yellow")} />
            {/* roda */}
            <circle cx={14.4} cy={-9} r={1.15} fill={v("white")} />
            <path d="M13.25 -9h2.3M14.4 -10.15v2.3" fill="none" />
            {/* blocos empilhados */}
            <rect x={18.2} y={-10} width={1.1} height={1.1} fill={v("green")} />
            <rect x={19.3} y={-10} width={1.1} height={1.1} fill={v("yellow")} />
            <rect x={18.8} y={-8.9} width={1.1} height={1.1} fill={v("red")} />
            {/* alavanca */}
            <path d="M1.2 -9.7h1.4v2.6H1.2z" fill={v("steel")} />
            <path d="M1.9 -8.4L3.6 -7.2" strokeWidth={0.3} />
          </g>
        )}
        <Robot x={8.4} y={-6.9} rot={78} s={1.75} fine={fine} />
        <g transform="translate(0 0)">
          <Robot x={19.6} y={-1.9} rot={-42} s={1.6} color="yellow" fine={fine} />
        </g>
      </g>
    </g>
  );
}
function ArenaFll({ w, h, fine }: ArtProps) {
  // Com altura, duas mesas encostadas, como nas partidas oficiais; senão, uma.
  const two = h / w > 0.72;
  const b = fitted(w, h, two ? 1 : 2);
  return (
    <g transform={at(b.x, b.y)}>
      <TableMat w={b.w} h={two ? b.h / 2 : b.h} fine={fine} flip={two} />
      {two && (
        <g transform={at(0, b.h / 2)}>
          <TableMat w={b.w} h={b.h / 2} fine={fine} />
        </g>
      )}
    </g>
  );
}

/** Pista de ladrilhos com linha preta, marcações verdes, falhas, rampa e a sala de resgate. */
function ArenaObr({ w, h, fine }: ArtProps) {
  const t = Math.min(h / 3, w / 5);
  const cols = Math.min(8, Math.max(5, Math.floor(w / t)));
  const ox = (w - cols * t) / 2;
  const oy = (h - 3 * t) / 2;
  const track = cols - 2;
  const c = (x: number, y: number) => `${r2((x + 0.5) * t)} ${r2((y + 0.5) * t)}`;
  // Vai e volta pelas três fileiras e entra na sala pela de baixo.
  const line = `M${r2(0.12 * t)} ${r2(0.5 * t)}L${c(track - 1, 0)}L${c(track - 1, 1)}L${c(0, 1)}L${c(0, 2)}L${r2(track * t)} ${r2(2.5 * t)}`;
  return (
    <g transform={at(ox, oy)}>
      <R x={0} y={0} w={cols * t} h={3 * t} fill="white" rx={0.04} t={0.1} />
      <path
        d={
          Array.from({ length: track }, (_, i) => `M${r2((i + 1) * t)} 0V${r2(3 * t)}`).join("") +
          `M0 ${r2(t)}H${r2(track * t)}M0 ${r2(2 * t)}H${r2(track * t)}`
        }
        stroke={INK}
        strokeWidth={0.025}
        opacity={0.4}
        fill="none"
      />
      {/* rampa */}
      <rect x={r2(t)} y={r2(t)} width={r2(t)} height={r2(t)} fill={v("wood")} stroke={INK} strokeWidth={0.05} />
      {fine && <L d={[1, 2, 3, 4].map((k) => `M${r2(t * (1 + k / 5))} ${r2(1.1 * t)}V${r2(1.9 * t)}`).join("")} t={0.03} />}
      <path d={line} fill="none" stroke={v("dark")} strokeWidth={r2(t * 0.13)} strokeLinejoin="round" />
      {/* falha na linha */}
      <rect x={r2(1.35 * t)} y={r2(2.4 * t)} width={r2(0.3 * t)} height={r2(0.2 * t)} fill={v("white")} />
      {fine && <rect x={r2((track - 1) * t + 0.57 * t)} y={r2(0.58 * t)} width={r2(0.16 * t)} height={r2(0.16 * t)} fill={v("green")} />}
      {fine && <rect x={r2(0.58 * t)} y={r2(1.58 * t)} width={r2(0.16 * t)} height={r2(0.16 * t)} fill={v("green")} />}
      {/* obstáculo */}
      <R x={0.98 * t} y={0.36 * t} w={0.34 * t} h={0.28 * t} fill="red" rx={0.02} t={0.05} />
      {/* sala de resgate */}
      <g transform={at(track * t, 0)}>
        <rect width={r2(2 * t)} height={r2(3 * t)} fill={v("floor")} stroke={INK} strokeWidth={0.12} />
        <path d={`M0 ${r2(2.2 * t)}V${r2(2.8 * t)}`} stroke={v("steel")} strokeWidth={0.2} />
        <path d={`M${r2(2 * t)} 0H${r2(1.1 * t)}L${r2(2 * t)} ${r2(0.9 * t)}Z`} fill={v("green")} stroke={INK} strokeWidth={0.05} />
        <path d={`M0 0H${r2(0.7 * t)}L0 ${r2(0.7 * t)}Z`} fill={v("red")} stroke={INK} strokeWidth={0.05} />
        {[
          [0.6, 1.35, "steel"],
          [1.35, 1.6, "steel"],
          [1.6, 2.5, "dark"],
          [0.95, 2.1, "steel"],
        ].map(([x, y, f], i) => (
          <C key={i} x={(x as number) * t} y={(y as number) * t} r={t * 0.085} fill={f as string} t={0.04} />
        ))}
      </g>
      <Robot x={(track - 0.5) * t} y={1.02 * t} rot={180} s={t * 0.62} color="yellow" fine={fine} />
    </g>
  );
}

/** Campo quadrado de tatame, zonas de aliança dos lados, estrutura central e quatro robôs. */
function ArenaAlliance({ w, h, fine }: ArtProps) {
  const b = fitted(w, h, 1.3);
  const s = b.h;
  const t = s / 6;
  const side = (b.w - s) / 2;
  const seams = [1, 2, 3, 4, 5].map((i) => `M${r2(i * t)} 0V${r2(s)}M0 ${r2(i * t)}H${r2(s)}`).join("");
  const station = (x: number, color: string, rot: number) => (
    <g>
      {[0.22, 0.5, 0.78].map((k) => (
        <Chair key={k} x={x} y={s * k} rot={rot} fill={color} />
      ))}
    </g>
  );
  return (
    <g transform={at(b.x + side, b.y)}>
      {station(-side * 0.55, "red", -90)}
      {station(s + side * 0.55, "blue", 90)}
      <R x={0} y={0} w={s} h={s} fill="carpet" rx={0.03} t={0.12} />
      {fine && <path d={seams} stroke={INK} strokeWidth={0.025} opacity={0.35} fill="none" />}
      <path d={`M0 0H${r2(t * 1.5)}L0 ${r2(t * 1.5)}ZM0 ${r2(s)}H${r2(t * 1.5)}L0 ${r2(s - t * 1.5)}Z`} fill={v("red")} stroke={INK} strokeWidth={0.05} />
      <path
        d={`M${r2(s)} 0H${r2(s - t * 1.5)}L${r2(s)} ${r2(t * 1.5)}ZM${r2(s)} ${r2(s)}H${r2(s - t * 1.5)}L${r2(s)} ${r2(s - t * 1.5)}Z`}
        fill={v("blue")}
        stroke={INK}
        strokeWidth={0.05}
      />
      <L d={`M${r2(s / 2)} ${r2(t * 1.1)}V${r2(s - t * 1.1)}`} t={0.14} stroke={v("white")} />
      <R x={s / 2 - t * 0.8} y={s / 2 - t * 0.8} w={t * 1.6} h={t * 1.6} fill="steel" rx={0.05} />
      <L
        d={`M${r2(s / 2 - t * 0.8)} ${r2(s / 2 - t * 0.8)}L${r2(s / 2 + t * 0.8)} ${r2(s / 2 + t * 0.8)}M${r2(s / 2 + t * 0.8)} ${r2(s / 2 - t * 0.8)}L${r2(s / 2 - t * 0.8)} ${r2(s / 2 + t * 0.8)}`}
      />
      {fine &&
        [
          [1.5, 2.6],
          [2.2, 4.4],
          [4.4, 1.5],
          [3.8, 4.7],
          [3.1, 1.2],
          [1.1, 3.4],
          [5, 3.3],
        ].map(([x, y], i) => <C key={i} x={x * t} y={y * t} r={t * 0.13} fill={i % 2 ? "yellow" : "white"} t={0.04} />)}
      <Robot x={1.3 * t} y={1.95 * t} rot={110} s={t * 0.78} color="red" fine={fine} />
      <Robot x={1.5 * t} y={4.1 * t} rot={65} s={t * 0.78} color="red" fine={fine} />
      <Robot x={4.75 * t} y={2.2 * t} rot={-80} s={t * 0.78} color="blue" fine={fine} />
      <Robot x={4.5 * t} y={4 * t} rot={-115} s={t * 0.78} color="blue" fine={fine} />
    </g>
  );
}

function ArenaSumo({ w, h, fine }: ArtProps) {
  const b = fitted(w, h, 1);
  const r = b.w / 2;
  return (
    <g transform={at(b.x + r, b.y + r)}>
      <R x={-r} y={-r} w={2 * r} h={2 * r} fill="wood" rx={0.06} t={0.08} />
      <circle r={r2(r * 0.9)} fill={v("white")} stroke={INK} strokeWidth={0.06} />
      <circle r={r2(r * 0.8)} fill={v("dark")} />
      <path
        d={`M${r2(-r * 0.13)} ${r2(-r * 0.24)}V${r2(r * 0.24)}M${r2(r * 0.13)} ${r2(-r * 0.24)}V${r2(r * 0.24)}`}
        stroke={v("red")}
        strokeWidth={r2(r * 0.045)}
      />
      <Robot x={-r * 0.42} y={r * 0.05} rot={90} s={r * 0.4} color="yellow" fine={fine} />
      <Robot x={r * 0.42} y={-r * 0.04} rot={-90} s={r * 0.4} color="white" fine={fine} />
    </g>
  );
}

/** Labirinto de verdade: paredes geradas a partir da semente, sempre com caminho até a saída. */
function ArenaMaze({ w, h, seed, fine }: ArtProps) {
  const b = fitted(w, h, 1.5);
  const cols = 9;
  const rows = 6;
  const c = b.w / cols;
  let s = (seed % 9973) + 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const seen = new Set(["0,0"]);
  const cut = new Set<string>();
  const stack = [[0, 0]];
  while (stack.length) {
    const [x, y] = stack.at(-1)!;
    const next = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]
      .map(([dx, dy]) => [x + dx, y + dy])
      .filter(([a, d]) => a >= 0 && d >= 0 && a < cols && d < rows && !seen.has(`${a},${d}`));
    if (!next.length) {
      stack.pop();
      continue;
    }
    const [nx, ny] = next[Math.floor(rnd() * next.length)];
    cut.add(nx === x ? `h${x},${Math.max(y, ny)}` : `v${Math.max(x, nx)},${y}`);
    seen.add(`${nx},${ny}`);
    stack.push([nx, ny]);
  }
  let d = "";
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      if (x && !cut.has(`v${x},${y}`)) d += `M${r2(x * c)} ${r2(y * c)}v${r2(c)}`;
      if (y && !cut.has(`h${x},${y}`)) d += `M${r2(x * c)} ${r2(y * c)}h${r2(c)}`;
    }
  return (
    <g transform={at(b.x, b.y)}>
      <rect width={r2(b.w)} height={r2(b.h)} fill={v("white")} />
      <rect width={r2(c)} height={r2(c)} fill={v("green")} />
      <rect x={r2(b.w - c)} y={r2(b.h - c)} width={r2(c)} height={r2(c)} fill={v("red")} />
      <path d={d} stroke={INK} strokeWidth={0.12} strokeLinecap="square" fill="none" />
      <rect width={r2(b.w)} height={r2(b.h)} fill="none" stroke={INK} strokeWidth={0.16} />
      <Robot x={c * 0.5} y={c * 0.53} rot={90} s={c * 0.68} color="yellow" fine={fine} />
    </g>
  );
}

function Arena(p: ArtProps) {
  if (p.art === "obr") return <ArenaObr {...p} />;
  if (p.art === "alliance") return <ArenaAlliance {...p} />;
  if (p.art === "sumo") return <ArenaSumo {...p} />;
  if (p.art === "maze") return <ArenaMaze {...p} />;
  return <ArenaFll {...p} />;
}

function Practice(p: ArtProps) {
  return (
    <>
      {spots(p, 3.6, 3, 16).map(({ x, y, i }) => (
        <g key={i} transform={at(x + 0.3, y + 0.25)}>
          <R x={0} y={0} w={3} h={1.7} fill="wood" rx={0.05} />
          <R x={0.12} y={0.12} w={2.76} h={1.46} fill="white" rx={0} t={0.03} />
          <path d={i % 2 ? "M0.4 1.2C1 0.2 1.7 1.7 2.6 0.5" : "M0.4 0.5H1.5C2.2 0.5 2 1.2 2.6 1.2"} fill="none" stroke={v("dark")} strokeWidth={0.11} />
          <Robot x={1.45} y={0.72} rot={i % 2 ? 120 : 85} s={0.62} color={i % 3 ? "white" : "yellow"} fine={p.fine} />
          <Chair x={0.8} y={2.15} rot={180} />
          <Chair x={2.2} y={2.15} rot={180} />
        </g>
      ))}
    </>
  );
}

/* ------------------------------------------------------------ equipes */

function Pit(p: ArtProps) {
  return (
    <>
      {spots(p, 3.4, 2.4, 40).map(({ x, y, i }) => {
        const k = (p.seed + i) % 4;
        const flip = k % 2 === 1;
        return (
          <g key={i} transform={`${at(x + 0.15, y + 0.12)}${flip ? " translate(3.1 0) scale(-1 1)" : ""}`}>
            <R x={0} y={0} w={3.1} h={1.15} fill="wood" rx={0.06} />
            {p.fine && <Laptop x={0.62} y={0.42} rot={k > 1 ? -8 : 0} />}
            <Robot x={1.62} y={0.6} rot={k * 35 - 20} s={0.8} color={["white", "yellow", "white", "red"][k]} fine={p.fine} />
            {p.fine && <PartsBox x={2.06} y={0.18} seed={p.seed + i} />}
            {/* régua de tomadas */}
            {p.fine && <L d="M0.2 1.0H1.1" t={0.09} stroke={v("dark")} />}
            <Chair x={0.62} y={1.72} rot={180} fill={k > 1 ? "cloth" : "steel"} />
            <Chair x={1.62} y={1.78} rot={k * 9 + 172} fill={k > 1 ? "cloth" : "steel"} />
            {k !== 2 && <Chair x={2.55} y={1.7} rot={188} fill={k > 1 ? "cloth" : "steel"} />}
          </g>
        );
      })}
    </>
  );
}

/* ------------------------------------------------------------- salas */

/** Júri de um lado, equipe do outro, robô e cartaz do projeto no meio da conversa. */
function Judging({ w, h, fine }: ArtProps) {
  const b = fitted(w, h, 1.5);
  const s = Math.min(1.25, b.w / 6);
  return (
    <g transform={`${at((w - 6 * s) / 2, (h - 4 * s) / 2)} scale(${s})`}>
      {[1.9, 3, 4.1].map((x) => (
        <Chair key={x} x={x} y={0.45} />
      ))}
      <R x={1.2} y={0.85} w={3.6} h={0.85} fill="wood" />
      {fine &&
        [1.7, 2.8, 3.9].map((x) => (
          <g key={x}>
            <R x={x} y={1} w={0.38} h={0.52} fill="white" rx={0.02} t={0.04} />
            <L d={`M${x + 0.08} 1.12h0.22M${x + 0.08} 1.24h0.22M${x + 0.08} 1.36h0.14`} t={0.03} />
          </g>
        ))}
      {/* cartaz do projeto em cavalete */}
      <g transform="translate(5.2 2.5) rotate(24)">
        <R x={-0.62} y={-0.09} w={1.24} h={0.18} fill="white" rx={0.02} />
        <L d="M-0.4 0.1L-0.25 0.5M0.4 0.1L0.25 0.5" />
      </g>
      <R x={0.35} y={2.1} w={0.95} h={0.75} fill="wood" />
      <Robot x={0.82} y={2.48} rot={60} s={0.66} color="yellow" fine={fine} />
      {[
        [1.75, 3.35, 160],
        [2.6, 3.6, 172],
        [3.45, 3.6, 188],
        [4.3, 3.35, 200],
      ].map(([x, y, rot]) => (
        <Chair key={x} x={x} y={y} rot={rot} fill="red" />
      ))}
    </g>
  );
}

function Stage({ w, h, fine }: ArtProps) {
  const planks = Array.from({ length: Math.min(40, Math.floor(w / 0.8)) }, (_, i) => `M${r2((i + 1) * 0.8)} 0V${r2(h - 0.7)}`).join("");
  const steps = Math.min(2.4, w * 0.25);
  return (
    <g>
      <rect width={r2(w)} height={r2(h - 0.7)} fill={v("plank")} stroke={INK} strokeWidth={0.1} />
      {fine && <path d={planks} stroke={INK} strokeWidth={0.025} opacity={0.45} />}
      {/* telão ao fundo */}
      <R x={w * 0.24} y={0.12} w={w * 0.52} h={0.26} fill="dark" rx={0.03} />
      <path d={`M${r2(w * 0.24)} 0.44L${r2(w * 0.17)} ${r2(h * 0.52)}H${r2(w * 0.83)}L${r2(w * 0.76)} 0.44Z`} fill={v("white")} opacity={0.22} />
      {/* caixas de som */}
      {[0.32, w - 1.02].map((x) => (
        <g key={x} transform={at(x, h - 1.7)}>
          <R x={0} y={0} w={0.7} h={0.8} fill="dark" />
          <circle cx={0.35} cy={0.5} r={0.2} fill={v("steel")} />
        </g>
      ))}
      {/* púlpito e microfone */}
      <g transform={at(w * 0.3, h * 0.45)}>
        <R x={-0.36} y={-0.24} w={0.72} h={0.48} fill="wood" />
        <L d="M0 -0.05V0.3" t={0.08} />
        <C x={0} y={0.34} r={0.09} fill="dark" />
      </g>
      {/* mesa dos troféus */}
      <R x={w * 0.6} y={h * 0.34} w={Math.min(2.4, w * 0.22)} h={0.62} fill="cloth" />
      {[0.18, 0.5, 0.82].map((k) => (
        <C key={k} x={w * 0.6 + Math.min(2.4, w * 0.22) * k} y={h * 0.34 + 0.31} r={k === 0.5 ? 0.2 : 0.15} fill="yellow" />
      ))}
      <R x={w / 2 - steps / 2} y={h - 0.7} w={steps} h={0.35} fill="wood" rx={0} />
      <R x={w / 2 - steps / 2} y={h - 0.35} w={steps} h={0.35} fill="court" rx={0} />
    </g>
  );
}

/** Degraus com cadeiras e um corredor de acesso a cada dez lugares. */
function Seats(p: ArtProps) {
  const rows = Math.max(1, Math.floor(p.h / 0.9));
  const deck = p.h / rows;
  const steps = Array.from({ length: rows - 1 }, (_, i) => `M0 ${r2((i + 1) * deck)}H${r2(p.w)}`).join("");
  return (
    <g>
      {p.fits({ x: 0, y: 0, w: p.w, h: p.h }) && <R x={0} y={0} w={p.w} h={p.h} fill="floor" rx={0} />}
      {p.fits({ x: 0, y: 0, w: p.w, h: p.h }) && <L d={steps} t={0.05} />}
      {spots(p, 0.82, deck, 220).map(({ x, y, i }) => {
        const col = Math.round(x / 0.82);
        if (col % 11 === 10 && p.w > 12) return p.fine ? <L key={i} d={`M${r2(x + 0.1)} ${r2(y + deck / 2)}h0.62`} t={0.05} /> : null;
        return (
          <rect
            key={i}
            x={r2(x + 0.14)}
            y={r2(y + deck * 0.2)}
            width={0.54}
            height={r2(Math.min(0.56, deck * 0.62))}
            rx={0.13}
            fill={v("blue")}
            stroke={INK}
            strokeWidth={0.04}
          />
        );
      })}
    </g>
  );
}

/* ------------------------------------------------------------- apoio */

function Checkin({ w, h, fine }: ArtProps) {
  const len = Math.min(w - 0.4, 7);
  const x0 = (w - len) / 2;
  const n = Math.max(2, Math.floor(len / 1.8));
  const lanes = Math.max(0, Math.min(4, Math.floor((h - 2) / 0.9)));
  const lane = (i: number) => `M${r2(x0 + (i % 2 ? 0.9 : 0))} ${r2(2.3 + i * 0.85)}H${r2(x0 + len - (i % 2 ? 0 : 0.9))}`;
  return (
    <g>
      {Array.from({ length: n }, (_, i) => (
        <Chair key={i} x={x0 + (len / n) * (i + 0.5)} y={0.45} />
      ))}
      <R x={x0} y={0.85} w={len} h={0.75} fill="wood" />
      {fine && <Laptop x={x0 + (len / n) * 0.5} y={1.12} rot={180} />}
      {/* crachás em fileira */}
      {fine &&
        Array.from({ length: Math.min(6, Math.floor((len * 0.5) / 0.42)) }, (_, i) => (
          <g key={i} transform={at(x0 + len * 0.42 + i * 0.42, 1.02)}>
            <R x={0} y={0} w={0.28} h={0.4} fill="white" rx={0.03} t={0.035} />
            <rect width={0.28} height={0.12} fill={v(i % 2 ? "blue" : "red")} />
          </g>
        ))}
      {/* fila em zigue-zague, com pedestais */}
      {Array.from({ length: lanes }, (_, i) => (
        <g key={i}>
          <L d={lane(i)} t={0.09} stroke={v("red")} />
          {[x0 + (i % 2 ? 0.9 : 0), x0 + len - (i % 2 ? 0 : 0.9)].map((x) => (
            <C key={x} x={x} y={2.3 + i * 0.85} r={0.13} fill="dark" />
          ))}
        </g>
      ))}
    </g>
  );
}

function Food(p: ArtProps) {
  const c = p.core ?? { x: 0, y: 0, w: p.w, h: p.h };
  const bar = c.h > 3.5 && c.w > 2.5;
  const pans = Math.min(8, Math.floor((c.w - 1) / 1.15));
  return (
    <g>
      {bar && (
        <g transform={at(c.x, c.y)}>
          <R x={0.2} y={0.1} w={c.w - 0.4} h={0.95} fill="steel" />
          {Array.from({ length: pans }, (_, i) => {
            const x = 0.45 + i * 1.15;
            return i % 4 === 3 ? (
              <g key={i}>
                <C x={x + 0.45} y={0.58} r={0.33} fill="dark" />
                <circle cx={r2(x + 0.45)} cy={0.58} r={0.22} fill={v("plank")} />
              </g>
            ) : (
              <g key={i}>
                <R x={x} y={0.27} w={0.92} h={0.6} fill="white" rx={0.05} t={0.05} />
                <rect x={r2(x + 0.12)} y={0.38} width={0.68} height={0.38} rx={0.05} fill={v(["yellow", "leaf", "red", "green"][i % 4])} />
              </g>
            );
          })}
        </g>
      )}
      {spots({ ...p, fits: (b) => p.fits(b) && !(bar && b.x < c.x + c.w && b.x + b.w > c.x && b.y < c.y + 1.15) }, 2.7, 2.6, 40, bar && !p.core ? 1.3 : 0).map(
        ({ x, y, i }) => (
          <g key={i} transform={at(x + 1.35, y + 1.3, (i % 3) * 15)}>
            {[45, 135, 225, 315].map((a) => (
              <g key={a} transform={`rotate(${a})`}>
                <C x={0} y={-0.98} r={0.26} fill={i % 2 ? "red" : "cloth"} />
              </g>
            ))}
            <C x={0} y={0} r={0.68} fill="white" />
            {p.fine && (
              <>
                <C x={-0.24} y={-0.14} r={0.2} fill="tile" t={0.03} />
                <C x={0.26} y={0.2} r={0.2} fill="tile" t={0.03} />
                <C x={0.24} y={-0.28} r={0.08} fill="yellow" t={0.03} />
              </>
            )}
          </g>
        ),
      )}
    </g>
  );
}

/** Boxes com porta, o primeiro acessível (com o círculo de giro da cadeira de rodas), e a bancada de pias. */
function Wc({ w, h, fine }: ArtProps) {
  const deep = Math.min(2, h * 0.52);
  const first = Math.min(2.3, w * 0.45);
  const n = Math.max(0, Math.min(8, Math.floor((w - first) / 1.2)));
  const bw = n ? (w - first) / n : 0;
  const sinks = Math.max(1, Math.min(6, Math.floor((w - 1.2) / 1)));
  return (
    <g>
      <rect width={r2(w)} height={r2(h)} fill={v("tile")} />
      <R x={0} y={0} w={first} h={deep} fill="white" rx={0} />
      <Toilet x={0.55} y={0.08} />
      <L d={`M1 0.2H${r2(first - 0.15)}`} t={0.1} stroke={v("steel")} />
      <circle
        cx={r2(first * 0.62)}
        cy={r2(deep * 0.62)}
        r={r2(Math.min(first, deep) * 0.3)}
        fill="none"
        stroke={v("blue")}
        strokeWidth={0.07}
        strokeDasharray="0.14 0.12"
      />
      {fine && (
        <g
          transform={`${at(first * 0.62, deep * 0.62)} scale(${r2(Math.min(first, deep) * 0.4)})`}
          fill="none"
          stroke={v("blue")}
          strokeWidth={0.12}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx={-0.06} cy={-0.44} r={0.07} fill={v("blue")} />
          <path d="M-0.06 -0.26V0.04H0.2L0.32 0.32" />
          <path d="M-0.18 -0.04A0.26 0.26 0 1 0 0.16 0.3" />
        </g>
      )}
      {Array.from({ length: n }, (_, i) => (
        <g key={i}>
          <R x={first + i * bw} y={0} w={bw} h={deep} fill="white" rx={0} />
          <Toilet x={first + (i + 0.5) * bw} y={0.08} />
          <path d={`M${r2(first + i * bw + 0.15)} ${r2(deep)}h${r2(Math.min(0.75, bw - 0.3))}`} stroke={v("tile")} strokeWidth={0.12} />
          <L d={`M${r2(first + i * bw + 0.15)} ${r2(deep)}l0.4 0.55`} />
        </g>
      ))}
      <R x={0.5} y={h - 0.72} w={sinks * 1} h={0.6} fill="wood" />
      {Array.from({ length: sinks }, (_, i) => (
        <g key={i}>
          <ellipse cx={1 + i} cy={r2(h - 0.42)} rx={0.32} ry={0.2} fill={v("white")} stroke={INK} strokeWidth={0.05} />
          <L d={`M${1 + i} ${r2(h - 0.16)}v-0.2`} t={0.07} />
        </g>
      ))}
    </g>
  );
}

function Social(p: ArtProps) {
  return (
    <>
      {spots(p, 5, 3.8, 12).map(({ x, y, i }) =>
        (i + p.seed) % 2 === 0 ? (
          <g key={i} transform={at(x + 0.3, y + 0.25)}>
            <R x={0.5} y={0.6} w={3.5} h={2.5} fill="red" rx={0.12} />
            {p.fine && <R x={0.72} y={0.82} w={3.06} h={2.06} fill="red" rx={0.06} t={0.04} />}
            {/* sofá */}
            <R x={0.7} y={0} w={3} h={0.4} fill="cloth" rx={0.15} />
            {[0, 1, 2].map((k) => (
              <R key={k} x={0.78 + k * 0.96} y={0.3} w={0.92} h={0.72} fill="cloth" rx={0.12} />
            ))}
            <R x={1.5} y={1.5} w={1.4} h={0.7} fill="wood" rx={0.1} />
            {p.fine && <R x={1.72} y={1.66} w={0.42} h={0.3} fill="white" rx={0.02} t={0.03} />}
            <Chair x={1.5} y={2.75} rot={172} fill="yellow" />
            <Chair x={2.9} y={2.75} rot={190} fill="yellow" />
            <Plant x={4.15} y={0.35} />
          </g>
        ) : (
          <g key={i} transform={at(x + 0.3, y + 0.25)}>
            {/* pufes em volta de um jogo no chão */}
            <circle cx={2.2} cy={1.65} r={1.6} fill={v("grass")} stroke={INK} strokeWidth={T} />
            {[20, 95, 165, 235, 310].map((a, k) => (
              <g key={a} transform={`translate(2.2 1.65) rotate(${a}) translate(0 -1.12)`}>
                <path
                  d="M-0.42 0.1C-0.46 -0.36 0.46 -0.36 0.42 0.1C0.38 0.42 -0.38 0.42 -0.42 0.1Z"
                  fill={v(["yellow", "blue", "red", "cloth", "yellow"][k])}
                  stroke={INK}
                  strokeWidth={0.05}
                />
              </g>
            ))}
            <R x={1.85} y={1.3} w={0.7} h={0.7} fill="white" rx={0.03} t={0.04} />
            {p.fine && <path d="M1.85 1.3h0.35v0.35h-0.35zM2.2 1.65h0.35v0.35h-0.35z" fill={v("dark")} />}
            <Plant x={4.1} y={2.9} />
          </g>
        ),
      )}
    </>
  );
}

function Aid({ w, h, fine }: ArtProps) {
  const s = Math.min(1.3, w / 4, h / 3.45);
  return (
    <g transform={`${at((w - 4 * s) / 2, (h - 3.45 * s) / 2)} scale(${s})`}>
      {/* maca com travesseiro e lençol dobrado */}
      <R x={0.2} y={0.35} w={2.5} h={1.05} fill="white" rx={0.12} />
      <R x={0.32} y={0.5} w={0.55} h={0.75} fill="tile" rx={0.14} t={0.05} />
      <path d="M1.55 0.35h1.03a0.12 0.12 0 0 1 0.12 0.12v0.81a0.12 0.12 0 0 1 -0.12 0.12h-1.03z" fill={v("green")} stroke={INK} strokeWidth={T} />
      {/* armário com a cruz verde das placas de primeiros socorros */}
      <R x={2.98} y={0.3} w={0.85} h={1.15} fill="green" />
      <path d="M3.3 0.56h0.22v0.21h0.21v0.22h-0.21v0.21H3.3v-0.21h-0.21v-0.22H3.3z" fill={v("white")} />
      <Chair x={0.8} y={2.35} rot={150} />
      <R x={2} y={1.95} w={1.75} h={0.7} fill="wood" />
      {fine && <R x={2.2} y={2.1} w={0.55} h={0.4} fill="white" rx={0.03} t={0.04} />}
      {fine && <path d="M2.42 2.17h0.1v0.08h0.08v0.1h-0.08v0.08h-0.1v-0.08h-0.08v-0.1h0.08z" fill={v("red")} />}
      <Chair x={2.9} y={3.02} rot={180} fill="steel" />
    </g>
  );
}

function Info({ w, h, fine }: ArtProps) {
  const r = Math.min(w, h) / 2 - 0.15;
  return (
    <g transform={at(w / 2, h / 2)}>
      {/* balcão redondo com abertura atrás */}
      <path
        d={`M${r2(r * 0.5)} ${r2(-r * 0.866)}A${r2(r)} ${r2(r)} 0 1 1 ${r2(-r * 0.5)} ${r2(-r * 0.866)}L${r2(-r * 0.3)} ${r2(-r * 0.52)}A${r2(r * 0.6)} ${r2(r * 0.6)} 0 1 0 ${r2(r * 0.3)} ${r2(-r * 0.52)}Z`}
        fill={v("wood")}
        stroke={INK}
        strokeWidth={0.07}
      />
      <g transform={`scale(${r2(Math.max(0.7, r * 0.45))})`}>
        <Chair x={0} y={-0.12} />
      </g>
      {fine &&
        [140, 180, 220].map((a, i) => (
          <g key={a} transform={`rotate(${a}) translate(0 ${r2(-r * 0.8)})`}>
            <R x={-0.16} y={-0.2} w={0.32} h={0.4} fill={["white", "yellow", "white"][i]} rx={0.02} t={0.04} />
          </g>
        ))}
    </g>
  );
}

/* --------------------------------------------------------- estrutura */

/** Vão na parede com as duas folhas abertas e o sentido de quem entra. */
function Door({ w, h }: ArtProps) {
  const l = Math.min(w / 2 - 0.1, h - 0.3);
  const c = w / 2;
  return (
    <g>
      <rect x={0} y={0} width={r2(w)} height={0.34} fill={v("ground")} />
      <L d={`M0 0V0.34M${r2(w)} 0V0.34`} t={0.18} />
      <path
        d={`M${r2(c - l)} 0.17V${r2(0.17 + l)}A${r2(l)} ${r2(l)} 0 0 0 ${r2(c)} 0.17A${r2(l)} ${r2(l)} 0 0 0 ${r2(c + l)} ${r2(0.17 + l)}V0.17Z`}
        fill={v("paper")}
        opacity={0.7}
      />
      <L
        d={`M${r2(c - l)} ${r2(0.17 + l)}A${r2(l)} ${r2(l)} 0 0 0 ${r2(c)} 0.17A${r2(l)} ${r2(l)} 0 0 0 ${r2(c + l)} ${r2(0.17 + l)}`}
        dash="0.12 0.14"
        t={0.05}
      />
      <L d={`M${r2(c - l)} 0.17V${r2(0.17 + l)}M${r2(c + l)} 0.17V${r2(0.17 + l)}`} t={0.13} />
      <L d={`M${r2(c)} ${r2(h)}V0.55M${r2(c - 0.28)} 0.86L${r2(c)} 0.55L${r2(c + 0.28)} 0.86`} t={0.1} stroke={v("red")} />
    </g>
  );
}
function Stairs({ w, h }: ArtProps) {
  const n = Math.max(3, Math.floor(h / 0.45));
  const s = h / n;
  return (
    <g>
      <R x={0} y={0} w={w} h={h} fill="paper" rx={0} t={0.1} />
      <L d={Array.from({ length: n - 1 }, (_, i) => `M0 ${r2((i + 1) * s)}H${r2(w)}`).join("")} t={0.04} />
      <L
        d={`M${r2(w / 2)} ${r2(h - s / 2)}V${r2(s)}M${r2(w / 2 - 0.3)} ${r2(s + 0.32)}L${r2(w / 2)} ${r2(s)}L${r2(w / 2 + 0.3)} ${r2(s + 0.32)}`}
        t={0.1}
        stroke={v("red")}
      />
      <L d={`M0.1 0V${r2(h)}M${r2(w - 0.1)} 0V${r2(h)}`} t={0.08} stroke={v("steel")} />
    </g>
  );
}

export const FLOOR_FILL: Record<string, string> = { plain: v("floor"), court: v("court"), carpet: v("carpet"), grass: v("grass"), parking: v("asphalt") };

/** Piso das áreas livres. Quem chama recorta no contorno. */
export function Floor({ w, h, art = "plain", fine, seed }: Omit<ArtProps, "fits">) {
  if (art === "court") {
    const m = Math.min(1.2, w * 0.05, h * 0.06);
    const cw = w - 2 * m;
    const ch = h - 2 * m;
    const wide = cw >= ch;
    const [a, b] = wide ? [cw, ch] : [ch, cw];
    const key = Math.min(b * 0.34, a * 0.16);
    const boards = Math.min(120, Math.floor(h / 0.6));
    return (
      <g>
        {fine && (
          <path
            d={Array.from({ length: boards }, (_, i) => `M0 ${r2(((i + 1) * h) / (boards + 1))}H${r2(w)}`).join("")}
            stroke={v("plank")}
            strokeWidth={0.035}
            opacity={0.55}
          />
        )}
        <g transform={wide ? at(m, m) : `translate(${r2(w - m)} ${r2(m)}) rotate(90)`} fill="none" stroke={v("white")} strokeWidth={0.13}>
          <rect width={r2(a)} height={r2(b)} />
          <path
            d={`M${r2(a / 2)} 0V${r2(b)}M0 ${r2(b / 2 - key / 2)}H${r2(key * 1.3)}V${r2(b / 2 + key / 2)}H0M${r2(a)} ${r2(b / 2 - key / 2)}H${r2(a - key * 1.3)}V${r2(b / 2 + key / 2)}H${r2(a)}`}
          />
          <circle cx={r2(a / 2)} cy={r2(b / 2)} r={r2(b * 0.13)} />
          <path
            d={`M0 ${r2(b * 0.12)}C${r2(a * 0.27)} ${r2(b * 0.12)} ${r2(a * 0.27)} ${r2(b * 0.88)} 0 ${r2(b * 0.88)}M${r2(a)} ${r2(b * 0.12)}C${r2(a * 0.73)} ${r2(b * 0.12)} ${r2(a * 0.73)} ${r2(b * 0.88)} ${r2(a)} ${r2(b * 0.88)}`}
          />
        </g>
      </g>
    );
  }
  if (art === "parking") {
    const n = Math.min(40, Math.floor(w / 2.2));
    const ox = (w - n * 2.2) / 2;
    const d = Math.min(4, h * 0.42);
    const cars = ["white", "red", "steel", "blue", "yellow"];
    const row = (y: number, up: boolean) => (
      <g transform={up ? at(0, y) : `translate(0 ${r2(y + d)}) scale(1 -1)`}>
        <path d={Array.from({ length: n + 1 }, (_, i) => `M${r2(ox + i * 2.2)} 0V${r2(d)}`).join("")} stroke={v("white")} strokeWidth={0.12} />
        {fine &&
          Array.from({ length: n }, (_, i) => {
            const k = (seed + i * 7 + (up ? 0 : 3)) % 10;
            if (k > 5) return null;
            return (
              <g key={i} transform={at(ox + i * 2.2 + 0.42, d * 0.1)}>
                <R x={0} y={0} w={1.36} h={d * 0.8} fill={cars[k % 5]} rx={0.3} />
                <path
                  d={`M0.18 ${r2(d * 0.22)}Q0.68 ${r2(d * 0.15)} 1.18 ${r2(d * 0.22)}L1.08 ${r2(d * 0.34)}H0.28ZM0.26 ${r2(d * 0.62)}H1.1L1.16 ${r2(d * 0.7)}H0.2Z`}
                  fill={v("dark")}
                />
              </g>
            );
          })}
      </g>
    );
    return (
      <g>
        {row(0, true)}
        {h > 7 && row(h - d, false)}
      </g>
    );
  }
  if ((art === "grass" || art === "carpet") && fine) {
    let s = (seed % 9973) + 11;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const n = Math.min(260, Math.floor((w * h) / 2.2));
    const d = Array.from({ length: n }, () => {
      const x = r2(rnd() * w);
      const y = r2(rnd() * h);
      return art === "grass" ? `M${x} ${y}l-0.14 -0.26M${x} ${y}v-0.32M${x} ${y}l0.14 -0.26` : `M${x} ${y}h0.12`;
    }).join("");
    return <path d={d} stroke={art === "grass" ? v("leaf") : INK} strokeWidth={0.05} opacity={art === "grass" ? 0.8 : 0.22} strokeLinecap="round" />;
  }
  return null;
}

/** Desenho repetível se espalha pelo contorno; composição única vai para o maior retângulo que couber nele. */
export const SCATTER = new Set<MapKind>(["pit", "practice", "seats", "food", "social"]);
/** Menor espaço em que o módulo repetido cabe inteiro. */
const MODULE: Partial<Record<MapKind, [number, number]>> = {
  pit: [3.4, 2.4],
  practice: [3.6, 3],
  social: [5, 3.8],
  food: [2.7, 2.6],
  judging: [6, 4],
  checkin: [4, 1.7],
};
const ART: Partial<Record<MapKind, (p: ArtProps) => ReactNode>> = {
  arena: Arena,
  practice: Practice,
  pit: Pit,
  judging: Judging,
  stage: Stage,
  seats: Seats,
  checkin: Checkin,
  food: Food,
  wc: Wc,
  social: Social,
  aid: Aid,
  info: Info,
  door: Door,
  stairs: Stairs,
};
export function Art({ kind, ...p }: ArtProps & { kind: MapKind }) {
  const Draw = ART[kind];
  if (!Draw) return null;
  // Espaço menor que uma mesa ou um pit: desenha um só, reduzido, em vez de nada.
  const [mw, mh] = MODULE[kind] ?? [0, 0];
  const k = mw ? Math.min(1, p.w / mw, p.h / mh) : 1;
  if (k === 1) return <Draw {...p} />;
  // Um pit apertado continua sendo um pit só, no meio.
  const w = kind === "pit" ? mw * k : p.w;
  return (
    <g transform={`translate(${r2((p.w - w) / 2)} 0) scale(${r2(k)})`}>
      <Draw {...p} core={undefined} w={w / k + 0.001} h={p.h / k + 0.001} fits={(b) => p.fits({ x: b.x * k, y: b.y * k, w: b.w * k, h: b.h * k })} />
    </g>
  );
}

/** Piso de cada peça. Ausente = sem fundo próprio, deixa ver a área de baixo. */
export const ROOM_FILL: Partial<Record<MapKind, string>> = {
  judging: v("paper"),
  checkin: v("paper"),
  food: v("paper"),
  wc: v("tile"),
  social: v("paper"),
  aid: v("paper"),
  info: v("paper"),
  practice: v("paper"),
  wall: v("paper"),
  stage: v("plank"),
};
/** Peças que são salas: nascem com parede. */
export const WALLED = new Set<MapKind>(["judging", "wc", "aid", "wall"]);
export const seedOf = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 100_003, 7);
