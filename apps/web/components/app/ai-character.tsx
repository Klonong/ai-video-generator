"use client";
import { useId, useState } from "react";
import { ArrowsClockwiseIcon, MagicWandIcon, PlusIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { PaidAction } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { catalog, type AiCharacter, type CastMember, type ExpressionId } from "@/lib/catalog";
import { useProject } from "@/lib/store";
import { cn } from "@/lib/utils";

export type CharacterStore = { characters: AiCharacter[]; ready: boolean; remaining: number };
type Made = { character: AiCharacter; costUsd: number | null; ready: boolean; remaining: number };

// Dibulatkan ke atas dari tarif gpt-image-2.5 kualitas medium 1024x1536; ekspresi juga membayar gambar referensi
const COST = { character: 0.02, expression: 0.04 };
const BASIS = "Estimasi OpenAI, dibulatkan ke atas";

export async function api<T>(url: string, body?: object): Promise<T> {
  const res = await fetch(url, body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => { throw new Error("Server tidak bisa dihubungi"); });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json) throw new Error(json?.error ?? "Terjadi kesalahan di server");
  return json;
}

const Picture = ({ src, alt }: { src: string; alt: string }) => (
  // eslint-disable-next-line @next/next/no-img-element -- PNG transparan dari API lokal, tidak perlu dioptimalkan
  <img src={src} alt={alt} className="size-full object-contain object-bottom p-2" />
);

export function AiCharacterPanel({ member, store, setStore, onPick }: { member: CastMember; store: CharacterStore; setStore: (f: (s: CharacterStore) => CharacterStore) => void; onPick: (ai: AiCharacter) => void }) {
  const { project: p, patchSilent } = useProject();
  const uid = useId();
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState<string[]>([]);
  const [error, setError] = useState("");
  const remaining = Math.max(0, p.maxUsd - p.cost.reserved - (p.cost.actual ?? 0));
  const blocked = !store.ready ? "Isi OPENAI_API_KEY di apps/web/.env.local, lalu jalankan ulang server." : store.remaining < 1 ? "Jatah gambar hari ini habis." : "";
  const usedExpressions = new Set(p.scenes.flatMap((s) => s.shots.flatMap((x) => x.characters.filter((c) => c.castId === member.castId).map((c) => c.expression))));

  // patchSilent: permintaan berjalan lama, jadi hasilnya tidak boleh menimpa langkah undo yang dibuat selama menunggu
  async function make(job: string, url: string, body: object, done: string) {
    const estimate = job === "new" ? COST.character : COST.expression;
    setError("");
    setBusy((b) => [...b, job]);
    patchSilent((q) => ({ cost: { ...q.cost, reserved: q.cost.reserved + estimate } }));
    let spent = 0;
    try {
      const { character, costUsd, ready, remaining: left } = await api<Made>(url, body);
      spent = costUsd ?? estimate;
      setStore((s) => ({ ready, remaining: left, characters: [character, ...s.characters.filter((c) => c.id !== character.id)] }));
      patchSilent((q) => ({ cast: q.cast.map((m) => (job === "new" ? m.castId === member.castId : m.ai?.id === character.id) ? { ...m, ai: character } : m) }));
      if (job === "new") setDescription("");
      toast.success(done);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      patchSilent((q) => ({ cost: { ...q.cost, reserved: Math.max(0, q.cost.reserved - estimate), actual: spent ? (q.cost.actual ?? 0) + spent : q.cost.actual } }));
      setBusy((b) => b.filter((x) => x !== job));
    }
  }

  const drawing = busy.includes("new");
  const short = description.trim().length < 10;
  return (
    <div className="grid gap-7">
      <div className="grid max-w-lg gap-2">
        <Label htmlFor={`${uid}d`}>Deskripsi karakter baru</Label>
        <Textarea id={`${uid}d`} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={600} rows={3} disabled={drawing} placeholder="Kakek penjaga makam, 70 tahun, peci hitam, sarung hijau, jenggot putih pendek" aria-describedby={`${uid}h`} />
        <p id={`${uid}h`} className="text-sm text-muted-foreground">Sebutkan usia, rambut, pakaian, dan warna. Deskripsi ini dikirim ke OpenAI.</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
          <PaidAction title="Buat karakter baru?" detail={`Satu gambar untuk ${member.name}, biasanya selesai dalam satu atau dua menit.`} cost={COST.character} basis={BASIS} remaining={remaining} onConfirm={() => make("new", "/api/characters", { name: member.name, description }, "Karakter selesai dibuat")}>
            <Button className="h-10 px-4" disabled={!!blocked || short || drawing}><MagicWandIcon />{drawing ? "Menggambar" : "Buat karakter"}</Button>
          </PaidAction>
          <p className="text-sm text-muted-foreground" role="status">{blocked || `Sisa ${store.remaining} gambar hari ini`}</p>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>

      {(store.characters.length > 0 || drawing) && (
        <fieldset>
          <legend className="mb-3 text-sm font-medium">Karakter tersimpan</legend>
          <div className="flex flex-wrap gap-4">
            {drawing && <Skeleton className="h-32 w-24 rounded-lg" />}
            {store.characters.map((c) => (
              <label key={c.id} title={c.description} className="grid w-24 cursor-pointer gap-2 text-sm">
                <input type="radio" name={`${uid}ai`} checked={member.ai?.id === c.id} onChange={() => onPick(c)} className="peer sr-only" />
                <span className="h-32 overflow-hidden rounded-lg bg-well ring-offset-4 ring-offset-background peer-checked:ring-2 peer-checked:ring-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-8 peer-focus-visible:outline-foreground"><Picture src={c.images.neutral!} alt="" /></span>
                <span className="truncate pt-1 text-muted-foreground peer-checked:text-foreground">{c.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {member.ai && (
        <div>
          <h3 className="mb-1 text-sm font-medium">Ekspresi</h3>
          <p className="mb-3 max-w-[58ch] text-sm text-muted-foreground">Ekspresi yang belum dibuat memakai gambar netral. Bandingkan wajahnya sebelum dipakai, karena AI bisa sedikit mengubahnya.</p>
          <ul className="flex flex-wrap gap-4">
            {(Object.keys(catalog.expressions) as ExpressionId[]).map((e) => {
              const src = member.ai!.images[e], label = catalog.expressions[e], id = member.ai!.id;
              const button = src ? <Button variant="ghost" size="icon" className="absolute top-1 right-1" aria-label={`Buat ulang ekspresi ${label.toLowerCase()}`} disabled={!!blocked}><ArrowsClockwiseIcon /></Button>
                : <Button variant="ghost" className="size-full flex-col gap-1.5 text-muted-foreground" aria-label={`Buat ekspresi ${label.toLowerCase()}`} disabled={!!blocked}><PlusIcon />Buat</Button>;
              return (
                <li key={e} className="grid w-24 gap-2 text-sm">
                  <div className={cn("relative h-32 overflow-hidden rounded-lg", src ? "bg-well" : "border border-dashed")}>
                    {busy.includes(e) ? <Skeleton className="size-full" /> : (
                      <>
                        {src && <Picture src={src} alt={`${member.ai!.name}, ${label.toLowerCase()}`} />}
                        {e !== "neutral" && <PaidAction title={`${src ? "Buat ulang" : "Buat"} ekspresi ${label.toLowerCase()}?`} detail="Digambar dari karakter netral supaya wajah dan pakaiannya tetap mirip." cost={COST.expression} basis={BASIS} remaining={remaining} onConfirm={() => make(e, `/api/characters/${id}/expressions`, { expression: e }, `Ekspresi ${label.toLowerCase()} selesai`)}>{button}</PaidAction>}
                      </>
                    )}
                  </div>
                  <span>{label}{!src && usedExpressions.has(e) && <span className="block text-xs text-primary">Dipakai di cerita</span>}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
