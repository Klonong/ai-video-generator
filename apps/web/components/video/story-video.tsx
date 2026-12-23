"use client";
import { Player, type PlayerRef } from "@remotion/player";
import { useMemo, useSyncExternalStore, type Ref } from "react";
import { AbsoluteFill, Html5Audio, staticFile, useCurrentFrame } from "remotion";
import type { CastMember, Scene, Shot } from "@/lib/catalog";
import { buildTimeline, FPS, toFrame, type SceneTiming } from "@/lib/timeline";
import { VectorShot } from "./vector-shot";

export type CaptionStyle = { size: number; active: string; bottom: number; outline: boolean; uppercase: boolean };
export const defaultCaption: CaptionStyle = { size: 74, active: "#e0523f", bottom: 330, outline: true, uppercase: false };

const GROUP = 4;

function Captions({ timing, ms, style }: { timing: SceneTiming; ms: number; style: CaptionStyle }) {
  let active = -1;
  timing.words.forEach((w, i) => { if (ms >= w.startMs) active = i; });
  if (active < 0 || ms > timing.words[active].endMs + 400) return null;
  // Kelompok maksimal 4 kata dan tidak melewati akhir kalimat
  let from = 0;
  for (let i = 1; i <= active; i++) if (i - from >= GROUP || /[.!?]$/.test(timing.words[i - 1].text)) from = i;
  let to = from + 1;
  while (to < timing.words.length && to - from < GROUP && !/[.!?]$/.test(timing.words[to - 1].text)) to++;
  return (
    <div style={{ position: "absolute", left: 90, right: 90, bottom: style.bottom, textAlign: "center", fontFamily: "var(--font-geist-sans), sans-serif", fontWeight: 800, fontSize: style.size, lineHeight: 1.15, letterSpacing: "-0.02em", color: "#f6f3e6", textTransform: style.uppercase ? "uppercase" : "none", WebkitTextStroke: style.outline ? "14px #0b1114" : undefined, paintOrder: "stroke fill" }}>
      {timing.words.slice(from, to).map((w, i) => (
        <span key={i} style={{ color: from + i === active && ms <= w.endMs ? style.active : undefined }}>{w.text} </span>
      ))}
    </div>
  );
}

export type StoryProps = { scenes: Scene[]; cast: CastMember[]; caption: CaptionStyle; audio?: string };

export function StoryVideo({ scenes, cast, caption, audio }: StoryProps) {
  const frame = useCurrentFrame();
  const { timings } = useMemo(() => buildTimeline(scenes), [scenes]);
  const ms = (frame * 1000) / FPS;
  const si = Math.max(0, timings.findIndex((s) => frame < toFrame(s.endMs)));
  const timing = timings[si];
  if (!timing) return null;
  const at = timing.shots.findIndex((s) => frame < toFrame(s.endMs));
  const shi = at < 0 ? timing.shots.length - 1 : at;
  const shot = scenes[si].shots[shi];
  const range = timing.shots[shi];
  if (!shot || !range) return null;
  const start = toFrame(range.startMs);
  return (
    <AbsoluteFill style={{ background: "#0b1114" }}>
      <VectorShot shot={shot} cast={cast} frame={frame - start} durationInFrames={toFrame(range.endMs) - start} className="size-full" />
      <Captions timing={timing} ms={ms} style={caption} />
      {audio && <Html5Audio src={staticFile(audio)} />}
    </AbsoluteFill>
  );
}

export function StoryPlayer({ ref, ...props }: StoryProps & { ref?: Ref<PlayerRef> }) {
  const { durationInFrames } = useMemo(() => buildTimeline(props.scenes), [props.scenes]);
  return (
    <Player ref={ref} component={StoryVideo} inputProps={props} durationInFrames={durationInFrames} fps={FPS} compositionWidth={1080} compositionHeight={1920} style={{ width: "100%", height: "100%" }} acknowledgeRemotionLicense />
  );
}

const reducedQuery = "(prefers-reduced-motion: reduce)";
const useReducedMotion = () =>
  useSyncExternalStore(
    (cb) => { const m = matchMedia(reducedQuery); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => matchMedia(reducedQuery).matches,
    () => true,
  );

const LOOP_FRAMES = 150;
function LoopComposition({ shot, cast }: { shot: Shot; cast: CastMember[] }) {
  return <VectorShot shot={shot} cast={cast} frame={useCurrentFrame()} durationInFrames={LOOP_FRAMES} className="size-full" />;
}

/** Shot yang berputar terus tanpa kontrol. Menjadi gambar diam bila pengguna meminta gerak dikurangi. */
export function LoopShot({ shot, cast, label }: { shot: Shot; cast: CastMember[]; label: string }) {
  const reduced = useReducedMotion();
  const inputProps = useMemo(() => ({ shot, cast }), [shot, cast]);
  if (reduced) return <VectorShot shot={shot} cast={cast} frame={60} durationInFrames={LOOP_FRAMES} className="size-full" label={label} />;
  return (
    <div role="img" aria-label={label} className="size-full">
      <Player component={LoopComposition} inputProps={inputProps} durationInFrames={LOOP_FRAMES} fps={FPS} compositionWidth={1080} compositionHeight={1920} style={{ width: "100%", height: "100%" }} autoPlay loop initiallyMuted acknowledgeRemotionLicense />
    </div>
  );
}
