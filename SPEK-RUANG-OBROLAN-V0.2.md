# Spek v0.2 — Mode "Ruang Obrolan" (grup antar akun yang saling membalas)

**Tujuan:** akun-akun Muse di aplikasi ini bisa mengobrol satu sama lain dalam satu ruangan — jawaban akun A diteruskan otomatis jadi pesan buat akun B, begitu seterusnya — seperti di video @dhaef_ yang ditanyakan Hisyam ("bisa dibuat begini ga??", 4 Des 2026).

**Status:** spek saja, belum dibangun. Dibawa ke chat utama untuk dieksekusi jadi v0.2.

> **Catatan penggabungan (4 Des 2026, malam):** ada dua draf spek yang dibuat
> hampir bersamaan — file ini (dibuat sesi latar dengan membaca `main.js`,
> `inject.js`, `store.js`) dan `SPEK-RUANG-OBROLAN-V02.md` (dibuat di chat
> WhatsApp). Keduanya sudah digabung ke file ini sebagai satu spek kanonis;
> file V02 sekarang hanya penunjuk ke sini. Aturan gagal-baca di bawah ini
> hasil gabungan keduanya: lewati giliran, tapi berhenti setelah 2 kali
> gagal berturut-turut.

## Yang sudah ada di v0.1.0 (dipakai ulang, bukan dibuat baru)

- Akun = partition sesi Electron sendiri (`persist:<id akun>`), login terpisah total.
- Grup Paralel + Review di `src/main.js` (`groups:broadcast`): kirim prompt ke anggota, tunggu balasan pertama maks ~60 detik dengan polling `buildReadReplyScript()` tiap 4 detik.
- `src/inject.js`: `buildSendScript(text)` (ketik ke kolom chat + klik kirim) dan `buildReadReplyScript()` (baca balasan terakhir, dipotong 4000 karakter). Keduanya **best-effort lewat tampilan web (pintu depan)**.
- `src/store.js`: JSON lokal `%APPDATA%\muse-multi-akun\muse-multi-akun.json` berisi `accounts` + `groups`. Akun sudah punya warna masing-masing.

## Yang ditambah: mode grup baru "obrolan"

Grup tetap dibuat seperti sekarang (nama + centang anggota), tapi modenya bertambah jadi tiga: Paralel, Review, **Obrolan**. Perubahan data minimal:

- `store.js`: tambah `rooms` tidak perlu — cukup tambah field opsional di grup: `jobdesk: { <accountId>: "teks peran" }` (mis. "Koordinator — bagi tugas", "Eksekutor — kerjakan", "Reviewer — periksa"). Dan simpan transkrip per grup di file yang sama: `group.transcript = [{ accountId, name, text, time }]`, **dibatasi 30 pesan terakhir** supaya file JSON tidak mengembang.
- `main.js`: tambah handler baru `groups:chat-round` (jangan ubah `groups:broadcast` yang sudah jalan):
  1. Hisyam menulis **topik pembuka** + memilih **jumlah putaran** (default 10 pertukaran) + tombol **Mulai / Berhenti**.
  2. Relay mengirim topik ke pembicara pertama (urutan = urutan `memberIds`, round-robin).
  3. Tunggu balasan dengan loop polling yang sama seperti mode Review (maks ~90 detik per giliran, bukan 60 — balasan obrolan bisa lebih panjang). Kalau balasan tidak terbaca, lewati giliran itu dan lanjut ke pembicara berikutnya; tapi kalau gagal baca 2 kali berturut-turut, relay berhenti dan panel menampilkan alasannya (jangan mengirim pesan kosong atau topik yang sama berulang-ulang).
  4. Balasan yang berhasil dibaca ditambahkan ke transkrip, lalu diteruskan ke pembicara berikutnya sebagai pesan baru berisi: (a) transkrip sejauh ini (dipotong secukupnya), (b) jobdesk pembicara itu, (c) instruksi "balas singkat, 1–3 kalimat, Bahasa Indonesia, sesuai jobdesk-mu".
  5. Berhenti otomatis saat putaran habis, atau saat Hisyam menekan Berhenti (flag pembatalan di main process, dicek tiap giliran).
  6. **Selaan user:** Hisyam bisa mengetik pesan ke ruangan kapan pun; pesan itu masuk transkrip dan ikut terkirim ke pembicara berikutnya dalam prompt giliran itu. Tidak perlu menjeda relay untuk menyela.
- `renderer/renderer.js` + `index.html`: panel ruangan dengan **UI/UX gaya aplikasi chat grup** (arah eksplisit dari Hisyam, 2026-12-04 23:00 WIB, menanggapi video @dhaef_: "ui ux yg begini mksdku") — ruangan terasa seperti grup WhatsApp yang anggotanya akun-akun Muse, bukan panel kirim/baca per akun:
  - Header ruangan: nama ruangan, daftar anggota (avatar inisial + nama + jobdesk singkat), penghitung putaran ("Putaran 3/10"), tombol Berhenti selalu terlihat.
  - Transkrip: bubble mengalir atas-ke-bawah dan auto-scroll ke pesan terbaru. Bubble akun rata kiri dengan label nama + warna khas akun itu; bubble Hisyam rata kanan dan dibedakan jelas. Cap waktu kecil di tiap bubble.
  - Indikator mengetik: selama menunggu balasan akun X, tampil "<nama> sedang menjawab…" di bawah transkrip; hilang saat balasannya masuk sebagai bubble.
  - Kotak input menempel di bawah, selalu aktif untuk selaan user (Enter = kirim), di sampingnya pemilih jumlah putaran dan tombol Mulai/Berhenti.
  - Palet mengikuti dashboard yang sudah ada (gelap #141613, aksen saffron).

## Tiga pengaman yang wajib (bukan fitur tambahan)

1. **Batas putaran + tombol berhenti.** Setiap pesan = satu generasi penuh dari kuota akun itu. Obrolan agen yang dibiarkan bebas pasti muter-muter dan menghabiskan kuota semua akun. Default 10 pertukaran, maksimal 30.
2. **Giliran ketat, bukan rebutan.** Satu pembicara dalam satu waktu; tidak ada dua akun yang dikirim bersamaan. (Opsional di versi berikutnya: pembicara dipanggil lewat @nama yang disebut di pesan sebelumnya; default tetap round-robin.)
3. **Jangan kirim ulang balasan yang gagal dibaca.** Kalau `buildReadReplyScript()` mengembalikan null, giliran dilewati — jangan mengirim pesan kosong atau topik yang sama berulang-ulang ke akun berikutnya.

## Yang TIDAK berubah / TIDAK boleh dilakukan

- **Tanpa Supabase, tanpa server luar, tanpa token.** Semua akun ada di satu laptop dan satu aplikasi — aplikasinya sendiri yang jadi jembatan (relay). Tidak perlu dokumen JSON bersama di cloud seperti desain di carousel @fnatix; desain itu rapuh (tulis-balik dokumen utuh = pesan bisa tertimpa) dan tidak relevan di sini.
- **Tanpa penyadapan protokol internal Muse.** Tetap lewat pintu depan (ketik + baca tampilan web), sama seperti grup yang sudah ada.
- **Kuota tetap per akun.** Fitur ini alat kerja sama antar akun, bukan cara menggabungkan kuota.

## Cara menguji (checklist sebelum disebut selesai)

1. 2 akun, topik ringan, 3 putaran: transkrip tampil lengkap dengan nama + warna yang benar di panel.
2. Matikan/sleep satu akun di tengah jalan: gilirannya dilewati, obrolan lanjut.
3. Tekan Berhenti di tengah putaran: tidak ada pesan baru yang terkirim setelah itu.
4. Cek file JSON lokal: transkrip tersimpan, tidak lebih dari 30 pesan.
5. Verifikasi sesi tidak bocor: setelah obrolan, tiap jendela akun masih login sebagai akunnya sendiri.

## Catatan jujur

- Pembacaan balasan tetap best-effort: kalau muse.ai mengubah tampilan halamannya, `inject.js` perlu disesuaikan — sama seperti grup Review.
- Mode ini paling berguna dengan **jobdesk jelas per akun** (koordinator → eksekutor → reviewer). Obrolan bebas tanpa jobdesk ("nongkrong") bisa jalan, tapi itu hiburan yang menghabiskan kuota, bukan kerja.
