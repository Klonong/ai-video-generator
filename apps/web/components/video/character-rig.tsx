import type { ActionId, CharacterId, ExpressionId, FacingId } from "@/lib/catalog";
import { sin } from "@/lib/timeline";

// Rig: telapak kaki di (0,0), tinggi sekitar 850 unit. Semua gerak fungsi dari `t` (detik) dan `p` (progres shot 0-1).
const VARIANTS: Record<string, Record<string, string>> = {
  moustache_green: { coat: "#5d7350", coatDark: "#465a3d", skin: "#c08a63", skinDark: "#a3724f", hair: "#1d1a19" },
  beanie_blue: { coat: "#4a6880", coatDark: "#385166", skin: "#c99870", skinDark: "#ab7d59", hair: "#1d1a19", beanie: "#b06a43" },
  white_dress: { coat: "#dcdfd0", coatDark: "#aeb8ae", skin: "#cbd3c4", skinDark: "#a4b0a5", hair: "#11161a" },
  red_shawl: { coat: "#c9ccbd", coatDark: "#9fa99f", skin: "#cbd3c4", skinDark: "#a4b0a5", hair: "#11161a", shawl: "#a8382f", shawlDark: "#7f2822" },
};

type Pose = { near: [number, number]; far: [number, number]; head: number; look: number; torso: number };

/** Satu aksi menghasilkan sudut sendi (derajat, positif = menjauhi badan) dan dipakai semua karakter. */
function pose(action: ActionId, t: number, p: number): Pose {
  const breath = sin(t * 2) * 1.2;
  const base: Pose = { near: [9 + breath, -7], far: [9 + breath, -7], head: sin(t * 0.8) * 1.2, look: 1, torso: 0 };
  if (action === "DRIVE") {
    const steer = sin(t * 1.7) * 4;
    return { ...base, near: [24 + steer, -92], far: [24 - steer, -92], head: steer * 0.4 };
  }
  if (action === "WAVE") return { ...base, near: [138, 26 + sin(t * 3.4) * 24], head: 5 + sin(t * 1.1) * 2 };
  if (action === "LOOK_BACK") {
    const e = 1 - (1 - Math.min(1, Math.max(0, p * 2.2 - 0.25))) ** 3;
    return { ...base, look: 1 - 2 * e, head: -6 * e, torso: -3 * e };
  }
  return base;
}

function Arm({ side, angles, c, hand }: { side: 1 | -1; angles: [number, number]; c: Record<string, string>; hand: string }) {
  return (
    <g transform={`translate(${side * 92} -610) scale(${side} 1) rotate(${(-angles[0]).toFixed(2)})`}>
      <g transform={`translate(0 132) rotate(${(-angles[1]).toFixed(2)})`}>
        <circle cy={134} r={25} fill={hand} />
        <path d="M-25 -4 Q0 -26 25 -4 L20 120 H-20Z" fill={side === 1 ? c.coat : c.coatDark} />
      </g>
      <path d="M-32 0 Q0 -36 32 0 L26 134 Q0 156 -26 134Z" fill={side === 1 ? c.coat : c.coatDark} />
    </g>
  );
}

function Face({ expression, look, blink, ghost, c }: { expression: ExpressionId; look: number; blink: boolean; ghost: boolean; c: Record<string, string> }) {
  const eyeR = expression === "scared" ? 21 : expression === "angry" ? 14 : 16;
  const pupil = expression === "scared" ? 6 : 8;
  const brow = { neutral: 0, blank: 0, scared: -16, angry: 20 }[expression];
  const hollow = ghost && expression === "blank";
  return (
    <g transform={`translate(${(look * 17).toFixed(1)} 0)`}>
      {[-1, 1].map((s) => (
        <g key={s} transform={`translate(${s * 33} -4)`}>
          {ghost && <ellipse rx={27} ry={30} fill="#6e7d78" />}
          <g transform={`scale(1 ${blink ? 0.12 : 1})`}>
            <ellipse rx={eyeR} ry={eyeR * (expression === "angry" ? 0.75 : 1.08)} fill={hollow ? "#141a1d" : "#f1efdf"} />
            {!hollow && <circle cx={look * 4} cy={1} r={ghost ? pupil * 0.7 : pupil} fill={ghost && expression === "angry" ? "#a8382f" : "#17191b"} />}
          </g>
          {!hollow && <rect x={-20} y={expression === "scared" ? -44 : -34} width={40} height={9} rx={4} fill={c.hair} transform={`rotate(${s * -brow} 0 -34)`} />}
        </g>
      ))}
      <path d={`M${look * 4 - 4} 8 L${look * 15} 30 L${look * 2 - 3} 33`} fill="none" stroke={c.skinDark} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
      {expression === "scared" && <ellipse cy={60} rx={14} ry={18} fill="#3b1f1c" />}
      {expression === "angry" && (ghost ? <path d="M-32 48 Q0 38 32 48 Q26 88 0 90 Q-26 88 -32 48Z" fill="#2a1416" /> : <path d="M-22 64 Q0 50 22 64" fill="none" stroke="#3b1f1c" strokeWidth={8} strokeLinecap="round" />)}
      {(expression === "neutral" || expression === "blank") && <path d={ghost ? "M-20 58 H20" : "M-17 58 Q0 64 17 56"} fill="none" stroke="#4c2f29" strokeWidth={7} strokeLinecap="round" />}
    </g>
  );
}

export function CharacterRig({ characterId, variant, action, expression, facing, t, p }: {
  characterId: CharacterId;
  variant: string;
  action: ActionId;
  expression: ExpressionId;
  facing: FacingId;
  t: number;
  p: number;
}) {
  const c = VARIANTS[variant];
  if (!c) throw new Error(`CATALOG_ID_UNKNOWN ${variant}`);
  const j = pose(action, t, p);
  const ghost = characterId === "woman_ghost";
  const blink = !(ghost && expression === "blank") && t % 3.7 > 3.55;
  const breath = 1 + sin(t * 2) * 0.006;
  const float = ghost ? sin(t * 1.3) * 7 - 8 : 0;
  const hem = sin(t * 1.6) * 10;

  return (
    <g transform={`scale(${facing === "left" ? -1 : 1} 1)`}>
      <ellipse cy={2} rx={130} ry={16} fill="#0a1114" opacity={0.45} />
      <g transform={`translate(0 ${float.toFixed(2)})`}>
        {!ghost && (
          <g>
            <path d="M-78 -380 H-4 L-14 -14 H-70Z" fill="#2c3036" />
            <path d="M4 -380 H78 L70 -14 H14Z" fill="#383d44" />
            <path d="M-78 -18 H-14 V6 H-86 Q-88 -10 -78 -18Z M14 -18 H76 Q98 -10 98 6 H14Z" fill="#191b1e" />
          </g>
        )}
        <g transform={`rotate(${j.torso.toFixed(2)} 0 -370) scale(1 ${breath.toFixed(4)})`}>
          {ghost && <path d={`M-104 -800 Q-112 -700 -128 -470 Q-60 -430 0 -450 Q60 -430 128 -470 Q112 -700 104 -800Z`} fill={c.hair} />}
          <Arm side={-1} angles={j.far} c={c} hand={c.skinDark} />
          {ghost ? (
            <>
              <path d={`M-92 -625 Q0 -668 92 -625 Q78 -470 100 -330 Q128 -160 ${150 + hem} -30 L${110 + hem} -52 L${74 + hem} -14 L${30 + hem} -46 L${-14 + hem} -12 L${-60 + hem} -44 L${-100 + hem} -16 L${-146 + hem} -40 Q-124 -170 -100 -330 Q-78 -470 -92 -625Z`} fill={c.coat} />
              <path d={`M20 -650 Q62 -646 92 -625 Q78 -470 100 -330 Q128 -160 ${150 + hem} -30 L${110 + hem} -52 L${74 + hem} -14 Q70 -300 20 -650Z`} fill={c.coatDark} />
            </>
          ) : (
            <>
              <path d="M-112 -600 Q-104 -640 -50 -650 H50 Q104 -640 112 -600 L92 -350 Q0 -326 -92 -350Z" fill={c.coat} />
              <path d="M8 -650 H50 Q104 -640 112 -600 L92 -350 Q50 -338 10 -337Z" fill={c.coatDark} />
              <path d="M-34 -652 L4 -560 L42 -652Z" fill="#d3ccb4" />
              <path d="M5 -560 V-338" stroke="#2c2f2a" strokeWidth={5} />
              <rect x={-74} y={-560} width={44} height={8} rx={4} fill={c.coatDark} />
            </>
          )}
          {c.shawl && (
            <>
              <path d="M-104 -612 Q0 -690 104 -612 Q112 -540 92 -500 Q0 -560 -92 -500 Q-112 -540 -104 -612Z" fill={c.shawl} />
              <path d={`M40 -640 Q104 -620 104 -560 Q100 -440 ${116 + hem * 0.6} -360 L${62 + hem * 0.6} -372 Q74 -470 40 -640Z`} fill={c.shawlDark} />
            </>
          )}
          <Arm side={1} angles={j.near} c={c} hand={c.skin} />
          <g transform={`translate(0 -738) rotate(${j.head.toFixed(2)} 0 80)`}>
            <path d="M-28 50 H28 V104 Q0 122 -28 104Z" fill={c.skinDark} />
            {!ghost && <ellipse cx={-j.look * 76} cy={10} rx={16} ry={22} fill={c.skinDark} />}
            <path d="M-78 -30 Q-78 -98 0 -98 Q78 -98 78 -30 V20 Q74 92 0 98 Q-74 92 -78 20Z" fill={c.skin} />
            <Face expression={expression} look={j.look} blink={blink} ghost={ghost} c={c} />
            {ghost ? (
              <path d="M-98 70 Q-116 -118 0 -122 Q116 -118 98 70 Q104 150 82 190 Q76 40 58 -30 Q40 -74 6 -86 Q-36 -74 -56 -30 Q-76 40 -84 190 Q-104 150 -98 70Z" fill={c.hair} />
            ) : c.beanie ? (
              <>
                <path d="M-84 -34 Q-90 -124 0 -126 Q90 -124 84 -34Z" fill={c.beanie} />
                <rect x={-90} y={-54} width={180} height={34} rx={14} fill="#8d5232" />
              </>
            ) : (
              <>
                <path d="M-84 -6 Q-98 -116 6 -116 Q96 -112 84 -6 L70 -44 Q20 -44 -8 -66 Q-34 -44 -70 -42Z" fill={c.hair} />
                <path transform={`translate(${j.look * 17} 0)`} d="M-34 50 Q-18 32 0 40 Q18 32 34 50 Q16 54 0 48 Q-16 54 -34 50Z" fill={c.hair} />
              </>
            )}
          </g>
        </g>
      </g>
    </g>
  );
}
