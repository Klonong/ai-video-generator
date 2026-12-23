import { TopBar } from "@/components/app/top-bar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#konten" className="sr-only focus:not-sr-only focus:p-3">Langsung ke konten</a>
      <TopBar />
      <main id="konten" className="flex flex-1 flex-col">{children}</main>
    </div>
  );
}
