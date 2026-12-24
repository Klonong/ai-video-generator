"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BooksIcon, FilmSlateIcon, GearSixIcon, SignOutIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { studioApi } from "@/lib/store";
import { toast } from "sonner";

const NAV = [
  { href: "/dashboard", label: "Proyek", icon: FilmSlateIcon },
  { href: "/library", label: "Library", icon: BooksIcon },
  { href: "/settings", label: "Pengaturan", icon: GearSixIcon },
];

export function TopBar({ email }: { email: string }) {
  const path = usePathname();
  const router = useRouter();
  async function signOut() {
    try {
      await studioApi("/auth/logout", { method: "POST" });
      router.replace("/login");
      router.refresh();
    } catch {
      toast.error("Keluar gagal. Coba lagi.");
    }
  }
  return (
    <header className="border-b bg-background">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-1 px-4 md:px-8">
        <Link href="/dashboard" aria-label="AI Video Generator, beranda" className="mr-3 flex items-center gap-2.5 rounded-md font-semibold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {/* Bingkai 9:16 dengan garis playhead */}
          <svg viewBox="0 0 18 28" className="h-6" aria-hidden><rect x="1" y="1" width="16" height="26" rx="3" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M9 6v16" stroke="var(--primary)" strokeWidth="2.5" strokeLinecap="round" /></svg>
          <span className="hidden lg:inline">AI Video Generator</span>
        </Link>
        <nav aria-label="Utama" className="flex items-center gap-1">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = path.startsWith(href) || (href === "/dashboard" && path.startsWith("/projects"));
            return (
              <Link key={href} href={href} aria-label={label} aria-current={active ? "page" : undefined} className={cn("flex h-10 items-center gap-2 rounded-md px-3 text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring", active && "bg-muted text-foreground")}>
                <Icon className="size-[18px]" /><span className="hidden sm:inline">{label}</span>
              </Link>
            );
          })}
        </nav>
        <span className="ml-auto hidden text-xs text-muted-foreground sm:inline">{email}</span>
        <button type="button" onClick={signOut} aria-label="Keluar" className="ml-auto grid size-10 place-items-center rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring sm:ml-1"><SignOutIcon className="size-[18px]" /></button>
      </div>
    </header>
  );
}
