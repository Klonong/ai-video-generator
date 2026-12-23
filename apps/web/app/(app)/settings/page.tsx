"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Field } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { VOICES } from "@/lib/mock";
import { usd, useStore } from "@/lib/store";

const SECRETS = [
  ["ANTHROPIC_API_KEY atau OPENAI_API_KEY", "Naskah dan scene spec"],
  ["OPENAI_API_KEY", "Gambar karakter di halaman Pemeran"],
  ["ELEVENLABS_API_KEY", "Suara narator dan waktu per kata"],
  ["R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY", "Penyimpanan audio dan MP4"],
] as const;

function Section({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-6 border-t py-9 md:grid-cols-[260px_minmax(0,1fr)] md:gap-12">
      <div className="grid content-start gap-1.5"><h2 className="text-lg font-semibold tracking-tight">{title}</h2><p className="text-sm leading-relaxed text-muted-foreground">{note}</p></div>
      <div className="grid max-w-2xl content-start gap-5">{children}</div>
    </section>
  );
}

export default function SettingsPage() {
  const { projects } = useStore();
  const [s, setS] = useState({ llm: "mock", tts: "mock", voice: "narrator-id-berat", paid: false, daily: "2.00", project: "1.00", concurrency: "1" });
  const set = (k: keyof typeof s) => (v: string) => setS((x) => ({ ...x, [k]: v }));
  const bad = [s.daily, s.project].some((v) => !(Number(v) > 0));
  const sum = (f: (p: (typeof projects)[number]) => number) => projects.reduce((n, p) => n + f(p), 0);

  return (
    <form className="mx-auto w-full max-w-6xl px-4 py-10 md:px-8" onSubmit={(e) => { e.preventDefault(); toast("Tersimpan untuk sesi ini", { description: "Pengaturan belum dikirim ke server dan hilang setelah pindah halaman." }); }}>
      <h1 className="mb-9 text-3xl font-semibold tracking-tight">Pengaturan</h1>
      <Section title="Provider" note="Pilih adapter yang aktif. Mode mock tidak memanggil layanan berbayar.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="LLM naskah" value={s.llm} options={{ mock: "Mock", anthropic: "Claude API", openai: "OpenAI API" }} onChange={set("llm")} />
          <Field label="Suara (TTS)" value={s.tts} options={{ mock: "Mock", elevenlabs: "ElevenLabs", rtvc: "Kloning lokal, hanya Inggris" }} onChange={set("tts")} />
        </div>
        <Field label="Suara narator bawaan" value={s.voice} options={VOICES} onChange={set("voice")} />
        <Label htmlFor="paid" className="flex items-center justify-between gap-6"><span className="grid gap-1 leading-snug">Izinkan permintaan berbayar<span className="font-normal text-muted-foreground">Matikan untuk menghentikan semua generasi berbayar.</span></span><Switch id="paid" checked={s.paid} onCheckedChange={(paid) => setS((x) => ({ ...x, paid }))} /></Label>
      </Section>
      <Section title="Kunci API" note="Kunci hanya dibaca server dari environment, jadi tidak bisa diisi di sini.">
        <ul className="divide-y">{SECRETS.map(([key, use]) => <li key={key} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3 first:pt-0"><span className="grid gap-0.5"><span className="font-mono text-sm break-all">{key}</span><span className="text-sm text-muted-foreground">{use}</span></span><span className="text-sm text-muted-foreground">Belum diperiksa</span></li>)}</ul>
      </Section>
      <Section title="Batas" note="Permintaan yang melewati batas ditolak sebelum dikirim ke provider.">
        <div className="grid gap-4 sm:grid-cols-3">
          {([["daily", "Per hari (USD)"], ["project", "Per proyek (USD)"]] as const).map(([k, label]) => <div key={k} className="grid content-start gap-2"><Label htmlFor={k}>{label}</Label><Input id={k} type="number" min="0.01" step="0.01" value={s[k]} onChange={(e) => set(k)(e.target.value)} className="h-9 tabular-nums" aria-invalid={!(Number(s[k]) > 0)} />{!(Number(s[k]) > 0) && <p role="alert" className="text-sm text-destructive">Isi angka di atas 0.</p>}</div>)}
          <Field label="Render bersamaan" value={s.concurrency} options={{ "1": "1", "2": "2" }} onChange={set("concurrency")} />
        </div>
      </Section>
      <Section title="Pemakaian" note="Estimasi, dana yang ditahan, dan biaya aktual dicatat terpisah. Angka di sini data contoh.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm tabular-nums">
            <thead className="text-left text-muted-foreground"><tr className="*:pb-3 *:font-normal"><th>Proyek</th><th className="text-right">Estimasi</th><th className="text-right">Ditahan</th><th className="text-right">Aktual</th></tr></thead>
            <tbody className="divide-y border-y">{projects.map((p) => <tr key={p.id} className="*:py-2.5"><td className="pr-4">{p.title}</td><td className="text-right">{usd(p.cost.estimated)}</td><td className="text-right">{usd(p.cost.reserved)}</td><td className="text-right">{p.cost.actual === null ? <span className="text-muted-foreground">Belum ada</span> : usd(p.cost.actual)}</td></tr>)}</tbody>
            <tfoot><tr className="font-medium *:pt-3"><td>Total</td><td className="text-right">{usd(sum((p) => p.cost.estimated))}</td><td className="text-right">{usd(sum((p) => p.cost.reserved))}</td><td className="text-right">{usd(sum((p) => p.cost.actual ?? 0))}</td></tr></tfoot>
          </table>
        </div>
      </Section>
      <div className="border-t pt-6"><Button type="submit" className="h-11 px-5" disabled={bad}>Simpan pengaturan</Button></div>
    </form>
  );
}
