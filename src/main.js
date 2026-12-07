// Muse Multi Akun — proses utama Electron.
// Prinsip keamanan: tiap akun = partition sesi sendiri (persist:<id akun>).
// Tidak ada impor cookie, tidak ada penyadapan protokol internal Muse.
// Grup bekerja dengan mengirim prompt lewat tampilan web muse.ai tiap akun.
//
// v0.3: panel grup MENAMPILKAN isi balasan tiap akun. Balasan diekstrak
// dengan membandingkan teks halaman sebelum & sesudah prompt terkirim
// (selisih teks), bukan menebak elemen halaman. Grup juga bisa punya
// "Otak Utama": satu akun yang menerima semua balasan anggota lalu
// merangkum & mengambil kesimpulan akhir di panel yang sama.
// Notifikasi "balasan belum dilihat" dari v0.2 tetap dipertahankan.
const { app, BrowserWindow, ipcMain, session, Notification } = require('electron');
const path = require('path');
const Store = require('./store');
const { buildSendScript, buildTextProbeScript, buildNewChatScript, buildReplyScript } = require('./inject');

const MUSE_URL = 'https://muse.ai';
// User-agent Chrome biasa: sebagian penyedia login (SSO) menolak atau
// mengembalikan sesi kosong kalau mendeteksi user-agent aplikasi Electron.
const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

let store;
let dashboardWin = null;
const accountWindows = new Map(); // id akun -> BrowserWindow
const unreadAccounts = new Set(); // id akun dengan balasan belum dilihat

function createDashboard() {
  dashboardWin = new BrowserWindow({
    width: 1060,
    height: 760,
    title: 'Muse Multi Akun',
    backgroundColor: '#141613',
    webPreferences: {
      preload: path.join(__dirname, 'preload-dashboard.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  dashboardWin.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  dashboardWin.on('closed', () => (dashboardWin = null));
}

function pushUnread() {
  if (dashboardWin && !dashboardWin.isDestroyed()) {
    dashboardWin.webContents.send('accounts:unread-changed', Array.from(unreadAccounts));
  }
}

function pushReplyStatus(accountId, groupId, status) {
  if (dashboardWin && !dashboardWin.isDestroyed()) {
    dashboardWin.webContents.send('groups:reply-status', { accountId, groupId, status });
  }
}

function pushReply(accountId, groupId, text, isBrain) {
  if (dashboardWin && !dashboardWin.isDestroyed()) {
    dashboardWin.webContents.send('groups:reply', { accountId, groupId, text, isBrain: !!isBrain });
  }
}

function markUnread(account, groupId) {
  const win = accountWindows.get(account.id);
  const sedangDilihat = win && !win.isDestroyed() && win.isFocused();
  if (sedangDilihat) return;
  unreadAccounts.add(account.id);
  pushUnread();
  if (Notification.isSupported()) {
    const notif = new Notification({
      title: 'Balasan baru — ' + account.name,
      body: 'Ada balasan di grup yang belum kamu lihat. Klik untuk membuka akun ini.',
    });
    notif.on('click', () => openAccountWindow(account));
    notif.show();
  }
}

function clearUnread(id) {
  if (unreadAccounts.delete(id)) pushUnread();
}

function openAccountWindow(account, show = true) {
  clearUnread(account.id);
  const existing = accountWindows.get(account.id);
  if (existing && !existing.isDestroyed()) {
    if (show) {
      existing.center(); // kembalikan dari luar layar bila perlu
      existing.show();
      existing.focus();
    }
    return existing;
  }
  const win = new BrowserWindow({
    width: 1100,
    height: 820,
    // Jendela grup dibuat TERLIHAT tapi di luar layar (off-screen), bukan
    // disembunyikan. Tes v0.9 membuktikan halaman muse.ai berhenti di
    // "Still sending" saat jendela show:false — alurnya baru jalan lagi
    // saat jendela dibuka. Off-screen = halaman menganggap dirinya
    // terlihat, balasan mengalir normal, layar tetap bersih.
    show: true,
    x: show ? undefined : -10000,
    y: show ? undefined : -10000,
    title: 'Muse — ' + account.name,
    backgroundColor: '#141613',
    webPreferences: {
      partition: 'persist:' + account.id, // sesi login terpisah per akun
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false, // halaman tetap aktif walau jendela disembunyikan
    },
  });
  win.webContents.setUserAgent(CHROME_UA);
  // Jendela popup dari halaman (mis. jendela login SSO) WAJIB memakai
  // partition yang sama dengan akun ini. Tanpa ini, login berhasil di
  // sesi default tapi jendela akun tetap kosong -> balik ke halaman login.
  win.webContents.setWindowOpenHandler(() => ({
    action: 'allow',
    overrideBrowserWindowOptions: {
      width: 1000,
      height: 760,
      title: 'Muse — ' + account.name,
      backgroundColor: '#141613',
      webPreferences: {
        partition: 'persist:' + account.id,
        contextIsolation: true,
        nodeIntegration: false,
      },
    },
  }));
  win.on('focus', () => clearUnread(account.id));
  win.loadURL(MUSE_URL);
  accountWindows.set(account.id, win);
  win.on('closed', () => accountWindows.delete(account.id));
  return win;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function pageText(win) {
  try {
    const t = await win.webContents.executeJavaScript(buildTextProbeScript(), true);
    return typeof t === 'string' ? t : '';
  } catch (_) {
    return '';
  }
}

// Buang sisa teks antarmuka (status & label halaman) dari hasil ekstraksi.
// Dipakai untuk SEMUA jalur ekstraksi — tanpa ini, panel menampilkan
// baris seperti "Still sending / Message / Muse / Idle" sebagai balasan.
const CHROME_LINES = new Set([
  'Message', 'Muse', 'Muse is idle', 'Muse is AI', 'Muse adalah AI', 'Idle',
  'Still sending', 'Settings', 'Usage', 'New chat', 'Search', 'Enter a prompt',
  'Ketik pesan', 'Muse AI', 'Muse is working',
]);
function cleanReply(text) {
  if (!text) return null;
  const lines = String(text).split('\n');
  // Potong di baris "Message" pertama yang diikuti label antarmuka.
  let end = lines.length;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() === 'Message' && i + 1 < lines.length && CHROME_LINES.has(lines[i + 1].trim())) {
      end = i;
      break;
    }
  }
  const kept = lines.slice(0, end);
  // Buang baris antarmuka/empty di ujung depan & belakang.
  while (kept.length && (CHROME_LINES.has(kept[0].trim()) || !kept[0].trim())) kept.shift();
  while (kept.length && (CHROME_LINES.has(kept[kept.length - 1].trim()) || !kept[kept.length - 1].trim())) kept.pop();
  const out = kept.join('\n').trim();
  return out ? out.slice(0, 6000) : null;
}

// Ekstrak balasan dari selisih teks halaman sebelum & sesudah prompt.
// Strategi: cari teks prompt di teks sesudah; balasan = teks setelahnya.
// Cadangan: potong awalan yang sama persis dengan teks sebelum.
function extractReply(beforeText, afterText, promptText) {
  if (!afterText) return null;
  let reply = null;
  const idx = afterText.lastIndexOf(promptText);
  if (idx >= 0) {
    reply = afterText.slice(idx + promptText.length);
  } else if (beforeText && afterText.startsWith(beforeText)) {
    reply = afterText.slice(beforeText.length);
  } else if (beforeText) {
    let i = 0;
    const max = Math.min(beforeText.length, afterText.length);
    while (i < max && beforeText[i] === afterText[i]) i += 1;
    reply = afterText.slice(i);
  }
  if (reply == null) return null;
  reply = reply.trim();
  // Buang sisa teks antarmuka yang umum muncul sesudah balasan.
  const cutMarkers = ['\nMuse is AI', '\nMuse adalah AI', '\nEnter a prompt', '\nKetik pesan', '\nSettings\n', '\nUsage\n'];
  for (const m of cutMarkers) {
    const j = reply.indexOf(m);
    if (j > 0) reply = reply.slice(0, j).trim();
  }
  if (!reply) return null;
  return reply.slice(0, 6000);
}

// Kirim prompt ke satu akun, tunggu balasannya selesai, kembalikan teksnya.
// Jendela akun TIDAK ditampilkan (latar belakang) — yang tampil di panel
// hanya hasil balasannya. Jendela hanya muncul bila user klik "Buka akun"
// atau akunnya perlu login ulang. control.stopped = tombol Berhenti ditekan.
async function askAccount(account, groupId, promptText, isBrain, control) {
  const win = openAccountWindow(account, false);
  const deadline = Date.now() + 20000;
  while (win.webContents.isLoading() && Date.now() < deadline) {
    await sleep(400);
  }
  await sleep(600);
  // Usahakan mulai chat BARU dulu, supaya pesan grup tidak menimpa
  // percakapan pribadi yang sedang terbuka di akun ini.
  try {
    const clicked = await win.webContents.executeJavaScript(buildNewChatScript(), true);
    if (clicked) await sleep(1500);
  } catch (_) {}
  const beforeText = await pageText(win);
  let sendResult;
  try {
    sendResult = await win.webContents.executeJavaScript(buildSendScript(promptText), true);
  } catch (err) {
    sendResult = { ok: false, error: String(err) };
  }
  if (!sendResult || !sendResult.ok) {
    pushReplyStatus(account.id, groupId, 'failed');
    return { account, ok: false, reply: null };
  }
  // Pastikan prompt benar-benar terkirim (muncul sebagai gelembung) sebelum
  // menunggu balasan — kalau tidak muncul dalam 6 detik, jangan gantung
  // 3 menit di status "menunggu".
  const marker = promptText.replace(/\s+/g, ' ').trim().slice(0, 40);
  let promptSeen = false;
  for (let i = 0; i < 3; i++) {
    await sleep(2000);
    if (win.isDestroyed()) break;
    const t = await pageText(win);
    if (t.includes(marker)) { promptSeen = true; break; }
  }
  if (!promptSeen) {
    pushReplyStatus(account.id, groupId, 'failed');
    return { account, ok: false, reply: null };
  }
  pushReplyStatus(account.id, groupId, 'waiting');
  // Tunggu balasan: teks bertumbuh dari baseline, lalu berhenti berubah
  // selama 2x pemeriksaan (interval 3 detik) = balasan selesai. Batas 3 menit.
  const start = Date.now();
  let lastLen = beforeText.length;
  let stablePolls = 0;
  let grew = false;
  let afterText = '';
  while (Date.now() - start < 180000) {
    if (control && control.stopped) {
      pushReplyStatus(account.id, groupId, 'stopped');
      return { account, ok: false, reply: null };
    }
    await sleep(3000);
    if (win.isDestroyed()) break;
    afterText = await pageText(win);
    if (afterText.includes('Still sending')) {
      // Halaman masih mengirim — jangan hitung sebagai stabil.
      stablePolls = 0;
      lastLen = afterText.length;
    } else if (afterText.length > lastLen + 5) {
      grew = true;
      stablePolls = 0;
      lastLen = afterText.length;
    } else if (grew) {
      stablePolls += 1;
      if (stablePolls >= 3) break;
    }
  }
  let reply = null;
  if (grew && !win.isDestroyed()) {
    // Cara utama: ekstraksi tertarget ke kolom percakapan.
    try {
      reply = await win.webContents.executeJavaScript(buildReplyScript(promptText), true);
    } catch (_) {}
    // Cadangan: selisih teks halaman.
    if (!reply) reply = extractReply(beforeText, afterText, promptText);
    // Bersihkan sisa teks antarmuka dari hasil apa pun.
    reply = cleanReply(reply);
  }
  if (reply) {
    pushReply(account.id, groupId, reply, isBrain);
    pushReplyStatus(account.id, groupId, 'unread');
    markUnread(account, groupId);
  } else {
    pushReplyStatus(account.id, groupId, 'timeout');
  }
  return { account, ok: true, reply };
}

app.whenReady().then(() => {
  store = new Store(app.getPath('userData'));
  createDashboard();

  // ---------- Pengaturan tampilan ----------
  ipcMain.handle('settings:get', () => store.getSettings());
  ipcMain.handle('settings:save', (_e, settings) => store.saveSettings(settings));

  // ---------- Akun ----------
  ipcMain.handle('accounts:list', () => store.listAccounts());
  ipcMain.handle('accounts:unread', () => Array.from(unreadAccounts));

  ipcMain.handle('accounts:add', (_e, name) => {
    if (store.listAccounts().length >= 10) {
      return { error: 'Maksimal 10 akun di versi ini.' };
    }
    const account = store.addAccount(String(name || '').trim());
    openAccountWindow(account);
    return account;
  });

  ipcMain.handle('accounts:rename', (_e, id, name) => store.renameAccount(id, String(name || '').trim()));

  ipcMain.handle('accounts:remove', async (_e, id) => {
    const win = accountWindows.get(id);
    if (win && !win.isDestroyed()) win.close();
    clearUnread(id);
    try {
      const ses = session.fromPartition('persist:' + id);
      await ses.clearStorageData();
    } catch (_) {}
    store.removeAccount(id);
    return true;
  });

  ipcMain.handle('accounts:open', (_e, id) => {
    const account = store.listAccounts().find((a) => a.id === id);
    if (account) openAccountWindow(account);
    return !!account;
  });

  // ---------- Grup ----------
  ipcMain.handle('groups:list', () => store.listGroups());
  ipcMain.handle('groups:save', (_e, group) => store.saveGroup(group));
  ipcMain.handle('groups:remove', (_e, id) => {
    store.removeGroup(id);
    return true;
  });

  // Alur grup:
  // 1) Semua anggota (selain Otak Utama) menerima prompt secara bergantian
  //    dan balasannya ditampilkan di panel.
  // 2) Bila grup punya Otak Utama (group.brainId): akun itu menerima semua
  //    balasan anggota dan diminta merangkum + mengambil kesimpulan
  //    (mode Paralel) atau mengulas semuanya (mode Review). Hasilnya tampil
  //    sebagai balasan Otak Utama di panel.
  // Tanpa Otak Utama, mode Review = anggota kedua mengulas jawaban pertama.
  const broadcastControls = new Map(); // groupId -> { stopped }
  ipcMain.handle('groups:stop', (_e, groupId) => {
    const c = broadcastControls.get(groupId);
    if (c) c.stopped = true;
    return !!c;
  });
  ipcMain.handle('groups:broadcast', async (_e, groupId, text) => {
    const group = store.listGroups().find((g) => g.id === groupId);
    if (!group) return { error: 'Grup tidak ditemukan.' };
    const members = group.memberIds
      .map((id) => store.listAccounts().find((a) => a.id === id))
      .filter(Boolean);
    if (!members.length) return { error: 'Grup ini belum punya anggota.' };
    const brain = group.brainId ? members.find((m) => m.id === group.brainId) : null;
    let workers = brain ? members.filter((m) => m.id !== brain.id) : members;
    // Tag @nama (ala Muse Talk): bila pesan menyebut @nama akun, hanya akun
    // yang disebut itu yang menjawab. Otak Utama tetap merangkum bila ada.
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const mentioned = members.filter((m) => new RegExp('@' + esc(m.name), 'i').test(text));
    if (mentioned.length) {
      workers = mentioned.filter((m) => !brain || m.id !== brain.id);
      if (!workers.length) workers = mentioned;
    }
    const control = { stopped: false };
    broadcastControls.set(groupId, control);
    try {
      return await runBroadcast(group, members, brain, workers, text, control);
    } finally {
      broadcastControls.delete(groupId);
    }
  });

  async function runBroadcast(group, members, brain, workers, text, control) {
    const groupId = group.id;
    const results = [];
    const replies = [];
    if (group.mode === 'review' && !brain && workers.length >= 2) {
      const first = await askAccount(workers[0], groupId, text, false, control);
      results.push({ accountId: workers[0].id, ok: first.ok });
      if (first.reply && !control.stopped) {
        const reviewPrompt =
          'Tolong review jawaban berikut ini: periksa kesalahannya, lengkapi yang kurang, dan beri versi yang lebih baik bila perlu.\n\nPertanyaan awal: "' +
          text + '"\n\n---\n' + first.reply;
        for (const m of workers.slice(1)) {
          if (control.stopped) break;
          const r = await askAccount(m, groupId, reviewPrompt, false, control);
          results.push({ accountId: m.id, ok: r.ok });
        }
      }
      return { results };
    }

    for (const m of workers) {
      if (control.stopped) break;
      const r = await askAccount(m, groupId, text, false, control);
      results.push({ accountId: m.id, ok: r.ok });
      if (r.reply) replies.push({ name: m.name, reply: r.reply });
    }

    if (brain && replies.length && !control.stopped) {
      const joined = replies.map((r) => '--- Jawaban dari ' + r.name + ' ---\n' + r.reply).join('\n\n');
      const brainPrompt =
        group.mode === 'review'
          ? 'Kamu adalah otak utama grup ini. Berikut jawaban para anggota atas pertanyaan: "' + text + '"\n\n' +
            joined +
            '\n\nTugasmu: ulas semua jawaban itu — tunjukkan yang keliru, yang kurang, dan yang paling kuat — lalu tutup dengan versi jawaban terbaik hasil gabungan semuanya.'
          : 'Kamu adalah otak utama grup ini. Berikut jawaban para anggota atas pertanyaan: "' + text + '"\n\n' +
            joined +
            '\n\nTugasmu: rangkum inti dari semuanya, bandingkan perbedaan pentingnya, lalu ambil kesimpulan dan rekomendasi akhir yang paling bisa dipakai.';
      const br = await askAccount(brain, groupId, brainPrompt, true, control);
      results.push({ accountId: brain.id, ok: br.ok });
    }
    return { results };
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createDashboard();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
