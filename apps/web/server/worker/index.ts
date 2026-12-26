import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { type Job, type JobType } from "@prisma/client";
import { z } from "zod";
import { db } from "../db.ts";
import { completeJob } from "../job-results.ts";
import { generateScript, scriptPayload } from "./story.ts";
import { generateVoice, mediaPath, renderVideo, type RenderInput, voicePayload } from "./media.ts";
import { JobFailure } from "./provider.ts";

const LEASE_MS = 60_000;
const shuttingDown = new AbortController();
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => shuttingDown.abort());
}

class JobCancelled extends Error {}
class LeaseLost extends Error {}

async function claim(type: JobType) {
  const token = randomUUID();
  const [job] = await db.$queryRaw<Job[]>`
    WITH next AS (
      SELECT "id" FROM "Job"
      WHERE "state" = 'QUEUED' AND "type" = ${type}::"JobType" AND "availableAt" <= now()
      ORDER BY "availableAt", "createdAt", "id"
      FOR UPDATE SKIP LOCKED LIMIT 1
    )
    UPDATE "Job" AS job SET "state" = 'RUNNING', "leaseToken" = ${token}::uuid,
      "leaseUntil" = now() + ${LEASE_MS} * interval '1 millisecond', "attempt" = job."attempt" + 1,
      "startedAt" = now(), "finishedAt" = NULL, "submittedAt" = NULL,
      "externalRequestId" = NULL, "progress" = 1, "errorCode" = NULL, "errorMessage" = NULL,
      "updatedAt" = now()
    FROM next WHERE job."id" = next."id" RETURNING job.*
  `;
  return job ? { job, token } : null;
}

async function recover() {
  const expired = await db.job.findMany({
    where: { state: { in: ["RUNNING", "CANCEL_REQUESTED"] }, leaseToken: { not: null }, leaseUntil: { lte: new Date() } },
    orderBy: { leaseUntil: "asc" },
    take: 100,
  });
  for (const job of expired) {
    if (!job.leaseToken) continue;
    if (job.submittedAt) {
      await completeJob(job, job.leaseToken, { state: "UNKNOWN", code: "PROVIDER_STATUS_UNKNOWN", message: "Worker berhenti setelah permintaan dikirim. Periksa riwayat provider sebelum mengirim ulang." });
    } else if (job.state === "CANCEL_REQUESTED") {
      await completeJob(job, job.leaseToken, { state: "CANCELLED", code: "USER_CANCELLED", message: "Pekerjaan dibatalkan." });
    } else {
      await completeJob(job, job.leaseToken, { state: "FAILED_RETRYABLE", code: "WORKER_INTERRUPTED", message: "Worker berhenti sebelum pekerjaan selesai. Pekerjaan dapat dicoba ulang." });
    }
  }
}

const renderPayload = z.object({
  title: z.string(),
  catalogVersion: z.string(),
  scenes: z.array(z.object({ id: z.string(), narration: z.string(), shots: z.array(z.object({}).loose()).min(1) }).loose()).min(1),
  cast: z.array(z.object({}).loose()),
}).loose();

type Outcome = Parameters<typeof completeJob>[2];

async function execute(job: Job, token: string) {
  const controller = new AbortController();
  const active = { id: job.id, leaseToken: token };
  let isHeartbeatRunning = false;
  let submitted = false;
  let observedCancellation = false;
  let leaseLost = false;
  const heartbeat = setInterval(async () => {
    if (isHeartbeatRunning) return;
    isHeartbeatRunning = true;
    try {
      const refreshed = await db.job.updateMany({
        where: { ...active, leaseUntil: { gt: new Date() }, state: { in: ["RUNNING", "CANCEL_REQUESTED"] } },
        data: { leaseUntil: new Date(Date.now() + LEASE_MS) },
      });
      if (!refreshed.count) {
        leaseLost = true;
        controller.abort();
        return;
      }
      const current = await db.job.findUnique({ where: { id: job.id }, select: { state: true } });
      if (current?.state === "CANCEL_REQUESTED") {
        observedCancellation = true;
        if (!submitted) controller.abort();
      }
    } catch (error) {
      console.error("Worker lease refresh failed", job.id, error instanceof Error ? error.name : "Error");
    } finally {
      isHeartbeatRunning = false;
    }
  }, 10_000);

  async function checkActive() {
    const row = await db.job.findFirst({ where: { ...active, leaseUntil: { gt: new Date() } }, select: { state: true } });
    if (row?.state === "CANCEL_REQUESTED") throw new JobCancelled();
    if (row?.state !== "RUNNING") throw new LeaseLost();
  }
  async function beforeSubmit() {
    await checkActive();
    const updated = await db.job.updateMany({
      where: { ...active, leaseUntil: { gt: new Date() }, state: "RUNNING" },
      data: { submittedAt: new Date(), progress: 20 },
    });
    if (!updated.count) {
      await checkActive();
      throw new LeaseLost();
    }
    submitted = true;
  }
  async function onRequestId(externalRequestId: string) {
    await db.job.updateMany({ where: { id: job.id, leaseToken: token }, data: { externalRequestId, progress: 60 } });
  }
  function progress(percent: number) {
    void db.job.updateMany({ where: { id: job.id, leaseToken: token, state: "RUNNING", progress: { lt: percent } }, data: { progress: percent } })
      .catch((error: unknown) => console.error("Worker progress update failed", job.id, error instanceof Error ? error.name : "Error"));
  }

  async function runJob(): Promise<Outcome | undefined> {
    try {
      await checkActive();
      if (job.type === "CLEANUP") {
        const { objectKeys } = z.object({ objectKeys: z.array(z.string()).max(10000) }).parse(job.payloadJson);
        for (const key of objectKeys) await rm(mediaPath(key), { force: true });
        return { state: "SUCCEEDED", result: { removed: objectKeys.length } };
      } else {
        const project = await db.project.findUnique({ where: { id: job.projectId }, select: { deletedAt: true, version: true, language: true, voice: true } });
        if (!project || project.deletedAt) throw new JobCancelled();
        let result;
        switch (job.type) {
          case "GENERATE_SCRIPT": {
            const payload = scriptPayload.parse(job.payloadJson);
            if (project.version !== payload.expectedVersion) throw new JobFailure("FAILED_FINAL", "STALE_REVISION", "Proyek telah berubah. Buat ulang permintaan naskah.");
            const provider = job.provider ?? "local";
            if (provider !== "local" && provider !== "qwen" && (provider !== "openai" || job.reservationMicros <= BigInt(0))) throw new JobFailure("FAILED_FINAL", "PROVIDER_NOT_APPROVED", "Provider naskah belum disetujui dalam reservasi biaya.");
            result = await generateScript(payload, onRequestId, provider, beforeSubmit);
            break;
          }
          case "GENERATE_VOICE": {
            const payload = voicePayload.parse(job.payloadJson);
            const source = job.sceneRevisionId ? await db.sceneRevision.findUnique({ where: { id: job.sceneRevisionId }, include: { scene: { include: { revisions: { orderBy: { revision: "desc" }, take: 1 } } } } }) : null;
            if (!source || source.scene.projectId !== job.projectId || source.scene.archivedAt || project.language !== payload.language || project.voice !== payload.voice || source.narration !== payload.scene.narration || source.scene.revisions[0]?.narration !== source.narration) {
              throw new JobFailure("FAILED_FINAL", "STALE_REVISION", "Narasi berubah atau adegan telah dihapus. Buat ulang permintaan suara.");
            }
            if (job.provider !== "windows" && (job.provider !== "elevenlabs" || job.reservationMicros <= BigInt(0))) throw new JobFailure("FAILED_FINAL", "PROVIDER_NOT_APPROVED", "Provider suara belum disetujui dalam reservasi biaya.");
            result = await generateVoice(payload, `${job.id}-${token}`, onRequestId, beforeSubmit, job.provider);
            break;
          }
          case "RENDER": {
            const payload = renderPayload.parse(job.payloadJson) as unknown as RenderInput;
            result = await renderVideo(payload, `${job.id}-${token}`, progress, controller.signal);
            break;
          }
        }
        return { state: "SUCCEEDED", result };
      }
    } catch (error) {
      if (error instanceof LeaseLost || leaseLost) return;
      if (error instanceof JobCancelled || (observedCancellation && !submitted)) {
        return { state: "CANCELLED", code: "USER_CANCELLED", message: "Pekerjaan dibatalkan." };
      } else if (error instanceof JobFailure) {
        if (submitted && ["PROVIDER_RATE_LIMIT", "PROVIDER_AUTH", "PROVIDER_REJECTED"].includes(error.code)) {
          // A definitive 4xx rejection did not start generation. Retain the external
          // request ID for troubleshooting, and let cancellation release the reserve.
          await db.job.updateMany({ where: active, data: { submittedAt: null } });
        }
        if (error.code === "PROVIDER_RATE_LIMIT" && job.attempt < 3 && (error.retryAfterMs ?? 0) <= 86_400_000) {
          const backoff = Math.max(error.retryAfterMs ?? 0, 5000 * 2 ** (job.attempt - 1)) + Math.floor(Math.random() * 1000);
          const scheduled = await db.job.updateMany({
            where: { ...active, leaseUntil: { gt: new Date() }, state: "RUNNING" },
            data: { state: "QUEUED", progress: 0, availableAt: new Date(Date.now() + backoff), leaseToken: null, leaseUntil: null, errorCode: error.code, errorMessage: error.message },
          });
          if (scheduled.count) return;
        }
        const current = await db.job.findFirst({ where: active, select: { state: true, submittedAt: true } });
        return current?.state === "CANCEL_REQUESTED" && !current.submittedAt
          ? { state: "CANCELLED", code: "USER_CANCELLED", message: "Pekerjaan dibatalkan." }
          : { state: error.state, code: error.code, message: error.message };
      } else if (error instanceof z.ZodError) {
        return { state: "FAILED_FINAL", code: "INVALID_JOB_INPUT", message: "Data pekerjaan tidak valid." };
      } else {
        console.error("Job execution failed", job.id, error instanceof Error ? error.name : "Error");
        return submitted
          ? { state: "UNKNOWN", code: "PROVIDER_STATUS_UNKNOWN", message: "Hasil provider tidak dapat disimpan. Periksa riwayat sebelum mengirim ulang." }
          : { state: "FAILED_RETRYABLE", code: "WORKER_FAILED", message: "Worker tidak dapat menyelesaikan pekerjaan." };
      }
    }
  }

  try {
    const outcome = await runJob();
    if (!outcome) return;
    const stored = await completeJob(job, token, outcome);
    if (!stored && outcome.state === "SUCCEEDED" && "objectKey" in outcome.result) {
      await rm(mediaPath(outcome.result.objectKey), { force: true });
      if ("thumbnail" in outcome.result && outcome.result.thumbnail) await rm(mediaPath(outcome.result.thumbnail.objectKey), { force: true });
    }
  } finally {
    clearInterval(heartbeat);
  }
}

async function loop(type: JobType) {
  let lastSweep = 0;
  while (!shuttingDown.signal.aborted) {
    try {
      if (type === "CLEANUP" && Date.now() - lastSweep >= 15_000) {
        await recover();
        lastSweep = Date.now();
      }
      const claimed = await claim(type);
      if (claimed) await execute(claimed.job, claimed.token);
      else await delay(1200, undefined, { signal: shuttingDown.signal });
    } catch (error) {
      if (shuttingDown.signal.aborted) break;
      console.error("Worker loop failed", type, error instanceof Error ? error.message.slice(0, 500) : "Error");
      await delay(2500);
    }
  }
}

async function start() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL belum dikonfigurasi untuk worker.");
  await db.$connect();
  console.log("Worker PostgreSQL aktif: script, voice (2), render, cleanup.");
  await Promise.all((["GENERATE_SCRIPT", "GENERATE_VOICE", "GENERATE_VOICE", "RENDER", "CLEANUP"] as const).map(loop));
}

void start().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message.slice(0, 500) : "Worker startup failed");
  process.exitCode = 1;
}).finally(() => db.$disconnect());
