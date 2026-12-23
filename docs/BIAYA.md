# Biaya untuk 1 proyek: 10 karakter dan 10 video

Tarif dicek 23 Desember 2026, dalam US$, belum termasuk pajak. Semua angka pemakaian adalah perkiraan; belum ada panggilan berbayar yang pernah dijalankan.

## Ringkasan

| | Normal | Banyak revisi |
|---|---|---|
| Nilai pemakaian | $1,71 | $3,80 |
| **Yang dibayar bulan itu** | **sekitar $7** | **sekitar $9** |

Yang dibayar lebih besar karena ElevenLabs berlangganan $6 per bulan, walaupun kuotanya tidak habis.

## Yang berbayar

| Layanan | Untuk | Cara bayar | Normal | Banyak revisi |
|---|---|---|---|---|
| Claude API (Sonnet 5.6) | 10 naskah | Isi saldo, minimal $5 | $0,38 | $1,14 |
| OpenAI API (gpt-image-2.5-flare) | 10 karakter, masing-masing 4 ekspresi | Isi saldo | $0,69 | $1,38 |
| ElevenLabs (v4) | Narator 10 video | Langganan Starter, $6 per bulan | $0,64 | $1,28 |
| **Total pemakaian** | | | **$1,71** | **$3,80** |

"Banyak revisi" berarti tiap naskah dibuat 3 kali, dan semua suara serta gambar dibuat 2 kali.

Saat ini baru gambar karakter yang tersambung ke layanan berbayar. Naskah dan suara ElevenLabs belum dibuat, jadi belum menimbulkan biaya.

## Yang gratis

| Komponen | Syarat |
|---|---|
| Render MP4 | Di komputer sendiri |
| Remotion | Perorangan atau perusahaan sampai 3 orang. Di atas itu perlu lisensi berbayar |
| Karakter vektor, latar, dan gerakan | Sudah ada di kode |
| PostgreSQL dan Redis | Dipasang di komputer sendiri |
| Cloudflare R2 | Sampai 10 GB. Belum dipakai |
| Suara kloning lokal | Hanya layak untuk narasi Inggris |

## Cara menghitung

| Item | Asumsi | Perhitungan | Hasil |
|---|---|---|---|
| 1 naskah | 4.000 token masuk, 3.000 token keluar | 4.000 × $2/juta + 3.000 × $10/juta | $0,038 |
| 1 narasi | Video 60 detik, 800 karakter huruf | 800 × $0,08/1.000 | $0,064 |
| 1 gambar netral | 1024×1536, kualitas medium | $0,0103 + teks $0,001 | $0,011 |
| 1 ekspresi | Gambar referensi sekitar 1.000 token | $0,0113 + 1.000 × $8/juta | $0,019 |
| 1 karakter lengkap | 1 netral + 3 ekspresi | $0,011 + 3 × $0,019 | $0,069 |

Paling tidak pasti: jumlah token naskah dan token gambar referensi. Ganti dengan angka dari dashboard setelah pemakaian pertama.

## Kalau jumlahnya berubah

Dengan pemakaian normal:

- **Tambah 1 video:** sekitar $0,10
- **Tambah 1 karakter lengkap:** sekitar $0,07
- **Karakter lama dipakai di video baru:** $0

Kuota Starter 30.000 kredit cukup untuk sekitar 37 narasi per bulan, atau 18 kalau semuanya dibuat dua kali. Setelah itu perlu top-up atau paket Creator, $22 per bulan.

## Batas aplikasi yang perlu disesuaikan

- **Jatah gambar harian.** 10 karakter lengkap butuh 40 gambar, sedangkan bawaannya 20 per hari. Bagi menjadi 2 hari, atau isi `IMAGE_DAILY_LIMIT=40` di `apps/web/.env.local`.
- **Batas biaya proyek.** Proyek contoh dibatasi $1. Untuk skenario ini isi $5 saat membuat proyek.
- **Satu proyek di aplikasi baru berisi satu video.** Untuk 10 video, buat 10 proyek. Karakter tersimpan bisa dipilih di semuanya tanpa bayar lagi.

## Biaya yang mungkin muncul nanti

| Kebutuhan | Kapan |
|---|---|
| Server (VPS) dan domain | Aplikasi di-online-kan |
| Gambar pose, sekitar $0,02 per pose | Tokoh AI perlu melambai atau menyetir. Fiturnya belum ada |
| Klip video AI (Higgsfield atau fal) | Mode video AI dipakai. Tarif belum dicek |

## Mencegah tagihan membengkak

1. Pasang batas pengeluaran di dashboard Claude, OpenAI, dan ElevenLabs.
2. Selesaikan naskah dulu, baru buat suara. Mengubah kalimat berarti membayar suara scene itu lagi.
3. Buat hanya ekspresi yang bertanda "Dipakai di cerita".

## Sumber tarif

[Claude](https://platform.claude.com/docs/en/about-claude/pricing), [OpenAI gambar](https://developers.openai.com/api/docs/guides/image-generation), [OpenAI token](https://developers.openai.com/api/docs/pricing), [ElevenLabs API](https://elevenlabs.io/pricing/api), [paket ElevenLabs](https://elevenlabs.io/pricing), [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/), [Remotion](https://www.remotion.dev/docs/license/pricing)
