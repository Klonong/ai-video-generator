import { createHash } from "node:crypto";
import { Prisma, type Job, type Project as ProjectRow } from "@prisma/client";
import { catalog, type Scene } from "../lib/catalog.ts";
import { defaultMix, demoCast, type Project, type Render } from "../lib/mock.ts";
import { buildTimeline } from "../lib/timeline.ts";
import { db } from "./db.ts";
import { requireCondition } from "./errors.ts";
import { castList, sceneDraft, validateDraft, validateStoryboard, type CastDraft, type ProjectPatch, type SceneDraft } from "./validation.ts";

export const activeStates = ["QUEUED", "RUNNING", "CANCEL_REQUESTED"] as const;
export type Tx = Prisma.TransactionClient;
export const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
export const micros = (value: number) => BigInt(Math.round(value * 1_000_000));
const dollars = (value: bigint) => Number(value) / 1_000_000;
export function fingerprint(value: unknown) {
  const canonical = JSON.stringify(value, (_key, entry: unknown) =>
    entry && typeof entry === "object" && !Array.isArray(entry)
      ? Object.fromEntries(Object.entries(entry).sort(([a], [b]) => a.localeCompare(b)))
      : entry);
  return createHash("sha256").update(canonical).digest("hex");
}
export const voiceFingerprint = (project: Pick<ProjectRow, "language" | "voice">, narration: string) =>
  fingerprint([project.language, project.voice, narration.trim()]);
export const equal = (a: unknown, b: unknown) => fingerprint(a ?? null) === fingerprint(b ?? null);

export const projectInclude = {
  cast: { orderBy: { castId: "asc" } },
  scenes: {
    where: { archivedAt: null },
    orderBy: { orderIndex: "asc" },
    include: {
      revisions: {
        orderBy: { revision: "desc" },
        take: 1,
        include: { voiceAsset: true, captionTracks: { orderBy: { revision: "desc" }, take: 1 } },
      },
    },
  },
  jobs: { orderBy: { createdAt: "desc" }, where: { type: { in: ["GENERATE_SCRIPT", "GENERATE_VOICE"] } }, take: 60 },
  renders: { orderBy: { revision: "desc" }, include: { job: true, outputAsset: true, timelineRevision: true } },
  ledger: true,
} satisfies Prisma.ProjectInclude;
export type LoadedProject = Prisma.ProjectGetPayload<{ include: typeof projectInclude }>;

export async function loadProject(tx: Tx, workspaceId: string, id: string) {
  const row = await tx.project.findFirst({ where: { id, workspaceId, deletedAt: null }, include: projectInclude });
  requireCondition(row, 404, "PROJECT_NOT_FOUND", "Proyek tidak ditemukan.");
  return row;
}

export async function lockProject(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM "Project" WHERE id = ${id}::uuid FOR UPDATE`;
}

export function draftData(row: LoadedProject) {
  return {
    scenes: row.scenes.map(({ externalId, revisions: [revision] }) => sceneDraft.parse({
      id: externalId, title: revision.title, narration: revision.narration, ...(revision.specJson as object),
    })),
    cast: castList.parse(row.cast.map((member) => ({ ...member, ai: member.aiJson ?? undefined }))),
  };
}

export function voiceAudio(row: LoadedProject, index: number) {
  const revision = row.scenes[index].revisions[0];
  const asset = revision.voiceAsset;
  const words = revision.captionTracks[0]?.tokensJson as [number, number][] | undefined;
  if (!asset?.durationMs || !words || revision.voiceFingerprint !== voiceFingerprint(row, revision.narration)) return undefined;
  return { assetId: asset.id, durationMs: asset.durationMs, words, objectKey: asset.objectKey };
}

export function projectScenes(row: LoadedProject, internal = false): Scene[] {
  return draftData(row).scenes.map((scene, index) => {
    const revision = row.scenes[index].revisions[0];
    const audio = voiceAudio(row, index);
    const voiceJob = row.jobs.find((job) => job.type === "GENERATE_VOICE" && job.inputFingerprint === fingerprint([scene.id, voiceFingerprint(row, scene.narration)]) && activeStates.some((state) => state === job.state));
    return {
      ...scene,
      voice: voiceJob ? "GENERATING" : audio ? "READY" : revision.voiceAssetId ? "STALE" : "NONE",
      audio: audio && (internal ? audio : { assetId: audio.assetId, durationMs: audio.durationMs, words: audio.words, url: `/api/v1/projects/${row.id}/assets/${audio.assetId}/content` }),
    };
  });
}

export function usage(entries: Pick<LoadedProject["ledger"][number], "event" | "amountMicrosUsd">[]) {
  let reserved = 0n;
  let actual = 0n;
  let settled = false;
  for (const entry of entries) {
    if (entry.event === "RESERVE") reserved += entry.amountMicrosUsd;
    if (entry.event === "RELEASE") reserved -= entry.amountMicrosUsd;
    if (entry.event === "SETTLE" || entry.event === "ADJUST") {
      actual += entry.amountMicrosUsd;
      settled = true;
    }
  }
  return { reserved, actual, settled };
}

export function publicJob(job: Job) {
  return {
    id: job.id, jobId: job.id, projectId: job.projectId, status: job.state, stage: job.type,
    progress: job.progress, attempt: job.attempt,
    error: job.errorCode ? { code: job.errorCode, message: job.errorMessage ?? "" } : undefined,
    statusUrl: `/api/v1/jobs/${job.id}`,
  };
}

function publicRender(render: LoadedProject["renders"][number]): Render {
  const { job, outputAsset, timelineRevision } = render;
  return {
    id: render.id, jobId: job.id, revision: render.revision,
    state: job.state,
    stage: job.state === "SUCCEEDED" ? 5 : Math.min(4, Math.floor(job.progress / 20)),
    progress: job.progress,
    createdAt: render.createdAt.toISOString(),
    durationMs: outputAsset?.durationMs ?? timelineRevision.durationMs,
    sizeMb: outputAsset ? Number((outputAsset.bytes / 1_000_000).toFixed(2)) : undefined,
    downloadUrl: outputAsset ? `/api/v1/projects/${render.projectId}/renders/${render.id}/download` : undefined,
    error: publicJob(job).error,
  };
}

export function publicProject(row: LoadedProject): Project {
  const { cast } = draftData(row);
  const scenes = projectScenes(row);
  const renders = row.renders.map(publicRender);
  const budget = usage(row.ledger);
  const scriptApproved = row.scriptVersion > 0 && row.scriptApprovedVersion === row.scriptVersion;
  const jobs = row.jobs.map(publicJob);
  const status: Project["status"] =
    renders.some((render) => activeStates.some((state) => state === render.state)) ? "RENDERING"
      : jobs.some((job) => job.stage === "GENERATE_VOICE" && activeStates.some((state) => state === job.status)) ? "ASSET_GENERATION"
      : !scenes.length ? "DRAFT"
      : !row.storyboardApproved ? "SCRIPT_REVIEW"
      : renders.some((render) => render.state === "SUCCEEDED") && row.renders[0]?.timelineRevision.projectVersion === row.version ? "COMPLETED"
      : "EDITING";
  return {
    id: row.id, title: row.title, topic: row.topic, language: row.language as Project["language"],
    targetSec: row.targetSec as Project["targetSec"], tone: row.tone, voice: row.voice, maxUsd: dollars(row.maxCostMicrosUsd),
    version: row.version, fiction: row.fiction, status, archived: !!row.archivedAt, updatedAt: row.updatedAt.toISOString(),
    cost: { estimated: dollars(scriptCost() + voiceCost(scenes)), reserved: dollars(budget.reserved), actual: budget.settled ? dollars(budget.actual) : null },
    cast, scenes, scriptApproved, storyboardApproved: row.storyboardApproved, renders, jobs,
    mix: row.mixJson as Project["mix"], caption: row.captionJson ? row.captionJson as Project["caption"] : undefined,
  };
}

function rate(name: string, range: [number, number]) {
  const value = Number(process.env[name]?.trim() || NaN);
  requireCondition(Number.isSafeInteger(value) && value >= range[0] && value <= range[1], 503, "PROVIDER_RATE_REQUIRED", `Atur ${name} sebelum memakai provider berbayar.`);
  return BigInt(value);
}

/** LLM_PROVIDER: mock = template bawaan, qwen, atau openai. Kosong = openai bila kuncinya ada. */
export function scriptProvider(): "local" | "qwen" | "openai" {
  const value = process.env.LLM_PROVIDER?.trim().toLowerCase() || (process.env.OPENAI_API_KEY ? "openai" : "mock");
  if (value === "mock") return "local";
  requireCondition(value === "qwen" || value === "openai", 503, "LLM_NOT_CONFIGURED", "LLM_PROVIDER harus mock, qwen, atau openai.");
  requireCondition(process.env[value === "qwen" ? "QWEN_API_KEY" : "OPENAI_API_KEY"], 503, "LLM_NOT_CONFIGURED", `Isi ${value === "qwen" ? "QWEN_API_KEY" : "OPENAI_API_KEY"} di apps/web/.env, lalu jalankan ulang aplikasi dan worker.`);
  return value;
}

export function scriptCost(strict = false) {
  if (strict) {
    const provider = scriptProvider();
    if (provider === "local") return 0n;
    // Qwen boleh 0 karena punya kuota gratis; tetap harus diisi secara sadar
    return rate("SCRIPT_MAX_MICROS_USD", [provider === "qwen" ? 0 : 1, 50_000_000]);
  }
  if (!["qwen", "openai"].includes(process.env.LLM_PROVIDER?.trim().toLowerCase() || (process.env.OPENAI_API_KEY ? "openai" : ""))) return 0n;
  return micros((Number(process.env.SCRIPT_MAX_MICROS_USD) || 0) / 1_000_000);
}

export function voiceCost(scenes: Pick<Scene, "narration">[], strict = false) {
  if (process.env.TTS_PROVIDER === "windows" || !process.env.ELEVENLABS_API_KEY) return 0n;
  const unit = strict ? rate("TTS_MAX_MICROS_PER_CHAR", [1, 50_000]) : BigInt(Math.max(0, Math.floor(Number(process.env.TTS_MAX_MICROS_PER_CHAR) || 0)));
  const units = scenes.reduce((sum, scene) => sum + scene.narration.length, 0);
  return unit * BigInt(units);
}

export async function createProject(workspaceId: string, input: {
  title: string; topic: string; language: "id" | "en"; targetSec: 30 | 60; tone: string; voice: string;
  maxUsd: number; fiction: boolean; scenes: SceneDraft[];
}) {
  return db.$transaction(async (tx) => {
    const { maxUsd, scenes, ...details } = input;
    const project = await tx.project.create({ data: { ...details, workspaceId, maxCostMicrosUsd: micros(maxUsd), mixJson: json(defaultMix) } });
    await saveProject(tx, await loadProject(tx, workspaceId, project.id), { expectedVersion: project.version, scenes, cast: demoCast() });
    return publicProject(await loadProject(tx, workspaceId, project.id));
  });
}

const scriptContents = (scenes: SceneDraft[]) => scenes.map(({ id, title, narration }) => ({ id, title, narration }));

export async function saveProject(tx: Tx, row: LoadedProject, patch: ProjectPatch, promptVersion?: string) {
  requireCondition(row.version === patch.expectedVersion, 409, "STALE_REVISION", "Proyek telah berubah. Muat ulang sebelum melanjutkan.");
  const current = draftData(row);
  const scenes = patch.scenes ?? current.scenes;
  const cast = patch.cast ?? current.cast;
  validateDraft(scenes, cast);
  const scriptChanged = !equal(scriptContents(scenes), scriptContents(current.scenes)) || (patch.fiction !== undefined && patch.fiction !== row.fiction);
  const storyboardChanged = !equal(scenes, current.scenes) || !equal(cast, current.cast);
  const voiceChanged = (patch.voice !== undefined && patch.voice !== row.voice) || (patch.language !== undefined && patch.language !== row.language);
  const scriptVersion = row.scriptVersion + (scriptChanged ? 1 : 0);
  let scriptApprovedVersion = scriptChanged || patch.scriptApproved === false ? null : row.scriptApprovedVersion;
  if (patch.scriptApproved) {
    requireCondition(scenes.length && scenes.every((scene) => scene.narration.trim()), 422, "EMPTY_SCRIPT", "Isi narasi setiap scene.");
    scriptApprovedVersion = scriptVersion;
  }
  let storyboardApproved = storyboardChanged || scriptChanged || voiceChanged || patch.storyboardApproved === false ? false : row.storyboardApproved;
  if (patch.storyboardApproved) {
    requireCondition(scriptApprovedVersion === scriptVersion && scriptVersion > 0, 422, "SCRIPT_APPROVAL_REQUIRED", "Setujui naskah lebih dulu.");
    validateStoryboard(scenes);
    storyboardApproved = true;
  }
  let scriptRevision = scriptChanged ? await tx.scriptRevision.create({
    data: {
      projectId: row.id, revision: scriptVersion, text: scenes.map((scene) => scene.narration).join("\n\n"),
      structuredJson: json({ title: patch.title ?? row.title, scenes }), promptVersion,
    },
  }) : null;
  if (scriptApprovedVersion === scriptVersion && patch.scriptApproved) {
    await tx.scriptRevision.update({
      where: { projectId_revision: { projectId: row.id, revision: scriptVersion } },
      data: { approvedAt: new Date() },
    });
  }
  if (patch.scenes) {
    const ids = scenes.map((scene) => scene.id);
    await tx.scene.updateMany({ where: { projectId: row.id, archivedAt: null, externalId: { notIn: ids } }, data: { archivedAt: new Date() } });
    for (const [orderIndex, scene] of scenes.entries()) {
      const previous = row.scenes.find((candidate) => candidate.externalId === scene.id);
      if (previous && previous.orderIndex !== orderIndex) await tx.scene.update({ where: { id: previous.id }, data: { orderIndex } });
      if (previous && equal(scene, current.scenes.find((candidate) => candidate.id === scene.id))) continue;
      scriptRevision ??= await tx.scriptRevision.findUniqueOrThrow({ where: { projectId_revision: { projectId: row.id, revision: scriptVersion } } });
      const record = previous ?? await tx.scene.upsert({
        where: { projectId_externalId: { projectId: row.id, externalId: scene.id } },
        create: { projectId: row.id, externalId: scene.id, orderIndex },
        update: { orderIndex, archivedAt: null },
      });
      const old = previous?.revisions[0] ?? await tx.sceneRevision.findFirst({
        where: { sceneId: record.id }, orderBy: { revision: "desc" }, include: { captionTracks: { orderBy: { revision: "desc" }, take: 1 } },
      });
      const { shots, missing, title, narration } = scene;
      await tx.sceneRevision.create({
        data: {
          sceneId: record.id, revision: (old?.revision ?? 0) + 1, scriptRevisionId: scriptRevision.id,
          title, narration, specJson: json({ shots, missing }), catalogVersion: catalog.version,
          voiceAssetId: old?.voiceAssetId, voiceFingerprint: old?.voiceFingerprint,
          captionTracks: old?.voiceAssetId && old.captionTracks[0] ? {
            create: { voiceAssetId: old.voiceAssetId, revision: 1, tokensJson: json(old.captionTracks[0].tokensJson) },
          } : undefined,
        },
      });
    }
  }
  if (patch.cast && !equal(cast, current.cast)) {
    await tx.castMember.deleteMany({ where: { projectId: row.id } });
    await tx.castMember.createMany({ data: cast.map(({ ai, ...member }) => ({ ...member, projectId: row.id, aiJson: ai ? json(ai) : undefined })) });
  }
  if (patch.maxUsd !== undefined) {
    const currentBudget = usage(row.ledger);
    requireCondition(micros(patch.maxUsd) >= currentBudget.actual + currentBudget.reserved, 409, "BUDGET_EXCEEDED", "Batas baru di bawah biaya yang sudah terpakai atau direservasi.");
  }
  return tx.project.update({
    where: { id: row.id },
    data: {
      version: { increment: 1 }, scriptVersion, scriptApprovedVersion, storyboardApproved,
      title: patch.title, topic: patch.topic, language: patch.language, targetSec: patch.targetSec, tone: patch.tone,
      voice: patch.voice, fiction: patch.fiction, maxCostMicrosUsd: patch.maxUsd === undefined ? undefined : micros(patch.maxUsd),
      mixJson: patch.mix ? json(patch.mix) : undefined,
      captionJson: patch.caption === null ? Prisma.DbNull : patch.caption ? json(patch.caption) : undefined,
      archivedAt: patch.archived === undefined ? undefined : patch.archived ? new Date() : null,
    },
  });
}

export function timelineSnapshot(row: LoadedProject) {
  const scenes = projectScenes(row, true);
  const timeline = buildTimeline(scenes);
  return {
    title: row.title, scenes, cast: draftData(row).cast,
    mix: row.mixJson as Project["mix"], caption: row.captionJson as Project["caption"],
    catalogVersion: catalog.version, compositionVersion: "1.0.0",
    durationMs: timeline.durationMs, timing: timeline,
  };
}
