"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Reorder, useDragControls } from "motion/react";
import { ArrowDownIcon, ArrowUpIcon, DotsSixVerticalIcon, DotsThreeIcon, PlusIcon, ScissorsIcon, TrashIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Poster } from "@/components/app/bits";
import { ShotInspector } from "@/components/app/shot-inspector";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { catalog, type Scene } from "@/lib/catalog";
import { newId } from "@/lib/mock";
import { useProject } from "@/lib/store";
import { clock, seconds, type SceneTiming } from "@/lib/timeline";
import { cn } from "@/lib/utils";

export default function StoryboardPage() {
  const { project: p, timeline, update } = useProject();
  const router = useRouter();
  const [selected, setSelected] = useState<string | undefined>(p.scenes[0]?.shots[0]?.id);
  const scene = p.scenes.find((s) => s.shots.some((x) => x.id === selected));
  const shot = scene?.shots.find((x) => x.id === selected);
  const missing = p.scenes.filter((s) => s.missing).length;
  const cueErrors = timeline.timings.filter((t) => t.cueError).length;
  const blocker = missing ? `${missing} scene masih kekurangan aset.` : cueErrors ? `${cueErrors} scene punya cue yang tidak cocok.` : null;

  if (!p.scenes.length)
    return <div className="mx-auto grid w-full max-w-3xl justify-items-start gap-4 px-4 py-20 md:px-8"><h1 className="text-3xl font-semibold tracking-tight">Belum ada scene</h1><p className="text-muted-foreground">Storyboard dibuat dari naskah.</p><Button asChild className="h-11 px-5"><Link href={`/projects/${p.id}/script`}>Buka naskah</Link></Button></div>;

  return (
    <div className="mx-auto grid w-full max-w-[1400px] gap-10 px-4 py-8 md:px-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div><h1 className="text-3xl font-semibold tracking-tight">Storyboard</h1><p className="mt-1 text-muted-foreground tabular-nums">{p.scenes.length} scene, {p.scenes.reduce((n, s) => n + s.shots.length, 0)} shot, sekitar {clock(timeline.durationMs)}</p></div>
          <div className="grid gap-1 sm:justify-items-end">
            <Button className="h-11 px-5" disabled={!!blocker} aria-describedby="blocker" onClick={() => { update({ storyboardApproved: true, status: p.status === "SCRIPT_REVIEW" ? "ASSET_GENERATION" : p.status }); router.push(`/projects/${p.id}/editor`); }}>{p.storyboardApproved ? "Lanjut ke editor" : "Setujui storyboard"}</Button>
            <p id="blocker" className="text-sm text-destructive empty:hidden">{blocker}</p>
          </div>
        </div>
        <Reorder.Group axis="y" values={p.scenes} onReorder={(scenes) => update({ scenes }, "order")} className="divide-y border-y">
          {p.scenes.map((s, i) => <SceneRow key={s.id} scene={s} index={i} timing={timeline.timings[i]} selected={selected} onSelect={setSelected} />)}
        </Reorder.Group>
      </div>
      <aside aria-label="Pengaturan shot" className="max-lg:hidden">
        <div className="sticky top-4 max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl bg-card p-5">
          {scene && shot ? <><Poster shot={shot} cast={p.cast} className="mx-auto mb-5 w-40" /><ShotInspector key={shot.id} scene={scene} shot={shot} /></> : <p className="text-sm text-muted-foreground">Pilih satu shot untuk mengubah latar, kamera, dan pemerannya.</p>}
        </div>
      </aside>
    </div>
  );
}

function SceneRow({ scene: s, index: i, timing, selected, onSelect }: { scene: Scene; index: number; timing: SceneTiming; selected?: string; onSelect: (id: string) => void }) {
  const { project: p, update, updateScene, undo } = useProject();
  const controls = useDragControls();
  const shot = s.shots.find((x) => x.id === selected);
  const move = (d: number) => update((x) => { const scenes = [...x.scenes]; const [m] = scenes.splice(i, 1); scenes.splice(i + d, 0, m); return { scenes }; });
  const splitAt = s.shots.length > 1 && !timing.cueError ? timing.words.findIndex((w) => w.startMs === timing.shots[1].startMs) : -1;
  const totalShots = p.scenes.reduce((n, x) => n + x.shots.length, 0);

  const split = () => update((x) => {
    const words = timing.words.map((w) => w.text);
    const voice = s.voice === "NONE" ? "NONE" : "STALE";
    const a: Scene = { ...s, narration: words.slice(0, splitAt).join(" "), shots: s.shots.slice(0, 1), voice };
    const b: Scene = { id: newId("scene"), title: `${s.title}, lanjutan`, narration: words.slice(splitAt).join(" "), shots: s.shots.slice(1), voice };
    return { scenes: x.scenes.flatMap((y) => (y.id === s.id ? [a, b] : [y])) };
  });
  const addShot = () => {
    const last = s.shots.at(-1);
    // Cue baru: kata pertama setelah cue terakhir, supaya langsung valid.
    const from = last ? timing.words.findIndex((w) => w.startMs >= timing.shots[s.shots.length - 1].startMs) + 2 : 0;
    const cue = timing.words.slice(from, from + 2).map((w) => w.text).join(" ");
    const id = newId("shot");
    updateScene(s.id, { shots: [...s.shots, { id, cue, background: last?.background ?? "village_road_night", camera: "HOLD", characters: [], props: [] }] });
    onSelect(id);
  };
  const remove = () => { update((x) => ({ scenes: x.scenes.filter((y) => y.id !== s.id) })); toast(`Scene “${s.title}” dihapus`, { action: { label: "Urungkan", onClick: undo } }); };

  return (
    <Reorder.Item value={s} dragListener={false} dragControls={controls} className="relative bg-background py-6">
      <div className="grid gap-5 md:grid-cols-[minmax(0,240px)_minmax(0,1fr)]">
        <div className="flex gap-2">
          <button type="button" tabIndex={-1} aria-hidden onPointerDown={(e) => controls.start(e)} className="-ml-2 h-8 w-7 shrink-0 cursor-grab touch-none text-muted-foreground active:cursor-grabbing"><DotsSixVerticalIcon weight="bold" className="mx-auto size-5" /></button>
          <div className="grid min-w-0 flex-1 content-start gap-2">
            <div className="flex items-center gap-1">
              <h2 className="min-w-0 flex-1 truncate font-medium">{i + 1}. {s.title}</h2>
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Menu scene ${i + 1}`}><DotsThreeIcon weight="bold" /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem disabled={i === 0} onSelect={() => move(-1)}><ArrowUpIcon />Pindah ke atas</DropdownMenuItem>
                  <DropdownMenuItem disabled={i === p.scenes.length - 1} onSelect={() => move(1)}><ArrowDownIcon />Pindah ke bawah</DropdownMenuItem>
                  <DropdownMenuItem disabled={splitAt < 1 || p.scenes.length >= 20} onSelect={split}><ScissorsIcon />Pecah di shot kedua</DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onSelect={remove}><TrashIcon />Hapus scene</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">{s.narration || "Narasi kosong"}</p>
            <p className="text-xs text-muted-foreground tabular-nums">{seconds(timing.endMs - timing.startMs)}</p>
            {timing.cueError && <p className="text-xs text-destructive">{timing.cueError}</p>}
          </div>
        </div>
        <div className="flex gap-3 overflow-x-auto p-1">
          {s.shots.map((x, k) => (
            <div key={x.id} className="group relative w-28 shrink-0">
              <button type="button" aria-pressed={selected === x.id} aria-label={`Scene ${i + 1} shot ${k + 1}, ${catalog.backgrounds[x.background].label}`} onClick={() => onSelect(x.id)} className={cn("block w-full rounded-md outline-none focus-visible:ring-2 focus-visible:ring-foreground", selected === x.id && "ring-2 ring-primary focus-visible:ring-primary")}><Poster shot={x} cast={p.cast} /></button>
              <p className="mt-2 truncate text-xs text-muted-foreground">{catalog.cameras[x.camera]}</p>
              {s.shots.length > 1 && <Button variant="secondary" size="icon-sm" aria-label={`Hapus shot ${k + 1}`} className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100" onClick={() => updateScene(s.id, { shots: s.shots.filter((y) => y.id !== x.id) })}><TrashIcon /></Button>}
            </div>
          ))}
          {s.shots.length < 3 && totalShots < 40 && <button type="button" onClick={addShot} aria-label={`Tambah shot ke scene ${i + 1}`} className="grid aspect-[9/16] w-28 shrink-0 place-items-center rounded-md border border-dashed border-input text-muted-foreground outline-none hover:border-foreground/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"><PlusIcon className="size-5" /></button>}
        </div>
      </div>
      {s.missing && (
        <div role="alert" className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg bg-destructive/12 p-4 text-sm">
          <WarningCircleIcon weight="fill" className="size-5 shrink-0 text-destructive" />
          <p className="min-w-0 flex-1 basis-60">Cerita membutuhkan <span className="font-mono">{s.missing.requested}</span>, yang belum ada di katalog. Pengganti terdekat: {catalog.props[s.missing.suggestion].toLowerCase()}.</p>
          <div className="flex flex-wrap gap-2">
            <Button size="lg" variant="secondary" onClick={() => { const { suggestion } = s.missing!; updateScene(s.id, { missing: undefined, shots: s.shots.map((x, k) => (k === 0 ? { ...x, props: [suggestion] } : x)) }); }}>Pakai pengganti</Button>
            <Button size="lg" variant="ghost" onClick={() => updateScene(s.id, { missing: undefined })}>Tanpa properti</Button>
          </div>
        </div>
      )}
      {shot && <div className="mt-6 rounded-xl bg-card p-5 lg:hidden"><ShotInspector key={shot.id} scene={s} shot={shot} /></div>}
    </Reorder.Item>
  );
}
