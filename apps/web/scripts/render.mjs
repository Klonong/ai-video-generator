// G0: spec JSON -> MP4, tanpa web dan tanpa AI.  npm run render -- specs/penumpang-terakhir.json [--voice ../../services/voice/voices/profil.json]
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { parseArgs } from "node:util";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { buildTimeline, FPS, HARD_LIMIT_MS, toFrame } from "../lib/timeline.ts";
import { decodeWav, encodeWav, synthesize } from "./ambience.mjs";

const root = path.resolve(import.meta.dirname, "..");
const { positionals, values } = parseArgs({ allowPositionals: true, options: { voice: { type: "string" }, "output-dir": { type: "string" } } });
const specPath = positionals[0];
if (!specPath) throw new Error("Pakai: npm run render -- specs/nama.json");
const spec = JSON.parse(readFileSync(specPath, "utf8"));
const slug = path.basename(specPath, ".json");
const outputDir = values["output-dir"] ? path.resolve(values["output-dir"]) : path.join(root, "out");

// FFmpeg bawaan Remotion, jadi tidak perlu dipasang terpisah
const { dir: ffDir } = createRequire(import.meta.url)(`@remotion/compositor-${{ win32: "win32-x64-msvc", darwin: `darwin-${process.arch}`, linux: `linux-${process.arch}-gnu` }[process.platform]}`);
const exe = (name) => path.join(ffDir, process.platform === "win32" ? `${name}.exe` : name);

const voices = values.voice ? speak(path.resolve(values.voice)) : (spec.voiceFiles ?? []).map((file) => file ? decodeWav(readFileSync(file)) : undefined);

/** Mengisi scene.audio. Hasil disimpan menurut teks dan rekaman, jadi hanya scene yang berubah yang dibuat ulang. */
function speak(profile) {
  const home = path.resolve(root, "../../services/voice");
  const adapter = readFileSync(path.join(home, "synthesize.py"));
  const { file } = JSON.parse(readFileSync(profile, "utf8"));
  const base = createHash("sha256").update(adapter).update(readFileSync(path.resolve(path.dirname(profile), file))).digest("hex");
  const outDir = path.join(root, "out", "voice");
  const scenes = spec.scenes.map((s) => ({ key: createHash("sha256").update(base).update(s.narration).digest("hex").slice(0, 32), text: s.narration }));
  if (spec.language !== "en") console.warn("PERINGATAN: model suara ini hanya dilatih bahasa Inggris, pelafalan bahasa lain akan salah.");
  console.log("Membuat suara");
  const venv = path.join(home, "rtvc", ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
  const pathKey = Object.keys(process.env).find((k) => k.toLowerCase() === "path") ?? "PATH";
  const r = spawnSync(venv, ["-W", "ignore", path.join(home, "synthesize.py")], { input: JSON.stringify({ voice: profile, outDir, scenes }), env: { ...process.env, [pathKey]: `${ffDir}${path.delimiter}${process.env[pathKey]}` }, encoding: "utf8", stdio: ["pipe", "ignore", "pipe"] });
  if (r.error) throw new Error(`Lingkungan suara belum terpasang, lihat services/voice/README.md (${r.error.message})`);
  if (r.status !== 0) throw new Error(`Pembuatan suara gagal:\n${r.stderr.slice(-1500)}`);
  return scenes.map(({ key }, i) => {
    spec.scenes[i].audio = JSON.parse(readFileSync(path.join(outDir, `${key}.json`), "utf8"));
    return decodeWav(readFileSync(path.join(outDir, `${key}.wav`)));
  });
}

/** Loudness terintegrasi (LUFS) dan true peak (dBTP). */
function loudness(file) {
  const { stderr } = spawnSync(exe("ffmpeg"), ["-hide_banner", "-i", file, "-vn", "-af", "loudnorm=print_format=json", "-f", "null", "-"], { cwd: ffDir, encoding: "utf8" });
  const block = stderr?.match(/\{[^{}]*"input_i"[^{}]*\}/)?.[0];
  if (!block) throw new Error("FFmpeg tidak mengembalikan metrik loudness.");
  const metrics = JSON.parse(block);
  const db = (value) => value === "-inf" ? -Infinity : Number(value);
  return { i: db(metrics.input_i), tp: db(metrics.input_tp) };
}

const { timings, durationMs, durationInFrames } = buildTimeline(spec.scenes);
const cueErrors = timings.flatMap((t, i) => (t.cueError ? [`scene ${i + 1}: ${t.cueError}`] : []));
if (cueErrors.length) throw new Error(cueErrors.join("\n"));
if (spec.scenes.some((s) => !s.shots.length || s.missing)) throw new Error("Ada scene tanpa shot atau dengan MISSING_ASSET");
if (timings.some((t) => t.shots.some((shot) => toFrame(shot.endMs) <= toFrame(shot.startMs)))) throw new Error("Ada shot dengan durasi kurang dari satu frame.");
if (durationMs > HARD_LIMIT_MS) throw new Error(`Durasi ${durationMs} ms melewati batas ${HARD_LIMIT_MS} ms`);
if (typeof spec.durationMs === "number" && spec.durationMs !== durationMs) throw new Error("Durasi snapshot berbeda dari hasil komposisi.");

const publicDir = path.join(outputDir, "public");
mkdirSync(publicDir, { recursive: true });
// Karakter AI: salin gambarnya ke folder publik bundel. Pola ketat mencegah spec menunjuk file lain.
for (const m of spec.cast) for (const [k, url] of Object.entries(m.ai?.images ?? {})) {
  const hit = /^\/api\/characters\/([0-9a-f-]{36})\/([a-z]+-\d{13}\.png)$/.exec(url);
  if (!hit) throw new Error(`Alamat gambar karakter tidak valid: ${url}`);
  copyFileSync(path.join(root, "data", "characters", hit[1], hit[2]), path.join(publicDir, `${hit[1]}-${hit[2]}`));
  m.ai.images[k] = `/public/${hit[1]}-${hit[2]}`;
}
const wavPath = path.join(publicDir, `${slug}.wav`);
let music;
if (spec.musicFile && !spec.mix?.muted && spec.mix?.musicVolume !== 0) {
  const musicPath = path.join(outputDir, `${slug}-music.wav`);
  execFileSync(exe("ffmpeg"), ["-nostdin", "-v", "error", "-y", "-i", spec.musicFile, "-t", String(durationMs / 1000), "-map", "0:a:0", "-ac", "1", "-ar", "48000", "-c:a", "pcm_s16le", musicPath], { cwd: ffDir, timeout: 30_000 });
  music = decodeWav(readFileSync(musicPath));
}
const mix = synthesize(spec, timings, durationMs, voices, music);
writeFileSync(wavPath, encodeWav(mix, 0.7));
const before = loudness(wavPath);
// Menuju -16 LUFS tanpa membuat true peak melewati -1,5 dBTP (sisakan ruang untuk AAC)
if (Number.isFinite(before.i) && Number.isFinite(before.tp)) {
  writeFileSync(wavPath, encodeWav(mix, 0.7 * 10 ** (Math.min(-16 - before.i, -1.5 - before.tp) / 20)));
}

console.log("Membundel komposisi");
const serveUrl = await bundle({
  entryPoint: path.join(root, "remotion", "index.tsx"),
  publicDir,
  webpackOverride: (c) => ({ ...c, resolve: { ...c.resolve, alias: { ...c.resolve?.alias, "@": root } } }),
});
const inputProps = { scenes: spec.scenes, cast: spec.cast, ...(spec.caption ? { caption: spec.caption } : {}), audio: `${slug}.wav` };
const composition = await selectComposition({ serveUrl, id: "Story", inputProps });
const outputLocation = path.join(outputDir, `${slug}.mp4`);
let shown = -1;
await renderMedia({
  composition, serveUrl, inputProps, outputLocation,
  codec: "h264", colorSpace: "bt709", pixelFormat: "yuv420p", crf: 18, audioCodec: "aac", audioBitrate: "192k", enforceAudioTrack: true,
  imageFormat: "jpeg", jpegQuality: 95,
  onProgress: ({ progress }) => { const p = Math.floor(progress * 10); if (p > shown) console.log(`Render ${(shown = p) * 10}%`); },
});

// QC (PRD §11.3): ukur file hasil, bukan konfigurasi.
const probe = JSON.parse(execFileSync(exe("ffprobe"), ["-v", "error", "-show_streams", "-show_format", "-of", "json", outputLocation], { cwd: ffDir, encoding: "utf8" }));
const v = probe.streams.find((s) => s.codec_type === "video"), a = probe.streams.find((s) => s.codec_type === "audio");
const drift = Math.abs(Number(v?.duration) * 1000 - (durationInFrames * 1000) / FPS);
const level = loudness(outputLocation);
const measuredDurationMs = Math.round(Number(v?.duration) * 1000);
const checks = {
  "1080x1920": v?.width === 1080 && v?.height === 1920,
  "H.264 yuv420p": v?.codec_name === "h264" && v?.pix_fmt === "yuv420p",
  "30 fps": v?.r_frame_rate === "30/1" && v?.avg_frame_rate === "30/1",
  "AAC 48 kHz": a?.codec_name === "aac" && a?.sample_rate === "48000",
  "Durasi (selisih maks 100 ms)": drift <= 100,
  "True peak di bawah -1 dBTP": level.tp <= -1,
};
for (const [name, ok] of Object.entries(checks)) console.log(`${ok ? "lolos" : "GAGAL"}  ${name}`);
console.log(`${outputLocation}\n${Number(v?.duration).toFixed(2)} dtk, ${(statSync(outputLocation).size / 1e6).toFixed(1)} MB, ${level.i} LUFS, ${level.tp} dBTP`);
if (Object.values(checks).includes(false)) {
  process.exitCode = 1;
} else if (values["output-dir"]) {
  execFileSync(exe("ffmpeg"), ["-nostdin", "-v", "error", "-y", "-ss", "0.5", "-i", outputLocation, "-frames:v", "1", "-vf", "scale=360:-2", "-update", "1", path.join(outputDir, `${slug}.jpg`)], { cwd: ffDir });
  writeFileSync(path.join(outputDir, `${slug}.qc.json`), JSON.stringify({ durationMs: measuredDurationMs, driftMs: drift, width: v.width, height: v.height, fps: FPS, audioSampleRate: Number(a.sample_rate), integratedLufs: level.i, truePeakDbtp: level.tp, checks }));
}
