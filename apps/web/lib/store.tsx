"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { notFound, useParams } from "next/navigation";
import { toast } from "sonner";
import type { Scene } from "./catalog";
import { demoCast, demoScenes, initialProjects, newId, RENDER_STAGES, type Project, type Render } from "./mock";
import { buildTimeline, HARD_LIMIT_MS } from "./timeline";

// ponytail: semua data di memori dan hilang saat refresh. Ganti isi provider ini dengan
// pemanggilan /api/v1 (PRD §9) saat backend siap; komponen halaman tidak perlu berubah.
type Patch = Partial<Project> | ((p: Project) => Partial<Project>);
type Store = {
  projects: Project[];
  create: (p: Pick<Project, "title" | "topic" | "language" | "targetSec" | "tone" | "voice" | "maxUsd" | "scenes">) => string;
  /** `key` menggabungkan perubahan beruntun (mengetik) menjadi satu langkah undo. */
  update: (id: string, patch: Patch, key?: string) => void;
  patchSilent: (id: string, patch: Patch) => void;
  remove: (id: string) => void;
  undo: (id: string) => void;
  canUndo: (id: string) => boolean;
};
const Ctx = createContext<Store | null>(null);

const apply = (p: Project, patch: Patch): Project => ({ ...p, ...(typeof patch === "function" ? patch(p) : patch) });

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [projects, setProjects] = useState(initialProjects);
  const [history, setHistory] = useState<Record<string, Project[]>>({});
  const lastKey = useRef<string | undefined>(undefined);

  const patchSilent = useCallback((id: string, patch: Patch) => setProjects((ps) => ps.map((p) => (p.id === id ? apply(p, patch) : p))), []);

  const store = useMemo<Store>(() => ({
    projects,
    patchSilent,
    create: (input) => {
      const id = newId("proyek");
      setProjects((ps) => [{
        ...input, id, status: input.scenes.length ? "SCRIPT_REVIEW" : "DRAFT", fiction: true, updatedAt: new Date().toISOString(),
        cost: { estimated: 0.15, reserved: 0, actual: null }, cast: demoCast(), scriptApproved: false, storyboardApproved: false,
        renders: [], mix: initialProjects[0].mix,
      }, ...ps]);
      return id;
    },
    update: (id, patch, key) => {
      const current = projects.find((p) => p.id === id);
      if (!current) return;
      const full = key && `${id}:${key}`;
      if (!full || full !== lastKey.current) setHistory((h) => ({ ...h, [id]: [...(h[id] ?? []).slice(-29), current] }));
      lastKey.current = full;
      patchSilent(id, (p) => ({ ...(typeof patch === "function" ? patch(p) : patch), updatedAt: new Date().toISOString() }));
    },
    remove: (id) => setProjects((ps) => ps.filter((p) => p.id !== id)),
    undo: (id) => {
      const prev = history[id]?.at(-1);
      if (!prev) return;
      lastKey.current = undefined;
      setHistory((h) => ({ ...h, [id]: h[id].slice(0, -1) }));
      // Hanya isi kreatif yang dikembalikan; catatan render dan biaya tidak boleh ikut mundur.
      patchSilent(id, { title: prev.title, scenes: prev.scenes, cast: prev.cast, mix: prev.mix, caption: prev.caption, fiction: prev.fiction, scriptApproved: prev.scriptApproved, storyboardApproved: prev.storyboardApproved });
    },
    canUndo: (id) => !!history[id]?.length,
  }), [projects, history, patchSilent]);

  return (
    <Ctx value={store}>
      {children}
      <MockRenderWorker projects={projects} patch={patchSilent} />
    </Ctx>
  );
}

/** Meniru worker: memajukan tahap render supaya semua status UI bisa dilihat. */
function MockRenderWorker({ projects, patch }: { projects: Project[]; patch: Store["patchSilent"] }) {
  const activeIds = projects.filter((p) => p.renders.some((r) => r.state === "QUEUED" || r.state === "RUNNING")).map((p) => p.id).join();
  useEffect(() => {
    if (!activeIds) return;
    const timer = setInterval(() => {
      for (const id of activeIds.split(","))
        patch(id, (p) => {
          const renders = p.renders.map((r): Render => {
            if (r.state === "QUEUED") return { ...r, state: "RUNNING" };
            if (r.state !== "RUNNING") return r;
            const stage = r.stage + 1;
            return stage < RENDER_STAGES.length ? { ...r, stage } : { ...r, stage, state: "SUCCEEDED", sizeMb: Math.round(r.durationMs * 0.0056) / 10 };
          });
          const busy = renders.some((r) => r.state === "QUEUED" || r.state === "RUNNING");
          return { renders, status: busy ? "RENDERING" : "COMPLETED" };
        });
    }, 1800);
    return () => clearInterval(timer);
  }, [activeIds, patch]);
  return null;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore dipakai di luar StoreProvider");
  return s;
}

export function useProject() {
  const { id } = useParams<{ id: string }>();
  const store = useStore();
  const project = store.projects.find((p) => p.id === id);
  if (!project) notFound();
  const timeline = useMemo(() => buildTimeline(project.scenes), [project.scenes]);
  const update = (patch: Patch, key?: string) => store.update(id, patch, key);
  const updateScene = (sceneId: string, patch: Partial<Scene>, key?: string) =>
    update((p) => ({ scenes: p.scenes.map((s) => (s.id === sceneId ? { ...s, ...patch } : s)) }), key && `${sceneId}:${key}`);

  const setVoice = (ids: string[], voice: Scene["voice"]) =>
    store.patchSilent(id, (p) => ({ scenes: p.scenes.map((s) => (ids.includes(s.id) && (voice !== "READY" || s.voice === "GENERATING") ? { ...s, voice } : s)) }));
  const generateVoice = (ids: string[], cost: number) => {
    setVoice(ids, "GENERATING");
    store.patchSilent(id, (p) => ({ cost: { ...p.cost, reserved: p.cost.reserved + cost } }));
    setTimeout(() => {
      setVoice(ids, "READY");
      store.patchSilent(id, (p) => ({ cost: { ...p.cost, reserved: Math.max(0, p.cost.reserved - cost), actual: (p.cost.actual ?? 0) + cost }, status: p.status === "ASSET_GENERATION" || p.status === "SCRIPT_REVIEW" ? "EDITING" : p.status }));
    }, 1800);
  };
  const startRender = () =>
    store.patchSilent(id, (p) => ({
      status: "RENDERING",
      renders: [{ id: newId("render"), revision: Math.max(0, ...p.renders.map((r) => r.revision)) + 1, state: "QUEUED", stage: 0, createdAt: new Date().toISOString(), durationMs: timeline.durationMs }, ...p.renders],
    }));
  return { project, timeline, update, updateScene, generateVoice, startRender, patchSilent: (x: Patch) => store.patchSilent(id, x), undo: () => store.undo(id), canUndo: store.canUndo(id) };
}

export const sampleScenes = () => demoScenes("NONE");

/** Syarat render FR-026. Setiap butir yang gagal membawa alasan dan halaman untuk memperbaikinya. */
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

export const notWired = (what: string) => toast.info(`${what} belum tersambung`, { description: "Backend belum dibuat. Tampilan ini memakai data contoh." });
export const usd = (n: number) => `US$${n.toFixed(2).replace(".", ",")}`;
export const when = (iso: string) => new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(iso));
