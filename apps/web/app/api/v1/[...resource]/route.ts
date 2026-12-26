import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { catalog } from "@/lib/catalog";
import { getSession, login, logout, requireSession } from "@/server/auth";
import { db } from "@/server/db";
import { ApiError, requireCondition } from "@/server/errors";
import { deleteProject, estimate, jobAction, saveSnapshot, startJobs } from "@/server/jobs";
import { assetResponse } from "@/server/media";
import {
  createProject, draftData, loadProject, lockProject, projectInclude, projectScenes, publicJob,
  publicProject, saveProject, scriptProvider, timelineSnapshot, usage,
} from "@/server/projects";
import {
  castList, createInput, generationInput, identifier, patchInput, sceneDraft, sceneList, uuid, versionInput,
} from "@/server/validation";

export const runtime = "nodejs";

const respond = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

async function body(request: Request) {
  if (!request.body) return {};
  requireCondition(request.headers.get("content-type")?.toLowerCase().startsWith("application/json"), 415, "UNSUPPORTED_TYPE", "Kirim body dalam format application/json.");
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      requireCondition(bytes <= 256 * 1024, 413, "BODY_TOO_LARGE", "Permintaan melebihi 256 KB.");
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  try {
    return JSON.parse(text + decoder.decode()) as unknown;
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Format JSON tidak valid.");
  }
}

function checkOrigin(request: Request) {
  if (["GET", "HEAD"].includes(request.method)) return;
  const origin = request.headers.get("origin");
  const allowed = process.env.APP_ORIGIN || new URL(request.url).origin;
  requireCondition(origin ? origin === allowed : request.headers.get("sec-fetch-site") !== "cross-site",
    403, "ORIGIN_FORBIDDEN", "Permintaan harus berasal dari studio.");
}

const idem = (req: Request) => z.string().regex(/^[a-zA-Z0-9_.:-]{8,128}$/).parse(req.headers.get("idempotency-key"));
const versionFromQuery = (req: Request) => z.coerce.number().int().positive().parse(new URL(req.url).searchParams.get("version"));

async function updateProject(workspaceId: string, projectId: string, makePatch: (row: Awaited<ReturnType<typeof loadProject>>) => z.output<typeof patchInput>) {
  return await db.$transaction(async (tx) => {
    await lockProject(tx, projectId);
    const current = await loadProject(tx, workspaceId, projectId);
    await saveProject(tx, current, makePatch(current));
    return publicProject(await loadProject(tx, workspaceId, projectId));
  });
}

async function route(request: Request, { params }: { params: Promise<{ resource: string[] }> }) {
  const requestId = randomUUID();
  try {
    checkOrigin(request);
    const { method } = request;
    const { resource } = await params;
    const [area, rawId, part, child, action] = resource;
    const size = resource.length;
    if (area === "health" && size === 1 && method === "GET") {
      await db.$queryRaw`SELECT 1`;
      return respond({ status: "ok" });
    }
    if (area === "auth" && size === 2) {
      if (rawId === "login" && method === "POST") {
        const input = z.object({ email: z.string().trim().min(1).max(254), password: z.string().min(1).max(256) }).parse(await body(request));
        return respond(await login(input.email, input.password));
      }
      if (rawId === "logout" && method === "POST") {
        await logout();
        return new Response(null, { status: 204 });
      }
      if (rawId === "me" && method === "GET") {
        const session = await getSession();
        requireCondition(session, 401, "UNAUTHENTICATED", "Masuk untuk membuka studio.");
        return respond(session);
      }
    }
    const user = await requireSession();
    const workspaceId = user.workspaceId;
    if (area === "catalog" && size === 1 && method === "GET") return respond(catalog);
    if (area === "settings" && size === 1 && method === "GET") return respond({
      scriptProvider: scriptProvider(),
      scriptModel: { local: null, qwen: process.env.QWEN_MODEL || "qwen3.8-flash", openai: process.env.OPENAI_SCRIPT_MODEL || "gpt-4.1-mini" }[scriptProvider()],
      ttsProvider: process.env.TTS_PROVIDER === "windows" ? "windows" : process.env.ELEVENLABS_API_KEY ? "elevenlabs" : null,
      ttsModel: process.env.ELEVENLABS_API_KEY ? process.env.ELEVENLABS_MODEL_ID ?? "eleven_multilingual_v2" : null,
      dailyBudgetMicrosUsd: process.env.DAILY_BUDGET_MICROS_USD ?? "5000000",
      features: { vector: true, illustrated: false, hybrid: false, fullAi: false },
    });
    if (area === "jobs" && rawId) {
      const id = uuid.parse(rawId);
      if (size === 2 && method === "GET") {
        const job = await db.job.findFirst({ where: { id, project: { workspaceId } } });
        requireCondition(job, 404, "JOB_NOT_FOUND", "Pekerjaan tidak ditemukan.");
        return respond(publicJob(job));
      }
      if (size === 3 && method === "POST" && (part === "retry" || part === "cancel" || part === "reconcile")) {
        const actual = part === "reconcile" ? BigInt(z.object({ actualMicrosUsd: z.string().regex(/^(0|[1-9]\d{0,10})$/) }).parse(await body(request)).actualMicrosUsd) : undefined;
        return respond(await jobAction(workspaceId, id, part, actual), 202);
      }
    }
    if (area === "projects" && size === 1) {
      if (method === "GET") {
        const rows = await db.project.findMany({ where: { workspaceId, deletedAt: null }, include: projectInclude, orderBy: { updatedAt: "desc" } });
        return respond({ projects: rows.map(publicProject) });
      }
      if (method === "POST") {
        const raw = z.record(z.string(), z.unknown()).parse(await body(request));
        if (raw.mode !== undefined) z.literal("VECTOR").parse(raw.mode);
        if (raw.aspectRatio !== undefined) z.literal("9:16").parse(raw.aspectRatio);
        if (raw.style !== undefined) z.literal("FLAT_2D_HORROR").parse(raw.style);
        const maxMicros = raw.maxCostMicrosUsd === undefined ? undefined : z.string().regex(/^[0-9]{1,8}$/).parse(raw.maxCostMicrosUsd);
        const input = createInput.parse({
          ...raw, voice: raw.voice ?? raw.voicePresetId, tone: raw.tone ?? "mencekam",
          targetSec: raw.targetSec ?? (typeof raw.targetDurationMs === "number" ? raw.targetDurationMs / 1000 : undefined),
          maxUsd: raw.maxUsd ?? (maxMicros !== undefined ? Number(maxMicros) / 1_000_000 : undefined),
        });
        return respond(await createProject(workspaceId, input), 201);
      }
    }
    if (area === "projects" && rawId) {
      const id = uuid.parse(rawId);
      if (size === 2 && method === "PATCH") {
        const patch = patchInput.parse(await body(request));
        return respond(await updateProject(workspaceId, id, () => patch));
      }
      if (size === 2 && method === "DELETE") {
        await deleteProject(workspaceId, id, versionFromQuery(request));
        return new Response(null, { status: 204 });
      }
      if (part === "script" && size === 3 && method === "PATCH") {
        const input = versionInput.extend({ scenes: sceneList, title: patchInput.shape.title }).parse(await body(request));
        return respond(await updateProject(workspaceId, id, () => ({ ...input, scriptApproved: false, storyboardApproved: false })));
      }
      if (part === "script" && size === 4 && method === "POST" && child === "approve") {
        const input = versionInput.parse(await body(request));
        return respond(await updateProject(workspaceId, id, () => ({ ...input, scriptApproved: true })));
      }
      if (part === "script" && size === 4 && method === "POST" && child === "generate") {
        const input = generationInput.extend({ script: z.string().trim().min(1).max(12000).optional() }).parse(await body(request));
        const run = await startJobs(workspaceId, id, "GENERATE_SCRIPT", idem(request), input);
        return respond({ ...run.jobs[0], ...run }, 202);
      }
      if (part === "generation-runs" && size === 3 && method === "POST") {
        const input = generationInput.parse(await body(request));
        return respond(await startJobs(workspaceId, id, "GENERATE_VOICE", idem(request), input), 202);
      }
      if (part === "cast" && size === 3 && method === "PUT") {
        const input = versionInput.extend({ cast: castList }).parse(await body(request));
        return respond(await updateProject(workspaceId, id, () => input));
      }
      if (part === "scenes" && size === 3 && method === "POST") {
        const input = versionInput.extend({ scene: sceneDraft }).parse(await body(request));
        return respond(await updateProject(workspaceId, id, (row) => ({
          expectedVersion: input.expectedVersion, scenes: sceneList.parse([...draftData(row).scenes, input.scene]),
        })), 201);
      }
      if (part === "scenes" && size === 4 && child === "order" && method === "PUT") {
        const input = versionInput.extend({ order: z.array(identifier).max(20) }).parse(await body(request));
        return respond(await updateProject(workspaceId, id, (row) => {
          const byId = new Map(draftData(row).scenes.map((scene) => [scene.id, scene]));
          requireCondition(input.order.length === byId.size && new Set(input.order).size === byId.size && input.order.every((key) => byId.has(key)),
            422, "INVALID_SCENE_ORDER", "Urutan harus memuat setiap scene tepat satu kali.");
          return { expectedVersion: input.expectedVersion, scenes: input.order.map((key) => byId.get(key)!) };
        }));
      }
      if (part === "scenes" && size === 4 && (method === "PATCH" || method === "DELETE")) {
        const sceneId = identifier.parse(child);
        const input = method === "PATCH" ? versionInput.extend({ scene: sceneDraft.omit({ id: true }).partial() }).parse(await body(request)) : null;
        return respond(await updateProject(workspaceId, id, (row) => {
          const scenes = draftData(row).scenes;
          requireCondition(scenes.some((scene) => scene.id === sceneId), 404, "SCENE_NOT_FOUND", "Scene tidak ditemukan.");
          return input
            ? { expectedVersion: input.expectedVersion, scenes: scenes.map((scene) => scene.id === sceneId ? { ...scene, ...input.scene } : scene) }
            : { expectedVersion: versionFromQuery(request), scenes: scenes.filter((scene) => scene.id !== sceneId) };
        }));
      }
      if (part === "scenes" && size === 5 && method === "POST" && action === "generate") {
        const input = generationInput.parse(await body(request));
        return respond(await startJobs(workspaceId, id, "GENERATE_VOICE", idem(request), { ...input, sceneIds: [identifier.parse(child)] }), 202);
      }
      if (part === "timeline" && size === 3 && method === "PUT") {
        const input = versionInput.parse(await body(request));
        return await db.$transaction(async (tx) => {
          await lockProject(tx, id);
          const row = await loadProject(tx, workspaceId, id);
          requireCondition(row.version === input.expectedVersion, 409, "STALE_REVISION", "Proyek telah berubah.");
          const snapshot = await saveSnapshot(tx, row);
          return respond({ revision: snapshot.revision, durationMs: snapshot.durationMs }, 201);
        });
      }
      if (part === "renders" && size === 3 && method === "POST") {
        const input = versionInput.extend({ timelineRevision: z.number().int().positive().optional() }).parse(await body(request));
        const run = await startJobs(workspaceId, id, "RENDER", idem(request), input);
        return respond({ ...run.jobs[0], ...run }, 202);
      }
      if (part === "renders" && size === 5 && ["GET", "HEAD"].includes(method) && action === "download") {
        const render = await db.render.findFirst({
          where: { id: uuid.parse(child), projectId: id, project: { workspaceId, deletedAt: null }, job: { state: "SUCCEEDED" } },
          include: { project: { select: { title: true } }, outputAsset: true },
        });
        requireCondition(render?.outputAsset, 404, "RENDER_NOT_FOUND", "Dasbor belum memiliki file ekspor tersebut.");
        const name = render.project.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "video";
        return await assetResponse(request, render.outputAsset, `${name}-r${render.revision}.mp4`);
      }
      if (part === "assets" && size === 5 && ["GET", "HEAD"].includes(method) && action === "content") {
        const asset = await db.asset.findFirst({ where: { id: uuid.parse(child), projectId: id, project: { workspaceId, deletedAt: null } } });
        requireCondition(asset, 404, "ASSET_NOT_FOUND", "Media tidak ditemukan.");
        return await assetResponse(request, asset);
      }
      const row = await loadProject(db, workspaceId, id);
      if (part === "generation" && size === 4 && child === "estimate" && method === "POST") {
        const input = generationInput.pick({ sceneIds: true }).parse(await body(request));
        return respond(estimate(row, input.sceneIds));
      }
      if (size <= 3 && method === "GET") {
        if (size === 2) return respond(publicProject(row));
        if (part === "cast") return respond({ cast: draftData(row).cast });
        if (part === "scenes") return respond({ scenes: projectScenes(row) });
        if (part === "script") {
          const scripts = await db.scriptRevision.findMany({ where: { projectId: id }, orderBy: { revision: "desc" }, take: 30 });
          return respond({ currentRevision: row.scriptVersion, scripts });
        }
        if (part === "timeline") {
          const snapshot = timelineSnapshot(row);
          return respond({ ...snapshot, scenes: projectScenes(row), version: row.version });
        }
        if (part === "renders") return respond({ renders: publicProject(row).renders });
        if (part === "usage") {
          const cost = usage(row.ledger);
          return respond({
            approvedMaxMicrosUsd: String(row.maxCostMicrosUsd), reservedMicrosUsd: String(cost.reserved),
            actualMicrosUsd: cost.settled ? String(cost.actual) : null,
            entries: row.ledger.map(({ amountMicrosUsd, ...entry }) => ({ ...entry, amountMicrosUsd: String(amountMicrosUsd) })),
          });
        }
        if (part === "assets") {
          const assets = await db.asset.findMany({ where: { projectId: id }, omit: { objectKey: true, metadataJson: true }, orderBy: { createdAt: "desc" } });
          return respond({ assets });
        }
      }
    }
    throw new ApiError(404, "ROUTE_NOT_FOUND", "Endpoint tidak ditemukan.");
  } catch (error) {
    if (error instanceof ApiError) return respond({ code: error.code, message: error.message, retryable: error.status >= 500, requestId }, error.status);
    if (error instanceof z.ZodError) return respond({
      code: "VALIDATION_ERROR", message: "Input tidak valid.", retryable: false, requestId,
      issues: error.issues.map(({ path, message }) => ({ field: path.join("."), message })),
    }, 422);
    if (error instanceof Prisma.PrismaClientInitializationError || error instanceof Prisma.PrismaClientKnownRequestError && ["P1001", "P2021"].includes(error.code)) {
      return respond({ code: "DATABASE_UNAVAILABLE", message: "PostgreSQL belum siap. Periksa konfigurasi dan migrasi.", retryable: true, requestId }, 503);
    }
    console.error("Studio API", requestId, error);
    return respond({ code: "INTERNAL_ERROR", message: "Terjadi kesalahan di server.", retryable: false, requestId }, 500);
  }
}

export { route as DELETE, route as GET, route as HEAD, route as PATCH, route as POST, route as PUT };
