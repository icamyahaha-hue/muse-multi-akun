# Muse Multi Akun (v0.9.1)

Satu aplikasi Windows untuk membuka **banyak akun Muse (muse.ai)** sekaligus —
tiap akun login sendiri-sendiri dan tidak saling menimpa — plus **grup antar akun**
(mode Paralel dan Review). Antarmuka full Bahasa Indonesia.

Dibangun khusus untuk Hisyam. Bukan aplikasi resmi Muse.

## Cara kerja (dan kenapa ini jalur aman)

- Tiap akun memakai **partition sesi Electron sendiri** (`persist:<id akun>`):
  cookie, cache, dan login tiap akun terpisah total, persis prinsip profil browser.
- **Tidak ada** impor cookie, **tidak ada** penyadapan protokol internal Muse,
  **tidak ada** relay/API pihak ketiga. Grup bekerja lewat "pintu depan":
  aplikasi mengetik prompt ke kolom chat muse.ai tiap akun dan mengklik kirim,
  sama seperti yang dilakukan manusia — hanya saja otomatis dan serentak.
- Semua data (daftar akun, grup, sesi login) tersimpan **lokal** di
  `%APPDATA%\muse-multi-akun` di laptopmu. Tidak ada server perantara.

## Menjalankan dari kode sumber (di laptop Windows)

Syarat: Node.js 18+ (sudah ada di laptopmu dari proyek Remotion/Antigravity).

```
npm install
npm start
```

## Update sekali klik (tanpa download manual)

1. Salin file `update.bat` ke folder LUAR: `Downloads\muse-multi-akun (1)\update.bat`
   (bukan ke dalam folder `muse-multi-akun`).
2. Setiap ada versi baru: tutup dulu aplikasinya, lalu klik dua kali `update.bat`.
   Dia mengunduh versi terbaru dari repo GitHub ini, menimpa folder aplikasi,
   lalu menjalankan lagi. Tidak perlu `npm install` bila dependensi tidak berubah.

Repo: https://github.com/icamyahaha-hue/muse-multi-akun

## Membuat installer .exe (opsional)

```
npm run dist
```

Hasilnya ada di folder `dist/` (installer NSIS). Installer tidak ditandatangani
sertifikat berbayar, jadi Windows SmartScreen akan muncul saat pertama dipasang:
klik **Info selengkapnya → Jalankan saja**.

## Cara pakai

1. **Tambah akun** — tulis nama bebas (mis. "Utama"), klik "+ Tambah akun".
   Jendela Muse terbuka; login seperti biasa. Ulangi untuk akun lain (maks 10).
2. **Pindah akun** — klik "Buka" di kartu akunnya. Semua akun bisa terbuka
   bersamaan, masing-masing di jendelanya sendiri.
3. **Buat grup** — isi nama grup, pilih mode, centang minimal 2 akun, simpan.
   Kamu juga bisa menunjuk satu anggota sebagai **Otak Utama**.
   - **Paralel**: semua anggota menjawab pertanyaan yang sama; semua balasan
     tampil di panel ruangan grup.
   - **Review**: jawaban diulas — oleh Otak Utama bila ada; tanpa Otak Utama,
     anggota kedua mengulas jawaban anggota pertama.
   - **Otak Utama**: akun yang ditunjuk tidak menjawab langsung. Ia menerima
     semua balasan anggota, lalu merangkum + mengambil kesimpulan akhir
     (Paralel) atau mengulas semuanya (Review). Hasilnya tampil berbingkai
     Saffron di panel. Cocok untuk akun utamamu.
4. **Buka ruangan grup** — tulis pesan, klik "Kirim ke grup". Akun-akun bekerja
   **di latar belakang**: jendela Muse mereka tidak muncul sama sekali, yang
   tampil di panel hanya isi balasannya. Jendela akun hanya muncul bila kamu
   klik "Buka akun" (atau saat akun perlu login). Akun yang selesai menjawab
   juga ditandai **"Balasan baru"** di kartu akunnya + notifikasi Windows
   sampai jendelanya kamu buka.

## Batasan jujur

- **Pengiriman prompt itu best-effort.** Ia bekerja lewat tampilan halaman
  muse.ai. Kalau Muse mengubah tampilan halamannya, skrip suntik di
  `src/inject.js` mungkin perlu disesuaikan. Aplikasi pemindah akunnya
  sendiri tidak terpengaruh.
- **Isi balasan diekstrak dari kolom percakapan** (elemen yang berisi bubble
  prompt-mu, lalu blok-blok setelahnya), dengan selisih teks halaman sebagai
  cadangan; baris-baris antarmuka di ujung balasan dibuang. Balasan dianggap
  selesai saat teks berhenti bertumbuh dan halaman tidak lagi bilang
  "Still sending"; batas tunggu 3 menit per akun. Anggota grup diproses
  **bergantian**, bukan serentak, supaya ekstraksinya bersih.
- **Kuota tetap per akun.** Grup ini alat kerja sama antar akunmu, bukan cara
  menggabungkan atau mengakali kuota.
- Mode **Estafet (A2A)** belum ada — menyusul setelah Paralel + Review stabil.
- Tiap jendela akun memakai RAM seperti satu tab browser Chromium (±80–150 MB).

## Struktur proyek

| File | Isi |
| --- | --- |
| `src/main.js` | Proses utama: jendela dashboard + jendela akun, IPC, logika grup |
| `src/store.js` | Simpan daftar akun & grup (JSON di userData) |
| `src/inject.js` | Skrip suntik ke halaman muse.ai (kirim prompt, baca balasan) |
| `src/preload-dashboard.js` | Jembatan aman dashboard ↔ proses utama |
| `renderer/` | Dashboard: index.html + styles.css + renderer.js |
