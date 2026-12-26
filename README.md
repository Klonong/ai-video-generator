# AI Video Generator

Spesifikasi: [docs/PRD.md](docs/PRD.md). Biaya: [docs/BIAYA.md](docs/BIAYA.md). Yang sudah ada: frontend (`apps/web`) dengan data contoh, render MP4 lewat CLI, dan suara lokal opsional.

```
npm install
npm run dev     # http://localhost:3000
npm test        # logika cue dan timeline
```

Tidak perlu `.env`, kecuali untuk membuat karakter dengan AI:

```
# apps/web/.env.local
OPENAI_API_KEY=
IMAGE_DAILY_LIMIT=20
```

Gambar disimpan di `apps/web/data/characters/` dan tidak ikut ke git. Server hanya mendengarkan `localhost`, karena belum ada login sungguhan yang melindungi endpoint berbayar.

## Render MP4

```
cd apps/web
npm run render -- specs/penumpang-terakhir.json
npm run render -- specs/penumpang-terakhir.en.json --voice ../../services/voice/voices/contoh-1320.json
```

Hasilnya di `apps/web/out/`. Spec ditulis manual, belum ada AI naskah. Chromium (sekitar 130 MB) diunduh saat render pertama; FFmpeg sudah ikut dalam paket Remotion. Pemasangan suara: [services/voice/README.md](services/voice/README.md).

## Peta kode

| Lokasi | Isi |
|---|---|
| `lib/catalog.ts` | Katalog karakter, latar, aksi, kamera. Nanti menjadi `packages/catalog` |
| `components/video/` | Gambar SVG, rig, dan komposisi Remotion. Nanti menjadi `packages/video`, dipakai juga oleh render worker |
| `lib/timeline.ts` | Pencocokan cue dan durasi shot (PRD §11.1) |
| `lib/store.tsx` | State di memori dan simulasi. Satu-satunya tempat yang diganti saat API siap |
| `lib/mock.ts` | Data contoh |
| `remotion/`, `scripts/`, `specs/` | Render CLI, audio latar sintetis, spec demo |
| `services/voice/` | Adapter Real-Time-Voice-Cloning, hanya bahasa Inggris |

## Yang perlu dikonfigurasi

| Tahap | Teknologi | Yang disiapkan |
|---|---|---|
| Render | Remotion, Chromium, FFmpeg | Sudah terpasang lewat npm; periksa syarat lisensi Remotion |
| Otomasi | Qwen atau OpenAI API | `LLM_PROVIDER` memilih salah satu. Qwen punya kuota gratis; nyalakan "Free Quota Only" di dashboard |
| Otomasi | ElevenLabs | API key dan voice ID narator |
| Aplikasi | PostgreSQL, Prisma | `DATABASE_URL`, bisa lewat Docker Compose |
| Aplikasi | Redis, BullMQ | `REDIS_URL`, bisa lewat Docker Compose |
| Aplikasi | NestJS | `apps/api` dan worker, `APP_ORIGIN`, `AUTH_SECRET` |
| Aplikasi | Cloudflare R2 | Bucket privat, access key, aturan CORS untuk upload |
| Produksi | Vercel (web), VPS atau container (API, worker) | Worker render tidak cocok di serverless |
| P1 | Higgsfield atau fal | Belum diperlukan untuk mode Vector |

Nama variabel ada di [.env.example](.env.example).
