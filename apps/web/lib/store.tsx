"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { notFound, useParams } from "next/navigation";
import { toast } from "sonner";
import type { Scene } from "./catalog";
import type { Project } from "./mock";
import { buildTimeline, HARD_LIMIT_MS } from "./timeline";

type Patch = Partial<Project> | ((p: Project) => Partial<Project>);
type CreateInput = Pick<Project, "title" | "topic" | "language" | "targetSec" | "tone" | "voice" | "maxUsd" | "scenes">;
type Store = {
  projects: Project[];
  create: (input: CreateInput) => Promise<string>;
  update: (id: string, patch: Patch, key?: string) => void;
  patchSilent: (id: string, patch: Patch) => void;
  remove: (id: string) => Promise<boolean>;
  flush: (id: string) => Promise<boolean>;
  reload: () => Promise<void>;
  undo: (id: string) => void;
  canUndo: (id: string) => boolean;
};
const Ctx = createContext<Store | null>(null);
const emptyScenes: Scene[] = [];
const editable = [
  "title", "topic", "language", "targetSec", "tone", "voice", "maxUsd", "fiction", "scenes",
  "cast", "mix", "caption", "archived", "scriptApproved", "storyboardApproved",
] as const;

export class StudioApiError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

export async function studioApi<T>(path: string, options: { method?: string; body?: unknown; key?: string } = {}): Promise<T> {
  const headers = new Headers();
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  if (options.key) headers.set("Idempotency-Key", options.key);
  const response = await fetch(`/api/v1${path}`, {
    method: options.method, headers, cache: "no-store",
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith("/auth/")) window.location.assign("/login");
    throw new StudioApiError(data.code || "REQUEST_FAILED", data.issues?.[0]?.message || data.message || "Permintaan gagal.");
  }
  return data as T;
}

const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Permintaan gagal.";
const busy = (state: string) => state === "QUEUED" || state === "RUNNING" || state === "CANCEL_REQUESTED";
const versions = (projects: Project[]) => new Map(projects.map((project) => [project.id, project.version ?? 1]));

export function StoreProvider({ initial, children }: { initial: Project[]; children: React.ReactNode }) {
  const [projects, setProjects] = useState(initial);
  const [history, setHistory] = useState<Record<string, Project[]>>({});
  const current = useRef(initial);
  const saved = useRef(versions(initial));
  const pending = useRef(new Map<string, Partial<Project>>());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const saving = useRef(new Map<string, Promise<boolean>>());
  const lastKey = useRef<string | undefined>(undefined);

  const replace = useCallback((next: Project[]) => {
    current.current = next;
    setProjects(next);
  }, []);

  const receive = useCallback((project: Project) => {
    saved.current.set(project.id, project.version ?? 1);
    const optimistic = { ...project, ...pending.current.get(project.id) };
    const list = current.current;
    replace(list.some(({ id }) => id === project.id)
      ? list.map((item) => item.id === project.id ? optimistic : item)
      : [optimistic, ...list]);
  }, [replace]);

  const reload = useCallback(async () => {
    const { projects: server } = await studioApi<{ projects: Project[] }>("/projects");
    const next = server.map((project) => {
      const id = project.id;
      const local = current.current.find((item) => item.id === id);
      if (local && (pending.current.has(id) || saving.current.has(id) || (project.version ?? 0) < (saved.current.get(id) ?? 0))) return local;
      saved.current.set(id, project.version ?? 1);
      return project;
    });
    replace(next);
  }, [replace]);

  const flush = useCallback(async (id: string) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    const running = saving.current.get(id);
    if (running) return running;
    const operation = (async () => {
      while (pending.current.has(id)) {
        const patch = pending.current.get(id)!;
        pending.current.delete(id);
        try {
          receive(await studioApi<Project>(`/projects/${id}`, {
            method: "PATCH",
            body: { ...patch, caption: "caption" in patch ? patch.caption ?? null : undefined, expectedVersion: saved.current.get(id) },
          }));
        } catch (error) {
          toast.error("Perubahan belum tersimpan", { description: errorMessage(error) });
          pending.current.delete(id);
          const server = await studioApi<Project>(`/projects/${id}`).catch(() => null);
          if (server) receive(server);
          return false;
        }
      }
      return true;
    })();
    saving.current.set(id, operation);
    try {
      return await operation;
    } finally {
      saving.current.delete(id);
    }
  }, [receive]);

  const patchSilent = useCallback((id: string, raw: Patch) => {
    const project = current.current.find((item) => item.id === id);
    if (!project) return;
    const values = typeof raw === "function" ? raw(project) : raw;
    const patch = Object.fromEntries(editable.filter((key) => key in values).map((key) => [key, values[key]])) as Partial<Project>;
    if (!Object.keys(patch).length) return;
    pending.current.set(id, { ...pending.current.get(id), ...patch });
    replace(current.current.map((item) => item.id === id ? { ...item, ...patch } : item));
    clearTimeout(timers.current.get(id));
    timers.current.set(id, setTimeout(() => { void flush(id); }, 280));
  }, [flush, replace]);

  const store = useMemo<Store>(() => ({
    projects, flush, reload, patchSilent,
    create: async (input) => {
      const project = await studioApi<Project>("/projects", { method: "POST", body: input });
      receive(project);
      return project.id;
    },
    update: (id, patch, key) => {
      const project = current.current.find((item) => item.id === id);
      if (!project) return;
      const full = key && `${id}:${key}`;
      if (!full || full !== lastKey.current) setHistory((h) => ({ ...h, [id]: [...(h[id] ?? []).slice(-29), project] }));
      lastKey.current = full;
      patchSilent(id, patch);
    },
    remove: async (id) => {
      if (!await flush(id)) return false;
      try {
        await studioApi(`/projects/${id}?version=${saved.current.get(id)}`, { method: "DELETE" });
        replace(current.current.filter((project) => project.id !== id));
        return true;
      } catch (error) {
        toast.error(errorMessage(error));
        return false;
      }
    },
    undo: (id) => {
      const previous = history[id]?.at(-1);
      if (!previous) return;
      lastKey.current = undefined;
      setHistory((h) => ({ ...h, [id]: h[id].slice(0, -1) }));
      patchSilent(id, { title: previous.title, scenes: previous.scenes, cast: previous.cast, mix: previous.mix, caption: previous.caption, fiction: previous.fiction });
    },
    canUndo: (id) => !!history[id]?.length,
  }), [projects, flush, reload, patchSilent, receive, replace, history]);

  const hasJobs = projects.some((project) => project.jobs?.some((job) => busy(job.status)) || project.renders.some((render) => busy(render.state)));
  useEffect(() => {
    if (!hasJobs) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const poll = async () => {
      const ok = await reload().then(() => true, () => false);
      if (!stopped) timer = setTimeout(poll, ok ? 2500 : 6000);
    };
    timer = setTimeout(poll, 2000);
    return () => { stopped = true; clearTimeout(timer); };
  }, [hasJobs, reload]);

  return <Ctx value={store}>{children}</Ctx>;
}

export function useStore() {
  const store = useContext(Ctx);
  if (!store) throw new Error("StoreProvider belum tersedia.");
  return store;
}

export function useProject() {
  const { id } = useParams<{ id: string }>();
  const store = useStore();
  const project = store.projects.find((item) => item.id === id);
  const scenes = project?.scenes ?? emptyScenes;
  const timeline = useMemo(() => buildTimeline(scenes), [scenes]);
  if (!project) notFound();
  const base = `/projects/${id}`;
  const update = (patch: Patch, key?: string) => store.update(id, patch, key);
  const updateScene = (sceneId: string, patch: Partial<Scene>, key?: string) =>
    update((p) => ({ scenes: p.scenes.map((s) => s.id === sceneId ? { ...s, ...patch } : s) }), key && `${sceneId}:${key}`);

  async function run(path: string, sceneIds?: string[]) {
    if (!await store.flush(id)) return false;
    try {
      const latest = await studioApi<Project>(base);
      let budgetApprovedMicrosUsd: string | undefined;
      if (path !== "/renders") {
        const quote = await studioApi<{ stages: { stage: string; estimatedMicrosUsd: string }[] }>(`${base}/generation/estimate`, { method: "POST", body: { sceneIds } });
        budgetApprovedMicrosUsd = quote.stages.find(({ stage }) => stage === (sceneIds ? "GENERATE_VOICE" : "GENERATE_SCRIPT"))?.estimatedMicrosUsd;
        if (budgetApprovedMicrosUsd && Number(budgetApprovedMicrosUsd) > 0 &&
          !window.confirm(`Cadangkan hingga US$${(Number(budgetApprovedMicrosUsd) / 1_000_000).toFixed(4)} untuk pekerjaan ini?`)) return false;
      }
      await studioApi(`${base}${path}`, {
        method: "POST", key: crypto.randomUUID(),
        body: { expectedVersion: latest.version, sceneIds, budgetApprovedMicrosUsd },
      });
      await store.reload();
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      return false;
    }
  }

  async function jobAction(jobId: string, action: "retry" | "cancel" | "reconcile", actualMicrosUsd?: string) {
    try {
      await studioApi(`/jobs/${jobId}/${action}`, { method: "POST", body: actualMicrosUsd === undefined ? undefined : { actualMicrosUsd } });
      await store.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return {
    project, timeline, update, updateScene, save: () => store.flush(id),
    generateVoice: (ids: string[]) => run("/generation-runs", ids),
    generateScript: () => run("/script/generate"),
    startRender: () => run("/renders"),
    jobAction, patchSilent: (patch: Patch) => store.patchSilent(id, patch),
    undo: () => store.undo(id), canUndo: store.canUndo(id),
  };
}

export function renderChecks(p: Project, timeline: ReturnType<typeof buildTimeline>) {
  const missing = p.scenes.filter((s) => s.missing).length;
  const voice = p.scenes.filter((s) => s.voice !== "READY").length;
  const cues = timeline.timings.filter((t) => t.cueError).length;
  const noShots = p.scenes.filter((s) => !s.shots.length).length;
  return [
    { ok: p.scenes.length > 0 && !noShots, label: "Setiap scene punya shot", fix: p.scenes.length ? `${noShots} scene tanpa shot` : "Belum ada scene", href: "storyboard" },
    { ok: p.storyboardApproved, label: "Storyboard disetujui", fix: "Setujui storyboard dulu", href: "storyboard" },
    { ok: !missing, label: "Semua aset ada di katalog", fix: `${missing} scene kekurangan aset`, href: "storyboard" },
    { ok: !cues, label: "Cue shot cocok dengan narasi", fix: `${cues} scene punya cue yang tidak cocok`, href: "storyboard" },
    { ok: !voice, label: "Suara sesuai narasi terbaru", fix: `${voice} scene perlu suara baru`, href: "editor" },
    { ok: timeline.durationMs <= HARD_LIMIT_MS, label: "Durasi di bawah 75 detik", fix: "Pendekkan narasi", href: "script" },
  ];
}

export const usd = (n: number) => `US$${n.toFixed(2).replace(".", ",")}`;
export const when = (iso: string) => new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(iso));
