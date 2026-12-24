"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { Scene, Shot } from "@/lib/catalog";
import { newId, TONES, VOICES } from "@/lib/mock";
import { useStore } from "@/lib/store";
import { buildTimeline, clock } from "@/lib/timeline";

const IDEAS = ["Penumpang yang turun di pemakaman", "Warung yang hanya buka saat hujan", "Suara ketukan dari bagasi"];

/** Satu paragraf menjadi satu scene dengan satu shot kosong. */
const scenesFromScript = (text: string): Scene[] =>
  text.split(/\n\s*\n/).map((x) => x.trim().replace(/\s+/g, " ")).filter(Boolean).map((narration, i) => ({
    id: newId("scene"), title: i === 0 ? "Hook" : `Scene ${i + 1}`, narration, voice: "NONE",
    shots: [{ id: newId("shot"), cue: narration.split(" ").slice(0, 2).join(" "), background: "village_road_night", camera: "SLOW_ZOOM_IN", characters: [], props: [] } satisfies Shot],
  }));

export default function NewProjectPage() {
  const router = useRouter();
  const { create } = useStore();
  const [source, setSource] = useState("topic");
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("");
  const [script, setScript] = useState("");
  const [language, setLanguage] = useState<"id" | "en">("id");
  const [target, setTarget] = useState<"30" | "60">("60");
  const [tone, setTone] = useState("mencekam");
  const [voice, setVoice] = useState("narrator-id-berat");
  const [cap, setCap] = useState("1.00");
  const [errors, setErrors] = useState<{ title?: string; content?: string; cap?: string }>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const parsed = scenesFromScript(script);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const maxUsd = Number(cap);
    const next: typeof errors = {
      title: title.trim() ? undefined : "Beri judul kerja, bisa diganti nanti.",
      content: source === "topic" ? (topic.trim().length >= 10 ? undefined : "Tulis topik minimal 10 karakter.") : parsed.length === 0 ? "Tempel naskah dulu." : parsed.length > 20 ? "Maksimal 20 scene. Gabungkan beberapa paragraf." : undefined,
      cap: cap.trim() && maxUsd > 0 && maxUsd <= 50 ? undefined : "Isi angka antara 0,01 dan 50.",
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      const id = await create({ title: title.trim(), topic: source === "topic" ? topic.trim() : "Naskah milik sendiri", language, targetSec: target === "30" ? 30 : 60, tone, voice, maxUsd, scenes: source === "script" ? parsed : [] });
      router.push(`/projects/${id}/script`);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Proyek gagal disimpan.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-10 md:px-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-16">
      <div className="grid content-start gap-7">
        <h1 className="text-3xl font-semibold tracking-tight">Proyek baru</h1>
        <div className="grid gap-2">
          <Label htmlFor="title">Judul</Label>
          <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} className="h-11" aria-invalid={!!errors.title} aria-describedby="title-err" />
          <p id="title-err" role="alert" className="text-sm text-destructive empty:hidden">{errors.title}</p>
        </div>
        <Tabs value={source} onValueChange={setSource} className="gap-4">
          <TabsList className="group-data-horizontal/tabs:h-10"><TabsTrigger value="topic" className="px-4">Dari topik</TabsTrigger><TabsTrigger value="script" className="px-4">Naskah sendiri</TabsTrigger></TabsList>
          <TabsContent value="topic" className="grid gap-2">
            <Label htmlFor="topic">Topik cerita</Label>
            <Textarea id="topic" value={topic} onChange={(e) => setTopic(e.target.value)} className="min-h-32 text-base" aria-invalid={!!errors.content} aria-describedby="content-err" />
            <div className="flex flex-wrap gap-2 pt-1">{IDEAS.map((x) => <Button key={x} type="button" variant="secondary" className="h-auto min-h-9 whitespace-normal text-left" onClick={() => setTopic(x)}>{x}</Button>)}</div>
          </TabsContent>
          <TabsContent value="script" className="grid gap-2">
            <Label htmlFor="script">Naskah</Label>
            <Textarea id="script" value={script} onChange={(e) => setScript(e.target.value)} className="min-h-56 text-base leading-relaxed" aria-invalid={!!errors.content} aria-describedby="content-err script-help" />
            <p id="script-help" className="text-sm text-muted-foreground">Pisahkan scene dengan baris kosong.{parsed.length > 0 && ` Terbaca ${parsed.length} scene, sekitar ${clock(buildTimeline(parsed).durationMs)}.`}</p>
          </TabsContent>
          <p id="content-err" role="alert" className="text-sm text-destructive empty:hidden">{errors.content}</p>
        </Tabs>
      </div>

      <div className="grid content-start gap-5 rounded-xl bg-card p-5 md:p-7">
        <h2 className="text-lg font-semibold tracking-tight">Pengaturan video</h2>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Bahasa" value={language} options={{ id: "Indonesia", en: "English" }} onChange={setLanguage} />
          <Field label="Target durasi" value={target} options={{ "30": "30 detik", "60": "60 detik" }} onChange={setTarget} />
          <Field label="Mode" value="VECTOR" options={{ VECTOR: "Vector", ILLUSTRATED: "Illustrated", HYBRID: "Hybrid", FULL_AI: "Full AI" }} disabled={{ ILLUSTRATED: "P1", HYBRID: "P1", FULL_AI: "P1" }} onChange={() => {}} />
          <Field label="Rasio" value="9:16" options={{ "9:16": "9:16, 1080 × 1920" }} onChange={() => {}} />
          <Field label="Gaya visual" value="FLAT_2D_HORROR" options={{ FLAT_2D_HORROR: "Horor 2D datar" }} onChange={() => {}} />
          <Field label="Nada cerita" value={tone} options={TONES} onChange={setTone} />
        </div>
        <Field label="Suara narator" value={voice} options={VOICES} onChange={setVoice} />
        <div className="grid gap-2">
          <Label htmlFor="cap">Batas biaya proyek (USD)</Label>
          <Input id="cap" type="number" inputMode="decimal" min="0.01" max="50" step="0.01" value={cap} onChange={(e) => setCap(e.target.value)} className="h-9 tabular-nums" aria-invalid={!!errors.cap} aria-describedby="cap-help cap-err" />
          <p id="cap-help" className="text-sm text-muted-foreground">Permintaan berbayar ditolak jika melewati batas ini. Mode Vector hanya memakai LLM dan TTS.</p>
          <p id="cap-err" role="alert" className="text-sm text-destructive empty:hidden">{errors.cap}</p>
        </div>
        {submitError && <p role="alert" className="text-sm text-destructive">{submitError}</p>}
        <Button type="submit" className="h-11" disabled={submitting}>{submitting ? "Menyimpan…" : "Buat proyek"}</Button>
      </div>
    </form>
  );
}
