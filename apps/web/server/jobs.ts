import { type Job, type JobType } from "@prisma/client";
import { db } from "./db.ts";
import { requireCondition } from "./errors.ts";
import {
  activeStates, draftData, fingerprint, json, loadProject, lockProject, projectScenes, publicJob,
  scriptCost, timelineSnapshot, usage, voiceCost, voiceFingerprint, type LoadedProject, type Tx,
} from "./projects.ts";
import { validateStoryboard, validateTimeline } from "./validation.ts";

const rateVersion = "configured-v1";
const active = (job: Job) => activeStates.some((state) => state === job.state);
type Action = "GENERATE_SCRIPT" | "GENERATE_VOICE" | "RENDER";
type StartInput = { expectedVersion: number; sceneIds?: string[]; budgetApprovedMicrosUsd?: string; script?: string; timelineRevision?: number };
type JobPlan = { type: JobType; payload: unknown; fingerprint: string; sceneRevisionId?: string; cost: bigint; provider?: string };

export function estimate(row: LoadedProject, sceneIds?: string[]) {
  const scenes = projectScenes(row).filter((scene) => sceneIds ? sceneIds.includes(scene.id) : scene.voice !== "READY");
  const script = scriptCost();
  const voice = voiceCost(scenes);
  return {
    mode: "VECTOR", currency: "USD", rateVersion,
    stages: [
      { stage: "GENERATE_SCRIPT", estimatedMicrosUsd: String(script) },
      { stage: "GENERATE_VOICE", estimatedMicrosUsd: String(voice), scenes: scenes.map(({ id }) => id) },
      { stage: "RENDER", estimatedMicrosUsd: "0" },
    ],
    totalMicrosUsd: String(script + voice),
  };
}

async function reserveBudget(tx: Tx, row: LoadedProject, total: bigint, approved: string | undefined) {
  if (!total) return;
  requireCondition(approved !== undefined && BigInt(approved) >= total, 422, "BUDGET_APPROVAL_REQUIRED", "Setujui estimasi biaya sebelum memulai.");
  const spent = usage(row.ledger);
  requireCondition(spent.actual + spent.reserved + total <= row.maxCostMicrosUsd, 409, "BUDGET_EXCEEDED", "Permintaan melewati batas biaya proyek.");
  await tx.$queryRaw`SELECT id FROM "Workspace" WHERE id = ${row.workspaceId}::uuid FOR UPDATE`;
  const dailyCap = BigInt(process.env.DAILY_BUDGET_MICROS_USD ?? "5000000");
  const midnight = new Date();
  midnight.setUTCHours(0, 0, 0, 0);
  const settled = await tx.usageLedger.aggregate({
    where: { workspaceId: row.workspaceId, event: { in: ["SETTLE", "ADJUST"] }, createdAt: { gte: midnight } },
    _sum: { amountMicrosUsd: true },
  });
  const outstanding = await tx.usageLedger.groupBy({
    by: ["event"], where: { workspaceId: row.workspaceId, event: { in: ["RESERVE", "RELEASE"] } }, _sum: { amountMicrosUsd: true },
  });
  const reserved = outstanding.reduce((sum, event) => sum + (event._sum.amountMicrosUsd ?? 0n) * (event.event === "RESERVE" ? 1n : -1n), 0n);
  requireCondition((settled._sum.amountMicrosUsd ?? 0n) + reserved + total <= dailyCap, 409, "DAILY_BUDGET_EXCEEDED", "Permintaan melewati batas biaya harian studio.");
}

export async function recordBudget(
  tx: Tx, project: { id: string; workspaceId: string }, job: Pick<Job, "operationId" | "reservationMicros">,
  event: "RESERVE" | "RELEASE" | "SETTLE", amount = job.reservationMicros,
) {
  if (!job.reservationMicros) return;
  await tx.usageLedger.upsert({
    where: { operationId_event: { operationId: job.operationId, event } },
    create: { workspaceId: project.workspaceId, projectId: project.id, operationId: job.operationId, event, amountMicrosUsd: amount, rateVersion },
    update: {},
  });
}

export async function startJobs(workspaceId: string, projectId: string, type: Action, key: string, input: StartInput) {
  return db.$transaction(async (tx) => {
    await lockProject(tx, projectId);
    const row = await loadProject(tx, workspaceId, projectId);
    const requestHash = fingerprint([type, input]);
    const previous = await tx.generationRun.findUnique({
      where: { projectId_requestKey: { projectId, requestKey: key } }, include: { jobs: true },
    });
    if (previous) {
      requireCondition(previous.requestHash === requestHash, 409, "IDEMPOTENCY_CONFLICT", "Kunci permintaan sudah dipakai dengan input berbeda.");
      return { runId: previous.id, jobs: previous.jobs.map(publicJob) };
    }
    requireCondition(row.version === input.expectedVersion, 409, "STALE_REVISION", "Proyek telah berubah. Muat ulang sebelum memulai.");
    requireCondition(!row.archivedAt, 409, "PROJECT_ARCHIVED", "Aktifkan proyek sebelum memulai pekerjaan baru.");
    const plans: JobPlan[] = [];
    let snapshot: Awaited<ReturnType<typeof saveSnapshot>> | undefined;
    if (type === "GENERATE_SCRIPT") {
      requireCondition(!row.jobs.some((job) => job.type === type && active(job)), 409, "JOB_ACTIVE", "Naskah sedang diproses.");
      const { title, topic, language, targetSec, fiction, tone } = row;
      requireCondition((input.script?.trim().length ?? 0) > 0 || topic.trim().length >= 10, 422, "EMPTY_SCRIPT", "Masukkan topik atau naskah sumber.");
      const payload = { title, topic, language, targetSec, fiction, tone, script: input.script, expectedVersion: row.version };
      plans.push({ type, payload, fingerprint: fingerprint(payload), cost: scriptCost(true), provider: process.env.OPENAI_API_KEY ? "openai" : "local" });
    }
    if (type === "GENERATE_VOICE") {
      const provider = process.env.TTS_PROVIDER === "windows" ? "windows" : "elevenlabs";
      requireCondition(provider === "windows" || process.env.ELEVENLABS_API_KEY, 503, "TTS_NOT_CONFIGURED", "Atur ElevenLabs atau pilih suara Windows di server.");
      requireCondition(row.storyboardApproved && row.scriptApprovedVersion === row.scriptVersion, 422, "STORYBOARD_APPROVAL_REQUIRED", "Setujui naskah dan storyboard sebelum membuat suara.");
      validateStoryboard(draftData(row).scenes);
      const scenes = projectScenes(row);
      const selected = input.sceneIds ? new Set(input.sceneIds) : new Set(scenes.filter((scene) => scene.voice !== "READY").map((scene) => scene.id));
      requireCondition(selected.size === (input.sceneIds?.length ?? selected.size) && [...selected].every((id) => scenes.some((scene) => scene.id === id)), 422, "INVALID_SCENE", "Pilih scene unik yang tersedia.");
      for (const [index, scene] of scenes.entries()) {
        if (!selected.has(scene.id)) continue;
        const hash = fingerprint([scene.id, voiceFingerprint(row, scene.narration)]);
        requireCondition(!row.jobs.some((job) => job.inputFingerprint === hash && (active(job) || job.state === "UNKNOWN")), 409, "JOB_ACTIVE", "Suara sedang diproses atau status provider perlu diperiksa.");
        const { title, voice, language } = row;
        plans.push({
          type, provider, fingerprint: hash, cost: voiceCost([scene], true), sceneRevisionId: row.scenes[index].revisions[0].id,
          payload: { title, voice, language, scene, previousText: scenes[index - 1]?.narration, nextText: scenes[index + 1]?.narration },
        });
      }
      requireCondition(plans.length, 422, "NOTHING_TO_GENERATE", "Semua scene sudah memiliki suara.");
    }
    if (type === "RENDER") {
      requireCondition(!row.renders.some(({ job }) => active(job)), 409, "JOB_ACTIVE", "Masih ada render aktif untuk proyek ini.");
      if (input.timelineRevision !== undefined) {
        const found = await tx.timelineRevision.findUnique({ where: { projectId_revision: { projectId, revision: input.timelineRevision } } });
        requireCondition(found && found.projectVersion === row.version, 409, "STALE_REVISION", "Timeline telah berubah. Tinjau ulang sebelum render.");
        snapshot = found;
      } else {
        snapshot = await saveSnapshot(tx, row);
      }
      const payload = { ...(snapshot.snapshotJson as object), timelineRevisionId: snapshot.id };
      plans.push({ type, payload, fingerprint: fingerprint(payload), cost: 0n });
    }
    const total = plans.reduce((sum, plan) => sum + plan.cost, 0n);
    await reserveBudget(tx, row, total, input.budgetApprovedMicrosUsd);
    const run = await tx.generationRun.create({
      data: { projectId, requestKey: key, requestHash, budgetApprovedMicrosUsd: BigInt(input.budgetApprovedMicrosUsd ?? "0") },
    });
    const jobs = [];
    for (const [index, plan] of plans.entries()) {
      const job = await tx.job.create({
        data: {
          projectId, runId: run.id, type: plan.type, operationId: `${run.id}:${index}`,
          sceneRevisionId: plan.sceneRevisionId, inputFingerprint: plan.fingerprint,
          payloadJson: json(plan.payload), reservationMicros: plan.cost, provider: plan.provider,
        },
      });
      await recordBudget(tx, row, job, "RESERVE");
      jobs.push(publicJob(job));
    }
    if (type === "RENDER" && snapshot) {
      await tx.render.create({
        data: {
          projectId, timelineRevisionId: snapshot.id, jobId: jobs[0].id,
          revision: (row.renders[0]?.revision ?? 0) + 1,
          renderConfigJson: json({ width: row.width, height: row.height, fps: row.fps, codec: "h264", audio: "aac" }),
        },
      });
    }
    return { runId: run.id, jobs };
  });
}

export async function saveSnapshot(tx: Tx, row: LoadedProject) {
  requireCondition(row.storyboardApproved && row.scriptApprovedVersion === row.scriptVersion, 422, "STORYBOARD_APPROVAL_REQUIRED", "Setujui naskah dan storyboard sebelum render.");
  validateStoryboard(draftData(row).scenes);
  requireCondition(projectScenes(row).every((scene) => scene.voice === "READY" && scene.audio?.assetId), 422, "VOICE_REQUIRED", "Semua scene memerlukan suara yang sesuai dengan narasi terbaru.");
  const snapshot = timelineSnapshot(row);
  validateTimeline(snapshot.timing);
  const previous = await tx.timelineRevision.findFirst({ where: { projectId: row.id }, orderBy: { revision: "desc" } });
  return tx.timelineRevision.create({
    data: {
      projectId: row.id, revision: (previous?.revision ?? 0) + 1, projectVersion: row.version,
      snapshotJson: json(snapshot), catalogVersion: snapshot.catalogVersion, compositionVersion: snapshot.compositionVersion, durationMs: snapshot.durationMs,
    },
  });
}

export async function jobAction(workspaceId: string, jobId: string, action: "cancel" | "retry" | "reconcile", settled?: bigint) {
  return db.$transaction(async (tx) => {
    const candidate = await tx.job.findFirst({ where: { id: jobId, project: { workspaceId, deletedAt: null } } });
    requireCondition(candidate, 404, "JOB_NOT_FOUND", "Pekerjaan tidak ditemukan.");
    await lockProject(tx, candidate.projectId);
    const row = await loadProject(tx, workspaceId, candidate.projectId);
    await tx.$queryRaw`SELECT id FROM "Job" WHERE id = ${jobId}::uuid FOR UPDATE`;
    const job = await tx.job.findUniqueOrThrow({ where: { id: jobId } });
    if (action === "reconcile") {
      const budgetEvents = await tx.usageLedger.findMany({ where: { operationId: job.operationId } });
      requireCondition((job.state === "UNKNOWN" || job.state === "SUCCEEDED" || job.state === "FAILED_FINAL") &&
        job.reservationMicros && settled !== undefined && !budgetEvents.some((entry) => entry.event === "RELEASE"),
      409, "RECONCILIATION_REQUIRED", "Pilih pekerjaan dengan biaya yang belum dikonfirmasi dan masukkan biaya yang sudah diverifikasi.");
      await tx.$queryRaw`SELECT id FROM "Workspace" WHERE id = ${row.workspaceId}::uuid FOR UPDATE`;
      await recordBudget(tx, row, job, "SETTLE", settled);
      await recordBudget(tx, row, job, "RELEASE");
      if (job.state !== "UNKNOWN") return publicJob(job);
      return publicJob(await tx.job.update({
        where: { id: jobId }, data: { state: "FAILED_FINAL", errorCode: "PROVIDER_RECONCILED", errorMessage: "Biaya provider sudah direkonsiliasi. Hasil lama tidak tersedia.", finishedAt: new Date() },
      }));
    }
    if (action === "retry") {
      requireCondition(job.state === "FAILED_RETRYABLE" && job.attempt < 3, 409, "RETRY_UNAVAILABLE", "Pekerjaan ini tidak dapat diulang dengan aman.");
      requireCondition(!row.archivedAt, 409, "PROJECT_ARCHIVED", "Aktifkan proyek untuk mencoba lagi.");
      if (job.type === "RENDER") requireCondition(!row.renders.some(({ job: other }) => active(other)), 409, "JOB_ACTIVE", "Masih ada render aktif.");
      return publicJob(await tx.job.update({
        where: { id: job.id },
        data: { state: "QUEUED", progress: 0, availableAt: new Date(), finishedAt: null, leaseUntil: null, leaseToken: null, errorCode: null, errorMessage: null, submittedAt: null, externalRequestId: null },
      }));
    }
    if (job.state === "CANCELLED" || job.state === "CANCEL_REQUESTED") return publicJob(job);
    requireCondition(job.state === "QUEUED" || job.state === "RUNNING" || job.state === "FAILED_RETRYABLE", 409, "CANCEL_UNAVAILABLE", "Pekerjaan sudah selesai atau perlu rekonsiliasi.");
    const requested = job.state === "RUNNING";
    if (!requested) await recordBudget(tx, row, job, "RELEASE");
    return publicJob(await tx.job.update({
      where: { id: job.id },
      data: {
        state: requested ? "CANCEL_REQUESTED" : "CANCELLED", finishedAt: requested ? null : new Date(),
        errorCode: "USER_CANCELLED", errorMessage: requested ? "Pembatalan diminta." : "Pekerjaan dibatalkan.",
      },
    }));
  });
}

export async function deleteProject(workspaceId: string, id: string, version: number) {
  return db.$transaction(async (tx) => {
    await lockProject(tx, id);
    const row = await loadProject(tx, workspaceId, id);
    requireCondition(row.version === version, 409, "STALE_REVISION", "Proyek telah berubah. Muat ulang sebelum menghapus.");
    const unfinished = await tx.job.count({ where: { projectId: id, state: { in: [...activeStates] } } });
    requireCondition(!unfinished, 409, "JOB_ACTIVE", "Batalkan pekerjaan aktif sebelum menghapus proyek.");
    const retryable = await tx.job.findMany({ where: { projectId: id, state: "FAILED_RETRYABLE" } });
    for (const job of retryable) await recordBudget(tx, row, job, "RELEASE");
    await tx.job.updateMany({ where: { projectId: id, state: "FAILED_RETRYABLE" }, data: { state: "CANCELLED", finishedAt: new Date() } });
    const assets = await tx.asset.findMany({ where: { projectId: id }, select: { objectKey: true } });
    const objectKeys = assets.map(({ objectKey }) => objectKey);
    await tx.project.update({ where: { id }, data: { deletedAt: new Date(), version: { increment: 1 } } });
    if (objectKeys.length) await tx.job.create({
      data: { projectId: id, type: "CLEANUP", operationId: `cleanup:${id}`, inputFingerprint: fingerprint(objectKeys), payloadJson: json({ objectKeys }) },
    });
  });
}
