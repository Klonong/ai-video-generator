"use client";
import type { PlayerRef } from "@remotion/player";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { DeviceMobileIcon, MicrophoneIcon, PauseIcon, PlayIcon, SkipBackIcon, SkipForwardIcon } from "@phosphor-icons/react";
import { Field, PaidAction, Poster, VoiceTag, voiceCost } from "@/components/app/bits";
import { ShotInspector } from "@/components/app/shot-inspector";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Toggle } from "@/components/ui/toggle";
import { defaultCaption, StoryPlayer, type CaptionStyle } from "@/components/video/story-video";
import { defaultMix, MUSIC, type Mix } from "@/lib/mock";
import { useProject } from "@/lib/store";
import { clock, FPS, seconds, toFrame, type buildTimeline } from "@/lib/timeline";
import { cn } from "@/lib/utils";

type Timeline = ReturnType<typeof buildTimeline>;

function useFrame(player: PlayerRef | null) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!player) return;
    const on = (e: { detail: { frame: number } }) => setFrame(e.detail.frame);
    player.addEventListener("frameupdate", on);
    return () => player.removeEventListener("frameupdate", on);
  }, [player]);
  return frame;
}

export default function EditorPage() {
  const { project: p, timeline, update, updateScene, generateVoice } = useProject();
  const [player, setPlayer] = useState<PlayerRef | null>(null);
  const [selected, setSelected] = useState(p.scenes[0]?.shots[0]?.id);
  const [phoneUi, setPhoneUi] = useState(false);

  const si = Math.max(0, p.scenes.findIndex((s) => s.shots.some((x) => x.id === selected)));
  const scene = p.scenes[si];
  const shot = scene?.shots.find((x) => x.id === selected) ?? scene?.shots[0];
  const caption = p.caption ?? defaultCaption;
  const pending = p.scenes.filter((s) => s.voice === "NONE" || s.voice === "STALE");
  const pendingCost = pending.reduce((n, s) => n + voiceCost(s.narration), 0);
  const remaining = p.maxUsd - (p.cost.actual ?? 0) - p.cost.reserved;

  if (!scene || !shot)
    return <div className="mx-auto grid w-full max-w-3xl justify-items-start gap-4 px-4 py-20 md:px-8"><h1 className="text-3xl font-semibold tracking-tight">Belum ada yang diedit</h1><p className="text-muted-foreground">Editor terbuka setelah naskah punya minimal satu scene dengan shot.</p><Button asChild className="h-11 px-5"><Link href={`/projects/${p.id}/script`}>Buka naskah</Link></Button></div>;

  const select = (sceneIndex: number, shotIndex = 0) => {
    setSelected(p.scenes[sceneIndex].shots[shotIndex]?.id);
    player?.seekTo(toFrame(timeline.timings[sceneIndex].shots[shotIndex]?.startMs ?? 0));
  };
  const setCaption = (patch: Partial<CaptionStyle>, key?: string) => update({ caption: { ...caption, ...patch } }, key);
  const setMix = (patch: Partial<Mix>, key?: string) => update({ mix: { ...p.mix, ...patch } }, key);

  return (
    <div className="grid lg:h-[calc(100dvh-106px)] lg:min-h-[560px] lg:grid-cols-[232px_minmax(0,1fr)_336px] lg:grid-rows-[minmax(0,1fr)_auto]">
      <section aria-label="Daftar scene" className="overflow-y-auto border-r max-lg:order-2 max-lg:border-t max-lg:border-r-0">
        <ol className="p-2 max-lg:flex max-lg:overflow-x-auto">
          {p.scenes.map((s, i) => (
            <li key={s.id} className="max-lg:w-52 max-lg:shrink-0">
              <button type="button" aria-current={i === si} onClick={() => select(i)} className={cn("flex w-full items-center gap-3 rounded-md p-2 text-left outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring", i === si && "bg-muted")}>
                <Poster shot={s.shots[0]} cast={p.cast} className="w-9 shrink-0 rounded-sm" />
                <span className="grid min-w-0 gap-1"><span className="truncate text-sm font-medium">{i + 1}. {s.title}</span><span className="text-xs text-muted-foreground tabular-nums">{seconds(timeline.timings[i].endMs - timeline.timings[i].startMs)}</span>{s.voice !== "READY" && <VoiceTag voice={s.voice} />}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>

      <section aria-label="Preview" className="flex min-h-0 min-w-0 flex-col bg-well max-lg:order-1">
        <div className="grid min-h-0 flex-1 place-items-center p-4 max-lg:h-[62dvh] max-lg:flex-none">
          <div className="relative aspect-[9/16] h-full max-h-full min-h-0 max-w-full overflow-hidden rounded-lg">
            <StoryPlayer ref={setPlayer} scenes={p.scenes} cast={p.cast} caption={caption} />
            {phoneUi && <PhoneOverlay />}
          </div>
        </div>
        <Transport player={player} timeline={timeline} phoneUi={phoneUi} onPhoneUi={setPhoneUi} />
      </section>

      <section aria-label="Pengaturan" className="overflow-y-auto border-l bg-card max-lg:order-4 max-lg:border-t max-lg:border-l-0">
        <Tabs defaultValue="shot" className="gap-5 p-4">
          <TabsList className="w-full group-data-horizontal/tabs:h-10"><TabsTrigger value="shot">Shot</TabsTrigger><TabsTrigger value="voice">Narasi</TabsTrigger><TabsTrigger value="caption">Subtitle</TabsTrigger><TabsTrigger value="audio">Audio</TabsTrigger></TabsList>
          <TabsContent value="shot" className="grid gap-5">
            {scene.shots.length > 1 && <div className="flex gap-2">{scene.shots.map((x, k) => <Button key={x.id} variant={x.id === shot.id ? "secondary" : "ghost"} size="lg" aria-pressed={x.id === shot.id} onClick={() => select(si, k)}>Shot {k + 1}</Button>)}</div>}
            <ShotInspector key={shot.id} scene={scene} shot={shot} />
          </TabsContent>
          <TabsContent value="voice" className="grid gap-5">
            <div className="grid gap-2">
              <Label htmlFor="narasi">Narasi scene {si + 1}</Label>
              <Textarea id="narasi" value={scene.narration} onChange={(e) => updateScene(scene.id, { narration: e.target.value, voice: scene.voice === "NONE" ? "NONE" : "STALE" }, "narration")} className="min-h-36 text-base leading-relaxed" />
              <VoiceTag voice={scene.voice} />
            </div>
            <PaidAction title={`Buat suara scene ${si + 1}`} detail="Hanya audio scene ini yang dibuat ulang. Gambar dan suara scene lain tetap." cost={voiceCost(scene.narration)} remaining={remaining} onConfirm={() => generateVoice([scene.id], voiceCost(scene.narration))}>
              <Button className="h-10" variant="outline" disabled={scene.voice === "GENERATING" || !scene.narration.trim()}><MicrophoneIcon />{scene.voice === "NONE" ? "Buat suara" : "Buat ulang suara"}</Button>
            </PaidAction>
            {pending.length > 0 && (
              <PaidAction title={`Buat suara untuk ${pending.length} scene`} detail="Scene yang suaranya sudah siap tidak diproses ulang." cost={pendingCost} remaining={remaining} onConfirm={() => generateVoice(pending.map((s) => s.id), pendingCost)}>
                <Button className="h-10" disabled={pending.some((s) => !s.narration.trim())}>Buat semua yang kurang ({pending.length})</Button>
              </PaidAction>
            )}
          </TabsContent>
          <TabsContent value="caption" className="grid gap-6">
            <Range label="Ukuran" value={caption.size} min={48} max={110} onChange={(size) => setCaption({ size }, "cap-size")} />
            <Range label="Jarak dari bawah" value={caption.bottom} min={120} max={900} onChange={(bottom) => setCaption({ bottom }, "cap-bottom")} />
            <div className="flex items-center justify-between"><Label htmlFor="warna">Warna kata aktif</Label><input id="warna" type="color" value={caption.active} onChange={(e) => setCaption({ active: e.target.value }, "cap-color")} className="h-9 w-14 cursor-pointer rounded-md border border-input bg-transparent p-1" /></div>
            <Check label="Garis tepi" checked={caption.outline} onChange={(outline) => setCaption({ outline })} />
            <Check label="Huruf kapital" checked={caption.uppercase} onChange={(uppercase) => setCaption({ uppercase })} />
            <Button variant="ghost" size="lg" className="justify-self-start" onClick={() => setCaption(defaultCaption)}>Kembalikan bawaan</Button>
          </TabsContent>
          <TabsContent value="audio" className="grid gap-6">
            <p className="text-muted-foreground">Preview belum bersuara. Pengaturan ini dipakai saat file audio tersedia.</p>
            <Field label="Musik latar" value={p.mix.music} options={MUSIC} onChange={(music) => setMix({ music })} />
            <Range label="Suara narator" value={p.mix.voiceVolume} min={0} max={100} unit="%" onChange={(voiceVolume) => setMix({ voiceVolume }, "vol-v")} />
            <Range label="Musik" value={p.mix.musicVolume} min={0} max={100} unit="%" onChange={(musicVolume) => setMix({ musicVolume }, "vol-m")} />
            <Range label="Efek suara" value={p.mix.sfxVolume} min={0} max={100} unit="%" onChange={(sfxVolume) => setMix({ sfxVolume }, "vol-s")} />
            <Check label="Kecilkan musik saat narasi" checked={p.mix.duck} onChange={(duck) => setMix({ duck })} />
            <Check label="Bisukan musik dan efek" checked={p.mix.muted} onChange={(muted) => setMix({ muted })} />
            <Button variant="ghost" size="lg" className="justify-self-start" onClick={() => setMix(defaultMix)}>Kembalikan bawaan</Button>
          </TabsContent>
        </Tabs>
      </section>

      <TimelinePanel player={player} timeline={timeline} selected={shot.id} onSelect={select} />
    </div>
  );
}

function Range({ label, value, min, max, unit = "", onChange }: { label: string; value: number; min: number; max: number; unit?: string; onChange: (v: number) => void }) {
  return <div className="grid gap-3"><div className="flex justify-between text-sm"><span className="font-medium">{label}</span><span className="text-muted-foreground tabular-nums">{value}{unit}</span></div><Slider aria-label={label} value={[value]} min={min} max={max} onValueChange={([v]) => onChange(v)} /></div>;
}
function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <Label className="flex items-center justify-between">{label}<Switch checked={checked} onCheckedChange={onChange} /></Label>;
}

/** Perkiraan area yang tertutup UI aplikasi video pendek. Tiap aplikasi berbeda, jadi ini hanya panduan. */
function PhoneOverlay() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 text-[10px] text-white">
      <div className="absolute right-[2%] bottom-[18%] h-[36%] w-[13%] rounded-md border border-dashed border-white/70 bg-black/35" />
      <div className="absolute bottom-[2%] left-[3%] flex h-[14%] w-[78%] items-center justify-center rounded-md border border-dashed border-white/70 bg-black/35">Area teks aplikasi</div>
    </div>
  );
}

function Transport({ player, timeline, phoneUi, onPhoneUi }: { player: PlayerRef | null; timeline: Timeline; phoneUi: boolean; onPhoneUi: (v: boolean) => void }) {
  const frame = useFrame(player);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!player) return;
    const on = () => setPlaying(true), off = () => setPlaying(false);
    player.addEventListener("play", on); player.addEventListener("pause", off); player.addEventListener("ended", off);
    return () => { player.removeEventListener("play", on); player.removeEventListener("pause", off); player.removeEventListener("ended", off); };
  }, [player]);
  const starts = timeline.timings.map((t) => toFrame(t.startMs));
  const ms = (frame * 1000) / FPS;
  return (
    <div className="flex items-center gap-1 px-4 pb-3">
      <Button variant="ghost" size="icon-lg" aria-label="Scene sebelumnya" onClick={() => player?.seekTo(starts.findLast((s) => s < frame - 10) ?? 0)}><SkipBackIcon weight="fill" /></Button>
      <Button variant="secondary" className="size-10 rounded-full" aria-label={playing ? "Jeda" : "Putar"} onClick={() => player?.toggle()}>{playing ? <PauseIcon weight="fill" /> : <PlayIcon weight="fill" />}</Button>
      <Button variant="ghost" size="icon-lg" aria-label="Scene berikutnya" onClick={() => { const next = starts.find((s) => s > frame); if (next !== undefined) player?.seekTo(next); }}><SkipForwardIcon weight="fill" /></Button>
      <input type="range" aria-label="Posisi video" aria-valuetext={`${clock(ms)} dari ${clock(timeline.durationMs)}`} min={0} max={timeline.durationInFrames - 1} value={Math.min(frame, timeline.durationInFrames - 1)} onChange={(e) => player?.seekTo(Number(e.target.value))} className="mx-2 h-9 min-w-0 flex-1 accent-primary" />
      <span className="font-mono text-xs text-muted-foreground tabular-nums">{clock(ms)}/{clock(timeline.durationMs)}</span>
      <Toggle pressed={phoneUi} onPressedChange={onPhoneUi} aria-label="Tampilkan area UI aplikasi" title="Tampilkan area UI aplikasi" className="ml-1 size-9"><DeviceMobileIcon /></Toggle>
    </div>
  );
}

const LABEL_W = 84;
function Playhead({ player, scale }: { player: PlayerRef | null; scale: number }) {
  const frame = useFrame(player);
  return <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-px bg-primary" style={{ transform: `translateX(${LABEL_W + (frame / FPS) * scale}px)` }}><span className="absolute -left-[5px] h-2.5 w-[11px] rounded-b-full bg-primary" /></div>;
}

function TimelinePanel({ player, timeline, selected, onSelect }: { player: PlayerRef | null; timeline: Timeline; selected: string; onSelect: (scene: number, shot?: number) => void }) {
  const { project: p } = useProject();
  const [scale, setScale] = useState(34); // piksel per detik
  const px = (ms: number) => (ms / 1000) * scale;
  const total = timeline.durationMs;
  const ticks = useMemo(() => Array.from({ length: Math.floor(total / 5000) + 1 }, (_, i) => i * 5000), [total]);
  const at = (a: number, b: number) => ({ left: px(a), width: Math.max(2, px(b - a) - 2) });
  const row = "relative flex h-9 items-center border-t";
  const head = "sticky left-0 z-10 flex h-full shrink-0 items-center bg-background pl-4 text-xs text-muted-foreground";

  return (
    <section aria-label="Timeline" className="col-span-full min-w-0 border-t bg-background max-lg:order-3">
      <div className="flex items-center justify-between px-4 py-1.5">
        <h2 className="text-sm font-medium">Timeline</h2>
        <div className="flex w-40 items-center gap-3 text-xs text-muted-foreground"><span>Zoom</span><Slider aria-label="Zoom timeline" value={[scale]} min={14} max={90} onValueChange={([v]) => setScale(v)} /></div>
      </div>
      <div className="overflow-x-auto">
        <div className="relative" style={{ width: LABEL_W + px(total) + 40 }}>
          <div className="relative h-6 cursor-pointer text-[11px] text-muted-foreground tabular-nums" onClick={(e) => player?.seekTo(Math.max(0, Math.min(timeline.durationInFrames - 1, Math.round(((e.clientX - e.currentTarget.getBoundingClientRect().left - LABEL_W) / scale) * FPS))))}>
            {ticks.map((t) => <span key={t} className="pointer-events-none absolute top-1 border-l pl-1" style={{ left: LABEL_W + px(t) }}>{clock(t)}</span>)}
          </div>
          <div className={cn(row, "h-12")}>
            <span className={head} style={{ width: LABEL_W }}>Adegan</span>
            <div className="relative h-9 flex-1">
              {timeline.timings.flatMap((t, i) => t.shots.map((r, k) => {
                const x = p.scenes[i].shots[k];
                return <button key={x.id} type="button" aria-label={`Scene ${i + 1} ${p.scenes[i].title}, shot ${k + 1}`} aria-pressed={x.id === selected} onClick={() => onSelect(i, k)} style={at(r.startMs, r.endMs)} className={cn("absolute inset-y-0 truncate rounded-md bg-secondary px-2 text-left text-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-foreground", x.id === selected && "bg-primary text-primary-foreground hover:bg-primary")}>{k === 0 ? `${i + 1}. ${p.scenes[i].title}` : `Shot ${k + 1}`}</button>;
              }))}
            </div>
          </div>
          <div className={row}>
            <span className={head} style={{ width: LABEL_W }}>Narasi</span>
            <div className="relative h-6 flex-1">
              {timeline.timings.map((t, i) => {
                const v = p.scenes[i].voice;
                return <div key={p.scenes[i].id} style={at(t.startMs, t.endMs)} className={cn("absolute inset-y-0 flex items-center overflow-hidden rounded-sm px-1.5 text-[11px] whitespace-nowrap", v === "READY" ? "bg-muted text-muted-foreground" : "border border-dashed border-input text-primary")}>{v === "READY" ? seconds(t.endMs - t.startMs) : v === "GENERATING" ? "Membuat" : v === "STALE" ? "Usang" : "Kosong"}</div>;
              })}
            </div>
          </div>
          <div className={row}>
            <span className={head} style={{ width: LABEL_W }}>Subtitle</span>
            <div className="relative h-6 flex-1">{timeline.timings.flatMap((t, i) => t.words.map((w, k) => <span key={`${i}-${k}`} style={at(w.startMs, w.endMs)} className="absolute inset-y-0 overflow-hidden rounded-sm bg-muted px-1 text-[11px] leading-6 whitespace-nowrap text-muted-foreground">{w.text}</span>))}</div>
          </div>
          <div className={row}>
            <span className={head} style={{ width: LABEL_W }}>Musik</span>
            <div className="relative h-6 flex-1">{p.mix.music !== "none" && <div style={at(0, total)} className={cn("absolute inset-y-0 rounded-sm bg-muted px-2 text-[11px] leading-6 text-muted-foreground", p.mix.muted && "opacity-40")}>{MUSIC[p.mix.music as keyof typeof MUSIC]}, {p.mix.muted ? "dibisukan" : `${p.mix.musicVolume}%`}</div>}</div>
          </div>
          <Playhead player={player} scale={scale} />
        </div>
      </div>
    </section>
  );
}
