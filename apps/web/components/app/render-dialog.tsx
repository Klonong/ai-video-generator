"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircleIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { renderChecks, useProject } from "@/lib/store";
import { clock } from "@/lib/timeline";

export function RenderDialog() {
  const { project, timeline, startRender } = useProject();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const checks = renderChecks(project, timeline);
  const busy = project.renders.some((r) => r.state === "RUNNING" || r.state === "QUEUED" || r.state === "CANCEL_REQUESTED");
  const ready = checks.every((c) => c.ok) && !busy;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="lg" className="px-4">Render</Button></DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{ready ? "Siap dirender" : busy ? "Render sedang berjalan" : "Belum bisa dirender"}</DialogTitle>
          <DialogDescription>MP4 1080 × 1920, 30 fps, {clock(timeline.durationMs)}. Snapshot dikunci saat render mulai, jadi editan setelahnya masuk ke revisi berikutnya.</DialogDescription>
        </DialogHeader>
        <ul className="grid gap-3">
          {checks.map((c) => (
            <li key={c.label} className="flex items-start gap-2.5">
              {c.ok ? <CheckCircleIcon weight="fill" className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label="Lolos" /> : <WarningCircleIcon weight="fill" className="mt-0.5 size-4 shrink-0 text-destructive" aria-label="Belum" />}
              <span className="flex-1">{c.label}{!c.ok && <span className="block text-destructive">{c.fix}</span>}</span>
              {!c.ok && <Link href={`/projects/${project.id}/${c.href}`} onClick={() => setOpen(false)} className="underline underline-offset-4">Perbaiki</Link>}
            </li>
          ))}
        </ul>
        <DialogFooter><Button size="lg" disabled={!ready} onClick={async () => { if (await startRender()) { setOpen(false); router.push(`/projects/${project.id}/exports`); } }}>Mulai render</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
