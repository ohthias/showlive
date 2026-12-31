import { memo, type CSSProperties, type ReactNode } from "react";
import type { SeasonLook } from "@/lib/awards/seasons";

/**
 * Cenários das temporadas: desenhos originais, no tema de cada uma, sem usar
 * arte nem logos oficiais. O miolo fica livre para o texto; o que é vivo fica
 * nas bordas. As classes `sc-*` (app/awards.css) reagem ao passo do prêmio:
 * quieto na apresentação, inquieto no suspense, aceso na revelação.
 */
export const Scenery = memo(function Scenery({ look }: { look: SeasonLook }) {
  return (
    <svg className="aw-scene" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden>
      {ART[look]()}
    </svg>
  );
});

/** Aleatório fixo: servidor e navegador desenham igual. */
const rnd = (i: number, n = 1) => (((Math.sin(i * 127.1 + n * 311.7) * 43758.5453) % 1) + 1) % 1;
const times = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
const late = (ms: number) => ({ animationDelay: `${Math.round(ms)}ms`, transitionDelay: `${Math.round(ms / 3)}ms` }) as CSSProperties;
/** Coordenadas com 1 casa, para o HTML do servidor bater com o do navegador. */
const r1 = (v: number) => Math.round(v * 10) / 10;

/* ------------------------------------------------------------ BIOGLOW */

function Fern({ x, y, s, flip = 1, color }: { x: number; y: number; s: number; flip?: 1 | -1; color: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s * flip} ${s})`} stroke={color} fill={color}>
      <path d="M0 0C20-120 90-230 210-290" fill="none" strokeWidth="5" strokeLinecap="round" />
      {times(13, (i) => {
        const t = (i + 1.5) / 15;
        const px = r1(60 * t * (1 - t) * 0.6 + 210 * t * t + 24 * t);
        const py = r1(-290 * (1.35 * t - 0.35 * t * t));
        const l = r1(92 * (1 - t * 0.8));
        return (
          <g key={i} transform={`translate(${px} ${py}) rotate(${r1(-20 + t * 38)})`} stroke="none">
            <path d={`M0 0Q${l / 2} -16 ${l} 4Q${l / 2} 14 0 0`} />
            <path d={`M0 0Q${-l / 2} -26 ${-l * 0.9} -14Q${-l / 2} 4 0 0`} />
          </g>
        );
      })}
    </g>
  );
}

function Mushroom({ x, y, s, cap, i }: { x: number; y: number; s: number; cap: string; i: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle className="sc-glow" cy="-70" r="120" fill={`url(#halo-${cap.slice(1)})`} style={late(i * 160)} />
      <path d="M-9 0Q-4-40-8-72H10Q6-38 13 0Z" fill="#e9f3cf" opacity=".85" />
      <path d="M-58-66C-54-118-22-134 2-134S58-116 62-66C40-54-36-54-58-66Z" fill={cap} />
      <path d="M-58-66C-36-54 40-54 62-66 44-72-38-72-58-66Z" fill="#0b1f14" opacity=".35" />
      <g fill="#fffde0" opacity=".85">
        <circle cx="-24" cy="-98" r="7" />
        <circle cx="8" cy="-114" r="5" />
        <circle cx="32" cy="-90" r="6" />
      </g>
    </g>
  );
}

function Bioglow() {
  const halos = ["#22d8c2", "#d59cd6", "#f0e973"];
  return (
    <>
      <defs>
        {halos.map((c) => (
          <radialGradient key={c} id={`halo-${c.slice(1)}`}>
            <stop stopColor={c} stopOpacity=".7" />
            <stop offset="1" stopColor={c} stopOpacity="0" />
          </radialGradient>
        ))}
      </defs>
      <g fill="#143322">
        {times(9, (i) => {
          const x = r1(i * 200 + rnd(i) * 70 - 40);
          const w = r1(26 + rnd(i, 2) * 34);
          return <path key={i} d={`M${x} 0H${x + w}Q${x + w - 6} 520 ${x + w + 26} 900H${x - 26}Q${x + 6} 520 ${x} 0Z`} />;
        })}
      </g>
      <path d="M0 790Q260 720 540 800T1080 796T1600 770V900H0Z" fill="#173d27" />
      <Fern x={60} y={900} s={1.25} color="#2c5535" />
      <Fern x={1540} y={900} s={1.3} flip={-1} color="#2c5535" />
      <Fern x={-30} y={860} s={1.0} color="#70a334" />
      <Fern x={1630} y={850} s={1.05} flip={-1} color="#70a334" />
      <Mushroom x={250} y={880} s={1.05} cap="#22d8c2" i={0} />
      <Mushroom x={350} y={892} s={0.62} cap="#d59cd6" i={1} />
      <Mushroom x={1345} y={884} s={0.95} cap="#d59cd6" i={2} />
      <Mushroom x={1250} y={894} s={0.6} cap="#f0e973" i={3} />
      <Mushroom x={150} y={896} s={0.5} cap="#f0e973" i={4} />
      <path d="M0 872Q400 840 800 876T1600 862V900H0Z" fill="#0b1f14" />
      <g fill="#f0e973">
        {times(34, (i) => (
          <circle key={i} className="sc-fly" cx={r1(rnd(i, 3) * 1600)} cy={r1(60 + rnd(i, 4) * 720)} r={r1(2.5 + rnd(i, 5) * 3.5)} style={late(rnd(i, 6) * 3600)} />
        ))}
      </g>
    </>
  );
}

/* ------------------------------------------------------------ BIOBUZZ */

const hex = (cx: number, cy: number, r: number) => `M${times(6, (k) => `${r1(cx + r * Math.sin((k * Math.PI) / 3))} ${r1(cy + r * Math.cos((k * Math.PI) / 3))}`).join("L")}Z`;

function Bee({ x, y, s, flip = 1, i }: { x: number; y: number; s: number; flip?: 1 | -1; i: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s * flip} ${s})`}>
      <g className="sc-bee" style={late(i * 700)}>
        <path d="M-6-22C-44-84-86-70-70-36-60-16-24-14-6-22ZM10-24C0-92 44-100 50-62 54-38 30-24 10-24Z" fill="#fff" stroke="#000" strokeWidth="4" opacity=".9" />
        <ellipse rx="52" ry="29" fill="#f7e326" stroke="#000" strokeWidth="5" />
        <path d="M-20-26V26M2-29V29M24-26V26" stroke="#000" strokeWidth="11" />
        <circle cx="54" cy="-3" r="19" />
        <path d="M62-20Q72-40 86-38M54-22Q58-44 72-48M-52 0L-68 3" fill="none" stroke="#000" strokeWidth="4.5" strokeLinecap="round" />
      </g>
    </g>
  );
}

function Biobuzz() {
  const R = 74;
  const cells: ReactNode[] = [];
  for (let row = 0; row < 9; row++)
    for (let col = 0; col < 14; col++) {
      const x = col * R * Math.sqrt(3) + (row % 2 ? (R * Math.sqrt(3)) / 2 : 0);
      const y = row * R * 1.5;
      // Dois cachos: canto de cima à direita e canto de baixo à esquerda.
      const far = Math.min(Math.hypot((1600 - x) * 0.95, y * 1.25) + 70, Math.hypot(x * 0.8, (900 - y) * 1.25));
      const n = row * 14 + col;
      if (far > 330 + rnd(n) * 150) continue;
      const fill = ["#bba13e", "#eee9a5", "#eee9a5", "#f2c417"][Math.floor(rnd(n, 2) * 4)];
      cells.push(
        <g key={n}>
          <path d={hex(x, y, R - 6)} fill="none" stroke="#000" strokeWidth="5" opacity=".9" />
          <path className="sc-cell" d={hex(x, y, R - 15)} fill={fill} style={late(far * 3)} data-on={rnd(n, 3) > 0.55 ? "" : undefined} />
        </g>,
      );
    }
  return (
    <>
      {cells}
      <path d="M480 846C640 800 760 890 900 858S1180 800 1370 838" fill="none" stroke="#000" strokeWidth="4" strokeDasharray="2 16" strokeLinecap="round" opacity=".55" />
      <Bee x={1440} y={826} s={0.95} i={0} />
      <Bee x={1015} y={95} s={0.6} flip={-1} i={1} />
    </>
  );
}

/* ---------------------------------------------------------- UNEARTHED */

function Unearthed() {
  const layers = ["#33220f", "#4a2f14", "#6b3f17", "#4b2b16", "#2c1a10"];
  const wave = (y: number, k: number) => `M0 ${y}C${200 + k * 40} ${y - 40} ${420 - k * 30} ${y + 34} 640 ${y + 6}S${1050 + k * 20} ${y - 46} 1240 ${y - 8}S1500 ${y + 30} 1600 ${y - 4}V900H0Z`;
  return (
    <>
      <g stroke="#e5ae32" strokeWidth="2.5" opacity=".28" fill="none">
        {times(9, (i) => (
          <path key={i} d={`M${i * 200} 0V640`} strokeDasharray="10 12" />
        ))}
        {times(3, (i) => (
          <path key={i} d={`M0 ${130 + i * 200}H1600`} strokeDasharray="10 12" />
        ))}
      </g>
      {layers.map((c, i) => (
        <path key={c} d={wave(610 + i * 62, i)} fill={c} />
      ))}
      <g fill="#fbf1dc" opacity=".16">
        {times(46, (i) => (
          <ellipse key={i} cx={r1(rnd(i, 7) * 1600)} cy={r1(660 + rnd(i, 8) * 230)} rx={r1(4 + rnd(i, 9) * 12)} ry={r1(3 + rnd(i, 10) * 6)} />
        ))}
      </g>
      {/* ânfora */}
      <g className="sc-find" transform="translate(190 770) rotate(-24)">
        <path d="M-22-104H22L17-82C52-62 60-10 34 44 26 66 14 82 14 92H-14C-14 82-26 66-34 44-60-10-52-62-17-82Z" fill="#ea572e" />
        <path d="M-22-94C-62-96-66-50-45-34M22-94C62-96 66-50 45-34" fill="none" stroke="#ea572e" strokeWidth="11" />
        <path d="M-49-22L-33-6-16-22 0-6 16-22 33-6 49-22M-48 8H48M-43 22H43" fill="none" stroke="#1d140d" strokeWidth="6" />
      </g>
      {/* amonite */}
      <g className="sc-find" transform="translate(1400 790)" style={late(260)}>
        <circle r="66" fill="#e5ae32" />
        <path d={`M62 0${times(60, (i) => { const a = i * 0.26; const q = 62 * Math.exp(-0.115 * a); return `L${r1(q * Math.cos(a))} ${r1(q * Math.sin(a))}`; }).join("")}`} fill="none" stroke="#1d140d" strokeWidth="6" strokeLinejoin="round" />
      </g>
      {/* engrenagem: a peça que não devia estar ali */}
      <g className="sc-find" transform="translate(1150 850) rotate(12)" style={late(480)}>
        {times(10, (i) => (
          <rect key={i} x="-10" y="-64" width="20" height="24" fill="#92dbac" transform={`rotate(${i * 36})`} />
        ))}
        <circle r="48" fill="#92dbac" />
        <circle r="18" fill="#2c1a10" />
      </g>
      {/* osso */}
      <g className="sc-find" transform="translate(470 852) rotate(14)" style={late(680)}>
        <path d="M-70-8C-92-34-108-2-88 4-108 14-88 40-68 16H68C88 40 108 14 88 4 108-2 92-34 70-8Z" fill="#fbf1dc" />
      </g>
      <g fill="#e5ae32">
        {times(26, (i) => (
          <circle key={i} className="sc-fly" cx={r1(rnd(i, 11) * 1600)} cy={r1(420 + rnd(i, 12) * 240)} r={r1(1.5 + rnd(i, 13) * 3)} style={late(rnd(i, 14) * 3400)} />
        ))}
      </g>
    </>
  );
}

/* ------------------------------------------------------------- DECODE */

/** Alfabeto inventado: formas geométricas simples numa caixa de 60. */
const GLYPHS = [
  "M10 50L30 10 50 50ZM30 34V50",
  "M30 10A20 20 0 1 1 29.9 10ZM30 24V36",
  "M10 10H50V50H10ZM10 30H50",
  "M10 16C24 4 36 28 50 16M10 32C24 20 36 44 50 32M10 48C24 36 36 60 50 48",
  "M30 8L52 30 30 52 8 30ZM20 30H40",
  "M12 50V10H48M12 30H36",
  "M10 50A20 20 0 0 1 50 50M30 10V22M12 18L20 26M48 18L40 26",
  "M14 10V50M30 10V50M46 10V50M14 30H46",
  "M10 12L50 48M50 12L10 48M30 8V20",
  "M48 14A20 20 0 1 0 48 46M30 30H50",
];

function Decode() {
  const cols = [0, 1, 12, 13];
  return (
    <>
      <g fill="none" stroke="#598290" strokeWidth="2" opacity=".35">
        <circle cx="800" cy="900" r="420" />
        <circle cx="800" cy="900" r="560" strokeDasharray="6 14" />
        <circle cx="800" cy="900" r="700" />
        {times(24, (i) => {
          const a = Math.PI + (i * Math.PI) / 23;
          return <path key={i} d={`M${r1(800 + 560 * Math.cos(a))} ${r1(900 + 560 * Math.sin(a))}L${r1(800 + (i % 3 ? 600 : 700) * Math.cos(a))} ${r1(900 + (i % 3 ? 600 : 700) * Math.sin(a))}`} />;
        })}
      </g>
      {cols.flatMap((c, k) =>
        times(8, (row) => {
          const n = k * 8 + row;
          // Some em direção ao miolo, onde fica o texto.
          const depth = Math.min(c, 13 - c);
          return (
            <g key={n} transform={`translate(${c * 114.3 + 18} ${row * 112 + 14})`} opacity={[1, 0.45][depth]}>
              <rect width="80" height="84" rx="4" fill="#598290" opacity=".22" />
              <path className="sc-glyph" d={GLYPHS[Math.floor(rnd(n, 15) * GLYPHS.length)]} transform="translate(10 12)" fill="none" stroke="#92dbac" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" style={late(rnd(n, 16) * 1400)} data-on={rnd(n, 17) > 0.6 ? "" : undefined} />
            </g>
          );
        }),
      )}
    </>
  );
}

/* ------------------------------------------------------------ REBUILT */

function Column({ x, seed }: { x: number; seed: number }) {
  const rows = 9;
  return (
    <g transform={`translate(${x} 0)`}>
      {times(rows, (r) => {
        const y = 804 - r * 84;
        const split = r % 2 ? [0, 84] : [0, 56, 140];
        const ends = [...split.slice(1), 200];
        return split.map((sx, k) => {
          const n = seed + r * 5 + k;
          const missing = r > 2 && rnd(n, 18) > 0.62;
          const w = ends[k] - sx - 6;
          return missing ? (
            <g key={n}>
              <rect x={sx} y={y} width={w} height="78" fill="none" stroke="#598290" strokeWidth="3" strokeDasharray="9 8" />
              <rect className="sc-block" x={sx} y={y} width={w} height="78" fill="#ea572e" style={late(r * 110 + k * 60)} />
            </g>
          ) : (
            <rect key={n} x={sx} y={y} width={w} height="78" fill={["#dcc9a6", "#cfb98f", "#e3d3b4"][Math.floor(rnd(n, 19) * 3)]} />
          );
        });
      })}
      <path d="M-22 30H216V56H-22ZM-10 62H204V78H-10Z" fill="#cfb98f" />
    </g>
  );
}

function Rebuilt() {
  return (
    <>
      <g stroke="#598290" fill="none" opacity=".3">
        {times(17, (i) => (
          <path key={i} d={`M${i * 100} 0V900`} strokeWidth={i % 4 ? 1 : 2.5} />
        ))}
        {times(9, (i) => (
          <path key={i} d={`M0 ${i * 100 + 50}H1600`} strokeWidth={i % 4 ? 1 : 2.5} />
        ))}
        <path d="M300 900V520A500 440 0 0 1 1300 520V900" strokeWidth="4" strokeDasharray="14 10" />
        <path d="M300 520H1300M800 80V520" strokeWidth="2" />
      </g>
      <Column x={-64} seed={3} />
      <Column x={1464} seed={71} />
      <rect y="888" width="1600" height="12" fill="#17110c" />
    </>
  );
}

/* ---------------------------------------------------------- SUBMERGED */

function Kelp({ x, h, c, i }: { x: number; h: number; c: string; i: number }) {
  const n = Math.floor(h / 46);
  return (
    <g className="sc-kelp" style={late(i * 420)}>
      <path d={`M${x} 900${times(n, (k) => `q${k % 2 ? 26 : -26} -23 0 -46`).join("")}`} fill="none" stroke={c} strokeWidth="9" strokeLinecap="round" />
      {times(n - 1, (k) => (
        <path key={k} d={`M${x} ${862 - k * 46}q${k % 2 ? 54 : -54} -34 ${k % 2 ? 66 : -66} -66q${k % 2 ? -46 : 46} 12 ${k % 2 ? -66 : 66} 66`} fill={c} />
      ))}
    </g>
  );
}

function Submerged() {
  return (
    <>
      <defs>
        <linearGradient id="sc-sea" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#0083ae" stopOpacity=".95" />
          <stop offset=".55" stopColor="#0083ae" stopOpacity=".18" />
          <stop offset="1" stopColor="#021a24" />
        </linearGradient>
        <linearGradient id="sc-ray" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#abd8e7" stopOpacity=".55" />
          <stop offset="1" stopColor="#abd8e7" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#sc-sea)" />
      <g className="sc-rays" fill="url(#sc-ray)">
        <path d="M240 0H380L250 760H-40Z" />
        <path d="M620 0H700L640 800H440Z" opacity=".7" />
        <path d="M980 0H1120L1230 780H960Z" opacity=".8" />
        <path d="M1330 0H1410L1660 720H1480Z" />
      </g>
      <g fill="#6080a3" opacity=".6">
        {times(11, (i) => (
          <path key={i} d="M0 0C14-13 36-13 48 0L64-12V12L48 0C36 13 14 13 0 0Z" transform={`translate(${r1(1130 + (i % 4) * 92 + rnd(i, 20) * 40)} ${r1(150 + Math.floor(i / 4) * 62 + rnd(i, 21) * 30)}) scale(${r1(0.7 + rnd(i, 22) * 0.5)})`} />
        ))}
      </g>
      <path d="M0 822Q230 760 470 826T980 832T1600 800V900H0Z" fill="#0a4152" />
      <Kelp x={90} h={430} c="#0b5a5c" i={0} />
      <Kelp x={200} h={300} c="#12807a" i={1} />
      <Kelp x={1520} h={470} c="#0b5a5c" i={2} />
      <Kelp x={1405} h={320} c="#12807a" i={3} />
      {/* coral */}
      <g fill="none" stroke="#fc973e" strokeWidth="13" strokeLinecap="round">
        <path d="M300 890V800M300 850L262 806V776M300 834L340 790V764M340 804L362 782" />
        <path d="M1310 892V816M1310 862L1346 822V792M1310 846L1276 808V786" />
      </g>
      <path d="M0 870Q420 842 820 878T1600 864V900H0Z" fill="#021a24" />
      <g fill="none" stroke="#abd8e7" strokeWidth="3">
        {times(30, (i) => (
          <circle key={i} className="sc-bubble" cx={r1((rnd(i, 23) < 0.5 ? rnd(i, 24) * 0.32 : 0.68 + rnd(i, 24) * 0.32) * 1600)} cy={r1(140 + rnd(i, 25) * 680)} r={r1(5 + rnd(i, 26) * 15)} style={late(rnd(i, 27) * 5000)} />
        ))}
      </g>
    </>
  );
}

const ART: Record<SeasonLook, () => ReactNode> = { bioglow: Bioglow, biobuzz: Biobuzz, unearthed: Unearthed, decode: Decode, rebuilt: Rebuilt, submerged: Submerged };
