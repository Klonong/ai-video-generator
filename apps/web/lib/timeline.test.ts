import assert from "node:assert/strict";
import { test } from "node:test";
import { buildTimeline, resolveCues } from "./timeline.ts";
import type { Shot } from "./catalog.ts";

const shot = (cue: string) => ({ cue }) as Shot;

test("cue normal, berulang, hilang, salah urut, kosong", () => {
  assert.deepEqual(resolveCues("Malam itu, Damar melihat penumpang.", ["Malam itu", "melihat penumpang"]), [0, 3]);
  assert.deepEqual(resolveCues("dia diam dia pergi", ["dia", "dia"]), [0, 2]);
  assert.throws(() => resolveCues("satu dua", ["satu", "tiga"]));
  assert.throws(() => resolveCues("satu dua tiga", ["satu dua", "satu"]));
  assert.throws(() => resolveCues("satu dua", ["dua"]));
  assert.throws(() => resolveCues("satu dua", ["satu", ""]));
});

test("shot dan scene menyambung tanpa celah, termasuk token seperti 03.30", () => {
  const { timings, durationMs } = buildTimeline([
    { narration: "Pukul 03.30 — Damar berhenti di jalan", shots: [shot("Pukul"), shot("berhenti")] },
    { narration: "Sunyi.", shots: [shot("Sunyi")] },
  ]);
  const [a, b] = timings;
  assert.equal(a.cueError, undefined);
  assert.equal(a.shots[1].startMs, a.words.find((w) => w.text === "berhenti")!.startMs);
  assert.equal(a.shots[0].endMs, a.shots[1].startMs);
  assert.equal(a.endMs, b.startMs);
  assert.equal(b.endMs, durationMs);
});

test("durasi dan waktu kata mengikuti audio, dan audio yang tidak cocok diabaikan", () => {
  const scene = { narration: "Satu dua tiga", shots: [shot("Satu"), shot("tiga")], audio: { durationMs: 2000, words: [[100, 600], [600, 1200], [1200, 2000]] as [number, number][] } };
  const { timings } = buildTimeline([scene, scene]);
  assert.equal(timings[0].endMs, 2500);
  assert.equal(timings[1].shots[1].startMs, 2500 + 1200);
  assert.equal(timings[1].shots[0].startMs, 2500);
  const stale = buildTimeline([{ ...scene, narration: "Satu dua tiga empat" }]);
  assert.equal(stale.timings[0].words[0].startMs, 0);
});
