"use client";
import { useId } from "react";
import { CheckCircleIcon, CircleDashedIcon, CircleNotchIcon, PencilSimpleLineIcon, WaveformIcon, ArrowsClockwiseIcon } from "@phosphor-icons/react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { CastMember, Shot, VoiceState } from "@/lib/catalog";
import { STATUS_LABEL, type ProjectStatus } from "@/lib/mock";
import { usd } from "@/lib/store";
import { cn } from "@/lib/utils";
import { VectorShot } from "@/components/video/vector-shot";

const STATUS_ICON: Record<ProjectStatus, typeof CheckCircleIcon> = {
  DRAFT: CircleDashedIcon, SCRIPT_REVIEW: PencilSimpleLineIcon, ASSET_GENERATION: WaveformIcon, EDITING: PencilSimpleLineIcon, RENDERING: CircleNotchIcon, COMPLETED: CheckCircleIcon,
};
export function StatusTag({ status }: { status: ProjectStatus }) {
  const Icon = STATUS_ICON[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm text-muted-foreground", status === "COMPLETED" && "text-foreground")}>
      <Icon weight={status === "COMPLETED" ? "fill" : "regular"} className={cn("size-4", status === "RENDERING" && "animate-spin")} />{STATUS_LABEL[status]}
    </span>
  );
}

const VOICE: Record<VoiceState, [string, typeof CheckCircleIcon]> = {
  NONE: ["Belum ada suara", CircleDashedIcon], GENERATING: ["Membuat suara", CircleNotchIcon], READY: ["Suara siap", CheckCircleIcon], STALE: ["Suara usang, narasi berubah", ArrowsClockwiseIcon],
};
export function VoiceTag({ voice }: { voice: VoiceState }) {
  const [label, Icon] = VOICE[voice];
  return <span role="status" className={cn("inline-flex items-center gap-1.5 text-xs text-muted-foreground", voice === "STALE" && "text-primary")}><Icon className={cn("size-3.5", voice === "GENERATING" && "animate-spin")} />{label}</span>;
}

export function Poster({ shot, cast, className, label }: { shot?: Shot; cast: CastMember[]; className?: string; label?: string }) {
  return (
    <div className={cn("aspect-[9/16] overflow-hidden rounded-md bg-well", className)}>
      {shot ? <VectorShot shot={shot} cast={cast} frame={60} durationInFrames={120} className="size-full" label={label} /> : <div className="flex size-full items-end p-3 text-xs text-muted-foreground">Belum ada scene</div>}
    </div>
  );
}

/** Select berlabel untuk peta id ke label, bentuk yang dipakai di seluruh form katalog. */
export function Field<T extends string>({ label, value, options, onChange, disabled, hint }: { label: string; value: T; options: Record<string, string>; onChange: (v: T) => void; disabled?: Record<string, string>; hint?: string }) {
  const id = useId();
  return (
    <div className="grid min-w-0 gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={(v) => onChange(v as T)}>
        <SelectTrigger id={id} className="w-full min-w-0 data-[size=default]:h-9"><SelectValue /></SelectTrigger>
        <SelectContent position="popper">
          {Object.entries(options).map(([k, v]) => <SelectItem key={k} value={k} disabled={!!disabled?.[k]}>{v}{disabled?.[k] ? ` (${disabled[k]})` : ""}</SelectItem>)}
        </SelectContent>
      </Select>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Konfirmasi sebelum aksi berbayar (FR-030). `basis` menjelaskan asal tarifnya. */
export function PaidAction({ children, title, detail, cost, basis = "Estimasi (tarif contoh)", remaining, onConfirm }: { children: React.ReactNode; title: string; detail: string; cost: number; basis?: string; remaining: number; onConfirm: () => void }) {
  const over = cost > remaining;
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{detail}</AlertDialogDescription></AlertDialogHeader>
        <dl className="grid grid-cols-[1fr_auto] gap-y-2 text-sm">
          <dt className="text-muted-foreground">{basis}</dt><dd className="font-mono tabular-nums">{usd(cost)}</dd>
          <dt className="text-muted-foreground">Sisa batas proyek</dt><dd className="font-mono tabular-nums">{usd(remaining)}</dd>
        </dl>
        {over && <p role="alert" className="text-sm text-destructive">Estimasi melebihi sisa batas biaya proyek.</p>}
        <AlertDialogFooter>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <AlertDialogAction disabled={over} onClick={onConfirm}>Setujui dan buat</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
// ponytail: tarif contoh per karakter; ganti dengan POST /generation/estimate
export const voiceCost = (text: string) => Math.max(0.01, text.length * 0.0002);
