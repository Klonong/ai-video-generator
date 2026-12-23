"use client";
import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LoopShot } from "@/components/video/story-video";
import { catalog, supportsAction, type ActionId, type BackgroundId, type CameraId, type CastMember, type CharacterId, type ExpressionId, type Shot } from "@/lib/catalog";
import { cn } from "@/lib/utils";

const ids = Object.keys(catalog.characters) as CharacterId[];
const cast: CastMember[] = ids.flatMap((characterId) => Object.keys(catalog.characters[characterId].variants).map((variant) => ({ castId: variant, name: variant, characterId, variant })));
const firstOf = (id: CharacterId) => cast.find((c) => c.characterId === id)!.castId;
const make = (id: string, patch: Partial<Shot>, castId?: string, action: ActionId = "IDLE", expression: ExpressionId = "neutral"): Shot => ({
  id, cue: "", background: "village_road_night", camera: "HOLD", props: [], ...patch,
  characters: castId ? [{ castId, action, expression, position: patch.background === "car_interior_night" ? "left" : "center", facing: "right" }] : [],
});

type Item = { id: string; title: string; note: string; shot: Shot };
const backgrounds: Item[] = (Object.keys(catalog.backgrounds) as BackgroundId[]).map((id) => ({ id, title: catalog.backgrounds[id].label, note: catalog.backgrounds[id].note, shot: make(id, { background: id }) }));
const characters: Item[] = cast.map((c) => ({ id: c.variant, title: catalog.characters[c.characterId].label, note: (catalog.characters[c.characterId].variants as Record<string, string>)[c.variant], shot: make(c.variant, { background: c.characterId === "woman_ghost" ? "roadside_bamboo_night" : "village_road_night" }, c.castId) }));
const actions: Item[] = (Object.keys(catalog.actions) as ActionId[]).map((a) => {
  const who = ids.filter((id) => supportsAction(id, a));
  return { id: a, title: catalog.actions[a], note: `Untuk ${who.map((id) => catalog.characters[id].label.toLowerCase()).join(" dan ")}`, shot: make(a, { background: a === "DRIVE" ? "car_interior_night" : "roadside_bamboo_night" }, firstOf(who[0]), a) };
});
const expressions: Item[] = (Object.keys(catalog.expressions) as ExpressionId[]).flatMap((e) => ids.map((id) => ({ id: `${e}.${id}`, title: catalog.expressions[e], note: catalog.characters[id].label, shot: make(e + id, {}, firstOf(id), "IDLE", e) })));
const cameras: Item[] = (Object.keys(catalog.cameras) as CameraId[]).map((c) => ({ id: c, title: catalog.cameras[c], note: "Preset kamera", shot: make(c, { camera: c, props: ["old_car"] }) }));

const GROUPS = { characters: ["Karakter", characters], backgrounds: ["Latar", backgrounds], actions: ["Aksi", actions], expressions: ["Ekspresi", expressions], cameras: ["Kamera", cameras] } as const;

export default function LibraryPage() {
  const [tab, setTab] = useState("characters");
  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-10 md:px-8">
      <h1 className="text-3xl font-semibold tracking-tight">Library</h1>
      <p className="mt-2 mb-7 max-w-[62ch] leading-relaxed text-muted-foreground">Semua yang bisa dipakai LLM dan editor saat menyusun scene. Katalog versi {catalog.version}, hanya bisa diubah lewat kode.</p>
      <Tabs value={tab} onValueChange={setTab} className="gap-8">
        <div className="overflow-x-auto overflow-y-hidden"><TabsList className="group-data-horizontal/tabs:h-10">{Object.entries(GROUPS).map(([k, [label]]) => <TabsTrigger key={k} value={k} className="px-4">{label}</TabsTrigger>)}</TabsList></div>
        {Object.entries(GROUPS).map(([k, [, items]]) => (
          <TabsContent key={k} value={k}>
            <ul className={cn("grid grid-cols-2 gap-x-4 gap-y-8 lg:gap-x-6", items.length === 3 ? "md:grid-cols-3" : items.length === 6 ? "md:grid-cols-3 xl:grid-cols-6" : "md:grid-cols-4")}>
              {items.map((x, i) => (
                <li key={x.id} className="rise" style={{ "--i": i } as React.CSSProperties}>
                  <div className={cn("overflow-hidden rounded-lg bg-well", k === "expressions" ? "aspect-square" : "aspect-[9/16]")}>
                    {/* Ekspresi dibingkai rapat ke wajah: wajah berada di sekitar 40% tinggi kanvas */}
                    <div className={k === "expressions" ? "aspect-[9/16] w-full origin-[50%_40%] -translate-y-[17%] scale-[2.6]" : "size-full"}><LoopShot shot={x.shot} cast={cast} label={`${x.title}, ${x.note}`} /></div>
                  </div>
                  <h2 className="mt-3 font-medium">{x.title}</h2>
                  <p className="text-sm text-muted-foreground">{x.note}</p>
                  <p className="mt-1 font-mono text-xs break-all text-muted-foreground">{x.id.split(".")[0]}</p>
                </li>
              ))}
            </ul>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
