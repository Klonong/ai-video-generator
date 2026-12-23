"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoopShot } from "@/components/video/story-video";
import { initialProjects } from "@/lib/mock";

const hero = initialProjects[0];

export default function LoginPage() {
  const router = useRouter();
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  return (
    <main className="grid min-h-dvh md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col justify-center px-6 py-12 md:px-16">
        <form
          noValidate
          className="grid w-full max-w-sm gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const next = {
              email: /^\S+@\S+\.\S+$/.test(String(data.get("email"))) ? undefined : "Tulis alamat email yang lengkap.",
              password: data.get("password") ? undefined : "Kata sandi belum diisi.",
            };
            setErrors(next);
            if (!next.email && !next.password) router.push("/dashboard");
          }}
        >
          <div className="grid gap-2">
            <h1 className="text-3xl font-semibold tracking-tight">Masuk ke studio</h1>
            <p className="text-muted-foreground">Autentikasi belum dibuat. Untuk sekarang, email dan kata sandi apa pun diterima dan tidak dikirim ke mana pun.</p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" autoComplete="email" className="h-11" aria-invalid={!!errors.email} aria-describedby="email-err" />
            <p id="email-err" role="alert" className="text-sm text-destructive empty:hidden">{errors.email}</p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="password">Kata sandi</Label>
            <Input id="password" name="password" type="password" autoComplete="current-password" className="h-11" aria-invalid={!!errors.password} aria-describedby="pw-err" />
            <p id="pw-err" role="alert" className="text-sm text-destructive empty:hidden">{errors.password}</p>
          </div>
          <Button type="submit" className="h-11">Masuk</Button>
        </form>
      </div>
      <div className="relative hidden overflow-hidden bg-well md:block">
        {/* Komposisi 9:16 dilebarkan sampai menutup panel */}
        <div className="absolute inset-x-0 top-1/2 aspect-[9/16] -translate-y-[58%]"><LoopShot shot={hero.scenes[0].shots[0]} cast={hero.cast} label="Sosok perempuan bergaun putih melambai di tepi jalan desa pada malam hari" /></div>
      </div>
    </main>
  );
}
