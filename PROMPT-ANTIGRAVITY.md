# Prompt Antigravity — Proyek Muse Multi Akun

> Tempel prompt ini ke Antigravity setelah membuka folder proyek ini
> (`Downloads\muse-multi-akun (1)\muse-multi-akun`) sebagai project.
> File ini juga tersimpan di repo GitHub: icamyahaha-hue/muse-multi-akun.

## Yang kamu kerjakan

**Muse Multi Akun v0.9.2** — aplikasi desktop Windows (Electron + JavaScript,
Bahasa Indonesia) untuk membuka banyak akun Muse (muse.ai) sekaligus, plus
grup antar akun. Dibuat khusus untuk Hisyam (pemilik laptop ini).

## Aturan keras (jangan dilanggar)

1. **Hanya lewat "pintu depan".** Semua interaksi dengan muse.ai dilakukan
   dengan mengetik ke kolom chat dan mengklik tombol di halaman web — persis
   seperti manusia. JANGAN PERNAH menyadap/meniru protokol internal Muse
   (GraphQL/WebSocket), JANGAN impor cookie, JANGAN pakai relay/API pihak ketiga.
2. **Kuota tetap per akun.** Grup adalah alat kerja sama antar akun, bukan
   cara menggabungkan atau mengakali kuota.
3. **Sesi login tiap akun terpisah** lewat partition Electron
   (`persist:<id akun>`). Jangan mencampur sesi antar akun.
4. **Data lokal saja** (daftar akun & grup di `%APPDATA%\muse-multi-akun`).
   Tidak ada server perantara, tidak ada data yang dikirim ke mana pun.
5. **Jangan ubah tema default** (gelap #141613, teks #F4F1EA, aksen #F5B700)
   tanpa diminta — itu branding Hisyam. Pemilih tema sudah ada di dashboard.

## Struktur proyek

| File | Isi |
| --- | --- |
| `src/main.js` | Proses utama: jendela dashboard + jendela akun, IPC, logika grup |
| `src/inject.js` | Skrip suntik ke halaman muse.ai (kirim prompt, baca balasan) |
| `src/store.js` | Simpan daftar akun, grup, & pengaturan tampilan (JSON) |
| `src/preload-dashboard.js` | Jembatan aman dashboard ↔ proses utama |
| `renderer/` | Dashboard: index.html + styles.css + renderer.js |
| `update.bat` | Update sekali klik: unduh versi terbaru dari GitHub, timpa folder, jalankan |
| `SPEK-RUANG-OBROLAN-V0.2.md` | Spek mode relay antar akun (BELUM dibangun) |

## Cara menjalankan & membangun

```
npm install   (sekali saja; tidak perlu diulang bila dependensi tidak berubah)
npm start     (menjalankan aplikasi dari kode sumber)
npm run dist  (membuat .exe; lihat catatan di bawah)
```

- **Menjalankan yang benar:** dari folder DALAM `muse-multi-akun`
  (yang berisi `package.json`), bukan folder luar `muse-multi-akun (1)`.
- **`npm run dist` — masalah yang diketahui:** langkah terakhir (pembuat
  installer NSIS) gagal di laptop ini karena Windows menolak membuat symbolic
  link saat mengekstrak `winCodeSign` ("A required privilege is not held by
  the client"). Itu BUKAN kegagalan total: file
  `dist\win-unpacked\Muse Multi Akun.exe` sudah jadi dan bisa langsung
  dipakai (klik dua kali, atau buat shortcut Desktop). Solusi installer
  penuh: aktifkan Developer Mode di Windows, lalu jalankan `npm run dist` lagi.
- **Setelah mengubah kode:** jalankan `npm run dist` lagi supaya `.exe`
  di `dist\win-unpacked\` ikut baru — `update.bat` hanya memperbarui folder
  sumber, bukan `.exe`-nya.

## Fitur yang sudah jalan (v0.9.2)

- Akun: tambah (maks 10), buka, ganti nama, hapus. Jendela akun dibuat
  **terlihat tapi di luar layar** (off-screen) saat grup bekerja — jangan
  diubah jadi `show: false`, karena halaman muse.ai berhenti di status
  "Still sending" bila jendelanya benar-benar disembunyikan (ditemukan saat
  tes v0.9). Jendela hanya pindah ke tengah layar saat "Buka akun" diklik
  atau saat login dibutuhkan.
- Grup Paralel + Review, **Otak Utama** (akun yang ditunjuk tidak menjawab
  langsung; ia menerima semua balasan anggota lalu merangkum/mengulas,
  tampil berbingkai Saffron), tag **@nama** (ketik `@Akun 2` → hanya akun
  itu yang menjawab), pemilih tema + warna aksen (default gelap).
- Ruangan grup gaya chat: gelembung kanan Saffron untuk Hisyam, gelembung
  kiri nama+warna untuk tiap akun, indikator "sedang menjawab…", tombol
  Berhenti, input menempel di bawah.
- Grup mengirim prompt dengan berusaha membuka chat BARU dulu, supaya tidak
  menimpa percakapan pribadi yang sedang terbuka.
- Ekstraksi balasan: tertarget ke kolom percakapan (gelembung prompt →
  blok-blok setelahnya), cadangan selisih teks halaman, baris-baris
  antarmuka di ujung balasan dibuang, dan aplikasi menunggu selama halaman
  masih bilang "Still sending".

## Riwayat perbaikan penting (jangan diulang kesalahannya)

- **v0.8 → v0.9:** panel menampilkan teks antarmuka ("Still sending /
  Message / Muse / Idle") sebagai balasan. Perbaikan: buang baris chrome
  + tunggu selama "Still sending".
- **v0.9 → v0.9.1:** "Still sending" tetap muncul sampai jendela akun
  dibuka manual. Penyebab: jendela `show: false` membuat halaman berhenti.
  Perbaikan: jendela off-screen (terlihat, di luar layar).
- **v0.9.1 → v0.9.2:** pesan sudah TERKETIK tapi tidak TERKIRIM (terutama
  pesan panjang Otak Utama). Penyebab: pengetikan programatik hanya mengubah
  teks di DOM, state internal aplikasi tidak ikut → tombol kirim tetap
  nonaktif. Perbaikan di `src/inject.js` (`buildSendScript`): mengetik
  dengan `InputEvent`, memeriksa tombol kirim aktif/tidak, mencoba 3 cara
  kirim (klik tombol, submit form, Enter), dan menganggap berhasil hanya
  bila kolom kosong lagi ATAU prompt muncul sebagai gelembung. `src/main.js`
  (`askAccount`) juga memverifikasi prompt muncul di halaman dalam 6 detik,
  kalau tidak, langsung status gagal (tidak digantung 3 menit).
- **Jangan pin ikon Electron polos ke taskbar** — pin hasil pin taskbar dari
  aplikasi yang dijalankan via `npm start` akan membuka halaman awal
  Electron kosong. Yang benar di-pin: shortcut dari
  `dist\win-unpacked\Muse Multi Akun.exe`.

## Tugas sekarang

1. Minta Hisyam menunjukkan error terakhir yang ia temui (ia bilang
   "tetep error" saat menjalankan `update.bat` / proses update). Baca pesan
   errornya, perbaiki akar masalahnya di file yang relevan.
2. Verifikasi perbaikan v0.9.2: jalankan aplikasi, kirim satu pesan ke grup
   yang Otak Utamanya Akun 1, pastikan pesan Otak Utama TERKIRIM (bukan
   hanya terketik) dan balasan Akun 2 muncul di panel tanpa membuka kartu
   akunnya.
3. Setelah perbaikan terverifikasi, dorong perubahan ke GitHub
   (repo `icamyahaha-hue/muse-multi-akun`, branch `main`) dengan commit
   message `Muse Multi Akun vX.Y.Z — <ringkasan perubahan>`, dan naikkan
   nomor versi di `package.json` (format `"version":"X.Y.Z"`, tanpa spasi
   setelah titik dua — file ini minified satu baris).

## Yang BELUM dibangun (jangan dikerjakan tanpa diminta)

- Mode **Ruang Obrolan** (relay: jawaban akun A diteruskan otomatis jadi
  pesan buat akun B, giliran ketat, batas putaran, jobdesk per akun).
  Spek lengkap ada di `SPEK-RUANG-OBROLAN-V0.2.md` — baca dulu sebelum
  membangun, dan tanyakan Hisyam sebelum mulai.
- Kirim foto/video ke akun, balasan komentar sekali ketuk, jadwal upload
  otomatis — itu fitur aplikasi lain (Muse Talk), sengaja tidak diadopsi.
