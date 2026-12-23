"use client";
import { useId } from "react";
import { PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { Field } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { castCan, catalog, type ActionId, type Scene, type Shot, type ShotCharacter } from "@/lib/catalog";
import { useProject } from "@/lib/store";
import { seconds } from "@/lib/timeline";

const labels = (o: Record<string, { label: string }>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.label]));

/** Editor satu shot. Semua pilihan berasal dari katalog dan tidak memakai biaya AI. */
export function ShotInspector({ scene, shot }: { scene: Scene; shot: Shot }) {
  const { project: p, timeline, updateScene } = useProject();
  const uid = useId();
  const timing = timeline.timings[p.scenes.findIndex((s) => s.id === scene.id)];
  const range = timing?.shots[scene.shots.findIndex((s) => s.id === shot.id)];
  const ms = range ? range.endMs - range.startMs : 0;

  const set = (patch: Partial<Shot>, key?: string) => updateScene(scene.id, { shots: scene.shots.map((s) => (s.id === shot.id ? { ...s, ...patch } : s)) }, key && `${shot.id}:${key}`);
  const setChar = (castId: string, patch: Partial<ShotCharacter>) => set({ characters: shot.characters.map((c) => (c.castId === castId ? { ...c, ...patch } : c)) });
  const available = p.cast.filter((m) => !shot.characters.some((c) => c.castId === m.castId));

  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <Label htmlFor={`${uid}cue`}>Cue, kata narasi tempat shot dimulai</Label>
        <Input id={`${uid}cue`} value={shot.cue} onChange={(e) => set({ cue: e.target.value }, "cue")} className="h-9" aria-invalid={!!timing?.cueError} aria-describedby={`${uid}cue-help`} />
        <p id={`${uid}cue-help`} className="text-xs text-muted-foreground">
          {timing?.cueError ? <span className="text-destructive">{timing.cueError}.</span> : ms < 1000 || ms > 8000 ? <span className="text-primary">{seconds(ms)}, {ms < 1000 ? "terlalu singkat" : "terlalu lama"} untuk satu shot.</span> : `Durasi ${seconds(ms)}`}
        </p>
      </div>
      <Field label="Latar" value={shot.background} options={labels(catalog.backgrounds)} onChange={(background) => set({ background })} />
      <Field label="Kamera" value={shot.camera} options={catalog.cameras} onChange={(camera) => set({ camera })} />
      <div className="flex min-h-9 items-center justify-between gap-3">
        <Label htmlFor={`${uid}car`}>{catalog.props.old_car}</Label>
        {shot.background === "car_interior_night" ? <span className="text-xs text-muted-foreground">Tidak dipakai di dalam mobil</span> : <Switch id={`${uid}car`} checked={shot.props.includes("old_car")} onCheckedChange={(on) => set({ props: on ? ["old_car"] : [] })} />}
      </div>
      {shot.characters.map((c) => {
        const member = p.cast.find((m) => m.castId === c.castId);
        if (!member) return null;
        const actions = Object.fromEntries((Object.keys(catalog.actions) as ActionId[]).filter((a) => castCan(member, a)).map((a) => [a, catalog.actions[a]]));
        return (
          <fieldset key={c.castId} className="grid gap-4 border-t pt-4">
            <legend className="sr-only">{member.name}</legend>
            <div className="flex items-center justify-between"><p className="font-medium">{member.name}</p><Button variant="ghost" size="icon" aria-label={`Keluarkan ${member.name} dari shot`} onClick={() => set({ characters: shot.characters.filter((x) => x !== c) })}><TrashIcon /></Button></div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Aksi" value={c.action} options={actions} onChange={(action) => setChar(c.castId, { action })} />
              <Field label="Ekspresi" value={c.expression} options={catalog.expressions} hint={member.ai && !member.ai.images[c.expression] ? "Belum dibuat, memakai netral" : undefined} onChange={(expression) => setChar(c.castId, { expression })} />
              <Field label="Posisi" value={c.position} options={catalog.positions} onChange={(position) => setChar(c.castId, { position })} />
              <Field label="Menghadap" value={c.facing} options={catalog.facings} onChange={(facing) => setChar(c.castId, { facing })} />
            </div>
          </fieldset>
        );
      })}
      {available.length > 0 && (
        <div className="flex flex-wrap gap-2 border-t pt-4">
          {available.map((m) => <Button key={m.castId} variant="outline" size="lg" onClick={() => set({ characters: [...shot.characters, { castId: m.castId, action: "IDLE", expression: "neutral", position: shot.characters.some((c) => c.position === "left") ? "right" : "left", facing: "right" }] })}><PlusIcon />{m.name}</Button>)}
        </div>
      )}
    </div>
  );
}
