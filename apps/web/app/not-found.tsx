import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70dvh] max-w-7xl flex-col items-start justify-center gap-4 px-4 md:px-8">
      <h1 className="text-3xl font-semibold tracking-tight">Halaman ini tidak ada</h1>
      <p className="max-w-[55ch] text-muted-foreground">Proyek baru hanya tersimpan di memori selama mode demo, jadi hilang setelah halaman dimuat ulang.</p>
      <Button asChild size="lg"><Link href="/dashboard">Kembali ke proyek</Link></Button>
    </main>
  );
}
