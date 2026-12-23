"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { AiCharacterPanel, api, type CharacterStore } from "@/components/app/ai-character";
import { Field } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LoopShot } from "@/components/video/story-video";
import { VectorShot } from "@/components/video/vector-shot";
import { castCan, catalog, supportsAction, type CastMember, type CharacterId, type Shot } from "@/lib/catalog";
import { newId } from "@/lib/mock";
import { useProject } from "@/lib/store";
import { cn } from "@/lib/utils";

const portrait = (m: CastMember, background: Shot["background"]): Shot => ({ id: m.castId, cue: "", background, camera: "HOLD", props: [], characters: [{ castId: m.castId, action: "IDLE", expression: "neutral", position: "center", facing: "right" }] });
const ids = Object.keys(catalog.characters) as CharacterId[];

export default function CharactersPage() {
  const { project: p, update } = useProject();
  const [store, setStore] = useState<CharacterStore | null>(null);
  const [loadError, setLoadError] = useState("");
  const [tabs, setTabs] = useState<Record<string, string>>({});
  const patch = (castId: string, x: Partial<CastMember>, key?: string) => update((q) => ({ cast: q.cast.map((m) => (m.castId === castId ? { ...m, ...x } : m)) }), key);

  useEffect(() => { api<CharacterStore>("/api/characters").then(setStore, (e: Error) => setLoadError(e.message)); }, []);

  const add = () => {
    const castId = newId("tokoh");
    update((q) => ({ cast: [...q.cast, { castId, name: `Tokoh ${q.cast.length + 1}`, characterId: ids[0], variant: Object.keys(catalog.characters[ids[0]].variants)[0] }] }));
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 md:px-8">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-5">
        <div className="grid gap-2">
          <h1 className="text-3xl font-semibold tracking-tight">Pemeran</h1>
          <p className="max-w-[60ch] leading-relaxed text-muted-foreground">Buat tokoh dari deskripsi, atau pakai karakter vektor bawaan. Pilihan di sini dipakai di semua scene.</p>
        </div>
        <Button asChild className="h-11 px-5"><Link href={`/projects/${p.id}/storyboard`}>Lanjut ke storyboard</Link></Button>
      </div>
      <div className="grid gap-14">
        {p.cast.map((m, i) => {
          const bg = i % 2 ? "roadside_bamboo_night" : "village_road_night";
          const used = [...new Set(p.scenes.flatMap((s) => s.shots.flatMap((x) => x.characters.filter((c) => c.castId === m.castId).map((c) => c.action))))];
          const count = p.scenes.filter((s) => s.shots.some((x) => x.characters.some((c) => c.castId === m.castId))).length;
          // Karakter pengganti harus mendukung semua aksi yang sudah dipakai tokoh ini.
          const blocked = Object.fromEntries(ids.map((id) => [id, used.filter((a) => !supportsAction(id, a)).map((a) => catalog.actions[a].toLowerCase()).join(", ")]).filter(([, v]) => v).map(([k, v]) => [k, `tidak bisa ${v}`]));
          const still = used.filter((a) => a === "WAVE" || a === "DRIVE").map((a) => catalog.actions[a].toLowerCase());
          return (
            <section key={m.castId} aria-label={m.name} className={cn("grid items-start gap-6 md:gap-12", i % 2 ? "md:grid-cols-[minmax(0,1fr)_340px]" : "md:grid-cols-[340px_minmax(0,1fr)]")}>
              <div className={cn("aspect-[9/16] max-h-[70dvh] w-full max-w-[340px] overflow-hidden rounded-xl bg-well", i % 2 && "md:order-2")}><LoopShot shot={portrait(m, bg)} cast={[m]} label={`${m.name}, ${m.ai ? m.ai.description : catalog.characters[m.characterId].label}`} /></div>
              <div className="grid min-w-0 content-start gap-7 md:pt-4">
                <div className="flex max-w-lg items-end gap-3">
                  <div className="grid grow gap-2"><Label htmlFor={`n-${m.castId}`}>Nama dalam cerita</Label><Input id={`n-${m.castId}`} value={m.name} maxLength={40} onChange={(e) => patch(m.castId, { name: e.target.value }, `name:${m.castId}`)} className="h-9" /></div>
                  {count === 0 && <Button variant="ghost" size="icon" className="size-9" aria-label={`Hapus ${m.name} dari pemeran`} onClick={() => update((q) => ({ cast: q.cast.filter((x) => x.castId !== m.castId) }))}><TrashIcon /></Button>}
                </div>
                <Tabs value={tabs[m.castId] ?? "ai"} onValueChange={(v) => setTabs((t) => ({ ...t, [m.castId]: v }))} className="gap-6">
                  <TabsList className="group-data-horizontal/tabs:h-10"><TabsTrigger value="ai" className="px-4">Buat dengan AI</TabsTrigger><TabsTrigger value="vector" className="px-4">Vektor bawaan</TabsTrigger></TabsList>
                  <TabsContent value="ai" forceMount className="data-[state=inactive]:hidden">
                    {store ? <AiCharacterPanel member={m} store={store} setStore={(f) => setStore((s) => s && f(s))} onPick={(ai) => patch(m.castId, { ai })} />
                      : loadError ? <p role="alert" className="text-sm text-destructive">{loadError}</p> : <Skeleton className="h-40 max-w-lg rounded-lg" />}
                  </TabsContent>
                  <TabsContent value="vector" className="grid gap-7">
                    <div className="max-w-60"><Field label="Karakter" value={m.characterId} options={Object.fromEntries(ids.map((id) => [id, catalog.characters[id].label]))} disabled={blocked} onChange={(id) => patch(m.castId, { characterId: id, variant: Object.keys(catalog.characters[id].variants)[0], ai: undefined })} /></div>
                    <fieldset>
                      <legend className="mb-3 text-sm font-medium">Varian</legend>
                      <div className="flex flex-wrap gap-4">
                        {Object.entries(catalog.characters[m.characterId].variants).map(([v, label]) => (
                          <label key={v} className="grid w-32 cursor-pointer gap-2 text-sm">
                            <input type="radio" name={`v-${m.castId}`} checked={!m.ai && m.variant === v} onChange={() => patch(m.castId, { variant: v, ai: undefined })} className="peer sr-only" />
                            <span className="aspect-[4/5] overflow-hidden rounded-lg bg-well ring-offset-4 ring-offset-background peer-checked:ring-2 peer-checked:ring-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-8 peer-focus-visible:outline-foreground"><VectorShot shot={portrait(m, bg)} cast={[{ ...m, ai: undefined, variant: v }]} frame={30} durationInFrames={90} className="size-full scale-125" /></span>
                            <span className="pt-1 text-muted-foreground peer-checked:text-foreground">{label}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  </TabsContent>
                </Tabs>
                <p className="max-w-[60ch] text-sm text-muted-foreground">
                  Tampil di {count} dari {p.scenes.length} scene.{" "}
                  {m.ai ? `Gambar AI bergerak sebagai satu badan${still.length ? `, jadi tangannya tidak ikut ${still.join(" atau ")}` : ""}.` : `Bisa: ${(Object.keys(catalog.actions) as (keyof typeof catalog.actions)[]).filter((a) => castCan(m, a)).map((a) => catalog.actions[a].toLowerCase()).join(", ")}.`}
                </p>
              </div>
            </section>
          );
        })}
        <Button variant="outline" className="h-11 justify-self-start px-5" onClick={add}><PlusIcon />Tambah pemeran</Button>
      </div>
    </div>
  );
}
