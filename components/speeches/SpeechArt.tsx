import type { ReactNode } from "react";
import type { ArtId, SpeechColors, SpeechPrint } from "@/lib/speeches/speech";

/**
 * Artes do verso, desenhadas em código no formato A5 (1480 × 2100). São
 * desenhos próprios, sem marcas de programas ou temporadas, e usam as cores do
 * evento. O sorteio tem semente fixa: a mesma folha sai igual toda vez.
 */

const W = 1480;
const H = 2100;

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}
const n = (v: number) => Math.round(v * 10) / 10;

/** Versão clara: papel branco, traço nas cores do evento. */
export function artColors(c: SpeechColors, ink: SpeechPrint["ink"]): SpeechColors {
  return ink === "event" ? c : { bg: "#ffffff", accent: c.accent, second: c.second, text: "#1a1814" };
}

function gear(cx: number, cy: number, r: number, teeth: number, turn = 0) {
  const p: string[] = [];
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2 + turn;
    const st = (Math.PI * 2) / teeth;
    for (const [k, rr] of [[0, r], [0.14, r * 1.17], [0.42, r * 1.17], [0.56, r]] as const) p.push(`${n(cx + Math.cos(a + st * k) * rr)} ${n(cy + Math.sin(a + st * k) * rr)}`);
  }
  return `M${p.join("L")}Z`;
}
const Gear = ({ x, y, r, t, fill, turn, bg }: { x: number; y: number; r: number; t: number; fill: string; turn?: number; bg: string }) => (
  <g>
    <path d={gear(x, y, r, t, turn)} fill={fill} />
    <circle cx={x} cy={y} r={r * 0.68} fill={bg} />
    <circle cx={x} cy={y} r={r * 0.56} fill={fill} />
    <circle cx={x} cy={y} r={r * 0.2} fill={bg} />
  </g>
);

function Trophy({ c }: { c: SpeechColors }) {
  const rays = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    const b = a + Math.PI / 24;
    return `M740 820L${n(740 + Math.cos(a) * 1900)} ${n(820 + Math.sin(a) * 1900)}L${n(740 + Math.cos(b) * 1900)} ${n(820 + Math.sin(b) * 1900)}Z`;
  }).join("");
  return (
    <>
      <path d={rays} fill={c.accent} opacity={0.16} />
      <circle cx={740} cy={820} r={500} fill={c.bg} />
      <circle cx={740} cy={820} r={470} fill="none" stroke={c.second} strokeWidth={14} strokeDasharray="4 34" strokeLinecap="round" />
      <g fill="none" stroke={c.accent} strokeWidth={46}>
        <path d="M520 600C360 590 350 800 560 850" />
        <path d="M960 600C1120 590 1130 800 920 850" />
      </g>
      <path d="M500 540H980C980 800 920 960 740 980C560 960 500 800 500 540Z" fill={c.accent} />
      <path d="M560 580H640C640 760 660 860 700 930C600 880 565 760 560 580Z" fill={c.bg} opacity={0.25} />
      <path d="M705 970H775V1070H705Z" fill={c.accent} />
      <path d="M600 1070H880L910 1150H570Z" fill={c.second} />
      {/* Cabeça de robô gravada na taça. */}
      <g fill={c.bg}>
        <path d="M650 660H830V800H650Z" />
        <path d="M733 610H747V660H733Z" />
        <circle cx={740} cy={605} r={16} />
      </g>
      <circle cx={700} cy={725} r={17} fill={c.accent} />
      <circle cx={780} cy={725} r={17} fill={c.accent} />
      <path d="M700 768H780" stroke={c.accent} strokeWidth={9} />
    </>
  );
}

const Gears = ({ c }: { c: SpeechColors }) => (
  <>
    <Gear x={1180} y={330} r={430} t={22} fill={c.accent} bg={c.bg} />
    <Gear x={520} y={760} r={300} t={16} fill={c.second} turn={0.1} bg={c.bg} />
    <Gear x={1010} y={1060} r={235} t={13} fill={c.accent} turn={0.2} bg={c.bg} />
    <Gear x={120} y={250} r={190} t={11} fill={c.accent} bg={c.bg} />
    <Gear x={130} y={1190} r={225} t={13} fill={c.accent} turn={0.15} bg={c.bg} />
    <Gear x={1410} y={1230} r={170} t={10} fill={c.second} bg={c.bg} />
    <Gear x={650} y={1300} r={120} t={9} fill={c.second} turn={0.3} bg={c.bg} />
  </>
);

function Circuit({ c }: { c: SpeechColors }) {
  const r = rng(77);
  const items: ReactNode[] = [];
  for (let i = 0; i < 26; i++) {
    const x0 = 40 + i * 56;
    const top = i % 2 === 0;
    const len = 260 + r() * 560;
    const bend = (r() - 0.5) * 220;
    const y0 = top ? -20 : 1520;
    const d = top ? 1 : -1;
    const y1 = y0 + d * len;
    const x1 = Math.max(40, Math.min(W - 40, x0 + bend));
    const y2 = y1 + d * Math.abs(x1 - x0);
    const y3 = y2 + d * (60 + r() * 160);
    const col = i % 3 === 0 ? c.second : c.accent;
    items.push(<path key={i} d={`M${x0} ${n(y0)}V${n(y1)}L${n(x1)} ${n(y2)}V${n(y3)}`} fill="none" stroke={col} strokeWidth={i % 4 === 0 ? 16 : 9} />, <circle key={`c${i}`} cx={n(x1)} cy={n(y3)} r={i % 4 === 0 ? 26 : 17} fill={c.bg} stroke={col} strokeWidth={9} />);
  }
  return (
    <>
      {items}
      <path d="M500 560H980V1040H500Z" fill={c.bg} stroke={c.accent} strokeWidth={18} />
      {Array.from({ length: 7 }, (_, i) => (
        <path key={i} d={`M${550 + i * 63} 500V560M${550 + i * 63} 1040V1100M440 ${610 + i * 63}H500M980 ${610 + i * 63}H1040`} stroke={c.accent} strokeWidth={14} />
      ))}
      <circle cx={660} cy={760} r={46} fill={c.second} />
      <circle cx={820} cy={760} r={46} fill={c.second} />
      <path d="M640 900C690 950 790 950 840 900" fill="none" stroke={c.second} strokeWidth={24} strokeLinecap="round" />
    </>
  );
}

function Confetti({ c }: { c: SpeechColors }) {
  const r = rng(41);
  return (
    <>
      {Array.from({ length: 230 }, (_, i) => {
        const y = Math.pow(r(), 1.25) * 1500 - 20;
        const x = r() * W;
        const s = 16 + r() * 34;
        const col = [c.accent, c.second, c.text][i % 5 === 4 ? 2 : i % 2];
        const t = `translate(${n(x)} ${n(y)}) rotate(${Math.round(r() * 360)})`;
        const k = i % 4;
        return k === 0 ? (
          <circle key={i} cx={n(x)} cy={n(y)} r={n(s * 0.42)} fill={col} />
        ) : k === 1 ? (
          <path key={i} transform={t} d={`M${n(-s)} 0q${n(s / 2)} ${n(-s)} ${n(s)} 0t${n(s)} 0`} fill="none" stroke={col} strokeWidth={9} strokeLinecap="round" />
        ) : (
          <rect key={i} transform={t} x={n(-s / 2)} y={n(-s / 4)} width={n(s)} height={n(s / 2)} fill={col} />
        );
      })}
    </>
  );
}

function Hive({ c }: { c: SpeechColors }) {
  const r = rng(19);
  const R = 118;
  const hex = (cx: number, cy: number, s: number) => "M" + Array.from({ length: 6 }, (_, i) => `${n(cx + Math.sin((i * Math.PI) / 3) * s)} ${n(cy + Math.cos((i * Math.PI) / 3) * s)}`).join("L") + "Z";
  const out: ReactNode[] = [];
  for (let row = 0; row < 10; row++)
    for (let col = 0; col < 9; col++) {
      const x = col * R * 1.732 + (row % 2 ? R * 0.866 : 0);
      const y = row * R * 1.5;
      // Os favos rareiam para baixo, onde ficam os textos.
      const v = r() + row * 0.055;
      if (v > 1.05) continue;
      out.push(v < 0.3 ? <path key={`${row}-${col}`} d={hex(x, y, R * 0.9)} fill={c.accent} /> : v < 0.46 ? <path key={`${row}-${col}`} d={hex(x, y, R * 0.9)} fill={c.second} /> : <path key={`${row}-${col}`} d={hex(x, y, R * 0.86)} fill="none" stroke={c.accent} strokeWidth={8} opacity={0.55} />);
    }
  return <>{out}</>;
}

function Waves({ c }: { c: SpeechColors }) {
  const wave = (y: number, amp: number, phase: number) => {
    let d = `M-20 -20H${W + 20}V${y}`;
    for (let x = W + 20; x >= -20; x -= 40) d += `L${x} ${n(y + Math.sin(x / 230 + phase) * amp + Math.sin(x / 97 + phase * 2) * amp * 0.25)}`;
    return d + "Z";
  };
  return (
    <>
      <path d={wave(1420, 80, 0.4)} fill={c.second} opacity={0.35} />
      <path d={wave(1230, 95, 1.5)} fill={c.second} opacity={0.7} />
      <path d={wave(1010, 90, 2.7)} fill={c.accent} opacity={0.75} />
      <path d={wave(760, 85, 3.9)} fill={c.accent} />
      <circle cx={1090} cy={360} r={170} fill={c.bg} opacity={0.9} />
      <circle cx={1090} cy={360} r={118} fill={c.second} />
    </>
  );
}

const DRAW: Record<Exclude<ArtId, "image">, (p: { c: SpeechColors }) => ReactNode> = { trophy: Trophy, gears: Gears, circuit: Circuit, confetti: Confetti, hive: Hive, waves: Waves };

/** Quebra o texto em até `max` linhas para caber na largura. */
function wrap(t: string, chars: number, max: number) {
  const lines: string[] = [""];
  for (const w of t.split(" ")) {
    const last = lines[lines.length - 1];
    if (last && (last + " " + w).length > chars) lines.push(w);
    else lines[lines.length - 1] = last ? `${last} ${w}` : w;
  }
  if (lines.length > max) lines.splice(max, lines.length, `${lines[max - 1].slice(0, chars - 1)}…`), lines.splice(max - 1, 1);
  return lines;
}

export function SpeechArt({ print, colors, event, title, className, plain }: { print: SpeechPrint; colors: SpeechColors; event: string; title: string; className?: string; /** Sem textos: para ficar atrás do discurso. */ plain?: boolean }) {
  if (print.art === "image" && print.image)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={print.image} alt="" className={className} />;
  const c = artColors(colors, print.ink);
  const Draw = DRAW[print.art === "image" ? "trophy" : print.art];
  const big = wrap(title, 17, 3);
  const small = wrap(event, 34, 2);
  const size = big.length > 2 ? 108 : 128;
  const y = 1985 - small.length * 62 - big.length * size * 1.05;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden className={className}>
      <rect width={W} height={H} fill={c.bg} />
      <Draw c={c} />
      {!plain && (
        <>
          <rect y={y - 190} width={W} height={H - y + 190} fill={c.bg} />
          <rect x={120} y={y - 105} width={180} height={18} fill={c.accent} />
          <text x={120} y={y + 60} fill={c.text} fontFamily='"Roboto Variable", sans-serif' fontWeight={900} fontSize={size} letterSpacing={-2}>
            {big.map((l, i) => (
              <tspan key={i} x={120} dy={i ? size * 1.05 : 0}>
                {l}
              </tspan>
            ))}
          </text>
          <text x={124} y={y + 60 + (big.length - 1) * size * 1.05 + 92} fill={c.text} opacity={0.8} fontFamily='"Roboto Variable", sans-serif' fontSize={50}>
            {small.map((l, i) => (
              <tspan key={i} x={124} dy={i ? 62 : 0}>
                {l}
              </tspan>
            ))}
          </text>
        </>
      )}
    </svg>
  );
}
