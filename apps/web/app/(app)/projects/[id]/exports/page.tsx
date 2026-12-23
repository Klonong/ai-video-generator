"use client";
import { ArrowClockwiseIcon, CheckIcon, CircleNotchIcon, DownloadSimpleIcon } from "@phosphor-icons/react";
import { Poster } from "@/components/app/bits";
import { RenderDialog } from "@/components/app/render-dialog";
import { Button } from "@/components/ui/button";
import { RENDER_STAGES, type Render } from "@/lib/mock";
import { notWired, useProject, when } from "@/lib/store";
import { clock } from "@/lib/timeline";
import { cn } from "@/lib/utils";

const LABEL: Record<Render["state"], string> = { QUEUED: "Menunggu worker", RUNNING: "Sedang dirender", SUCCEEDED: "Selesai", FAILED_RETRYABLE: "Gagal, bisa diulang", CANCELLED: "Dibatalkan" };

export default function ExportsPage() {
  const { project: p, startRender, patchSilent } = useProject();
  const shot = p.scenes[0]?.shots[0];
  const current = p.renders.find((r) => r.state === "RUNNING" || r.state === "QUEUED");
  const past = p.renders.filter((r) => r !== current);
  const slug = p.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const cancel = (id: string) => patchSilent((q) => ({ status: "EDITING", renders: q.renders.map((r) => (r.id === id ? { ...r, state: "CANCELLED" } : r)) }));

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 md:px-8">
      <h1 className="mb-8 text-3xl font-semibold tracking-tight">Ekspor</h1>
      {current && (
        <section aria-label="Render berjalan" className="mb-10 grid gap-6 rounded-xl bg-card p-5 sm:grid-cols-[120px_minmax(0,1fr)] md:p-7">
          <Poster shot={shot} cast={p.cast} className="max-sm:w-24" />
          <div className="grid content-start gap-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <p role="status" className="text-lg font-medium">Revisi {current.revision}: {current.state === "QUEUED" ? "menunggu worker" : RENDER_STAGES[current.stage]?.toLowerCase()}</p>
              <Button variant="outline" size="lg" onClick={() => cancel(current.id)}>Batalkan</Button>
            </div>
            <ol className="grid gap-2.5">
              {RENDER_STAGES.map((label, i) => {
                const done = i < current.stage, active = i === current.stage && current.state === "RUNNING";
                return <li key={label} className={cn("flex items-center gap-2.5 text-sm text-muted-foreground", (done || active) && "text-foreground")}><span className="grid size-5 place-items-center">{done ? <CheckIcon weight="bold" className="size-4" /> : active ? <CircleNotchIcon className="size-4 animate-spin text-primary" /> : <span className="size-1.5 rounded-full bg-muted-foreground/50" />}</span>{label}</li>;
              })}
            </ol>
            <p className="text-sm text-muted-foreground">Simulasi. Halaman ini boleh ditinggal selama proses berjalan.</p>
          </div>
        </section>
      )}
      {past.length ? (
        <ul className="divide-y border-y">
          {past.map((r) => (
            <li key={r.id} className="grid grid-cols-[56px_minmax(0,1fr)] items-start gap-x-5 gap-y-3 py-5 sm:grid-cols-[56px_minmax(0,1fr)_auto]">
              <Poster shot={shot} cast={p.cast} className={cn("rounded-sm", r.state !== "SUCCEEDED" && "opacity-40")} />
              <div className="grid gap-1">
                <p className="font-medium">Revisi {r.revision}<span className={cn("ml-3 text-sm font-normal text-muted-foreground", r.error && "text-destructive")}>{LABEL[r.state]}</span></p>
                <p className="text-sm text-muted-foreground tabular-nums">{when(r.createdAt)}, {clock(r.durationMs)}{r.sizeMb && `, ${String(r.sizeMb).replace(".", ",")} MB`}</p>
                {r.state === "SUCCEEDED" && <p className="font-mono text-xs break-all text-muted-foreground">{slug}-r{r.revision}.mp4</p>}
                {r.error && <p className="max-w-[60ch] text-sm">{r.error.message} <span className="font-mono text-xs text-muted-foreground">{r.error.code}</span></p>}
              </div>
              <div className="max-sm:col-start-2">
                {r.state === "SUCCEEDED" && <Button variant="outline" size="lg" onClick={() => notWired("Unduhan MP4")}><DownloadSimpleIcon />Unduh MP4</Button>}
                {r.state === "FAILED_RETRYABLE" && <Button variant="outline" size="lg" disabled={!!current} onClick={startRender}><ArrowClockwiseIcon />Ulangi render</Button>}
              </div>
            </li>
          ))}
        </ul>
      ) : !current && (
        <div className="grid justify-items-start gap-4 border-t py-12"><p className="text-lg font-medium">Belum ada render</p><p className="max-w-[55ch] text-muted-foreground">Setelah storyboard disetujui dan suara siap, hasil MP4 muncul di sini.</p><RenderDialog /></div>
      )}
    </div>
  );
}
