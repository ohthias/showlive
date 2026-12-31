/** Geometria da planta (pura). Pontos em células, com passo de meia célula. */

export type Point = [number, number];
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const half = (n: number) => Math.round(n * 2) / 2;

/** De pontos soltos na planta para caixa + pontos relativos a ela. null = pequeno demais para existir. */
export function toShape(points: Point[], open = false): (Box & { points: Point[] }) | null {
  const clean: Point[] = [];
  for (const [px, py] of points) {
    const p: Point = [half(px), half(py)];
    const last = clean.at(-1);
    if (!last || last[0] !== p[0] || last[1] !== p[1]) clean.push(p);
  }
  if (!open && clean.length > 1 && clean[0][0] === clean.at(-1)![0] && clean[0][1] === clean.at(-1)![1]) clean.pop();
  if (clean.length < (open ? 2 : 3)) return null;
  const xs = clean.map((p) => p[0]);
  const ys = clean.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  const w = Math.max(...xs) - x;
  const h = Math.max(...ys) - y;
  if (!open && (w < 1 || h < 1 || Math.abs(area(clean)) < 1)) return null;
  // Parede reta tem espessura zero num dos lados: a caixa precisa de algo para segurar.
  return { x, y, w: Math.max(0.5, w), h: Math.max(0.5, h), points: clean.map(([a, b]) => [a - x, b - y]) };
}

export function area(p: Point[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const [ax, ay] = p[i];
    const [bx, by] = p[(i + 1) % p.length];
    s += ax * by - bx * ay;
  }
  return s / 2;
}

export function inside([x, y]: Point, poly: Point[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i];
    const [bx, by] = poly[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}

const EPS = 0.02;
/** A caixa inteira está dentro do contorno? Confere cantos, meios e se alguma aresta passa por dentro. */
export function boxInside(b: Box, poly: Point[]): boolean {
  const x0 = b.x + EPS;
  const y0 = b.y + EPS;
  const x1 = b.x + b.w - EPS;
  const y1 = b.y + b.h - EPS;
  for (const p of [
    [x0, y0],
    [x1, y0],
    [x0, y1],
    [x1, y1],
    [(x0 + x1) / 2, (y0 + y1) / 2],
  ] as Point[])
    if (!inside(p, poly)) return false;
  for (let i = 0; i < poly.length; i++) if (crosses(poly[i], poly[(i + 1) % poly.length], x0, y0, x1, y1)) return false;
  return true;
}
/** Segmento × retângulo (recorte de Liang–Barsky). */
function crosses([ax, ay]: Point, [bx, by]: Point, x0: number, y0: number, x1: number, y1: number): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dy = by - ay;
  for (const [p, q] of [
    [-dx, ax - x0],
    [dx, x1 - ax],
    [-dy, ay - y0],
    [dy, y1 - ay],
  ]) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    if (t0 > t1) return false;
  }
  return true;
}

/** Maior retângulo dentro do contorno, em passos de meia célula: é onde cabe um desenho inteiro. */
export function innerBox(poly: Point[], w: number, h: number): Box {
  const step = Math.max(0.5, half(Math.max(w, h) / 40));
  const cols = Math.floor(w / step);
  const rows = Math.floor(h / step);
  const free = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => boxInside({ x: c * step, y: r * step, w: step, h: step }, poly)));
  const up = new Array<number>(cols).fill(0);
  let best: Box = { x: 0, y: 0, w: 0, h: 0 };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) up[c] = free[r][c] ? up[c] + 1 : 0;
    for (let c = 0; c < cols; c++) {
      let low = Infinity;
      for (let k = c; k < cols && up[k]; k++) {
        low = Math.min(low, up[k]);
        const bw = (k - c + 1) * step;
        const bh = low * step;
        if (bw * bh > best.w * best.h) best = { x: c * step, y: (r + 1) * step - bh, w: bw, h: bh };
      }
    }
  }
  return best;
}

/** Traço à mão livre vira um contorno com poucos vértices (Ramer–Douglas–Peucker). */
export function simplify(points: Point[], tolerance = 0.6): Point[] {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points.at(-1)!];
  let far = 0;
  let at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = distance(points[i], a, b);
    if (d > far) [far, at] = [d, i];
  }
  if (far <= tolerance) return [a, b];
  return [...simplify(points.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(points.slice(at), tolerance)];
}
export function distance([x, y]: Point, [ax, ay]: Point, [bx, by]: Point): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t = dx || dy ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

const n = (v: number) => Math.round(v * 100) / 100;
/** Caminho SVG. `soft` arredonda os vértices até 1 célula, sem mudar as retas. */
export function pathOf(points: Point[], { open = false, soft = false }: { open?: boolean; soft?: boolean } = {}): string {
  if (!soft) return `M${points.map((p) => `${n(p[0])} ${n(p[1])}`).join("L")}${open ? "" : "Z"}`;
  const at = (a: Point, b: Point): Point => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const k = Math.min(1.5, len / 2) / len;
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
  const out: string[] = [];
  const last = points.length - 1;
  for (let i = 0; i <= last; i++) {
    if (open && (i === 0 || i === last)) {
      out.push(`${i ? "L" : "M"}${n(points[i][0])} ${n(points[i][1])}`);
      continue;
    }
    const p = points[i];
    const from = at(p, points[(i + last) % (last + 1)]);
    const to = at(p, points[(i + 1) % (last + 1)]);
    out.push(`${i ? "L" : "M"}${n(from[0])} ${n(from[1])}Q${n(p[0])} ${n(p[1])} ${n(to[0])} ${n(to[1])}`);
  }
  return out.join("") + (open ? "" : "Z");
}

/** Recalcula a caixa em volta dos pontos sem limpar nada: durante o arraste, o índice do vértice não pode mudar. */
export function rebox(points: Point[]): Box & { points: Point[] } {
  const x = Math.min(...points.map((p) => p[0]));
  const y = Math.min(...points.map((p) => p[1]));
  return {
    x,
    y,
    w: Math.max(0.5, Math.max(...points.map((p) => p[0])) - x),
    h: Math.max(0.5, Math.max(...points.map((p) => p[1])) - y),
    points: points.map(([a, b]) => [a - x, b - y]),
  };
}
