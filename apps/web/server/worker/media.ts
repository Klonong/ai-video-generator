import { createRequire } from "node:module";
import { mkdir, readFile, stat, writeFile, rm, mkdtemp, rename } from "node:fs/promises";
import { execFile } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { catalog, type Scene } from "../../lib/catalog.ts";
import { norm } from "../../lib/timeline.ts";
import { JobFailure, requestProvider } from "./provider.ts";

export const mediaRoot = path.resolve(process.env.MEDIA_ROOT || path.join(import.meta.dirname, "../../data/media"));
const webRoot = path.resolve(import.meta.dirname, "../..");
const run = promisify(execFile);

async function cleanScratch(directory: string, parent: string, prefix: string) {
  const resolved = path.resolve(directory);
  if (path.dirname(resolved) !== path.resolve(parent) || !path.basename(resolved).startsWith(prefix)) return;
  await rm(resolved, { force: true, recursive: true });
}

export function mediaPath(objectKey: string) {
  if (!/^(?:(?:voice|renders)\/[0-9a-f-]{36}(?:-[0-9a-f-]{36})?\.(?:wav|mp4|jpg)|uploads\/[0-9a-f-]{36}\.(?:wav|mp3|m4a))$/i.test(objectKey)) {
    throw new JobFailure("FAILED_FINAL", "ASSET_INVALID", "Kunci media internal tidak valid.");
  }
  return path.join(mediaRoot, objectKey);
}

function ffmpeg(name: "ffmpeg" | "ffprobe") {
  const platforms: Partial<Record<NodeJS.Platform, string>> = { win32: "win32-x64-msvc", darwin: `darwin-${process.arch}`, linux: `linux-${process.arch}-gnu` };
  const host = platforms[process.platform];
  if (!host) throw new JobFailure("FAILED_FINAL", "MEDIA_UNSUPPORTED", "Platform ini tidak memiliki FFmpeg bawaan Remotion.");
  const { dir } = createRequire(import.meta.url)(`@remotion/compositor-${host}`) as { dir: string };
  return path.join(dir, process.platform === "win32" ? `${name}.exe` : name);
}

const alignmentSchema = z.object({
  characters: z.array(z.string().min(1)),
  character_start_times_seconds: z.array(z.number().nonnegative()),
  character_end_times_seconds: z.array(z.number().nonnegative()),
});
const speechSchema = z.object({ audio_base64: z.string().min(1).max(12 * 1024 * 1024), alignment: alignmentSchema });

export function alignWords(narration: string, alignment: z.infer<typeof alignmentSchema>, durationMs: number) {
  const { characters, character_start_times_seconds: starts, character_end_times_seconds: ends } = alignment;
  const invalid = () => new JobFailure("FAILED_FINAL", "INVALID_ALIGNMENT", "Timestamp narasi dari provider tidak sesuai dengan kata-kata naskah.");
  if (starts.length !== characters.length || ends.length !== characters.length) throw invalid();
  const charGroups: { text: string; first: number; last: number }[] = [];
  let group: (typeof charGroups)[number] | undefined;
  for (const [i, char] of characters.entries()) {
    if (ends[i] < starts[i] || (i && starts[i] < starts[i - 1])) throw invalid();
    if (!char.trim()) {
      group = undefined;
      continue;
    }
    if (/\s/u.test(char)) throw invalid();
    if (!group) {
      group = { text: "", first: i, last: i };
      charGroups.push(group);
    }
    group.text += char;
    group.last = i;
  }
  const tokens = narration.trim().split(/\s+/u);
  if (tokens.length !== charGroups.length || charGroups.some((part, i) => norm(part.text).join(" ") !== norm(tokens[i]).join(" "))) throw invalid();
  return charGroups.map(({ first, last }): [number, number] => {
    const from = Math.round(starts[first] * 1000);
    const to = Math.round(ends[last] * 1000);
    if (from >= durationMs || to > durationMs + 100) throw invalid();
    return [from, Math.min(durationMs, to)];
  });
}

export const voicePayload = z.object({
  title: z.string(),
  voice: z.string().optional(),
  language: z.enum(["id", "en"]),
  scene: z.object({ id: z.string(), title: z.string(), narration: z.string().min(1).max(2500) }),
  previousText: z.string().max(2500).optional(),
  nextText: z.string().max(2500).optional(),
});

export async function generateVoice(
  input: z.infer<typeof voicePayload>,
  key: string,
  onRequestId: (id: string) => Promise<void>,
  beforeSubmit: () => Promise<void>,
  provider: string | null,
) {
  const local = provider === "windows" || (!provider && process.env.TTS_PROVIDER === "windows");
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceEnv = { "narrator-id-berat": "ELEVENLABS_VOICE_ID_ID_LOW", "narrator-id-lembut": "ELEVENLABS_VOICE_ID_ID_SOFT", "narrator-en-low": "ELEVENLABS_VOICE_ID_EN_LOW" } as const;
  const voicePreset = input.voice && Object.hasOwn(voiceEnv, input.voice) ? voiceEnv[input.voice as keyof typeof voiceEnv] : null;
  const voiceId = (voicePreset && process.env[voicePreset]) || process.env.ELEVENLABS_VOICE_ID;
  if (!local && (!apiKey || !voiceId)) throw new JobFailure("FAILED_FINAL", "PROVIDER_AUTH", "Atur ELEVENLABS_API_KEY dan ELEVENLABS_VOICE_ID pada worker.");
  const model = local ? "windows-sapi" : process.env.ELEVENLABS_MODEL_ID || "eleven_multilingual_v2";
  const scratch = await mkdtemp(path.join(tmpdir(), "videoai-voice-"));
  const objectKey = `voice/${key}.wav`;
  const target = mediaPath(objectKey);
  const staged = `${target}.tmp`;
  try {
    const source = path.join(scratch, local ? "voice.wav" : "voice.mp3");
    let alignment: z.infer<typeof alignmentSchema> | undefined;
    let sapiEvents: [number, number, number][] = [];
    if (local) {
      sapiEvents = await generateWindowsVoice(source, input);
    } else {
      const response = await requestProvider(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId!)}/with-timestamps?output_format=mp3_44100_128`,
        { "xi-api-key": apiKey! },
        { text: input.scene.narration, model_id: model, previous_text: input.previousText, next_text: input.nextText },
        onRequestId,
        beforeSubmit,
      );
      const parsed = speechSchema.safeParse(response);
      if (!parsed.success) throw new JobFailure("FAILED_FINAL", "INVALID_ALIGNMENT", "Provider tidak mengembalikan audio dan timestamp narasi lengkap.");
      alignment = parsed.data.alignment;
      await writeFile(source, Buffer.from(parsed.data.audio_base64, "base64"));
    }
    await mkdir(path.dirname(target), { recursive: true });
    const encoder = ffmpeg("ffmpeg");
    await run(encoder, ["-nostdin", "-v", "error", "-y", "-i", source, "-map", "0:a:0", "-ac", "1", "-ar", "48000", "-c:a", "pcm_s16le", "-f", "wav", staged], { cwd: path.dirname(encoder), timeout: 30_000, windowsHide: true });
    const probe = ffmpeg("ffprobe");
    const { stdout } = await run(probe, ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", staged], { cwd: path.dirname(probe), timeout: 15_000, windowsHide: true });
    const durationMs = Math.round(Number(stdout.trim()) * 1000);
    if (!Number.isFinite(durationMs) || durationMs < 100 || durationMs > 75_000) throw new JobFailure("FAILED_FINAL", "ASSET_INVALID", "Durasi suara dari provider di luar batas.");
    const words = alignment ? alignWords(input.scene.narration, alignment, durationMs) : alignWindowsWords(input.scene.narration, sapiEvents, durationMs);
    const { size: bytes } = await stat(staged);
    await rename(staged, target);
    return { objectKey, mimeType: "audio/wav", bytes, durationMs, words, provider: local ? "windows" : "elevenlabs", model, ...(local ? { actualMicros: 0 } : {}) };
  } finally {
    await Promise.allSettled([cleanScratch(scratch, tmpdir(), "videoai-voice-"), rm(staged, { force: true })]);
  }
}

async function generateWindowsVoice(source: string, input: z.infer<typeof voicePayload>) {
  if (process.platform !== "win32") throw new JobFailure("FAILED_FINAL", "MEDIA_UNSUPPORTED", "TTS_PROVIDER=windows memerlukan Windows.");
  const request = path.join(path.dirname(source), "request.json");
  await writeFile(request, JSON.stringify({ text: input.scene.narration, language: input.language }));
  try {
    const { stdout } = await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-File", path.join(import.meta.dirname, "windows-voice.ps1"), "-InputPath", request, "-OutputPath", source], { timeout: 60_000, windowsHide: true });
    return z.array(z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative(), z.number().int().nonnegative()])).min(1).parse(JSON.parse(stdout));
  } catch (error) {
    const stderr = (error as { stderr?: string }).stderr ?? "";
    if (stderr.includes("VOICE_LANGUAGE_UNAVAILABLE")) throw new JobFailure("FAILED_FINAL", "VOICE_LANGUAGE_UNAVAILABLE", `Suara Windows untuk bahasa ${input.language} belum terpasang.`);
    throw new JobFailure("FAILED_FINAL", "LOCAL_TTS_FAILED", "Windows tidak dapat membuat audio dan timestamp narasi.");
  }
}

function alignWindowsWords(text: string, events: [number, number, number][], durationMs: number) {
  const tokens = [...text.matchAll(/\S+/gu)];
  const times = tokens.map((token) => events.find(([offset, count]) => offset < token.index + token[0].length && offset + count > token.index)?.[2]);
  if (tokens.some((token, i) => norm(token[0]).length && times[i] === undefined)) throw new JobFailure("FAILED_FINAL", "INVALID_ALIGNMENT", "Timestamp suara Windows tidak mencakup seluruh kata narasi.");
  let current = 0;
  return times.map((time, i): [number, number] => {
    current = Math.max(current, Math.min(durationMs, time ?? current));
    return [current, Math.max(current, Math.min(durationMs, times[i + 1] ?? (i === times.length - 1 ? durationMs : current)))];
  });
}

export type RenderInput = {
  title: string;
  catalogVersion: string;
  compositionVersion?: string;
  durationMs?: number;
  scenes: (Scene & { audio?: Scene["audio"] & { objectKey?: string } })[];
  mix?: { musicObjectKey?: string };
};

export async function renderVideo(input: RenderInput, key: string, progress: (percent: number) => void, signal: AbortSignal) {
  if (input.catalogVersion !== catalog.version) throw new JobFailure("FAILED_FINAL", "STALE_CATALOG", "Versi katalog preview berbeda dari worker. Simpan timeline baru.");
  if (input.compositionVersion !== undefined && input.compositionVersion !== "1.0.0") throw new JobFailure("FAILED_FINAL", "STALE_COMPOSITION", "Versi komposisi preview berbeda dari worker. Simpan timeline baru.");
  await mkdir(mediaRoot, { recursive: true });
  const scratch = await mkdtemp(path.join(mediaRoot, "render-"));
  const objectKey = `renders/${key}.mp4`;
  const thumbnailKey = `renders/${key}.jpg`;
  try {
    const specPath = path.join(scratch, "snapshot.json");
    const voiceFiles = input.scenes.map((scene) => scene.audio?.objectKey ? mediaPath(scene.audio.objectKey) : null);
    const musicFile = input.mix?.musicObjectKey ? mediaPath(input.mix.musicObjectKey) : undefined;
    await writeFile(specPath, JSON.stringify({ ...input, voiceFiles, musicFile }));
    const child = run(process.execPath, [path.join(webRoot, "scripts/render.mjs"), specPath, "--output-dir", scratch], {
      cwd: webRoot, timeout: 30 * 60_000, windowsHide: true, signal,
    });
    let lastProgress = 0;
    child.child.stdout?.setEncoding("utf8").on("data", (chunk: string) => {
      for (const match of chunk.matchAll(/Render (\d+)%/g)) {
        const next = Math.min(95, 10 + Math.round(Number(match[1]) * 0.85));
        if (next > lastProgress) progress(lastProgress = next);
      }
    });
    await child.catch((error: NodeJS.ErrnoException) => {
      if (signal.aborted) throw error;
      console.error("Worker render failed", error.message.slice(0, 1600));
      throw new JobFailure("FAILED_RETRYABLE", "RENDER_FAILED", "Ekspor video atau pemeriksaan kualitas gagal. Lihat log worker.");
    });
    const output = mediaPath(objectKey);
    const cover = mediaPath(thumbnailKey);
    await mkdir(path.dirname(output), { recursive: true });
    const qc = JSON.parse(await readFile(path.join(scratch, "snapshot.qc.json"), "utf8")) as { durationMs: number };
    await rename(path.join(scratch, "snapshot.mp4"), output);
    await rename(path.join(scratch, "snapshot.jpg"), cover);
    const [video, picture] = await Promise.all([stat(output), stat(cover)]);
    return { objectKey, mimeType: "video/mp4", bytes: video.size, durationMs: qc.durationMs, thumbnail: { objectKey: thumbnailKey, mimeType: "image/jpeg", bytes: picture.size }, qc };
  } finally {
    await cleanScratch(scratch, mediaRoot, "render-").catch((error: unknown) => console.error("Cannot clean temporary render directory", error));
  }
}
