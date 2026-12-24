import type { Job } from "@prisma/client";
import type { CastMember, Scene } from "../lib/catalog.ts";
import { db } from "./db.ts";
import { recordBudget } from "./jobs.ts";
import { fingerprint, json, loadProject, lockProject, saveProject, voiceFingerprint, type LoadedProject, type Tx } from "./projects.ts";
import { castList, sceneList } from "./validation.ts";

type MediaResult = { objectKey: string; mimeType: string; bytes: number };
type ProviderResult = { provider?: string; model?: string; actualMicros?: number };
type ScriptResult = ProviderResult & { title?: string; scenes?: Scene[]; cast?: CastMember[] };
type VoiceResult = ProviderResult & MediaResult & { durationMs: number; words: [number, number][]; alignment?: unknown };
type RenderResult = MediaResult & { durationMs: number; thumbnail?: MediaResult; qc?: unknown };
export type JobOutcome =
  | { state: "SUCCEEDED"; result: ScriptResult | VoiceResult | RenderResult | { removed?: number } }
  | { state: "CANCELLED" | "FAILED_RETRYABLE" | "FAILED_FINAL" | "UNKNOWN"; code: string; message: string };

async function persistVoice(tx: Tx, row: LoadedProject, job: Job, result: VoiceResult) {
  const [{ sceneId }] = await tx.sceneRevision.findMany({ where: { id: job.sceneRevisionId ?? undefined }, select: { sceneId: true }, take: 1 });
  const scene = row.scenes.find((entry) => entry.id === sceneId);
  const asset = await tx.asset.create({
    data: {
      projectId: job.projectId, kind: "VOICE", objectKey: result.objectKey, mimeType: result.mimeType, bytes: result.bytes,
      durationMs: result.durationMs, provider: result.provider, model: result.model,
      metadataJson: result.alignment ? json({ alignment: result.alignment }) : undefined,
    },
  });
  const revision = scene?.revisions[0];
  if (!revision) return;
  const input = voiceFingerprint(row, revision.narration);
  if (fingerprint([scene.externalId, input]) !== job.inputFingerprint) return;
  await tx.sceneRevision.update({ where: { id: revision.id }, data: { voiceAssetId: asset.id, voiceFingerprint: input } });
  await tx.captionTrack.create({
    data: {
      sceneRevisionId: revision.id, voiceAssetId: asset.id, revision: (revision.captionTracks[0]?.revision ?? 0) + 1,
      tokensJson: json(result.words),
    },
  });
  await tx.project.update({ where: { id: row.id }, data: { version: { increment: 1 } } });
}

async function persistRender(tx: Tx, job: Job, result: RenderResult) {
  const { objectKey, mimeType, bytes, durationMs, qc, thumbnail } = result;
  const output = await tx.asset.create({
    data: { projectId: job.projectId, kind: "VIDEO", objectKey, mimeType, bytes, durationMs, metadataJson: qc ? json(qc) : undefined },
  });
  const poster = thumbnail ? await tx.asset.create({ data: { projectId: job.projectId, kind: "THUMBNAIL", ...thumbnail } }) : null;
  await tx.render.update({ where: { jobId: job.id }, data: { outputAssetId: output.id, thumbnailAssetId: poster?.id } });
}

export async function completeJob(claim: Job, leaseToken: string, outcome: JobOutcome) {
  return db.$transaction(async (tx) => {
    await lockProject(tx, claim.projectId);
    await tx.$queryRaw`SELECT id FROM "Job" WHERE id = ${claim.id}::uuid FOR UPDATE`;
    const job = await tx.job.findUniqueOrThrow({ where: { id: claim.id } });
    if (job.leaseToken !== leaseToken || (job.state !== "RUNNING" && job.state !== "CANCEL_REQUESTED")) return false;
    const project = await tx.project.findUniqueOrThrow({ where: { id: claim.projectId } });
    let final = outcome;
    if (outcome.state === "SUCCEEDED" && job.type !== "CLEANUP") {
      const row = await loadProject(tx, project.workspaceId, project.id);
      if (job.type === "GENERATE_SCRIPT") {
        const { title, scenes, cast } = outcome.result as ScriptResult;
        const { expectedVersion } = job.payloadJson as { expectedVersion: number };
        if (row.version !== expectedVersion) {
          final = { state: "FAILED_FINAL", code: "STALE_REVISION", message: "Naskah hasil generasi tidak diterapkan karena proyek sudah diedit." };
        } else {
          await saveProject(tx, row, {
            expectedVersion, title, scenes: sceneList.parse(scenes), cast: cast ? castList.parse(cast) : undefined,
            scriptApproved: false, storyboardApproved: false,
          }, "script-v1");
        }
      }
      if (job.type === "GENERATE_VOICE") await persistVoice(tx, row, job, outcome.result as VoiceResult);
      if (job.type === "RENDER") await persistRender(tx, job, outcome.result as RenderResult);
    }
    if (final.state === "FAILED_RETRYABLE" && job.attempt >= 3) final = { ...final, state: "FAILED_FINAL" };
    if (job.reservationMicros) {
      const actual = outcome.state === "SUCCEEDED" ? (outcome.result as ProviderResult).actualMicros : undefined;
      if (typeof actual === "number" && Number.isSafeInteger(actual) && actual >= 0) {
        await tx.$queryRaw`SELECT id FROM "Workspace" WHERE id = ${project.workspaceId}::uuid FOR UPDATE`;
        await recordBudget(tx, project, job, "SETTLE", BigInt(actual));
        await recordBudget(tx, project, job, "RELEASE");
      } else if (outcome.state !== "SUCCEEDED" && (final.state === "FAILED_FINAL" || final.state === "CANCELLED") && !job.submittedAt) {
        await recordBudget(tx, project, job, "RELEASE");
      }
    }
    const terminal = final.state !== "SUCCEEDED" ? final : undefined;
    await tx.job.update({
      where: { id: job.id },
      data: {
        state: final.state, progress: final.state === "SUCCEEDED" ? 100 : job.progress,
        resultJson: outcome.state === "SUCCEEDED" ? json(outcome.result) : undefined,
        errorCode: terminal?.code ?? null, errorMessage: terminal?.message ?? null,
        leaseToken: null, leaseUntil: null, finishedAt: new Date(),
      },
    });
    return final.state === "SUCCEEDED" || outcome.state !== "SUCCEEDED";
  });
}
