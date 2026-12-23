"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArchiveIcon, DotsThreeIcon, ListIcon, MagnifyingGlassIcon, PlusIcon, SquaresFourIcon, TrashIcon, ArrowRightIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Poster, StatusTag } from "@/components/app/bits";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { LoopShot } from "@/components/video/story-video";
import { STATUS_LABEL, type Project, type ProjectStatus } from "@/lib/mock";
import { usd, useStore, when } from "@/lib/store";
import { buildTimeline, clock } from "@/lib/timeline";

const NEXT: Record<ProjectStatus, [step: string, action: string]> = {
  DRAFT: ["script", "Tulis naskah"], SCRIPT_REVIEW: ["script", "Tinjau naskah"], ASSET_GENERATION: ["editor", "Lanjutkan suara"],
  EDITING: ["editor", "Buka editor"], RENDERING: ["exports", "Lihat render"], COMPLETED: ["exports", "Lihat hasil"],
};
const href = (p: Project) => `/projects/${p.id}/${NEXT[p.status][0]}`;
const cost = (p: Project) => (p.cost.actual === null ? `estimasi ${usd(p.cost.estimated)}` : `terpakai ${usd(p.cost.actual)}`);

export default function DashboardPage() {
  const { projects, update, remove } = useStore();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [view, setView] = useState("grid");
  const [deleting, setDeleting] = useState<Project | null>(null);

  const visible = projects.filter((p) => (status === "archived" ? p.archived : !p.archived && (status === "all" || p.status === status)) && `${p.title} ${p.topic}`.toLowerCase().includes(query.trim().toLowerCase()));
  const latest = useMemo(() => projects.filter((p) => !p.archived && p.scenes[0]?.shots[0]).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0], [projects]);

  const menu = (p: Project) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-lg" aria-label={`Menu ${p.title}`}><DotsThreeIcon weight="bold" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem onSelect={() => { update(p.id, { archived: !p.archived }); toast(p.archived ? "Proyek dikembalikan" : "Proyek diarsipkan"); }}><ArchiveIcon />{p.archived ? "Kembalikan" : "Arsipkan"}</DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(p)}><TrashIcon />Hapus</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 pb-20 md:px-8">
      {latest && (
        <section aria-labelledby="lanjut" className="grid items-center gap-8 py-8 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] md:py-10">
          <div className="grid justify-items-start gap-5 max-md:order-2">
            <StatusTag status={latest.status} />
            <h1 id="lanjut" className="text-4xl leading-none font-semibold tracking-tighter text-balance md:text-6xl">{latest.title}</h1>
            <p className="max-w-[52ch] text-lg leading-relaxed text-muted-foreground">{latest.topic}. Terakhir diubah {when(latest.updatedAt)}.</p>
            <div className="flex flex-wrap gap-3">
              <Button asChild className="h-11 px-5"><Link href={href(latest)}>{NEXT[latest.status][1]}<ArrowRightIcon /></Link></Button>
              <Button asChild variant="outline" className="h-11 px-5"><Link href="/projects/new"><PlusIcon />Proyek baru</Link></Button>
            </div>
          </div>
          <div className="relative h-64 overflow-hidden rounded-xl bg-well md:h-[400px]">
            <div className="absolute inset-x-0 top-1/2 aspect-[9/16] -translate-y-[60%]"><LoopShot shot={latest.scenes[0].shots[0]} cast={latest.cast} label={`Adegan pembuka ${latest.title}`} /></div>
          </div>
        </section>
      )}

      <section aria-label="Semua proyek">
        <div className="flex flex-wrap items-center gap-3 border-t py-5">
          <h2 className="mr-auto text-xl font-semibold tracking-tight max-sm:w-full">Semua proyek</h2>
          {!latest && <Button asChild><Link href="/projects/new"><PlusIcon />Proyek baru</Link></Button>}
          <div className="relative min-w-0 flex-1 max-sm:basis-full sm:max-w-64">
            <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" aria-label="Cari proyek" placeholder="Cari judul atau topik" value={query} onChange={(e) => setQuery(e.target.value)} className="h-9 pl-9" />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger aria-label="Filter status" className="w-40 data-[size=default]:h-9"><SelectValue /></SelectTrigger>
            <SelectContent position="popper"><SelectItem value="all">Semua status</SelectItem>{Object.entries(STATUS_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}<SelectItem value="archived">Arsip</SelectItem></SelectContent>
          </Select>
          <ToggleGroup type="single" value={view} onValueChange={(v) => v && setView(v)} aria-label="Tampilan">
            <ToggleGroupItem value="grid" aria-label="Grid" className="h-9 w-9"><SquaresFourIcon /></ToggleGroupItem>
            <ToggleGroupItem value="list" aria-label="Daftar" className="h-9 w-9"><ListIcon /></ToggleGroupItem>
          </ToggleGroup>
        </div>

        {!visible.length ? (
          <div className="grid justify-items-start gap-3 py-14">
            <p className="text-lg font-medium">{projects.length ? "Tidak ada proyek yang cocok" : "Belum ada proyek"}</p>
            <p className="max-w-[50ch] text-muted-foreground">{projects.length ? "Coba kata lain atau tampilkan semua status." : "Mulai dari satu topik, misalnya “penumpang misterius di jalan desa”."}</p>
            {projects.length ? <Button variant="outline" onClick={() => { setQuery(""); setStatus("all"); }}>Hapus filter</Button> : <Button asChild><Link href="/projects/new">Proyek baru</Link></Button>}
          </div>
        ) : view === "grid" ? (
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5 lg:gap-x-6">
            {visible.map((p, i) => (
              <li key={p.id} className="rise group" style={{ "--i": i } as React.CSSProperties}>
                <Link href={href(p)} aria-label={`${p.title}, ${NEXT[p.status][1]}`} className="block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background">
                  <Poster shot={p.scenes[0]?.shots[0]} cast={p.cast} className="rounded-lg transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-1" />
                </Link>
                <div className="mt-3 flex items-start gap-1">
                  <div className="grid min-w-0 flex-1 gap-1"><h3 className="leading-snug font-medium">{p.title}</h3><StatusTag status={p.status} /><p className="text-xs text-muted-foreground tabular-nums">{clock(buildTimeline(p.scenes).durationMs)}, {cost(p)}</p></div>
                  {menu(p)}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="divide-y border-y">
            {visible.map((p, i) => (
              <li key={p.id} className="rise flex items-center gap-4 py-3" style={{ "--i": i } as React.CSSProperties}>
                <Poster shot={p.scenes[0]?.shots[0]} cast={p.cast} className="w-9 shrink-0 rounded-sm *:text-[0px]" />
                <Link href={href(p)} className="min-w-0 flex-1 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className="block truncate font-medium">{p.title}</span><span className="block truncate text-sm text-muted-foreground">{p.topic}</span></Link>
                <span className="w-32 max-md:hidden"><StatusTag status={p.status} /></span>
                <span className="w-12 text-sm tabular-nums max-sm:hidden">{clock(buildTimeline(p.scenes).durationMs)}</span>
                <span className="w-36 text-sm text-muted-foreground tabular-nums max-lg:hidden">{cost(p)}</span>
                <span className="w-32 text-sm text-muted-foreground tabular-nums max-md:hidden">{when(p.updatedAt)}</span>
                {menu(p)}
              </li>
            ))}
          </ul>
        )}
      </section>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Hapus “{deleting?.title}”?</AlertDialogTitle><AlertDialogDescription>Naskah, storyboard, dan hasil render ikut terhapus dan tidak bisa dikembalikan. Catatan biaya tetap disimpan untuk audit.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Batal</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={() => { if (deleting) remove(deleting.id); toast("Proyek dihapus"); }}>Hapus proyek</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
