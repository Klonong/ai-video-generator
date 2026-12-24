import { z } from "zod";
import { catalog, supportsAction } from "../lib/catalog.ts";
import { MUSIC, TONES, VOICES } from "../lib/mock.ts";
import { buildTimeline, HARD_LIMIT_MS, resolveCues, toFrame } from "../lib/timeline.ts";
import { requireCondition } from "./errors.ts";

export const identifier = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
export const uuid = z.uuid();
const keys = <T extends string>(table: Record<T, unknown>) => z.enum(Object.keys(table) as T[]);

const shot = z.object({
  id: identifier,
  cue: z.string().max(160),
  background: keys(catalog.backgrounds),
  camera: keys(catalog.cameras),
  props: z.array(keys(catalog.props)).max(8),
  characters: z.array(z.object({
    castId: identifier,
    action: keys(catalog.actions),
    expression: keys(catalog.expressions),
    position: keys(catalog.positions),
    facing: keys(catalog.facings),
  })).max(5),
});

export const sceneDraft = z.object({
  id: identifier,
  title: z.string().max(160),
  narration: z.string().max(2400),
  shots: z.array(shot).max(3),
  missing: z.object({ requested: identifier, suggestion: keys(catalog.props) }).optional(),
});
export type SceneDraft = z.output<typeof sceneDraft>;
export const sceneList = z.array(sceneDraft).max(20);

export const castList = z.array(z.object({
  castId: identifier,
  name: z.string().max(100),
  characterId: keys(catalog.characters),
  variant: identifier,
  ai: z.object({
    id: identifier,
    name: z.string().max(100),
    description: z.string().max(3000),
    createdAt: z.string().max(64),
    images: z.partialRecord(keys(catalog.expressions), z.string().regex(/^\/api\/characters\/[a-zA-Z0-9_-]+\/(?:neutral|scared|blank|angry)(?:-[0-9]+)?\.png$/)),
  }).optional(),
})).max(8);
export type CastDraft = z.output<typeof castList>;

const volume = z.number().min(0).max(100);
const mix = z.object({
  music: z.union([keys(MUSIC), z.literal("custom")]), musicVolume: volume, sfxVolume: volume, voiceVolume: volume,
  duck: z.boolean(), muted: z.boolean(), musicAssetId: uuid.optional(),
});
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
export const caption = z.object({
  size: z.number().int().min(18).max(120),
  active: color,
  bottom: z.number().int().min(0).max(1000),
  outline: z.boolean(),
  uppercase: z.boolean(),
});
const amount = z.number().finite().min(0.01).max(50);
const fields = z.object({
  title: z.string().trim().min(1).max(160),
  topic: z.string().trim().max(4000),
  language: z.enum(["id", "en"]),
  targetSec: z.union([z.literal(30), z.literal(60)]),
  tone: keys(TONES),
  voice: keys(VOICES),
  maxUsd: amount,
  fiction: z.boolean(),
  scenes: sceneList,
});
export const createInput = fields.extend({
  fiction: fields.shape.fiction.default(true),
  scenes: sceneList.default([]),
}).refine((input) => input.scenes.length || input.topic.length >= 10, "Tulis topik minimal 10 karakter atau masukkan naskah.");
export const patchInput = fields.partial().extend({
  expectedVersion: z.number().int().positive(),
  cast: castList.optional(),
  mix: mix.optional(),
  caption: caption.nullable().optional(),
  archived: z.boolean().optional(),
  scriptApproved: z.boolean().optional(),
  storyboardApproved: z.boolean().optional(),
});
export type ProjectPatch = z.output<typeof patchInput>;

export const versionInput = patchInput.pick({ expectedVersion: true });
export const generationInput = versionInput.extend({
  sceneIds: z.array(identifier).min(1).max(20).optional(),
  budgetApprovedMicrosUsd: z.string().regex(/^(0|[1-9]\d{0,8})$/).optional(),
});

export function validateDraft(scenes: SceneDraft[], cast: CastDraft) {
  requireCondition(new Set(cast.map((member) => member.castId)).size === cast.length, 422, "INVALID_CAST", "ID pemeran harus unik.");
  requireCondition(new Set(scenes.map((scene) => scene.id)).size === scenes.length, 422, "INVALID_SCENE", "ID scene harus unik.");
  for (const member of cast) {
    requireCondition(Object.hasOwn(catalog.characters[member.characterId].variants, member.variant), 422, "CATALOG_ID_UNKNOWN", "Varian pemeran tidak ada dalam katalog.");
  }
  const known = new Map(cast.map((member) => [member.castId, member]));
  for (const scene of scenes) {
    requireCondition(new Set(scene.shots.map((take) => take.id)).size === scene.shots.length, 422, "INVALID_SHOT", "ID shot harus unik dalam satu scene.");
    for (const take of scene.shots) {
      for (const actor of take.characters) {
        const member = known.get(actor.castId);
        requireCondition(member, 422, "CATALOG_ID_UNKNOWN", "Shot menggunakan pemeran yang belum ditentukan.");
        requireCondition(member.ai || supportsAction(member.characterId, actor.action), 422, "ACTION_NOT_SUPPORTED", "Pemeran tidak mendukung aksi yang dipilih.");
      }
    }
  }
}

export function validateStoryboard(scenes: SceneDraft[]) {
  requireCondition(scenes.length && scenes.every((scene) => scene.narration.trim()), 422, "EMPTY_SCRIPT", "Isi narasi setiap scene.");
  for (const scene of scenes) {
    requireCondition(!scene.missing, 422, "MISSING_ASSET", `Aset scene "${scene.title}" belum tersedia.`);
    requireCondition(scene.shots.length, 422, "EMPTY_SHOT", `Tambahkan shot untuk scene "${scene.title}".`);
    try {
      resolveCues(scene.narration, scene.shots.map((take) => take.cue));
    } catch (error) {
      requireCondition(false, 422, "CUE_NOT_FOUND", `${scene.title}. ${(error as Error).message}`);
    }
  }
}

export function validateTimeline(timeline: ReturnType<typeof buildTimeline>) {
  requireCondition(timeline.durationMs > 0 && timeline.durationMs <= HARD_LIMIT_MS, 422, "DURATION_LIMIT", "Durasi video maksimal 75 detik.");
  requireCondition(timeline.timings.every((scene) => !scene.cueError && scene.shots.every((take) => toFrame(take.endMs) > toFrame(take.startMs))), 422, "INVALID_TIMING", "Setiap shot harus memiliki durasi minimal satu frame.");
}
