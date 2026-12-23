import { memo, useId } from "react";
import type { CastMember, PositionId, Shot, ShotCharacter } from "@/lib/catalog";
import { FPS, sin } from "@/lib/timeline";
import { backgrounds, Dashboard, OldCar } from "./backgrounds";
import { CharacterImage } from "./character-image";
import { CharacterRig } from "./character-rig";

const X: Record<PositionId, number> = { left: 300, center: 540, right: 780, back: 690 };

function camera(preset: Shot["camera"], p: number, t: number) {
  const ease = p * p * (3 - 2 * p);
  switch (preset) {
    case "SLOW_ZOOM_IN": return { x: 0, y: 0, s: 1.02 + 0.16 * ease, dim: 0 };
    case "PAN_LEFT": return { x: -70 + 140 * ease, y: 0, s: 1.04, dim: 0 };
    case "PAN_RIGHT": return { x: 70 - 140 * ease, y: 0, s: 1.04, dim: 0 };
    case "SHAKE": return { x: sin(t * 41) * 9 + sin(t * 23) * 5, y: sin(t * 37) * 8, s: 1.06, dim: 0 };
    case "FADE_OUT": return { x: 0, y: 0, s: 1.04, dim: Math.max(0, (p - 0.35) / 0.65) };
    default: return { x: 0, y: 0, s: 1.02, dim: 0 };
  }
}

/** Satu shot sebagai SVG murni, ditentukan nomor frame. Dipakai Remotion Player dan semua thumbnail. */
export const VectorShot = memo(function VectorShot({ shot, cast, frame, durationInFrames, className, label }: {
  shot: Shot;
  cast: CastMember[];
  frame: number;
  durationInFrames: number;
  className?: string;
  label?: string;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const bg = backgrounds[shot.background];
  if (!bg) throw new Error(`CATALOG_ID_UNKNOWN ${shot.background}`);
  const t = frame / FPS;
  const p = Math.min(1, frame / Math.max(1, durationInFrames - 1));
  const cam = camera(shot.camera, p, t);
  const inCar = shot.background === "car_interior_night";
  const hasCar = !inCar && shot.props.includes("old_car");
  const layer = { pan: cam.x, t, id };

  const rig = (c: ShotCharacter) => {
    const member = cast.find((m) => m.castId === c.castId);
    if (!member) return null;
    if (member.ai) return <CharacterImage ai={member.ai} action={c.action} expression={c.expression} facing={c.facing} t={t} p={p} />;
    return <CharacterRig characterId={member.characterId} variant={member.variant} action={c.action} expression={c.expression} facing={c.facing} t={t} p={p} />;
  };
  const place = (c: ShotCharacter) => {
    const far = c.position === "back";
    const [x, y, s] = inCar
      ? far ? [765, 1660, 1.02] : [X[c.position] + (c.position === "left" ? 30 : 0), 2210, 1.42]
      : far ? [X.back, bg.groundY - 190, 0.56] : [X[c.position], bg.groundY + 40, 1.04];
    return <g key={c.castId} transform={`translate(${x} ${y}) scale(${s})`}>{rig(c)}</g>;
  };

  const driver = hasCar ? shot.characters.find((c) => c.action === "DRIVE") : undefined;
  const others = shot.characters.filter((c) => c !== driver);
  const behind = others.filter((c) => c.position === "back");
  const near = others.filter((c) => c.position !== "back");

  return (
    <svg viewBox="0 0 1080 1920" preserveAspectRatio="xMidYMid slice" className={className} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <rect width={1080} height={1920} fill="#0b1114" />
      <g transform={`translate(${540 + (inCar ? cam.x * 0.4 : 0)} ${1000 + cam.y}) scale(${cam.s.toFixed(4)}) translate(-540 -1000)`}>
        <bg.Back {...layer} />
        <g transform={inCar ? undefined : `translate(${cam.x.toFixed(2)} 0)`}>
          {behind.map(place)}
          {hasCar && (
            <g transform={`translate(${driver ? 380 + p * 200 : 420} ${bg.groundY + 30}) scale(1.12)`}>
              <OldCar t={t} moving={!!driver} id={id}>
                {driver && <g transform="translate(66 82) scale(.5)">{rig({ ...driver, facing: "right" })}</g>}
              </OldCar>
            </g>
          )}
        </g>
        {inCar && <bg.Front {...layer} />}
        <g transform={inCar ? undefined : `translate(${cam.x.toFixed(2)} 0)`}>{near.map(place)}</g>
        {inCar ? <Dashboard turn={sin(t * 1.7) * 9} /> : <bg.Front {...layer} />}
      </g>
      {cam.dim > 0 && <rect width={1080} height={1920} fill="#080c0e" opacity={cam.dim} />}
    </svg>
  );
});
