import { randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
import { db } from "./db.ts";

async function main() {
  // Kolom email juga menampung nama pengguna
  const email = z.string().trim().regex(/^\S{3,254}$/).parse(process.env.OWNER_EMAIL).toLowerCase();
  const password = z.string().min(8).max(256).parse(process.env.OWNER_PASSWORD);
  const existing = await db.user.findUnique({ where: { email } });
  if (existing && !process.argv.includes("--reset-password")) {
    console.log("Akun pemilik sudah tersedia.");
    return;
  }
  const salt = randomBytes(16).toString("hex");
  const hashed = await promisify(scrypt)(password, salt, 64) as Buffer;
  const passwordHash = `${salt}:${hashed.toString("hex")}`;
  if (existing) {
    await db.$transaction([
      db.user.update({ where: { id: existing.id }, data: { passwordHash } }),
      db.session.deleteMany({ where: { userId: existing.id } }),
    ]);
    console.log("Kata sandi pemilik diperbarui. Sesi lama dicabut.");
  } else {
    await db.user.create({ data: { email, passwordHash, workspace: { create: { name: "Studio" } } } });
    console.log("Akun pemilik dibuat.");
  }
}

main().catch((error: unknown) => {
  if (error instanceof z.ZodError) {
    console.error("Setel OWNER_EMAIL dan OWNER_PASSWORD (minimal 8 karakter) di apps/web/.env.");
  } else {
    console.error("Akun pemilik gagal disiapkan. Periksa koneksi PostgreSQL dan migrasi.");
  }
  process.exitCode = 1;
}).finally(() => db.$disconnect());
