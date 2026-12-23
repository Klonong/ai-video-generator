# Suara narator lokal

Adapter untuk [Real-Time-Voice-Cloning](https://github.com/CorentinJ/Real-Time-Voice-Cloning) (MIT). Berjalan di CPU, tanpa API berbayar.

**Batasan:** modelnya hanya dilatih bahasa Inggris. Narasi Indonesia tetap menghasilkan audio, tetapi pelafalannya salah. Keluaran model 16 kHz, di bawah kualitas layanan TTS masa kini.

## Pasang (PowerShell, dari folder ini)

```powershell
git clone --depth 1 https://github.com/CorentinJ/Real-Time-Voice-Cloning.git rtvc
py -3 -m venv .uv
.uv\Scripts\python -m pip install uv
$env:UV_PYTHON_INSTALL_DIR = "$PWD\.uv\python"; $env:UV_CACHE_DIR = "$PWD\.uv\cache"
cd rtvc
..\.uv\Scripts\uv sync --extra cpu --no-install-package visdom --no-install-package pyqt5 --no-install-package pyqt5-qt5 --no-install-package pyqt5-sip --no-install-package umap-learn --no-install-package sounddevice --no-install-package webrtcvad
```

Paket yang dilewati hanya untuk training, GUI, dan pembersihan derau. Model (sekitar 440 MB) diunduh saat pertama dipakai.

## Memakai suara sendiri

1. Rekam 10 sampai 20 detik suara Anda berbicara jelas, tanpa musik. Simpan di `voices/`, misalnya `voices/saya.wav`.
2. Buat `voices/saya.json`:

   ```json
   { "name": "Suara saya", "file": "saya.wav", "owner": "Nama pemilik suara", "consent": true }
   ```

3. Dari `apps/web`:

   ```powershell
   npm run render -- specs/penumpang-terakhir.en.json --voice ../../services/voice/voices/saya.json
   ```

Hanya pakai suara sendiri atau suara yang pemiliknya sudah memberi izin. Profil tanpa `owner` dan `consent: true` ditolak. Isi `voices/` tidak ikut ke git, kecuali profil contoh.
