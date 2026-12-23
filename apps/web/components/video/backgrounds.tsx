import type { ReactElement } from "react";
import type { BackgroundId } from "@/lib/catalog";
import { sin } from "@/lib/timeline";

// Kanvas 1080x1920. Semua layer digambar dari x=-200 sampai 1280 supaya aman untuk pan dan parallax.
// `pan` = geser kamera (px), `t` = detik. Tidak ada nilai acak: preview dan render harus identik.
type LayerProps = { pan: number; t: number; id: string };

const hash = (n: number) => {
  let x = Math.imul(n + 1, 0x9e3779b1);
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
  return ((x ^ (x >>> 13)) >>> 0) / 2 ** 32;
};
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const shift = (pan: number, depth: number) => `translate(${(pan * depth).toFixed(2)} 0)`;

const STARS = range(70).map((i) => ({ x: -200 + hash(i + 1) * 1480, y: hash(i + 91) * 820, r: 1.5 + hash(i + 7) * 2.4 }));

function House({ x, y, s = 1, lit = true }: { x: number; y: number; s?: number; lit?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x={-120} y={-120} width={240} height={120} fill="#1a2a33" />
      <rect x={-150} y={-10} width={300} height={16} fill="#12202a" />
      <path d="M-175 -112 L-95 -190 L-60 -190 L-35 -240 L35 -240 L60 -190 L95 -190 L175 -112Z" fill="#101c26" />
      <path d="M-35 -240 L35 -240 L60 -190 L95 -190 L175 -112 L120 -112 L60 -178 L20 -178Z" fill="#1b2c37" />
      <rect x={-22} y={-84} width={44} height={84} fill="#0d1820" />
      {[-88, 48].map((wx) => (
        <g key={wx}>
          <rect x={wx} y={-82} width={40} height={42} fill={lit ? "#e9b95c" : "#22343f"} />
          <path d={`M${wx + 20} -82v42M${wx} -61h40`} stroke="#1a2a33" strokeWidth={5} />
        </g>
      ))}
      <path d="M-140 -112V0M140 -112V0" stroke="#22343f" strokeWidth={9} />
    </g>
  );
}

function Palm({ x, y, s = 1, t, fill }: { x: number; y: number; s?: number; t: number; fill: string }) {
  const sway = sin(t * 0.9 + x) * 2;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-13 0 C-4 -150 -26 -280 14 -420 L30 -416 C0 -280 20 -140 15 0Z" fill={fill} />
      <g transform={`translate(22 -418) rotate(${sway.toFixed(2)})`} fill={fill}>
        {[-165, -130, -95, -55, -20, 12, 180].map((a, i) => (
          <path key={a} transform={`rotate(${a})`} d={`M0 -7 C60 -44 130 -38 ${190 - (i % 3) * 18} 16 C130 -4 60 2 0 9Z`} />
        ))}
        <circle cx={-10} cy={14} r={13} />
        <circle cx={14} cy={18} r={12} />
      </g>
    </g>
  );
}

function VillageBack({ pan, t, id }: LayerProps) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0c1a2b" />
          <stop offset="0.6" stopColor="#1d3d4d" />
          <stop offset="1" stopColor="#3d6467" />
        </linearGradient>
        <linearGradient id={`${id}mist`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6f938c" stopOpacity="0" />
          <stop offset="1" stopColor="#6f938c" stopOpacity="0.45" />
        </linearGradient>
        <radialGradient id={`${id}halo`}>
          <stop offset="0.3" stopColor="#dfe6cf" stopOpacity="0.34" />
          <stop offset="1" stopColor="#dfe6cf" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x={-200} width={1480} height={1300} fill={`url(#${id}sky)`} />
      <g transform={shift(pan, 0.15)}>
        {STARS.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#dfe6cf" opacity={0.35 + 0.35 * sin(t * 1.4 + i)} />
        ))}
        <circle cx={770} cy={400} r={290} fill={`url(#${id}halo)`} />
        <circle cx={770} cy={400} r={118} fill="#e6e8d0" />
        <g fill="#ccd2b8">
          <circle cx={735} cy={370} r={24} />
          <circle cx={806} cy={428} r={34} />
          <circle cx={790} cy={340} r={12} />
        </g>
      </g>
      {/* FR-009d: badan gunung dan punggung terangnya satu group. */}
      <g transform={shift(pan, 0.3)}>
        <path d="M-260 1200 L120 720 Q165 676 205 722 L300 836 L470 1010 L640 890 Q700 850 755 900 L1340 1220Z" fill="#1c3847" />
        <path d="M205 722 L300 836 L470 1010 L560 1200 L330 1200 L250 960Z" fill="#27495a" />
        <rect x={-260} y={960} width={1600} height={260} fill={`url(#${id}mist)`} />
      </g>
      <g transform={shift(pan, 0.6)}>
        <path d="M-300 1180 Q-80 1090 160 1150 T640 1120 T1100 1140 T1420 1120 V1420 H-300Z" fill="#152d35" />
        <Palm x={90} y={1230} s={0.92} t={t} fill="#10232b" />
        <Palm x={960} y={1240} s={1.12} t={t} fill="#10232b" />
        <House x={330} y={1262} s={1.05} />
        <House x={870} y={1250} s={0.8} lit={false} />
        <Palm x={545} y={1240} s={0.7} t={t} fill="#10232b" />
        <path d="M-300 1258 Q200 1226 620 1252 T1420 1240 V1440 H-300Z" fill="#1c3a3a" />
      </g>
      <g transform={shift(pan, 1)}>
        <rect x={-400} y={1330} width={1880} height={30} fill="#2c4a42" />
        <rect x={-400} y={1355} width={1880} height={260} fill="#2a3239" />
        <rect x={-400} y={1355} width={1880} height={9} fill="#46525a" />
        {range(10).map((i) => (
          <path key={i} d={`M${-340 + i * 190} 1488h104l-10 14h-104z`} fill="#b9b693" />
        ))}
        <rect x={-400} y={1604} width={1880} height={400} fill="#1a3230" />
      </g>
    </>
  );
}

function VillageFront({ pan, t }: LayerProps) {
  return (
    <g transform={shift(pan, 1.3)}>
      <path d="M-420 1700 Q-100 1640 240 1690 T860 1680 T1500 1660 V2000 H-420Z" fill="#0e1f22" />
      {range(44).map((i) => {
        const x = -400 + i * 43;
        const h = 40 + hash(i + 3) * 80;
        const b = sin(t * 1.3 + i * 0.7) * 7;
        return <path key={i} d={`M${x} 1720 Q${x + 4} ${1690 - h / 2} ${x + 14 + b} ${1690 - h} Q${x + 20} ${1690 - h / 2} ${x + 26} 1720Z`} fill="#0e1f22" />;
      })}
    </g>
  );
}

const STALKS = [
  { depth: 0.35, n: 19, w: 20, fill: "#2f5a52", node: "#3b6a60", seed: 11, bottom: 1360 },
  { depth: 0.65, n: 13, w: 32, fill: "#214640", node: "#30594f", seed: 47, bottom: 1410 },
];

function Bamboo({ x, w, bottom, lean, fill, node }: { x: number; w: number; bottom: number; lean: number; fill: string; node: string }) {
  return (
    <g transform={`rotate(${lean.toFixed(2)} ${x} ${bottom})`}>
      <rect x={x - w / 2} y={-240} width={w} height={bottom + 240} fill={fill} />
      {range(9).map((k) => (
        <rect key={k} x={x - w / 2 - 3} y={bottom - 120 - k * (150 + w)} width={w + 6} height={7} rx={3} fill={node} />
      ))}
    </g>
  );
}

function Leaves({ x, y, s, r, fill }: { x: number; y: number; s: number; r: number; fill: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r.toFixed(2)}) scale(${s})`} fill={fill}>
      {[-50, -18, 14, 46, 78].map((a) => (
        <path key={a} transform={`rotate(${a + 90})`} d="M0 0 C40 -22 110 -18 165 0 C110 14 40 14 0 0Z" />
      ))}
    </g>
  );
}

function BambooBack({ pan, t, id }: LayerProps) {
  return (
    <>
      <defs>
        <radialGradient id={`${id}glow`} cx="0.5" cy="0.42" r="0.75">
          <stop offset="0" stopColor="#8fb09a" />
          <stop offset="0.4" stopColor="#456f66" />
          <stop offset="1" stopColor="#13292c" />
        </radialGradient>
        <linearGradient id={`${id}fog`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a4bfa9" stopOpacity="0" />
          <stop offset="0.7" stopColor="#a4bfa9" stopOpacity="0.38" />
          <stop offset="1" stopColor="#a4bfa9" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x={-200} width={1480} height={1920} fill={`url(#${id}glow)`} />
      {STALKS.map((l, li) => (
        <g key={li} transform={shift(pan, l.depth)}>
          {range(l.n).map((i) => (
            <Bamboo
              key={i}
              x={-260 + (i * 1600) / l.n + hash(i + l.seed) * 60}
              w={l.w * (0.8 + hash(i + l.seed * 2) * 0.5)}
              bottom={l.bottom}
              lean={(hash(i + l.seed * 3) - 0.5) * 9 + sin(t * 0.7 + i) * 0.35}
              fill={l.fill}
              node={l.node}
            />
          ))}
          <rect x={-300} y={900} width={1680} height={560} fill={`url(#${id}fog)`} />
        </g>
      ))}
      <g transform={shift(pan, 1)}>
        <path d="M-400 1330 Q-60 1290 300 1326 T980 1312 T1500 1330 V2000 H-400Z" fill="#1d3a34" />
        <path d="M-400 1420 Q100 1380 560 1420 T1500 1410 V2000 H-400Z" fill="#3b3f37" />
        <path d="M-400 1420 Q100 1380 560 1420 T1500 1410 V1436 Q900 1446 560 1446 T-400 1446Z" fill="#54574a" />
        <g transform="translate(300 1450)">
          <path d="M-42 0 V-104 Q-42 -140 0 -140 Q42 -140 42 -104 V0Z" fill="#b4b8a2" />
          <path d="M10 -138 Q42 -134 42 -104 V0 H10Z" fill="#8a917f" />
          <path d="M-42 -96 V-104 Q-42 -140 0 -140 Q42 -140 42 -104 V-96Z" fill="#a08a3c" />
        </g>
      </g>
    </>
  );
}

function BambooFront({ pan, t }: LayerProps) {
  return (
    <g transform={shift(pan, 1.35)}>
      <Bamboo x={-30} w={78} bottom={1960} lean={-2.4} fill="#0d2022" node="#183335" />
      <Bamboo x={1096} w={92} bottom={1960} lean={2.6} fill="#0d2022" node="#183335" />
      <Leaves x={60} y={230} s={2} r={6 + sin(t * 0.8) * 3} fill="#0d2022" />
      <Leaves x={1010} y={120} s={2.3} r={-14 + sin(t * 0.7 + 1) * 3} fill="#0d2022" />
      <path d="M-420 1780 Q0 1700 420 1770 T1080 1750 T1500 1760 V2000 H-420Z" fill="#0d2022" />
    </g>
  );
}

function CarBack({ pan, t, id }: LayerProps) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}out`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#12283a" />
          <stop offset="1" stopColor="#41676a" />
        </linearGradient>
        <linearGradient id={`${id}roof`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#15191d" />
          <stop offset="1" stopColor="#2b3136" />
        </linearGradient>
        <clipPath id={`${id}win`}>
          <path d="M250 560 Q540 520 830 560 L900 930 H180Z" />
          <path d="M-240 520 L130 560 L70 1050 L-240 1100Z" />
          <path d="M1320 520 L950 560 L1010 1050 L1320 1100Z" />
        </clipPath>
      </defs>
      <rect x={-200} width={1480} height={1920} fill="#23282d" />
      <g clipPath={`url(#${id}win)`}>
        <rect x={-240} y={480} width={1560} height={640} fill={`url(#${id}out)`} />
        <circle cx={650 + pan * 0.2} cy={650} r={34} fill="#e6e8d0" />
        {/* Pohon menjauh ke titik hilang di kaca belakang */}
        {range(8).map((i) => {
          const p = ((((i / 8 - t * 0.22) % 1) + 1) % 1) ** 2;
          const side = i % 2 ? 1 : -1;
          return (
            <g key={i} transform={`translate(${540 + side * (30 + p * 620)} ${800 + p * 200}) scale(${0.12 + p * 1.5})`} opacity={Math.min(1, p * 9)}>
              <path d="M-14 0 L-7 -330 H7 L14 0Z M0 -390 L120 -170 H-120Z M0 -300 L150 -70 H-150Z" fill="#0f2229" />
            </g>
          );
        })}
        <path d="M530 802 H550 L720 1100 H360Z" fill="#27343a" />
        <path d="M-240 1000 Q540 760 1320 1000 V1120 H-240Z" fill="#0f2229" opacity={0.35} />
      </g>
      <path d="M-200 0 H1280 V500 Q540 440 -200 500Z" fill={`url(#${id}roof)`} />
      <path d="M250 560 Q540 520 830 560 L900 930 H180Z M130 560 L70 1050 M950 560 L1010 1050" fill="none" stroke="#14181b" strokeWidth={16} />
      <path d="M90 1010 Q90 950 160 950 H920 Q990 950 990 1010 V1920 H90Z" fill="#3a3431" />
      <path d="M540 950 V1920" stroke="#292422" strokeWidth={10} />
      <path d="M110 1000 Q110 966 160 966 H920 Q970 966 970 1000" fill="none" stroke="#544b45" strokeWidth={8} />
    </>
  );
}

function CarFront({ pan }: LayerProps) {
  return (
    <g transform={shift(pan, 0.5)}>
      {/* Sandaran kursi penumpang depan */}
      <path d="M560 1420 Q560 1300 660 1290 H880 Q980 1300 980 1420 L1010 1920 H530Z" fill="#1e2327" />
      <path d="M690 1300 V1250 M850 1300 V1250" stroke="#4a5257" strokeWidth={14} />
      <rect x={656} y={1150} width={228} height={118} rx={42} fill="#262c31" />
      <path d="M590 1420 Q590 1330 670 1322 H870 Q950 1330 950 1420" fill="none" stroke="#30373c" strokeWidth={8} />
    </g>
  );
}

/** Dasbor digambar paling depan, setelah sopir. */
export function Dashboard({ turn }: { turn: number }) {
  return (
    <g>
      <path d="M-220 1770 Q330 1640 700 1730 T1300 1750 V1960 H-220Z" fill="#12161a" />
      <path d="M-220 1770 Q330 1640 700 1730 T1300 1750" fill="none" stroke="#2f363b" strokeWidth={9} />
      <g transform={`translate(330 1660) scale(1 .8) rotate(${turn.toFixed(2)})`} fill="none" stroke="#0a0d10">
        <circle r={186} strokeWidth={34} />
        <circle r={196} strokeWidth={5} stroke="#39424a" />
        <path d="M-180 0 H180 M0 0 V180" strokeWidth={30} />
        <circle r={46} fill="#0a0d10" />
      </g>
    </g>
  );
}

export function OldCar({ t, moving, children, id }: { t: number; moving: boolean; children?: React.ReactNode; id: string }) {
  const bob = moving ? sin(t * 22) * 2.4 : 0;
  const spin = moving ? t * 420 : 0;
  return (
    <g>
      <defs>
        <linearGradient id={`${id}beam`} x1="0" x2="1">
          <stop offset="0" stopColor="#f0d98a" stopOpacity="0.62" />
          <stop offset="1" stopColor="#f0d98a" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${id}glass`}>
          <path d="M-205 -222 L-150 -345 H20 V-222Z M42 -345 H120 L205 -222 H42Z" />
        </clipPath>
      </defs>
      <path d="M352 -178 L900 -290 V40 L352 -120Z" fill={`url(#${id}beam)`} />
      <ellipse cy={4} rx={390} ry={22} fill="#0b1114" opacity={0.6} />
      <g transform={`translate(0 ${bob.toFixed(2)})`}>
        <path d="M-205 -222 L-150 -345 H20 V-222Z M42 -345 H120 L205 -222 H42Z" fill="#33505a" />
        <g clipPath={`url(#${id}glass)`}>{children}</g>
        <path
          fillRule="evenodd"
          d="M-362 -60 V-170 Q-362 -218 -300 -222 H-240 L-176 -350 Q-166 -372 -140 -372 H120 Q142 -372 154 -356 L232 -222 L320 -204 Q360 -196 360 -150 V-60Z M-205 -222 L-150 -345 H20 V-222Z M42 -345 H120 L205 -222 H42Z"
          fill="#8b4a3a"
        />
        <path d="M-362 -118 H360 V-60 H-362Z" fill="#6b372c" />
        <path d="M-362 -124 H360" stroke="#c0b79a" strokeWidth={7} />
        <path d="M31 -340 V-64 M-215 -214 V-64 M215 -210 V-90" stroke="#5a2d24" strokeWidth={5} />
        <rect x={-30} y={-196} width={46} height={10} rx={5} fill="#c0b79a" />
        <rect x={334} y={-178} width={28} height={46} rx={8} fill="#f0dfa0" />
        <rect x={-364} y={-178} width={18} height={44} rx={6} fill="#c8443a" />
        <rect x={-386} y={-78} width={770} height={24} rx={10} fill="#a9a48f" />
      </g>
      {[-222, 222].map((x) => (
        <g key={x} transform={`translate(${x} -58) rotate(${spin % 360})`}>
          <circle r={64} fill="#14181b" />
          <circle r={34} fill="#a9a48f" />
          <path d="M-30 0H30M0 -30V30" stroke="#5f5c50" strokeWidth={8} />
        </g>
      ))}
    </g>
  );
}

export const backgrounds: Record<BackgroundId, { Back: (p: LayerProps) => ReactElement; Front: (p: LayerProps) => ReactElement | null; groundY: number }> = {
  village_road_night: { Back: VillageBack, Front: VillageFront, groundY: 1500 },
  roadside_bamboo_night: { Back: BambooBack, Front: BambooFront, groundY: 1540 },
  car_interior_night: { Back: CarBack, Front: CarFront, groundY: 1960 },
};
