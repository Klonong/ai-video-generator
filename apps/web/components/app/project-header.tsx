"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUUpLeftIcon, CheckIcon } from "@phosphor-icons/react";
import { RenderDialog } from "@/components/app/render-dialog";
import { Button } from "@/components/ui/button";
import { usd, useProject } from "@/lib/store";
import { cn } from "@/lib/utils";

export function ProjectHeader() {
  const { project: p, undo, canUndo } = useProject();
  const path = usePathname();
  const steps = [
    ["script", "Naskah", p.scriptApproved],
    ["characters", "Pemeran", false],
    ["storyboard", "Storyboard", p.storyboardApproved],
    ["editor", "Editor", false],
    ["exports", "Ekspor", p.renders.some((r) => r.state === "SUCCEEDED")],
  ] as const;
  return (
    <div className="border-b bg-card">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-5 px-4 md:px-8">
        <p className="min-w-0 flex-1 truncate py-3 font-semibold tracking-tight">{p.title}</p>
        <nav aria-label="Tahap proyek" className="-mx-1 flex overflow-x-auto [scrollbar-width:none] max-lg:order-last max-lg:w-full">
          {steps.map(([slug, label, done]) => {
            const active = path.endsWith(`/${slug}`);
            return (
              <Link key={slug} href={`/projects/${p.id}/${slug}`} aria-current={active ? "page" : undefined} className={cn("flex h-12 items-center gap-1.5 border-b-2 border-transparent px-3 text-sm whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:bg-muted", active && "border-primary text-foreground")}>
                {label}{done && <CheckIcon weight="bold" className="size-3.5" aria-label="selesai" />}
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground tabular-nums max-md:hidden">{usd(p.cost.actual ?? 0)} dari {usd(p.maxUsd)}</span>
          <Button variant="ghost" size="icon-lg" aria-label="Urungkan perubahan terakhir" disabled={!canUndo} onClick={undo}><ArrowUUpLeftIcon /></Button>
          <RenderDialog />
        </div>
      </div>
    </div>
  );
}
