# Product Requirements Document (PRD)
# AI Video Generator — Story-to-Video Studio

**Versi:** 1.1 | **Tanggal:** 23 Desember 2026 (revisi dari 1.0, lihat §20)  
**Status:** Draft siap dijadikan baseline development  
**Product owner:** Junthau Hans William  
**Target awal:** Personal content studio; arsitektur siap dikembangkan menjadi SaaS  
**Nama produk:** AI Video Generator (working title)

---

## 1. Executive summary

AI Video Generator adalah aplikasi web untuk mengubah sebuah ide cerita menjadi video pendek berformat vertikal dengan narasi, ilustrasi karakter yang konsisten, animasi, subtitle tersinkronisasi, dan audio latar. Pengguna tidak perlu berpindah-pindah aplikasi untuk menyusun setiap scene dan menggabungkan hasilnya.

Referensi kreatif awal adalah video 2D animated horror storytelling yang dibagikan pengguna: ilustrasi flat vector, suasana sinematik, pergerakan kamera dan karakter, serta subtitle yang mengikuti narasi. Produk akan menghasilkan cerita, karakter, ilustrasi, dan komposisi visual orisinal, bukan menyalin video referensi.

**Pengamatan atas video referensi.** Bentuk karakter dan motif baju tetap sama di semua adegan, teks kartu rapi, dan pada beberapa adegan puncak salju melayang terpisah dari gunungnya. Pola ini mengarah ke animasi vektor terprogram, bukan generator video. Ini dugaan, bukan fakta: file tidak mencatat tool pembuatnya. Hasil ukur otomatis (perkiraan): durasi 173 detik, sekitar 33 shot, rata-rata 5 detik per shot, loudness -12,4 LUFS.

Strategi utama adalah **vector-first rendering**: LLM menulis naskah dan *scene spec* berupa JSON; Remotion merender spec itu memakai **library karakter, latar, dan aksi (SVG/React) yang dibuat dan direview saat development**. Gambar AI dan klip image-to-video menjadi tambahan opsional setelah alur ini stabil. FFmpeg menangani normalisasi audio dan validasi video.

**Prinsip utama:** LLM memilih dari katalog, tidak pernah menulis kode yang dijalankan server. Hasilnya konsisten, bisa diuji, dan tidak memerlukan biaya gambar atau video AI per proyek. Konsekuensinya, variasi visual dibatasi isi library, dan membangun library adalah pekerjaan terbesar MVP.

### 1.1 Value proposition

- Dari topik menjadi storyboard, kemudian video siap ekspor, dalam satu workspace.
- Kontrol karakter, gaya visual dan narasi antarscene; pengguna dapat merevisi satu scene tanpa mengulang seluruh proyek.
- Karakter konsisten secara struktural karena memakai rig yang sama di setiap scene, bukan hasil generasi ulang.
- Pilihan motion terprogram atau generative video (P1) sehingga penggunaan API mahal dapat dibatasi.
- Estimasi biaya sebelum menjalankan pekerjaan yang berbayar, serta riwayat generation dan render.
- Mekanisme provider-independent agar model AI dapat diganti tanpa merombak aplikasi.

### 1.2 Tujuan dan metrik

| Objective | Target awal yang diusulkan (bukan hasil terukur) |
|---|---|
| End-to-end pipeline | Menghasilkan MP4 berdurasi 30–60 detik dari prompt, dengan review dan revisi |
| Hemat generasi | Mode VECTOR: 0 permintaan gambar/video AI per proyek. Mode HYBRID (P1): maksimal 25% durasi timeline berupa klip AI |
| Kecocokan spec | Minimal 90% scene spec lolos validasi katalog setelah maksimal 2 kali repair, pada uji 20 topik |
| Kualitas tontonan | Minimal 4 dari 5 video pilot dinilai layak posting oleh owner memakai rubrik §16.1 |
| Reliability | Minimal 95% render berhasil pada uji 20 proyek valid di staging, tidak termasuk kegagalan upstream; ukur kegagalan upstream terpisah |
| Efisiensi revisi | Perubahan satu scene hanya memproses ulang media atau turunan yang terdampak, bukan seluruh AI asset yang valid |
| Kontrol biaya | 100% permintaan AI berbayar memiliki budget check, status, dan catatan estimasi/biaya yang diketahui |
| Sinkronisasi | Subtitle mengikuti timestamp narasi; target selisih maksimal 200 ms pada sampel spot-check |
| Kualitas ekspor | Video 1080 × 1920, 30 fps, MP4 H.264 + AAC, bisa diputar dan diunduh |

Target performa ditetapkan setelah benchmark di perangkat dan provider yang benar-benar digunakan. Tidak ada janji durasi generasi atau penghematan tertentu sebelum pilot.

---

## 2. Target user dan use cases

### 2.1 Persona

- **Solo creator / product owner:** membuat video horor, legenda, misteri, fakta, atau edukasi secara konsisten untuk TikTok, Reels, dan Shorts.
- **Editor (fase SaaS):** mengoreksi naskah, mengganti aset scene tertentu, memilih voice dan menyiapkan hasil akhir.
- **Administrator (fase SaaS):** mengatur akses, model, kuota, biaya provider, moderasi, dan pemantauan job.

### 2.2 User stories inti

| ID | User story | Acceptance summary |
|---|---|---|
| US-01 | Sebagai creator, saya ingin memasukkan topik atau naskah sendiri. | Project draft tersimpan dan dapat dilanjutkan setelah refresh. |
| US-02 | Saya ingin AI membuat hook, cerita, dan pembagian scene. | Storyboard terstruktur dapat diedit sebelum pembuatan gambar. |
| US-03 | Saya ingin tokoh yang sama terlihat konsisten sepanjang cerita. | Karakter dipilih dari library dengan varian warna/kostum; semua scene memakai rig dan varian yang sama. (P1: referensi gambar yang disetujui.) |
| US-04 | Saya ingin mengatur latar, aksi, ekspresi, dan kamera per scene. | Pilihan hanya dari katalog; preview langsung berubah tanpa biaya AI. (P1: pilih klip AI per scene, biaya dihitung ulang.) |
| US-05 | Saya ingin narasi dan teks bergerak mengikuti ucapan. | Audio dibuat dengan timing, subtitle dapat dikoreksi, preview dapat diputar. |
| US-06 | Saya ingin melihat hasil sebelum menjalankan render final. | Preview timeline menampilkan semua scene aktif, audio, dan subtitle; render ditolak jika aset wajib belum siap. |
| US-07 | Saya ingin ekspor dan download MP4. | File tersimpan, tervalidasi, memiliki URL download terbatas waktu. |
| US-08 | Saya ingin memulihkan job gagal. | Status gagal menunjukkan stage yang relevan serta tindakan retry yang aman. |
| US-10 | Saya ingin tahu jika cerita butuh aset yang belum ada. | Scene ditandai MISSING_ASSET dengan nama aset yang diminta dan pengganti terdekat; sistem tidak diam-diam mengganti. |
| US-09 | Saya ingin mengetahui biaya project. | Estimated, reserved, dan actual/unknown usage terlihat dan tidak dianggap sama. |

---

## 3. Product scope dan prioritas

**P0** = MVP wajib, **P1** = enhancement setelah MVP stabil, **P2** = ekspansi SaaS.

| Fitur | Prioritas | Deliverable |
|---|---|---|
| Login owner, ownership check, dashboard project | P0 | Personal workspace dengan satu akun owner aktif |
| Topic-to-script dan import/paste script | P0 | Hook, isi, ending, scene plan berbahasa Indonesia/Inggris |
| Library vektor 2D horror: karakter rig, latar, properti, aksi | P0 | Katalog awal §7.5, varian warna/kostum, versi katalog |
| Validasi scene spec terhadap katalog | P0 | Zod + aturan bisnis, repair terbatas, laporan MISSING_ASSET |
| Storyboard editor | P0 | Edit, reorder, tambah/hapus scene, approve |
| Mode ILLUSTRATED: gambar AI, character reference, upload pengganti | P1 | Output gambar 9:16, reference image, regeneration per scene |
| Programmatic 2D motion | P0 | Aksi rig, pan, zoom, fade, shake halus, parallax antar-layer |
| Mode HYBRID: image-to-video | P1 | Satu adapter Higgsfield atau fal/Kling yang tervalidasi |
| TTS voice-over dan word timing | P0 | Voice preset, audio per scene, captions |
| Audio latar dan SFX | P0 | Import/daftar audio berlisensi, pengaturan volume, mute |
| Timeline preview dan render | P0 | Remotion, FFmpeg, preview, export MP4 |
| Job queue, progress, retry, biaya, cancellation | P0 | Worker terpisah, budget cap, audit trail |
| Preset visual tambahan dan variasi suara | P1 | Edukasi, dokumenter ilustratif, 3D/cartoon original |
| Durasi 120–180 detik, lebih banyak ratio | P1 | Setelah load test; termasuk mendekati durasi video referensi |
| Full AI mode dan provider fallback terkonfigurasi | P1 (setelah HYBRID) | Semua scene I2V, explicit approval bila biaya berubah |
| Pembuatan karakter kustom lewat UI, layer editor, lip-sync fonem | P1 | Kontrol karakter/rig lebih lanjut |
| Batch generation, reusable brand/template | P1 | Beberapa project dengan preset yang sama |
| Multi-tenant workspace, team roles, credit billing | P2 | SaaS dengan isolasi tenant dan ledger |
| Publishing integration, scheduling, analytics | P2 | OAuth dan integrasi sesuai persetujuan/platform |

**Out of scope MVP:** melatih model AI sendiri, cloning suara tanpa persetujuan, editor setara After Effects/CapCut, eksekusi kode Remotion yang ditulis LLM saat runtime, upload SVG oleh pengguna, animasi skeletal kompleks (di luar rig sederhana §7.5), posting otomatis ke akun sosial, pembayaran subscription publik, native mobile app. Tidak menggunakan scraping/otomasi UI provider sebagai pengganti API resmi.

### 3.1 Modes

| Mode | Prioritas | Isi scene | Biaya AI per proyek |
|---|---|---|---|
| **VECTOR** (default) | P0 | Karakter, latar, dan properti dari library; animasi Remotion | LLM + TTS |
| **ILLUSTRATED** | P1 | Gambar AI statis/berlayer dengan motion Remotion | LLM + TTS + gambar |
| **HYBRID** | P1 | VECTOR atau ILLUSTRATED, ditambah klip I2V untuk aksi kompleks | Di atas + klip I2V, maksimal 25% durasi |
| **FULL_AI** | P1, terakhir | Semua scene klip AI | Paling tinggi; wajib batas budget |

Remotion menangani subtitle, audio, komposisi, dan ekspor di semua mode. Mencampur VECTOR dengan klip I2V berisiko membuat gaya terlihat berbeda antarscene, jadi uji visual dulu sebelum HYBRID dibuka.

### 3.2 Gate rilis P0

Setiap gate harus lolos sebelum lanjut. Tujuannya membuktikan videonya layak ditonton sebelum membangun aplikasi web.

| Gate | Bentuk | Lolos jika |
|---|---|---|
| **G0: Visual** | JSON ditulis manual, render lewat CLI, tanpa AI dan web | Demo 35 detik §16.2 dinilai layak posting |
| **G1: Otomasi** | CLI: topik ke naskah, scene spec, suara, subtitle, MP4 | 3 topik berbeda menjadi video tanpa mengedit kode |
| **G2: Studio** | Web, editor, antrean, budget, ekspor | Definition of Done P0 §16 |

Jika G0 gagal, perbaiki library atau pindahkan ILLUSTRATED ke P0. Jangan lanjut ke web. Jika produk hanya dipakai sendiri, G1 mungkin sudah cukup.

---

## 4. End-to-end workflow

```mermaid
flowchart TD
    A[Create project: topic or script] --> B[LLM: script and scene spec JSON]
    B --> C{Valid against schema and catalog?}
    C -- No, max 2 repairs --> B
    C -- Missing asset --> D[User picks substitute or edits scene]
    C -- Yes --> E{Approve script, scenes, budget?}
    D --> E
    E -- Revise --> B
    E -- Yes --> F[Generate voice-over and character timing]
    F --> G[Resolve shot and scene duration from audio]
    G --> H[Preview: vector scenes, captions, audio]
    H --> I{Approve final timeline?}
    I -- Revise --> J[Edit scene or regenerate affected voice]
    J --> H
    I -- Yes --> K[Immutable render snapshot]
    K --> L[Remotion render and FFmpeg QC]
    L --> M[Store MP4 in R2 and download]
    H -. P1 .-> N[AI image or I2V clip per scene]
    N -.-> H
```

1. Masukkan topik, durasi target, bahasa, visual style, rasio, voice, mode, dan batas biaya. Atau masukkan naskah milik sendiri.
2. LLM mengusulkan title, hook, narration, dan scene spec. Prompt menyertakan daftar ID katalog, sehingga LLM hanya memilih yang tersedia.
3. Backend memvalidasi struktur dan isi. Kesalahan dikirim balik ke LLM maksimal 2 kali. Aset yang memang belum ada ditandai MISSING_ASSET.
4. User mereview script, karakter, varian, dan storyboard. Preview tanpa suara sudah bisa diputar memakai durasi perkiraan, tanpa biaya tambahan.
5. Setelah approval, buat TTS per scene. Audio aktual menjadi sumber durasi; awal tiap shot dihitung dari kata narasi (§11.1).
6. (P1) Untuk scene yang tidak cocok digambar vektor, user dapat meminta gambar AI atau klip I2V. Durasi klip dan parameter mengikuti kemampuan model.
7. Build timeline dari audio, subtitle, aset visual, transition, music bed dan SFX. User dapat merevisi per scene, preview, atau mengganti aset.
8. Saat render, simpan snapshot versi timeline agar render tidak berubah karena editing berikutnya. Worker merender MP4, memeriksa output, upload dan memberikan download.

**Auto-generate:** P0 dapat menyediakan tombol generate semua aset setelah review dan budget approval. Mode satu klik dari topik tanpa review ditunda; otomatisasi workflow harus tetap bisa berhenti jika moderasi, budget, approval, atau provider bermasalah.

---

## 5. Functional requirements

### 5.1 Project dan dashboard

- FR-001: Create/list/get/update/archive project. Draft autosave dan project history.
- FR-002: Form memuat topic/custom script, target duration (30/60 detik), language (ID/EN), visual style, tone, voice preset, mode (P0: VECTOR), ratio 9:16, max spend.
- FR-003: Dashboard menampilkan thumbnail, modified date, status, estimated/actual cost, durasi final, dan action continue/open/download.
- FR-004: Owner dapat mengarsipkan atau menghapus proyek. Penghapusan tidak menghilangkan catatan biaya yang diperlukan untuk audit dan menggunakan job pembersihan aset.

### 5.2 Script dan storyboard

- FR-005: LLM membuat title, hook, narasi, ending, dan scene spec: background, karakter, aksi, ekspresi, posisi, properti, kamera, dan sound cue. Semua ID berasal dari katalog yang dikirim dalam prompt. Prompt gambar/motion hanya diminta untuk mode P1.
- FR-005a: Naskah mengikuti struktur: hook dalam 3 detik pertama, konteks, eskalasi, twist, penutup. Satu scene berisi 1–3 shot; target 3–6 detik per shot agar tempo tidak lambat.
- FR-006: Validasi JSON schema dan aturan bisnis: urutan unik, narration tidak kosong, semua ID ada di katalog, aksi didukung karakter tersebut, cue shot ditemukan berurutan dalam narasi, mode enum, target duration wajar. Output invalid ditolak atau direpair maksimal 2 kali; jangan mengeksekusi output sebagai kode.
- FR-007: User dapat edit, reorder dengan drag-and-drop, tambah, split, delete, menyetujui storyboard, dan undo melalui revision sederhana.
- FR-008: Naskah bisa menandai cerita sebagai fiksi/folklore; jika menulis klaim faktual, pengguna mereview fakta dan sumber. Jangan mengarang sitasi atau mengklaim fiksi sebagai fakta.

### 5.3 Character consistency dan visual assets

**P0 (VECTOR)**

- FR-009a: Pemeran proyek menunjuk `characterId` katalog dan varian (warna kulit, rambut, kostum, aksesori). Varian ditetapkan sekali per proyek dan dipakai semua scene.
- FR-009b: Katalog memiliki versi. Snapshot render menyimpan `catalogVersion`. Perubahan yang mengubah tampilan aset wajib menaikkan versi.
- FR-009c: Setiap karakter, latar, dan aksi memiliki still uji yang direview manusia sebelum masuk katalog.
- FR-009d: Bagian yang membentuk satu objek (misalnya gunung dan puncak saljunya) berada dalam satu group SVG dan bergerak bersama. Ini mencegah bug layer lepas seperti pada video referensi.

**P1 (ILLUSTRATED/HYBRID)**

- FR-009: Buat character bible: ID, nama, siluet, pakaian, warna, ciri fisik, aksesori, style dan reference image. Karakter orisinal saja atau aset dengan hak yang dimiliki.
- FR-010: User menyetujui referensi yang diberi version; prompt setiap scene merujuk ke ID karakter, style, setting, pose, framing dan continuity dari scene sebelumnya. Gunakan reference image input hanya jika model mendukungnya.
- FR-011: Hasil gambar scene harus dapat dipreview, diregenerate, dipilih dari versi alternatif, atau diganti upload sendiri. Rekomendasi human review visual; AI tidak menjamin identitas benar-benar identik.
- FR-012: Desain gambar menyisakan area subject/subtitle, tanpa text overlay generatif. Layout portrait. Untuk parallax, hasil harus berupa background dan foreground/layer yang benar-benar terpisah (PNG alpha atau aset yang telah diperiksa mask-nya); bila tidak ada, gunakan pan/zoom.
- FR-013: Simpan metadata model, provider, prompt version, reference asset IDs, parameter, seed jika tersedia, usage serta generation revision.

### 5.4 Motion engine

- FR-014: Pilih aksi karakter dan preset kamera: pan left/right, slow zoom, fade, hold, shake halus, parallax. Motion tidak mengandalkan image-to-video.
- FR-014a: Karakter memiliki gerak dasar otomatis (napas, kedip) agar scene tidak terlihat beku. Mulut memakai gerak sederhana mengikuti volume suara; lip-sync fonem ditunda.
- FR-014b: Semua gerak ditentukan nomor frame. Variasi acak memakai seed dari ID scene, sehingga preview dan render sama.
- FR-015 (P1): Image-to-video adapter menerima image reference, motion prompt dan durasi/model yang telah divalidasi; kelola request ID, status, polling/webhook, download output ke storage.
- FR-016 (P1): Scene menentukan clip range, object position/fit, transition dan fallback. Clip lebih panjang dapat di-trim; clip lebih pendek dapat menggunakan hold/loop yang sesuai, motion Remotion, atau additional approved clip. Hindari loop action yang mengganggu. Jangan stretch signifikan secara otomatis.
- FR-017: Setiap perubahan aset visual/prompt yang material menandai klip turunan sebagai STALE; perubahan caption/volume tidak meregenerasi gambar/klip.

### 5.5 Voice-over, subtitle, audio

- FR-018: Pilih voice preset, bahasa, speaking style, regenerate voice per scene; tidak perlu cloning suara.
- FR-018a: Kirim konteks scene sebelum/sesudah saat membuat TTS per scene agar intonasi menyambung. ElevenLabs menyediakan `previous_text`/`next_text` dan request stitching; stitching tidak tersedia untuk model `eleven_v3` [S3, S11]. Pakai satu model yang sama untuk semua scene.
- FR-019: TTS output harus menyimpan audio dan alignment asli. Respons ElevenLabs juga memuat alignment teks ternormalisasi; subtitle memakai teks asli. Convert character timing menjadi token/word timing; normalisasi angka/tanda baca; gunakan forced alignment atau manual correction bila alignment tidak berpadanan.
- FR-020: Timeline mengikuti durasi audio aktual dan padding. Jika target 60 detik terlalu pendek/panjang, tampilkan actual duration dan opsi perbaiki script, voice speed yang wajar, atau target. Target 30/60 detik bersifat lunak; batas keras timeline P0 adalah 75 detik.
- FR-021: Subtitle style: word highlight (misalnya merah pada kata aktif), font, size, color, outline, background, position, line breaks. Default bawah-tengah dengan safe margins, tidak menutupi subjek. Preview simulasi area UI aplikasi sosial; jangan mengklaim safe zone universal.
- FR-022: Captions bisa diedit; export SRT opsional P1. Caption timing disimpan dalam milidetik per scene, dikonversi ke global timeline saat compose.
- FR-023: Music dan SFX dari audio milik user atau katalog yang diizinkan; trim, fade, duck music di bawah narasi. Audio dari I2V dimute default. Cegah clipping; QC volume dan intelligibility. Target awal audio mix sekitar -16 LUFS integrated dan true peak tidak melebihi -1 dBTP, disesuaikan hasil uji. Sebagai pembanding, video referensi terukur -12,4 LUFS; uji juga -14 LUFS agar tidak terdengar terlalu pelan.

### 5.6 Preview, timeline, export

- FR-024: Timeline berisi scene track, narration track, caption track, music/SFX. Drag reorder scene; durasi visual mengikuti scene timing. Pada MVP, bukan editor frame-by-frame lengkap.
- FR-025: Remotion Player preview memakai composition dan scene props yang sama dengan renderer; preview kualitas lebih rendah jika perlu.
- FR-026: Approve render hanya jika semua dependency versi tepat dan READY, budget cukup, audio valid, dan timeline tidak memiliki gap tak disengaja. Snapshot render bersifat immutable.
- FR-027: Background render menyediakan progress, status, cancel, retry. Video output persistent dengan render revision dan thumbnail. Download menggunakan signed URL.
- FR-028: QC memeriksa codec, resolusi, frame rate, audio stream, durasi, ukuran file, readability, dan tidak ada media missing; human review untuk konsistensi visual dan narasi.

### 5.7 Job, usage, dan error handling

- FR-029: Semua generasi/render berjalan asynchronous. API segera mengembalikan job/run ID. UI menunjukkan stage, status subjob, progress, error message dan link retry.
- FR-030: Sebelum paid request, reserve budget secara atomik; gunakan idempotency key, rekonsiliasi cost aktual jika tersedia, jangan menggandakan tagihan saat retry.
- FR-031: Partial failure memungkinkan regenerate hanya scene yang gagal. Cancel menghentikan job yang belum disubmit, meminta upstream cancel jika didukung, serta tidak menjanjikan refund untuk request yang sudah berjalan.
- FR-032: Admin/owner dapat mengubah provider/model aktif, budget limit, concurrency dan feature flags tanpa menyimpan secrets dalam frontend.

---

## 6. UX / UI specifications

Gunakan Next.js App Router, TypeScript, Tailwind CSS dan shadcn/ui. Desktop editor diutamakan; dashboard, review, monitoring dan download harus mobile-responsive. Interface gelap atau netral dengan preview utama terlihat jelas.

| Route | Screen | Isi dan interaksi |
|---|---|---|
| /login | Owner login | Login, validation, logout |
| /dashboard | Projects | Grid/list, search/status filter, create project |
| /projects/new | Create project | Input topic/script, mode, style, language, duration, voice, cap |
| /projects/[id]/script | Script | Editable script, generate/revise, approve |
| /projects/[id]/characters | Cast | Pilih karakter katalog dan varian; P1: reference images, approve revisions |
| /library | Library (read-only) | Lihat semua karakter, latar, aksi, dan ekspresi beserta still |
| /projects/[id]/storyboard | Storyboard | Scene list, pilihan latar/aksi/ekspresi/kamera per shot, tanda MISSING_ASSET, status |
| /projects/[id]/editor | Video editor | Preview, inspector, timeline, caption/audio controls |
| /projects/[id]/exports | Render history | Current run, errors, previous exports, download |
| /settings | Settings | Provider/model options, usage, defaults; secrets via deployment |

### Editor layout (desktop)

```text
┌────────────────────────────────────────────────────────────────┐
│ Project title      Mode: Vector      Est. cost      [Render]   │
├────────────────┬────────────────────────┬──────────────────────┤
│ Scene list     │ Video preview (9:16)  │ Scene inspector      │
│ 01 Hook        │                        │ Background / cast    │
│ 02 Setting     │     [ Play / seek ]    │ Action / camera      │
│ 03 Conflict    │                        │ Narration / captions │
│ 04 Ending      │                        │ [Regenerate voice]   │
├────────────────┴────────────────────────┴──────────────────────┤
│ Video scenes   [ Scene 1 ][ Scene 2 ][ Scene 3 ][ Scene 4 ]     │
│ Narration      [ audio   ][ audio   ][ audio   ][ audio   ]      │
│ Captions       [ synced words / active word highlight ]        │
│ Music / SFX    [ background and effect cues ]                   │
└────────────────────────────────────────────────────────────────┘
```

Show cost and confirmation near paid action. Disable invalid actions with reason, not only visual state. During generation user may navigate away and return. Do not hide retry/cancel. Accessibility: keyboard navigation, labeled fields, contrast, focus states, and status announcements.

---

## 7. Technical architecture

### 7.1 Stack

| Layer | Teknologi | Tanggung jawab |
|---|---|---|
| Frontend | Next.js + TypeScript + shadcn/ui | Dashboard, forms, storyboard, Remotion Player |
| API | NestJS REST + OpenAPI | Auth, validation, project/domain, orchestrator, webhooks (P1) |
| Database | PostgreSQL + Prisma | Data authoritative, revisions, job, usage ledger |
| Queue | Redis + BullMQ | Async task execution, scheduling, backoff, concurrency |
| Generation workers | NestJS/Node processes | LLM dan TTS adapters (P0); image dan I2V adapters, polling (P1); reconciliation |
| Render worker | Node + Remotion + Chromium + FFmpeg/ffprobe | Build video, audio normalize, export/QC |
| Asset storage | Cloudflare R2 (S3-compatible) | Private media files, temporary signed URLs |
| Dev | pnpm workspace, Docker Compose | Local DB/Redis/API/workers; fixture storage or R2 dev bucket |
| Auth | Owner login, secure cookie-based session/JWT | Role and project ownership enforcement |
| Observability | Structured logs, metrics and error tracking | Job latency, failures, cost, render resource use |

Redis is execution infrastructure, not source of truth. PostgreSQL retains authoritative job and artifact status. Frontend must not call paid providers directly. No GPU is required: vector scenes render on CPU and AI inference is hosted; render worker CPU/RAM/disk must be benchmarked.

```mermaid
flowchart LR
  U[Creator] --> WEB[Next.js UI and Player]
  WEB --> API[NestJS API]
  API --> DB[(PostgreSQL and Prisma)]
  API --> Q[(Redis and BullMQ)]
  Q --> G[Generation Worker]
  Q --> R[Render Worker]
  G --> L[LLM API]
  G -. P1 .-> I[Image API]
  G -. P1 .-> V[Higgsfield or fal/Kling]
  G --> T[ElevenLabs TTS]
  G --> S[(Private R2)]
  R --> S
  R --> F[Remotion and FFmpeg]
  G --> DB
  R --> DB
  C[Vector catalog package] --> WEB
  C --> R
  C --> API
  API --> WEB
  WEB -->|Signed media URL| S
```

### 7.2 Monorepo proposal

```text
ai-video-generator/
  apps/
    web/                  # Next.js
    api/                  # NestJS HTTP app and domain modules
    generation-worker/    # NestJS application context, queue consumers
    render-worker/        # dedicated media worker process
  packages/
    contracts/            # zod schemas, enums, DTO/shared types
    db/                   # Prisma schema, client, migrations
    providers/            # LLM, image, TTS, I2V, mock adapters
    catalog/              # daftar ID, varian, aksi; tanpa React, aman untuk API
    video/                # Remotion compositions, rig SVG, latar, aksi, captions
    cli/                  # G0/G1: spec JSON -> MP4, tanpa web
    media/                # FFmpeg/ffprobe utilities
    config/               # validated environment
  infra/
    docker-compose.yml
  docs/
    PRD.md
    api-contract.md
  pnpm-workspace.yaml
```

NestJS modules: Auth, Workspaces, Projects, Scripts, Storyboards, Characters, Assets, Generation, Providers, Audio, Captions, Timeline, Renders, Jobs, Webhooks (P1), Usage, Storage. Keep logic modular monolith first; generation/render workers are separate deployable processes, not a full microservice platform.

### 7.3 Provider abstraction and selection

| Task | Default candidate | Alternatives / expansion |
|---|---|---|
| LLM / script | Claude API atau OpenAI API dengan structured output; pilih lewat uji 20 topik (kelolosan spec, mutu bahasa Indonesia, biaya) | Other LLM supporting schema outputs |
| Character / image (P0) | Katalog vektor internal | — |
| Image (P1) | OpenAI image generation; verify reference workflow | Higgsfield image model, other licensed image API |
| Image-to-video (P1) | Higgsfield official API | Kling via fal; other providers (e.g. Veo) after API/account verification |
| Voice-over/timing | ElevenLabs TTS with timing | Other TTS plus forced alignment |
| Video composition | Remotion | FFmpeg-only templates for simpler cases |
| Audio/QC | FFmpeg/ffprobe | Dedicated media processing service later |

Provider model IDs, endpoint parameters, output durations, reference-image support, supported languages, price, cancellation and concurrency vary. Store capability configuration and validate requests against it; pin a tested model for MVP, rather than hardcoding names from marketing pages. Higgsfield has an authenticated asynchronous API, and its API billing is distinct from the creator-site subscription [S1–S2]. Use only developer credentials and verify available model/account limits before implementation.

Interface proposal; P0 hanya memerlukan adapter TTS, jadi `status`/`cancel` dan polling dibuat saat provider P1 pertama masuk (illustrative internal contract, not the actual REST schema of any provider):

```ts
type MediaKind = "IMAGE" | "VIDEO" | "AUDIO";
type ProviderState = "SUBMITTED" | "RUNNING" | "SUCCEEDED" |
  "FAILED" | "CANCELLED" | "UNKNOWN";
interface GenerateRequest {
  operationId: string;
  kind: MediaKind;
  model: string;
  prompt: string;
  referenceUrls?: string[];
  durationMs?: number;
  aspectRatio?: "9:16" | "16:9" | "1:1";
  options?: Record<string, unknown>;
}
interface GenerateResult {
  state: ProviderState;
  externalRequestId?: string;
  outputUrls?: string[];
  actualCostMicrosUsd?: string;
  alignment?: unknown;
  errorCode?: string;
}
interface MediaProvider {
  estimate(input: GenerateRequest): Promise<{
    estimatedCostMicrosUsd: string; currency: "USD";
  }>;
  submit(input: GenerateRequest): Promise<GenerateResult>;
  status(externalRequestId: string): Promise<GenerateResult>;
  cancel?(externalRequestId: string): Promise<GenerateResult>;
}
```

LLM uses separate text/structured-output adapter. Sync-only providers may return SUCCEEDED from submit and persist outputs immediately. Keep raw provider payload (sanitized), normalize status, copy media into private storage promptly. Optional cancel depends on upstream support. Never silently switch to a more expensive provider.

### 7.4 AI orchestration and prompts

Maintain versioned prompts and Zod/business-rule validation; treat topic, script, asset metadata, and model output as data, not instructions executable by backend.

Contoh scene spec P0 (hasil LLM, sebelum durasi aktual). LLM tidak menghitung waktu atau indeks kata; ia menulis `cue`, yaitu potongan narasi tempat shot dimulai:

```json
{
  "title": "Penumpang Terakhir",
  "language": "id",
  "mode": "VECTOR",
  "catalogVersion": "1.0.0",
  "cast": [
    { "castId": "damar", "characterId": "man_driver", "variant": "moustache_green" },
    { "castId": "sosok", "characterId": "woman_ghost", "variant": "white_dress" }
  ],
  "scenes": [
    {
      "order": 1,
      "narration": "Malam itu, Damar melihat penumpang di jalan yang seharusnya kosong.",
      "soundCue": "night_ambience",
      "shots": [
        {
          "cue": "Malam itu",
          "background": "village_road_night",
          "camera": "SLOW_ZOOM_IN",
          "characters": [
            { "castId": "damar", "action": "DRIVE", "expression": "neutral", "position": "left", "facing": "right" }
          ],
          "props": ["old_car"]
        },
        {
          "cue": "melihat penumpang",
          "background": "roadside_bamboo_night",
          "camera": "HOLD",
          "characters": [
            { "castId": "sosok", "action": "WAVE", "expression": "blank", "position": "right", "facing": "left" }
          ],
          "props": []
        }
      ]
    }
  ],
  "missingAssets": []
}
```

Aturan prompt P0: kirim katalog ringkas (ID, deskripsi satu baris, aksi yang didukung); minta LLM mengisi `missingAssets` jika cerita membutuhkan hal di luar katalog, bukan mengarang ID; sertakan 2–3 contoh spec yang bagus. Naskah harus ditulis mengikuti aset yang ada, bukan sebaliknya.

**Template prompt untuk mode P1:**

Example prompt template for image generation: `{STYLE_BIBLE}; {APPROVED_CHARACTER_REFERENCES_AND_TRAITS}; {SCENE_SETTING}; {CAMERA_FRAMING}; consistent palette and clothing; vertical composition; no captions; original illustration.`

Example prompt template for image-to-video: `{SUBJECT_ACTION}; {CAMERA_MOTION}; preserve the original art style, face, clothing, proportions, palette and composition; avoid morphing and extra objects; no generated captions.`

Untuk mode P1: do not expect seeds or negative prompts to be universally supported. Reference assets improve consistency but do not guarantee it. User approval is the quality gate.

### 7.5 Vector library specification

Library adalah inti kualitas produk. Kodenya ditulis saat development (boleh dibantu AI coding agent), direview manusia, lalu di-commit. Tidak ada komponen yang dibuat saat runtime.

**Katalog awal (cukup untuk G0):**

| Jenis | Isi |
|---|---|
| Karakter (2) | `man_driver`, `woman_ghost`; masing-masing 2 varian |
| Latar (3) | `village_road_night`, `roadside_bamboo_night`, `car_interior_night` |
| Aksi (4) | `IDLE`, `DRIVE`, `WAVE`, `LOOK_BACK` |
| Ekspresi (4) | `neutral`, `scared`, `blank`, `angry` |
| Kamera (6) | `HOLD`, `SLOW_ZOOM_IN`, `PAN_LEFT`, `PAN_RIGHT`, `SHAKE`, `FADE_OUT` |
| Properti (1) | `old_car` |

Setelah G1, tambah aset berdasarkan `missingAssets` yang paling sering muncul, bukan tebakan.

**Aturan rig:**

- Ukuran kanvas, garis tanah, dan skala karakter seragam, sehingga karakter mana pun pas di latar mana pun.
- Bagian terpisah dengan titik putar tetap: kepala, badan, lengan atas/bawah, tangan, kaki. Kepala memuat mata, alis, dan mulut yang dapat diganti.
- Aksi menerima progres 0–1 dan mengembalikan sudut tiap sendi. Satu aksi dapat dipakai semua karakter yang mendukungnya.
- Warna berasal dari token palet; malam/siang adalah perubahan palet dan lapisan cahaya, bukan gambar baru.
- Latar minimal 3 layer (jauh, tengah, depan) dengan area gambar lebih lebar dari kanvas untuk pan dan parallax.
- Batasi filter blur SVG besar karena membebani render CPU; pakai gradien.

**Kontrak katalog (sumber tunggal untuk Zod, prompt LLM, dan dropdown UI):**

```ts
export const catalog = {
  version: "1.0.0",
  characters: {
    man_driver: { variants: ["moustache_green", "beanie_blue"], actions: ["IDLE", "DRIVE", "LOOK_BACK"] },
    woman_ghost: { variants: ["white_dress", "red_shawl"], actions: ["IDLE", "WAVE", "LOOK_BACK"] },
  },
  backgrounds: ["village_road_night", "roadside_bamboo_night", "car_interior_night"],
  expressions: ["neutral", "scared", "blank", "angry"],
  cameras: ["HOLD", "SLOW_ZOOM_IN", "PAN_LEFT", "PAN_RIGHT", "SHAKE", "FADE_OUT"],
  props: ["old_car"],
} as const;
```

---

## 8. Data model (logical schema)

Entity bertanda **(P1)** tidak dibuat di MVP. Katalog vektor disimpan di repo, bukan di database.

Use UUID primary keys, UTC timestamps, FK and indexes. User-facing times localize to user preference. Store object keys and metadata rather than binary media in PostgreSQL. Monetary values stored as integer micro-USD (BigInt) or equivalent fixed precision, serialized as strings in JSON.

| Entity | Important fields |
|---|---|
| User | id, email unique, passwordHash/session identity, role, createdAt |
| Workspace | id, ownerId, name, createdAt |
| WorkspaceMember | workspaceId, userId, role; unique pair; owner only active in MVP |
| Project | id, workspaceId, title, topic, language, targetDurationMs, width, height, fps, mode, maxCostMicrosUsd, status, approvedScriptRevisionId, createdAt, updatedAt |
| ScriptRevision | id, projectId, revision, text, structuredJson, promptVersion, approvedAt |
| CastMember | id, projectId, castId, characterId, variant; unique projectId + castId |
| Character **(P1)** | id, projectId, stableKey, name |
| CharacterRevision **(P1)** | id, characterId, revision, bibleJson, referenceAssetId, approvedAt |
| Scene | id, projectId, orderIndex, currentRevisionId, archivedAt |
| SceneRevision | id, sceneId, revision, scriptRevisionId, narration, visualMode, specJson (shots), catalogVersion, audioPaddingMs, transitionJson, createdAt; P1: imagePrompt, motionPrompt |
| SceneCharacter **(P1)** | sceneRevisionId, characterRevisionId |
| Asset | id, workspaceId, projectId, kind, objectKey, mimeType, checksum, bytes, width, height, durationMs, state, provider, model, createdAt |
| SceneAsset | sceneRevisionId, assetId, role (reference/image/background/foreground/clip/voice), selected, inputFingerprint |
| CaptionTrack | id, sceneRevisionId, voiceAssetId, revision, tokensJson, styleJson |
| TimelineRevision | id, projectId, revision, sceneOrderJson, timingJson, audioMixJson, captionStyleJson, catalogVersion, compositionVersion, immutable snapshot or references |
| GenerationRun | id, projectId, requestHash, budgetApprovedMicrosUsd, status, createdAt |
| Job | id, runId nullable, projectId, sceneRevisionId nullable, type, inputFingerprint, operationId unique, provider, externalRequestId, state, attempt, progress, errorCode, createdAt, updatedAt |
| UsageLedger | id, workspaceId, projectId, operationId, event (RESERVE/SETTLE/RELEASE/ADJUST), amountMicrosUsd, currency, rateVersion, createdAt |
| Render | id, projectId, timelineRevisionId, jobId, renderConfigJson, state, outputAssetId, thumbnailAssetId, createdAt |
| Outbox **(P2)** | id, eventType, aggregateId, payloadJson, dispatchedAt, attempts |
| WebhookEvent **(P1)** | id, provider, eventKey, receivedAt, sanitizedPayload, processedAt |

**Constraints / query design:** unique revision per parent; scene order unique for active scene list or transactionally renumbered; one selected asset per role/revision (where applicable); unique provider + externalRequestId where present; unique provider + eventKey; ledger dedup constraints by operation and event identity. Index workspace/project, project+status, job+state, scene+revision. Tenant scope checked on all joins and reads. Use transactions for cost reservation, job creation, and state updates. Immutable revisions are used as render input, not mutable current scene data.

**Invalidation rules:**

| Changed | Invalidate / reuse |
|---|---|
| Narration | Voice, alignment/captions, validasi cue, timeline; reuse image/video if visual plan unaffected |
| Shot: latar, aksi, ekspresi, kamera, properti, atau varian pemeran (VECTOR) | Timeline and render only; reuse voice; tanpa biaya AI |
| `cue` shot | Timing shot dihitung ulang dari alignment yang ada; reuse voice |
| Versi katalog | MP4 lama tidak berubah. Render ulang dengan versi katalog berbeda memerlukan preview dan approval baru; worker menolak snapshot yang versinya tidak cocok |
| (P1) Character reference or scene visual prompt | Affected scenes' visual assets and derived clip; reuse voice |
| (P1) Motion prompt / motion mode | Clip/motion settings; keep approved still and voice |
| Order, captions style, music volume | Timeline and render only; reuse underlying media |
| Render config / fps / ratio | New render; regenerate visuals only if incompatible and approved |
| Scene deleted | Remove from future snapshots; preserve referenced exports/assets until retention policy permits GC |

Assets become stale logically relative to new revisions; historical approved exports remain downloadable while retained.

---

## 9. Internal REST API contract

Base URL: /api/v1. Auth via owner session. Validate request DTO, return consistent machine-readable errors. Proposed HTTP status: create 201, read/update 200, async action 202, invalid 400/422, unauthenticated 401, unauthorized 403 or 404 for foreign resource, conflict 409, rate limited 429.

| Method | Path | Purpose |
|---|---|---|
| POST | /auth/login | Owner login |
| POST | /auth/logout | Revoke session |
| GET | /auth/me | Current user |
| GET / POST | /projects | List/create project |
| GET / PATCH / DELETE | /projects/:id | Read, update/archive/delete |
| POST | /projects/:id/script/generate | Script/storyboard draft job |
| PATCH | /projects/:id/script | Save new script revision |
| POST | /projects/:id/script/approve | Approve revision |
| POST | /projects/:id/characters/generate | Generate references (P1) |
| GET / PATCH | /projects/:id/characters/:characterId | Fetch/edit reference revision (P1) |
| POST | /projects/:id/characters/:characterId/approve | Approve reference (P1) |
| GET | /catalog | Katalog vektor dan versinya |
| GET / PUT | /projects/:id/cast | Pemeran dan varian |
| GET / POST | /projects/:id/scenes | List/add scene |
| PATCH / DELETE | /projects/:id/scenes/:sceneId | Update/archive scene |
| PUT | /projects/:id/scenes/order | Transactional reorder |
| POST | /projects/:id/generation/estimate | Estimate planned stages/mode/cost |
| POST | /projects/:id/generation-runs | Start approved planned generation |
| POST | /projects/:id/scenes/:sceneId/generate | Regenerate one stage: voice (P0); image, clip (P1) |
| GET | /projects/:id/assets | List available assets |
| POST | /projects/:id/assets/upload-url | Signed upload; validate owner/key/type/size |
| POST | /projects/:id/assets/:assetId/complete | Validate uploaded bytes and mark READY |
| GET / PUT | /projects/:id/timeline | Read or save timeline revision |
| POST | /projects/:id/renders | Render approved timeline snapshot |
| GET | /projects/:id/renders | Export history |
| GET | /projects/:id/renders/:renderId/download | Signed URL after owner check |
| GET | /projects/:id/usage | Estimated/reserved/charged or unknown cost |
| GET | /jobs/:jobId | Current job status/progress |
| POST | /jobs/:jobId/retry | Retry safe failures |
| POST | /jobs/:jobId/cancel | Request cancellation |
| POST | /webhooks/:provider | Authenticated provider callback (non-user auth) (P1) |

All paid mutation endpoints require an idempotency key header or equivalent stable request key with payload hash. A reused key with changed input returns 409. Version or expected revision checks prevent lost updates. Browser polling (e.g. every 2–5 seconds while jobs active, with backoff) is MVP; SSE is optional P1.

Example create project request:

```json
{
  "title": "Penumpang Terakhir",
  "topic": "Cerita horror fiksi tentang penumpang misterius di jalan desa",
  "language": "id",
  "targetDurationMs": 60000,
  "style": "FLAT_2D_HORROR",
  "voicePresetId": "narrator-id",
  "mode": "VECTOR",
  "aspectRatio": "9:16",
  "maxCostMicrosUsd": "1000000"
}
```

Budget USD 1 above is illustrative configuration only, not a price forecast.

Example accepted job response:

```json
{
  "jobId": "job_uuid",
  "projectId": "project_uuid",
  "status": "QUEUED",
  "stage": "GENERATE_SCRIPT",
  "statusUrl": "/api/v1/jobs/job_uuid"
}
```

Example error:

```json
{
  "code": "BUDGET_EXCEEDED",
  "message": "Estimated cost exceeds the approved project budget.",
  "retryable": false,
  "requestId": "req_uuid"
}
```

Error codes also include CATALOG_ID_UNKNOWN, ACTION_NOT_SUPPORTED, CUE_NOT_FOUND, MISSING_ASSET, PROVIDER_RATE_LIMIT, PROVIDER_UNAVAILABLE, PROVIDER_STATUS_UNKNOWN, INVALID_MODEL_OUTPUT, ASSET_INVALID, STALE_REVISION, RENDER_FAILED, CONTENT_REJECTED, USER_CANCELLED.

---

## 10. Background job design

Queues P0: script, tts, render, cleanup/reconcile. P1 menambah images, video-submit, video-poll, media-ingest. Separate worker concurrency for CPU-heavy renders and provider requests.

```text
Job: QUEUED -> RUNNING -> WAITING_PROVIDER (P1) -> SUCCEEDED
                     |            |     -> FAILED_RETRYABLE / FAILED_FINAL
                     |            |     -> UNKNOWN (reconcile; no blind resubmit)
                     |            |     -> CANCEL_REQUESTED -> CANCELLED / SUCCEEDED
                     +-> FAILED_RETRYABLE -> QUEUED (safe retry)

Project: DRAFT -> SCRIPT_REVIEW -> ASSET_GENERATION (P0: voice only)
      -> EDITING -> RENDERING -> COMPLETED
      (errors and changes can return to appropriate review/edit state;
       run/job records retain all prior outcomes)
```

- On API acceptance: validate versions, auth, budget and caps. In one PostgreSQL transaction create the operation/run and job row (QUEUED) and reserve spend. After commit, enqueue BullMQ with the job row ID as job ID. A sweeper re-enqueues rows still QUEUED after 60 seconds, so a crash between commit and enqueue loses nothing. This replaces a full outbox for one owner; add an outbox at P2 if event volume needs it. Use durable DB dedup even after BullMQ job retention expires [S6–S7].
- Worker locks/claims operation, reads approved input snapshot, checks cancellation, submits once where possible and persists provider request ID. For providers supporting idempotent submission use the same key on safe retry.
- If network error occurs after provider might have accepted but no request ID is known, mark UNKNOWN; reconcile with upstream using supported reference/status/account history or owner review. Never automatically resubmit a potentially charged request without reconciliation or explicit approval.
- (P1) Mulai dengan polling; webhook hanya jika polling terbukti kurang. Poll asynchronously using delayed jobs/backoff (no indefinite worker blocking). Verify webhook signature when provider supports it; otherwise use a secured callback mechanism plus trusted status lookup. Deduplicate events; ignore stale or out-of-order state regressions.
- (P1) On upstream completion, verify/download media, finalize asset, commit status/ledger. If download fails, retry ingest without re-generating the media; URL expiry requires supported retrieval/reconciliation.
- Retry transient network errors, 429 with provider reset, 5xx, using capped exponential backoff+jitter. Default up to 3 safe attempts, configurable. Do not retry invalid prompts, policy violations, invalid authentication, or insufficient balance without action.
- Default initial concurrency: render 1, TTS 2 (P1: image 2, video submit 1); tune using quotas/tests. Limit total concurrent projects and daily spend.
- Cleanup and startup reconciliation find abandoned/stalled jobs, un-enqueued job rows, reserved/unknown costs. Progress derives from actual completed steps, not simulated percentages. Preserve individual failed step and successful peers.

---

## 11. Rendering and media composition

### 11.1 Canonical timeline

Use integer milliseconds for asset/timestamp data, frames for render timeline. For MVP, hard cuts or transitions contained inside each scene (no overlapping audio). Use half-open frame ranges [startFrame, endFrame). Build start/end from cumulative durations using a single rounding convention, so rounding does not drift between scenes. Duration = narration length + approved padding; silent scenes require explicit duration. Total frames = final end frame.

```ts
const fps = 30;
const toFrame = (ms: number) => Math.round(ms * fps / 1000);
// For each scene using cumulative global timing:
const startFrame = toFrame(startMs);
const endFrame = toFrame(endMs);
const durationInFrames = endFrame - startFrame;
```

**Durasi shot.** Awal shot diambil dari timestamp kata pertama `cue`-nya; shot berakhir saat shot berikutnya mulai, dan shot terakhir berakhir di akhir scene. Shot pertama selalu mulai di 0 ms scene. Shot di bawah 1 detik atau di atas 8 detik diberi peringatan. Pencocokan cue (sudah diuji untuk kasus normal, cue tidak ditemukan, urutan salah, dan kata berulang):

```js
const norm = (s) =>
  s.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}\s-]/gu, " ").trim().split(/\s+/);

// Returns the first word index of every shot, or throws with a repairable message.
export function resolveCues(narration, cues) {
  const words = norm(narration);
  let from = 0;
  return cues.map((cue, i) => {
    const c = norm(cue);
    let at = -1;
    for (let w = from; w + c.length <= words.length && at < 0; w++)
      if (c.every((x, k) => x === words[w + k])) at = w;
    if (at < 0) throw new Error(`CUE_NOT_FOUND shot=${i} cue="${cue}"`);
    if (i === 0 && at !== 0) throw new Error("FIRST_CUE_MUST_START_NARRATION");
    from = at + 1;
    return at;
  });
}
```

Token subtitle harus memakai fungsi `norm` yang sama agar indeks kata cocok dengan alignment.

Timeline snapshot includes exact asset IDs/checksums, order, start/end offsets, approved script revision, cast variants, shot specs, catalog version, visual fit, motion parameters, voice path, caption tokens, SFX/music timing, volumes, output config, composition version. Validate positive frame durations and bounds. Convert scene-local caption timestamps to global positions; word highlight appears only during its interval.

### 11.2 Remotion composition

Implement reusable components: VideoRoot, SceneSequence, VectorShot, CharacterRig, Background, Camera, (P1) StillMotion dan AIVideoClip, VoiceTrack, HighlightCaption, MusicBed, SoundEffects. Compose using approved typed props, frame-based motion, interpolation and Sequence. Avoid runtime random movement or network dependency during final render. Cache/resolve assets to worker-local paths with a safe media server or supported local serving strategy. Pin fonts and composition version.

`VectorShot` adalah pemetaan ID katalog ke komponen React. ID tak dikenal melempar error, tidak merender kosong:

```tsx
const Bg = backgrounds[shot.background];
if (!Bg) throw new Error(`CATALOG_ID_UNKNOWN ${shot.background}`);
return (
  <Camera preset={shot.camera}>
    <Bg />
    {shot.characters.map((c) => (
      <CharacterRig key={c.castId} {...cast[c.castId]} {...c} />
    ))}
  </Camera>
);
```

Illustrative deterministic motion untuk gambar diam (P1):

```tsx
const frame = useCurrentFrame();
const { durationInFrames } = useVideoConfig();
const t = Math.min(1, frame / Math.max(1, durationInFrames - 1));
const scale = interpolate(t, [0, 1], [1.0, 1.12]);
return <Img src={imageUrl} style={{
  width: "100%", height: "100%", objectFit: "cover",
  transform: `scale(${scale})`
}} />;
```

For multi-layer parallax, use independent transforms and overscan to avoid exposed edges. Motion presets keep original illustration intact without having AI hallucinate new pixels. For scene-local timing ensure component receives correct scene duration, not entire video duration.

Bundle composition once per deployed version and reuse it across renders. Worker loads the bundle, selects composition with exact input props, then calls `renderMedia()` using the same props [S4]. Remotion Player preview and render should share logic. Use ffmpeg for audio preprocessing/normalization, optional remuxing, and ffprobe for stream/duration/codec validation. Avoid lossy re-encoding unless needed.

### 11.3 Output and QC

| Field | MVP default |
|---|---|
| Resolution | 1080 × 1920 portrait |
| FPS | 30 constant |
| Video format | MP4, H.264, yuv420p |
| Audio | AAC, 48 kHz where supported by render pipeline |
| Duration | Actual timeline, target 30/60 s |
| Captions | Burned-in word highlight |
| Filename | Project slug + render revision + .mp4 |
| Preview | Browser Player or low-resolution proxy if needed |

Validate with ffprobe (streams, width, height, fps, codec, duration & audio). Expected duration tolerance: up to one frame plus reasonable audio/container encoder padding; investigate beyond 100 ms. Check silent/clipped narration as well as visual blank/missing scenes. Upload output, verify final object, generate thumbnail, then mark SUCCESS. Retain intermediate files only until successful upload/failure investigation under cleanup rules.

---

## 12. Cost and commercial strategy

Higgsfield developer API has a different billing arrangement than a web creator subscription [S2]. Do not assume subscription credits or unlimited web plan cover NestJS API usage. Verify account-specific rates and commercial terms for every provider, audio library and Remotion licensing [S5].

### 12.1 Budget model

```text
Estimated AI cost =
  LLM input/output token charges
  + TTS characters or request units
  + (P1) reference images + scene images + planned variants
  + (P1) generated I2V seconds or request units
  + optional alignment / music / upscaling charges

Projected total cost =
  Estimated AI cost + renderer compute + storage/transfer allowance

Reserve estimated provider cost + explicit buffer before a paid operation.
Track actual when provider supplies it; mark UNKNOWN otherwise.
```

Example planning only, video 60 detik:

| Mode | Permintaan AI berbayar |
|---|---|
| VECTOR | 1 naskah + maksimal 2 repair, TTS satu narasi |
| ILLUSTRATED | Di atas + sekitar 12 gambar scene dan gambar referensi |
| HYBRID | Di atas + maksimal 3 klip x 5 detik (15 detik = 25%) |
| FULL_AI | Minimal 12 klip x 5 detik, ditambah pengulangan |

Provider bills generated quantities, not necessarily final trimmed footage. If a hypothetical I2V rate were $0.10/sec, HYBRID clips would cost $1.50 and FULL_AI $6 before regeneration; these are hypothetical examples, not provider quotes. Biaya tersembunyi VECTOR adalah waktu membuat library, bukan API.

**Lisensi Remotion (dicek 23 Desember 2026) [S5]:** gratis untuk perorangan dan organisasi sampai 3 orang, termasuk otomasi dan SaaS komersial. Di atas itu perlu Company License; paket Automators $0,01 per render dengan minimum $100 per bulan. Cek ulang sebelum tim bertambah.

- Require per-project budget approval; display itemized estimate and currency (USD baseline).
- Track reserved/spent/unknown amounts across concurrent jobs. Expensive retry/regeneration is a fresh approved operation unless safe idempotent retry.
- Rate table version stores model, unit (image/second/token/character/request), unit price, currency, verifiedAt. Refresh from official rates or admin configuration; refuse unknown estimates pending explicit config.
- Actual provider cost may be delayed or absent; estimate is never presented as actual. Periodic reconcile to account statement.
- Cache identical approved outputs by a scoped input fingerprint and revision if policy allows; reuse rather than request API again. Multi-tenant cross-project reuse is disabled unless expressly appropriate and permission-safe.
- Include daily cap, account-balance alerts, model concurrency, and feature flag to disable paid generation immediately.

### 12.2 SaaS later

Plans could offer monthly credits, additional top-up, and export quotas. Credits must be ledger-backed, reserved atomically, recredited only under clearly documented success/failure policy, with no claim of unlimited generation. Payment integration (e.g. Midtrans for Indonesia or another suitable processor) evaluated later. Add invoices, billing portal, tenant quotas, risk controls, workspace roles, rate limits, and terms before public launch. Pricing is not decided until pilot usage cost and support effort are measured.

---

## 13. Security, privacy, safety and compliance

- Store provider, R2, DB and JWT secrets server-side via environment/secret manager; never include in NEXT_PUBLIC variables, prompts, browser bundles, error payloads, or logs. Rotate and scope credentials.
- Owner password hash using a vetted password hashing algorithm (e.g. Argon2id), secure session cookie (HttpOnly, Secure in production, appropriate SameSite), CSRF protection for cookie mutations, restrictive CORS and HTTPS.
- Authorize every project/job/asset/render by workspace ownership, including signed-URL issuance and worker processing. For MVP only one creator account; design membership model and cross-tenant negative tests before onboarding others.
- Private R2 bucket with short-lived presigned URLs [S8]. Treat signed URLs as temporary bearer credentials; restrict keys, TTLs, MIME/size and never store signed URLs as durable identifiers. Provider input delivery must last long enough for approved generation, with scoped access.
- Uploads: MIME sniff actual content, size and pixel/duration caps, reject executable or unsupported data; virus/content scan as needed. Use safe server-managed file names/keys. Never run user text or LLM output as shell, JavaScript, SVG markup or FFmpeg command; scene spec hanya data yang dicocokkan ke katalog; pass validated arguments arrays.
- Provider URL ingestion: allowlist trusted hosts from configured providers, block private network addresses, verify redirects and cap transfer size/time. Render environment cannot access arbitrary user-controlled URLs. Isolate media worker filesystem and resource limits.
- Apply input/output content review and provider policies; respect copyright, publicity/voice rights, privacy and consent. No unauthorized impersonation or nonconsensual voice cloning. A fictional horror preset is allowed subject to moderation, not gratuitous graphic content; factual stories need source review. Add human approval before publication and follow synthetic-media disclosure requirements of destination platform.
- Retention proposal: transient provider files 24 hours after successful ingest, failed temporary artifacts up to 7 days, versions/final outputs until user deletion or configured policy. Account for snapshots referencing past assets; do not delete referenced data. Implement owner deletion and backend cleanup, audit usage retention separately. Confirm provider data policies before transmitting sensitive media.
- Keep webhook events and generation logs sanitized. Rate-limit sign-in/generation, audit important mutations, encrypted transport, regular backup and restore test. Validate webhook signatures where supported; use provider status to verify callback results.

---

## 14. Non-functional requirements

| Category | MVP target/constraint |
|---|---|
| Latency | Project CRUD/status p95 <= 500 ms on staging under 1 owner and 5 concurrent requests, excluding external calls; async submission p95 <= 2s subject to DB/queue health |
| Scalability | API and workers independently restartable; one render worker initially; scalable after benchmark |
| Resilience | Recover from crash/un-enqueued jobs; preserve successful assets; no blind duplicate provider charges |
| Performance | Preview proxies/thumbnails/lazy loading; signed direct downloads; avoid full media in API response |
| Consistency | Immutable snapshots, revision checks, deterministic composition settings |
| Resource limits | Proposed upload cap 50 MB/image or audio, 250 MB/video; target max 60s (batas keras timeline 75s), 20 scenes dan 40 shots initial; validate type/duration/dimensions |
| Maintainability | Shared schemas, typed provider adapters, versioned migrations/templates, single repository |
| Accessibility | Labeled editor controls, keyboard navigation, visible focus, accessible error feedback |
| Observability | Correlation IDs, structured status, stage duration, rate limits, unknown requests, spend, render CPU/RAM/disk, provider failures |
| Recovery | Daily DB backup target, periodic restore test; proposed RPO 24h/RTO 4h for personal MVP, subject to chosen hosting |
| Compatibility | Test Chrome/Edge desktop and mobile dashboard; preview/editor desktop first |

---

## 15. Deployment and operations

### Local MVP

1. Scaffold pnpm workspace, NestJS API, Next.js web, Prisma and shared contracts.
2. Use Docker Compose for PostgreSQL and Redis with persistent local volumes; run workers locally. Use fixture assets and mock generation provider before paying for AI.
3. Install pinned compatible Node, Chromium/Remotion, FFmpeg/ffprobe. Test platform prerequisites and verify Remotion license eligibility before deploying automation [S5].
4. Configure separate development R2 bucket or local S3-compatible storage adapter and test direct uploads/downloads. Seed owner via secure CLI or migration command.
5. Integrate real providers one at a time behind feature flags, recording actual invoice rates, limits, and failure modes.

### Production candidate

- Next.js web on Vercel or another frontend platform; NestJS API and queue workers on a persistent VPS/container host. Use managed PostgreSQL/Redis or self-managed with backups/monitoring.
- Dedicated render worker with persistent process, sufficient disk and measured CPU/RAM. Start with benchmark configuration (e.g. 4 vCPU, 8 GB RAM; not a guaranteed requirement). Do not place long-running Chromium/FFmpeg render inside a request-limited serverless function.
- Private R2 for asset persistence. Configure lifecycle rules carefully; render snapshots and output must remain valid while retained.
- CI pipeline: lint, typecheck, unit/integration tests, schema migration checks, fixture render and QA; separate staging/production provider credentials and buckets. Deploy DB migrations safely and monitor queue compatibility for old job versions.
- Health endpoints /health/live and /health/ready; alerts for failed render, queue backlog, unknown provider cost, storage/disk, high latency and budget threshold.

Server configuration keys (example names only; no secrets):

```dotenv
DATABASE_URL=
REDIS_URL=
APP_ORIGIN=
AUTH_SECRET=
ANTHROPIC_API_KEY=
OPENAI_API_KEY=
# P1 only
HIGGSFIELD_API_KEY_ID=
HIGGSFIELD_API_KEY_SECRET=
FAL_KEY=
# P0
ELEVENLABS_API_KEY=
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=
TTS_PROVIDER=mock
LLM_PROVIDER=mock
# P1 only
IMAGE_PROVIDER=mock
VIDEO_PROVIDER=mock
# Worker
RENDER_CONCURRENCY=1
PROJECT_DAILY_SPEND_CAP_MICROS_USD=
```

Validate env configuration at startup; require credentials only for enabled adapters. Frontend uses only public API origin and non-secret settings.

---

## 16. Testing and acceptance criteria

| Test | Expected result |
|---|---|
| E2E mock happy path | Topic -> script -> scene spec -> voice -> preview -> MP4; no paid calls |
| Catalog stills | Satu still per karakter x aksi dan per latar; perubahan piksel tak terduga menggagalkan CI |
| Catalog contract | Setiap ID katalog punya komponen, dan setiap komponen terdaftar |
| Unknown ID / unsupported action | Ditolak sebelum TTS; tidak ada biaya suara |
| Missing asset | Scene ditandai; render ditolak sampai user memilih pengganti |
| Cue resolution | Cue hilang, salah urut, dan kata berulang ditangani sesuai §11.1 |
| Deterministic render | Frame yang sama dari dua render identik |
| E2E real pilot | At least one 30s and one 60s project with real LLM/TTS in VECTOR mode (P1: one hybrid scene using actual I2V adapter) |
| VECTOR mode cost | No image/I2V provider request or ledger reservation; valid MP4 |
| Script schema invalid | Friendly validation, bounded repair, no downstream asset billing |
| (P1) Character reference | Selected character revision linked to all relevant scene requests; user confirms consistency |
| Voice/caption sync | Spot-check word timing and audio; no accidental clipping; captions visible |
| Render QC | 1080x1920, 30fps, H.264/AAC, actual output duration valid, downloadable and playable |
| Per-scene regeneration | Unrelated approved audio (P1: image/clip) asset IDs unchanged; impacted derivatives stale |
| Duplicate request (P1: webhook) | One logical operation and no duplicate ledger charge; no state regression |
| Network timeout after submission | Status UNKNOWN, no blind resubmission; reconcile |
| Provider outage/429 | Retry/backoff or actionable error; other assets preserved |
| Concurrent spend | Transactions refuse operation that exceeds cap; reservation/settlement correct |
| Cancellation mid-generation | No new jobs submit; upstream cancellation best effort; charges transparent |
| Worker restart mid-render | Recover/retry without corrupt result; immutable render snapshot preserved |
| Ownership test | Cannot query other workspace resources or obtain their signed media URLs |
| Upload and remote URL abuse | Malicious file, oversized media, private URL/redirect rejected |
| Snapshot test | Edits during render do not affect existing render; new render gets new revision |
| Privacy/deletion test | Owner deletion removes eligible objects, preserves required audit/retained references |
| UI mobile & accessibility | Dashboard/create/review/download usable and keyboard controls labeled |

Definition of Done P0: all P0 requirements implemented or explicitly deferred/approved; automated smoke tests and above relevant cases pass; real pilot MP4 opens and meets visual/audio review; provider budget and ownership tests pass; deployment/runbook documented; license/commercial use checked.

### 16.1 Rubrik kualitas video

Nilai 1–5 untuk tiap poin. Layak posting jika rata-rata minimal 4 dan tidak ada nilai di bawah 3.

| Poin | Pertanyaan |
|---|---|
| Hook | Apakah 3 detik pertama membuat ingin lanjut menonton? |
| Cerita | Apakah alurnya jelas dan twist-nya terasa? |
| Visual | Apakah gambar rapi, tanpa layer lepas atau bagian terpotong? |
| Tempo | Apakah ada perubahan visual setiap 3–6 detik? |
| Suara | Apakah narasi alami, pelafalan benar, dan musik tidak menutupi? |
| Subtitle | Apakah sinkron, terbaca, dan tidak menutupi karakter? |

### 16.2 First demo content (original example)

Title: **Penumpang Terakhir**, cerita fiksi pendek di jalan desa. Demo ini dipakai untuk G0 dan hanya memakai katalog awal §7.5.

| Scene | Planned duration | Latar | Karakter dan aksi | Kamera |
|---|---:|---|---|---|
| 1 Hook | 5 s | `village_road_night` | `woman_ghost` WAVE di kejauhan | SLOW_ZOOM_IN |
| 2 Setup | 5 s | `village_road_night` | `man_driver` DRIVE, neutral | PAN_RIGHT |
| 3 Discovery | 5 s | `roadside_bamboo_night` | `woman_ghost` IDLE, blank | HOLD |
| 4 Approach | 5 s | `car_interior_night` | `man_driver` DRIVE, scared | SLOW_ZOOM_IN |
| 5 Suspense | 5 s | `car_interior_night` | `man_driver` LOOK_BACK, scared | HOLD |
| 6 Reveal | 5 s | `car_interior_night` | `woman_ghost` IDLE, angry, di kursi belakang | SHAKE |
| 7 Ending | 5 s | `village_road_night` | Jalan kosong | FADE_OUT |

Target demo 35s; final scene lengths follow narration or user correction. Use ambient soundtrack with appropriate rights, and captions. This is an original storyboard direction, not a reconstruction of the TikTok.

---

## 17. Implementation roadmap (indicative solo developer)

Estimates assume one experienced full-stack developer working consistently; actual schedule depends on availability, asset quality, provider accounts, and cost. Do not start all domains at once.

| Sprint | Goal | Tasks | Exit criterion |
|---|---|---|---|
| 0, week 1 | Media mechanics | Monorepo minimal, komposisi Remotion, 1 latar, 1 rig, audio lokal, subtitle | MP4 10 detik dari JSON manual |
| 1, week 2–3 | Vector library | Katalog awal §7.5, still uji, validasi spec | **G0**: demo 35 detik layak posting |
| 2, week 4 | Otomasi CLI | Prompt naskah, validasi/repair, TTS, alignment, cue, mix audio | **G1**: 3 topik menjadi video |
| 3, week 5 | Project & script web | Auth, DB, project CRUD, storyboard revisions, antrean, budget minimal | Storyboard dari topik dapat diedit dan disetujui |
| 4, week 6 | Editor & render | Player, inspector, snapshot, render worker, R2, QC, export | End-to-end VECTOR lewat web |
| 5, week 7–8 | Hardening and pilot | Idempotency, recovery, security, testing, deployment | **G2**: P0 acceptance dan pilot 30/60 detik |
| Later | P1/P2 | ILLUSTRATED, lalu HYBRID, video lebih panjang, template, SaaS | Pilot metrics justify expansion |

Sprint 1 paling tidak pasti karena bergantung pada kemampuan ilustrasi. Batasi waktunya; jika hasil belum layak di akhir minggu 3, putuskan antara memakai ilustrator, membeli aset berlisensi, atau memajukan ILLUSTRATED. Budget boundary minimal wajib ada sebelum pemanggilan berbayar pertama, termasuk di CLI (batas jumlah karakter TTS per run).

### Backlog for initial coding agent

1. Initialize pnpm workspace with `catalog`, `video`, `contracts`, `cli`; README and .env.example.
2. Render a 10-second MP4 from handwritten JSON, one background, one rig, local audio, highlighted captions.
3. Build the starter catalog and still tests; render the 35-second demo. **Stop for G0 review.**
4. Add scene spec Zod schema, catalog checks, `resolveCues`, and tests.
5. Add LLM script adapter with bounded repair, plus mock adapter.
6. Add TTS adapter with timing, caption tokens, audio mix. Expose as one CLI command. **Stop for G1 review.**
7. Define database schema/migrations; seed owner; Project API and dashboard.
8. Add queue, sweeper, idempotency, usage ledger, budget checks.
9. Add storyboard editor, cast page, Player preview.
10. Add snapshot, render worker, R2, QC, export history.
11. Run staging pilot and deployment checklist; measure quality and costs. **G2 review.**
12. P1: image adapter and reference workflow, then one I2V adapter with asynchronous reconciliation.

---

## 18. Risks, decisions and open questions

| Risk | Mitigation |
|---|---|
| Library terlalu kecil sehingga video terlihat mirip | Varian warna/kostum, variasi kamera, tambah aset dari data `missingAssets` |
| Rig atau latar terlihat amatir | Gate G0 sebelum web, rubrik §16.1, opsi ilustrator atau ILLUSTRATED |
| LLM memilih ID salah atau adegan monoton | Katalog dalam prompt, validasi, repair terbatas, aturan variasi shot |
| (P1) Character inconsistency across scenes | Approved reference revisions, reference input, fixed style bible, manual review and per-scene regeneration |
| (P1) I2V expense, quota or API availability | VECTOR default for simple scenes, budget approvals, one tested adapter, capability-based alternative with user approval |
| (P1) AI motion distortion | Short complex clips, reference-preservation prompt, quality review, fallback to programmatic motion |
| Subtitle mismatch | Actual TTS alignment, text normalization, fallback alignment, sample QC and manual correction |
| Worker/renderer memory and disk | Dedicated worker, capped concurrency, monitor, cleanup and benchmark |
| Duplicate paid calls | Durable operation IDs, sweeper, reconciliation instead of blind retry |
| Provider feature/model changes | Adapter contracts, configured model ID and rate versions, smoke tests |
| Licensing / synthetic-media disclosure | Check provider commercial terms, Remotion license, audio/image rights and platform rules before public launch |
| Overbuilding SaaS before product works | Single owner first, simple timeline, measure economics before team and payments |

**Decisions proposed without explicit user confirmation:** Next.js/NestJS/Prisma as stack, 9:16 / 30 fps, personal owner-first MVP, 30/60s initial targets, original 2D horror preset, VECTOR sebagai mode default dan I2V ditunda ke P1, gate G0–G2, sweeper sebagai pengganti outbox di MVP, Markdown PRD as implementation brief, cloud media APIs rather than self-hosted models. All can be revised.

**Open decisions before production:** siapa yang menggambar library (sendiri dibantu AI, ilustrator, atau aset berlisensi); LLM yang dipakai; maximum daily/monthly budget; provider account/rate and chosen model; voice license/language; hosting budget and retention; desired output length including 120–180s; name and branding; whether multi-user SaaS is a real business requirement. Exact costs, generation speed, quality consistency, and production capacity must be verified in a pilot.

---

## 19. References for implementation

Official documentation reviewed on 23 December 2026 where relevant. These are integration starting points, not evidence that the product has already been implemented or that every account has access.

- **S1 — Higgsfield API:** https://docs.higgsfield.ai/docs — authenticated asynchronous submission, result polling and webhook.
- **S2 — Higgsfield API onboarding/billing:** https://higgsfield.ai/creator-hub/help-center/integrations/what-is-the-higgsfield-api — developer API and site plan billing are separate.
- **S3 — ElevenLabs TTS timing:** https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps — audio with character timing.
- **S11 — ElevenLabs request stitching:** https://elevenlabs.io/docs/developer-guides/how-to-use-request-stitching — kesinambungan intonasi antarpotongan.
- **S4 — Remotion renderer:** https://www.remotion.dev/docs/renderer/render-media — programmatic rendering with composition and input props.
- **S5 — Remotion license:** https://www.remotion.dev/docs/license/pricing — review eligibility and commercial automation terms.
- **S6 — BullMQ idempotency:** https://docs.bullmq.io/patterns/idempotent-jobs — safe retry/atomic job design.
- **S7 — BullMQ job IDs:** https://docs.bullmq.io/guide/jobs/job-ids — unique IDs and limitations of dedup after removal.
- **S8 — Cloudflare R2 presigned URLs:** https://developers.cloudflare.com/r2/api/s3/presigned-urls/ — scoped temporary object access.
- **S9 — OpenAI structured outputs:** https://developers.openai.com/api/docs/guides/structured-outputs — schema-based LLM output, still validate refusals/business rules.
- **S10 — Example fal Kling I2V API:** https://fal.ai/models/fal-ai/kling-video/v2.5-turbo/standard/image-to-video/api — alternative adapter; verify active model before choosing.

---

**Next milestone:** G0, yaitu demo "Penumpang Terakhir" 35 detik dari JSON manual dan katalog awal. Setelah itu G1 lewat CLI, baru aplikasi web. Only then expand scope from personal creator studio toward a fully automated SaaS.

---

## 20. Changelog v1.0 ke v1.1

| Area | v1.0 | v1.1 | Alasan |
|---|---|---|---|
| Mode default | HYBRID (gambar AI + I2V) | VECTOR | Mendekati gaya referensi, konsisten, tanpa biaya gambar/video |
| Economy | Gambar AI + pan/zoom, P0 | Menjadi ILLUSTRATED, P1 | Hanya menggerakkan gambar diam, bukan karakter |
| Higgsfield/fal | P0 | P1 | Tidak diperlukan untuk membuktikan produk |
| Konsistensi karakter | Reference image | Rig yang sama + varian | Konsistensi dijamin struktur |
| Scene | Satu gambar per scene | 1–3 shot dengan `cue` | Tempo referensi sekitar 5 detik per shot |
| Urutan kerja | Aplikasi dulu, render di minggu 5 | Video dulu (G0, G1), lalu web | Risiko terbesar adalah mutu visual |
| Outbox dan webhook | P0 | P2 dan P1; MVP memakai sweeper | Cukup untuk satu owner |
| Demo | 2 dari 7 scene I2V (29% durasi) | Tanpa I2V | Versi lama melanggar batas 25% miliknya sendiri |
| Durasi | Batas 60 detik, tetapi durasi mengikuti audio | Target lunak 60, batas keras 75 | Narasi sedikit lewat target tidak lagi otomatis ditolak |
| Lisensi Remotion | Perlu dicek | Ketentuan dicatat di §12.1 | Sudah diperiksa |

Bagian keamanan, budget, idempotency, snapshot, dan QC dari v1.0 dipertahankan.
