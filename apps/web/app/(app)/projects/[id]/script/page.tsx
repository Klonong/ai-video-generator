"use client";
import { useRouter } from "next/navigation";
import { PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { VoiceTag } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { newId } from "@/lib/mock";
import { useProject } from "@/lib/store";
import { clock, HARD_LIMIT_MS, seconds } from "@/lib/timeline";
import { cn } from "@/lib/utils";

export default function ScriptPage() {
  const { project: p, timeline, update, updateScene, generateScript, jobAction, save } = useProject();
  const router = useRouter();
  const job = p.jobs?.find((item) => item.stage === "GENERATE_SCRIPT");
  const generating = job?.status === "QUEUED" || job?.status === "RUNNING" || job?.status === "CANCEL_REQUESTED";
  const addScene = () => {
    const narration = "Tulis narasi di sini.";
    update((x) => ({ scriptApproved: false, scenes: [...x.scenes, { id: newId("scene"), title: `Scene ${x.scenes.length + 1}`, narration, voice: "NONE", shots: [{ id: newId("shot"), cue: "Tulis narasi", background: "village_road_night", camera: "HOLD", characters: [], props: [] }] }] }));
  };

  const total = timeline.durationMs;
  const target = p.targetSec * 1000;
  const hookMs = timeline.timings[0]?.words.at(-1)?.endMs ?? 0;
  const empty = p.scenes.some((s) => !s.narration.trim());
  const over = total > HARD_LIMIT_MS;

  if (generating)
    return (
      <div role="status" aria-label="Menulis naskah" className="mx-auto grid w-full max-w-3xl gap-8 px-4 py-12 md:px-8">
        <p className="text-lg font-medium">Menulis naskah dari topik</p>
        {job && <Button variant="outline" type="button" onClick={() => jobAction(job.id, "cancel")} disabled={job.status === "CANCEL_REQUESTED"}>Batalkan</Button>}
        {[0, 1, 2, 3].map((i) => <div key={i} className="grid gap-3"><Skeleton className="h-4 w-24" /><Skeleton className="h-6 w-full" /><Skeleton className="h-6 w-2/3" /></div>)}
      </div>
    );

  if (!p.scenes.length)
    return (
      <div className="mx-auto grid w-full max-w-3xl justify-items-start gap-4 px-4 py-20 md:px-8">
        <h1 className="text-3xl font-semibold tracking-tight">Naskah masih kosong</h1>
        <p className="max-w-[60ch] leading-relaxed text-muted-foreground">Topik: {p.topic}</p>
        {job?.error && <p role="alert" className="text-sm text-destructive">{job.error.message}</p>}
        <div className="flex flex-wrap gap-3"><Button className="h-11 px-5" disabled={job?.status === "UNKNOWN"} onClick={job?.status === "FAILED_RETRYABLE" ? () => jobAction(job.id, "retry") : generateScript}>{job?.status === "FAILED_RETRYABLE" ? "Ulangi pekerjaan" : "Buat naskah"}</Button><Button variant="outline" className="h-11 px-5" onClick={addScene}>Tulis sendiri</Button></div>
      </div>
    );

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-12 px-4 py-10 md:px-8 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div>
        <Label htmlFor="judul" className="text-muted-foreground">Judul</Label>
        <Input id="judul" value={p.title} onChange={(e) => update({ title: e.target.value }, "title")} className="mt-1 mb-8 h-auto border-transparent bg-transparent px-0 py-1 text-3xl font-semibold tracking-tight md:text-4xl dark:bg-transparent" />
        <ol className="grid gap-8">
          {p.scenes.map((s, i) => {
            const t = timeline.timings[i];
            return (
              <li key={s.id} className="grid gap-2 md:grid-cols-[120px_minmax(0,1fr)] md:gap-6">
                <div className="flex items-baseline gap-3 md:flex-col md:gap-1 md:pt-2">
                  <Input aria-label={`Nama scene ${i + 1}`} value={s.title} onChange={(e) => updateScene(s.id, { title: e.target.value }, "title")} className="h-7 border-transparent bg-transparent px-0 font-medium dark:bg-transparent" />
                  <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{seconds(t.endMs - t.startMs)}</span>
                </div>
                <div className="grid gap-1.5">
                  <Textarea
                    aria-label={`Narasi scene ${i + 1}`} value={s.narration} aria-invalid={!s.narration.trim()}
                    onChange={(e) => update((x) => ({ scriptApproved: false, scenes: x.scenes.map((y) => y.id === s.id ? { ...y, narration: e.target.value, voice: y.voice === "NONE" ? "NONE" : "STALE" } : y) }), `${s.id}:narration`)}
                    className="min-h-0 resize-none text-lg leading-relaxed md:text-lg"
                  />
                  <div className="flex min-h-7 flex-wrap items-center gap-4">
                    <VoiceTag voice={s.voice} />
                    {t.cueError && <span className="text-xs text-destructive">{t.cueError}. Perbaiki di Storyboard.</span>}
                    <Button variant="ghost" size="icon-sm" aria-label={`Hapus scene ${i + 1}`} className="ml-auto text-muted-foreground" onClick={() => update((x) => ({ scenes: x.scenes.filter((y) => y.id !== s.id) }))}><TrashIcon /></Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
        <Button variant="outline" size="lg" className="mt-6 md:ml-36" onClick={addScene} disabled={p.scenes.length >= 20}><PlusIcon />Tambah scene</Button>
      </div>

      <aside className="grid content-start gap-7 lg:sticky lg:top-6 lg:self-start">
        <div className="grid gap-3">
          <p className="flex items-baseline justify-between"><span className="text-4xl font-semibold tracking-tighter tabular-nums">{clock(total)}</span><span className="text-sm text-muted-foreground">target {clock(target)}</span></p>
          <div className="relative h-2 rounded-full bg-muted" role="img" aria-label={`Durasi ${clock(total)} dari batas 75 detik`}>
            <div className={cn("h-full origin-left rounded-full bg-foreground/70 transition-transform duration-300", over && "bg-destructive")} style={{ transform: `scaleX(${Math.min(1, total / HARD_LIMIT_MS)})` }} />
            <span className="absolute -inset-y-1 w-0.5 bg-primary" style={{ left: `${(target / HARD_LIMIT_MS) * 100}%` }} />
          </div>
          <p className={cn("text-sm text-muted-foreground", over && "text-destructive")}>{over ? "Melewati batas keras 75 detik. Pendekkan narasi sebelum render." : "Perkiraan dari panjang teks. Durasi akhir mengikuti audio."}</p>
        </div>
        <dl className="grid grid-cols-[1fr_auto] gap-y-2.5 *:[dd]:text-right border-t pt-5 text-sm">
          <dt className="text-muted-foreground">Hook</dt><dd className={cn("tabular-nums", hookMs > 3000 && "text-primary")}>{seconds(hookMs)}{hookMs > 3000 && ", di atas 3 dtk"}</dd>
          <dt className="text-muted-foreground">Scene</dt><dd className="tabular-nums">{p.scenes.length} dari 20</dd>
          <dt className="text-muted-foreground">Kata</dt><dd className="tabular-nums">{timeline.timings.reduce((n, t) => n + t.words.length, 0)}</dd>
        </dl>
        <div className="flex items-start justify-between gap-4 border-t pt-5">
          <Label htmlFor="fiksi" className="grid gap-1 leading-snug">Cerita fiksi atau folklore<span className="font-normal text-muted-foreground">{p.fiction ? "Tidak disajikan sebagai fakta." : "Periksa fakta dan sumbernya sebelum terbit."}</span></Label>
          <Switch id="fiksi" checked={p.fiction} onCheckedChange={(fiction) => update({ fiction })} />
        </div>
        <div className="grid gap-2">
          <Button className="h-11" disabled={empty} onClick={async () => { if (!p.scriptApproved) update({ scriptApproved: true }); if (await save()) router.push(`/projects/${p.id}/characters`); }}>{p.scriptApproved ? "Lanjut ke pemeran" : "Setujui naskah"}</Button>
          {empty && <p className="text-sm text-destructive">Ada narasi yang masih kosong.</p>}
          {job?.error && <p role="alert" className="text-sm text-destructive">{job.error.message}</p>}
          <Button variant="ghost" className="h-10" disabled={job?.status === "UNKNOWN"} onClick={generateScript}>Buat naskah baru</Button>
        </div>
      </aside>
    </div>
  );
}
