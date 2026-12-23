import type { Scene } from "./catalog.ts";

export const FPS = 30;
export const HARD_LIMIT_MS = 75_000;
const PADDING_MS = 500;
const MS_PER_CHAR = 62; // Perkiraan tempo baca, dipakai selama scene belum punya audio

export const toFrame = (ms: number) => Math.round((ms * FPS) / 1000);

export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

/** Indeks kata pertama tiap shot (PRD §11.1). Melempar error bila cue tidak cocok. */
export function resolveCues(narration: string, cues: string[]) {
  const words = norm(narration);
  let from = 0;
  return cues.map((cue, i) => {
    const c = norm(cue);
    let at = -1;
    for (let w = from; c.length && w + c.length <= words.length && at < 0; w++)
      if (c.every((x, k) => x === words[w + k])) at = w;
    if (at < 0) throw new Error(`Cue shot ${i + 1} tidak ditemukan berurutan dalam narasi`);
    if (i === 0 && at !== 0) throw new Error("Cue shot 1 harus berupa awal narasi");
    from = at + 1;
    return at;
  });
}

export type Word = { text: string; startMs: number; endMs: number };
export type SceneTiming = {
  startMs: number;
  endMs: number;
  words: Word[];
  shots: { startMs: number; endMs: number }[];
  cueError?: string;
};

/** Semua waktu di sini global, relatif terhadap awal video. */
export function buildTimeline(scenes: Pick<Scene, "narration" | "shots" | "audio">[]) {
  let cursor = 0;
  const timings = scenes.map((scene): SceneTiming => {
    const startMs = cursor;
    // normStart memetakan indeks kata hasil norm() ke waktu, karena satu token
    // tampilan (misalnya "03.30") bisa menjadi lebih dari satu kata ternormalisasi.
    const normStart: number[] = [];
    const words: Word[] = [];
    let t = startMs;
    const tokens = scene.narration.split(/\s+/).filter(Boolean);
    const audio = scene.audio?.words.length === tokens.length ? scene.audio : undefined;
    for (const [i, text] of tokens.entries()) {
      if (audio) t = startMs + audio.words[i][0];
      const d = audio ? audio.words[i][1] - audio.words[i][0] : (text.length + 1) * MS_PER_CHAR + (/[.,!?]$/.test(text) ? 220 : 0);
      norm(text).forEach(() => normStart.push(t));
      words.push({ text, startMs: t, endMs: t + d });
      t += d;
    }
    if (audio) t = startMs + audio.durationMs;
    const endMs = Math.max(t, startMs + 1000) + PADDING_MS;
    cursor = endMs;

    let cueError: string | undefined;
    let starts: number[];
    try {
      starts = resolveCues(scene.narration, scene.shots.map((s) => s.cue)).map((w) => normStart[w]);
    } catch (e) {
      cueError = (e as Error).message;
      starts = scene.shots.map((_, i) => startMs + ((endMs - startMs) * i) / scene.shots.length);
    }
    if (starts.length) starts[0] = startMs;
    return {
      startMs,
      endMs,
      words,
      cueError,
      shots: starts.map((s, i) => ({ startMs: s, endMs: starts[i + 1] ?? endMs })),
    };
  });
  return { timings, durationMs: cursor, durationInFrames: Math.max(1, toFrame(cursor)) };
}

export const clock = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
export const seconds = (ms: number) => `${(ms / 1000).toFixed(1).replace(".", ",")} dtk`;

// Math.sin berbeda di digit terakhir antar-engine. Dibulatkan agar server, browser, dan renderer sama persis.
export const sin = (x: number) => Math.round(Math.sin(x) * 1e4) / 1e4;
