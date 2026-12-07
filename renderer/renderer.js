// Dashboard Muse Multi Akun — semua teks antarmuka Bahasa Indonesia.
let accounts = [];
let groups = [];
let activeGroupId = null;
let unreadIds = [];

const $ = (sel) => document.querySelector(sel);

async function refresh() {
  accounts = await window.api.listAccounts();
  groups = await window.api.listGroups();
  unreadIds = await window.api.getUnread();
  applySettings(await window.api.getSettings());
  renderAccounts();
  renderGroups();
  renderMemberChoices();
}

function applySettings(settings) {
  const s = settings || {};
  document.body.dataset.theme = s.theme === 'light' ? 'light' : 'dark';
  document.documentElement.style.setProperty('--saffron', s.accent || '#F5B700');
  const themeSel = $('#theme-select');
  const accentSel = $('#accent-select');
  if (themeSel) themeSel.value = document.body.dataset.theme;
  if (accentSel) accentSel.value = s.accent || '#F5B700';
}

async function saveThemeFromUI() {
  const settings = {
    theme: $('#theme-select').value,
    accent: $('#accent-select').value,
  };
  applySettings(await window.api.saveSettings(settings));
}

function renderAccounts() {
  const list = $('#account-list');
  list.innerHTML = '';
  $('#account-empty').style.display = accounts.length ? 'none' : 'block';
  for (const a of accounts) {
    const card = document.createElement('div');
    card.className = 'card';
    card.style.borderLeftColor = a.color;
    const title = document.createElement('h3');
    title.textContent = a.name;
    if (unreadIds.includes(a.id)) {
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = 'Balasan baru';
      title.appendChild(badge);
    }
    const row = document.createElement('div');
    row.className = 'row';

    const openBtn = document.createElement('button');
    openBtn.textContent = 'Buka';
    openBtn.onclick = () => window.api.openAccount(a.id);

    const renameBtn = document.createElement('button');
    renameBtn.className = 'ghost';
    renameBtn.textContent = 'Ubah nama';
    renameBtn.onclick = async () => {
      const name = prompt('Nama baru untuk akun ini:', a.name);
      if (name && name.trim()) {
        await window.api.renameAccount(a.id, name.trim());
        refresh();
      }
    };

    const delBtn = document.createElement('button');
    delBtn.className = 'danger';
    delBtn.textContent = 'Hapus';
    delBtn.onclick = async () => {
      if (confirm('Hapus akun "' + a.name + '"? Sesi loginnya ikut terhapus dan tidak bisa dibatalkan.')) {
        await window.api.removeAccount(a.id);
        refresh();
      }
    };

    row.append(openBtn, renameBtn, delBtn);
    card.append(title, row);
    list.appendChild(card);
  }
}

function renderMemberChoices() {
  const box = $('#group-members');
  box.innerHTML = '';
  const brainSelect = $('#group-brain');
  const previousBrain = brainSelect.value;
  brainSelect.innerHTML = '<option value="">Otak Utama: tidak ada</option>';
  for (const a of accounts) {
    const label = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.value = a.id;
    cb.className = 'member-choice';
    label.append(cb, document.createTextNode(a.name));
    box.appendChild(label);
    const opt = document.createElement('option');
    opt.value = a.id;
    opt.textContent = 'Otak Utama: ' + a.name;
    brainSelect.appendChild(opt);
  }
  if (previousBrain) brainSelect.value = previousBrain;
  if (!accounts.length) {
    box.textContent = 'Tambah akun dulu sebelum membuat grup.';
  }
}

function renderGroups() {
  const list = $('#group-list');
  list.innerHTML = '';
  for (const g of groups) {
    const item = document.createElement('div');
    item.className = 'group-item';
    const left = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = g.name;
    const meta = document.createElement('div');
    meta.className = 'meta';
    const memberNames = g.memberIds
      .map((id) => (accounts.find((a) => a.id === id) || {}).name)
      .filter(Boolean)
      .join(', ');
    const brainName = g.brainId ? (accounts.find((a) => a.id === g.brainId) || {}).name : null;
    meta.textContent =
      (g.mode === 'review' ? 'Mode Review' : 'Mode Paralel') +
      (brainName ? ' · Otak Utama: ' + brainName : '') +
      ' · Anggota: ' + (memberNames || '—');
    left.append(name, meta);

    const right = document.createElement('div');
    right.className = 'row';
    const openBtn = document.createElement('button');
    openBtn.textContent = 'Buka ruangan';
    openBtn.onclick = () => openRoom(g);
    const delBtn = document.createElement('button');
    delBtn.className = 'danger';
    delBtn.textContent = 'Hapus';
    delBtn.onclick = async () => {
      if (confirm('Hapus grup "' + g.name + '"?')) {
        await window.api.removeGroup(g.id);
        if (activeGroupId === g.id) {
          activeGroupId = null;
          $('#group-room').classList.add('hidden');
        }
        refresh();
      }
    };
    right.append(openBtn, delBtn);
    item.append(left, right);
    list.appendChild(item);
  }
}

function openRoom(group) {
  activeGroupId = group.id;
  $('#room-title').textContent = group.name + (group.mode === 'review' ? ' · Review' : ' · Paralel');
  $('#room-status').textContent = '';
  $('#room-replies').innerHTML = '';
  $('#room-stop').classList.add('hidden');
  const membersBox = $('#room-members');
  membersBox.innerHTML = '';
  for (const id of group.memberIds) {
    const acc = accounts.find((a) => a.id === id);
    if (!acc) continue;
    const chip = document.createElement('span');
    chip.className = 'member-chip';
    const av = document.createElement('span');
    av.className = 'avatar';
    av.style.background = acc.color;
    av.textContent = acc.name.trim().charAt(0).toUpperCase() || '?';
    chip.append(av, document.createTextNode(acc.name + (group.brainId === id ? ' · Otak Utama' : '')));
    membersBox.appendChild(chip);
  }
  $('#group-room').classList.remove('hidden');
  $('#room-input').focus();
}

$('#theme-select').addEventListener('change', saveThemeFromUI);
$('#accent-select').addEventListener('change', saveThemeFromUI);

$('#add-account-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = $('#new-account-name');
  const res = await window.api.addAccount(input.value);
  if (res && res.error) {
    alert(res.error);
    return;
  }
  input.value = '';
  refresh();
});

$('#group-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('#group-name').value.trim();
  const mode = $('#group-mode').value;
  const brainId = $('#group-brain').value || null;
  const memberIds = Array.from(document.querySelectorAll('.member-choice:checked')).map((cb) => cb.value);
  if (!name) return alert('Isi nama grup dulu.');
  if (memberIds.length < 2) return alert('Pilih minimal 2 akun sebagai anggota grup.');
  if (brainId && !memberIds.includes(brainId)) return alert('Otak Utama harus termasuk anggota yang dicentang.');
  await window.api.saveGroup({ name, mode, memberIds, brainId });
  $('#group-name').value = '';
  refresh();
});

// ---------- Tampilan chat ruangan (seperti grup chat) ----------
function scrollRoom() {
  const box = $('#room-replies');
  box.scrollTop = box.scrollHeight;
}

function addMyBubble(text) {
  const row = document.createElement('div');
  row.className = 'msg mine';
  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  const body = document.createElement('div');
  body.className = 'text';
  body.textContent = text;
  bubble.appendChild(body);
  row.appendChild(bubble);
  $('#room-replies').appendChild(row);
  scrollRoom();
}

function addTypingBubble(acc, isBrain, statusText) {
  const row = document.createElement('div');
  row.className = 'msg theirs' + (isBrain ? ' brain' : '');
  row.id = 'chip-' + acc.id;
  const av = document.createElement('span');
  av.className = 'avatar';
  av.style.background = acc.color;
  av.textContent = acc.name.trim().charAt(0).toUpperCase() || '?';
  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  const name = document.createElement('div');
  name.className = 'name';
  name.style.color = acc.color;
  name.textContent = acc.name + (isBrain ? ' · Otak Utama' : '');
  const body = document.createElement('div');
  body.className = 'text msg-body';
  const dots = document.createElement('span');
  dots.className = 'typing';
  dots.innerHTML = '<i></i><i></i><i></i>';
  const st = document.createElement('span');
  st.className = 'msg-status';
  st.textContent = ' ' + statusText;
  body.append(dots, st);
  bubble.append(name, body);
  row.append(av, bubble);
  $('#room-replies').appendChild(row);
  scrollRoom();
}

function setBubbleStatus(accountId, text, keepDots) {
  const row = document.getElementById('chip-' + accountId);
  if (!row) return;
  const body = row.querySelector('.msg-body');
  const st = row.querySelector('.msg-status');
  if (!body || !st) return;
  st.textContent = ' ' + text;
  const dots = row.querySelector('.typing');
  if (dots && !keepDots) dots.remove();
}

$('#room-stop').addEventListener('click', async () => {
  if (!activeGroupId) return;
  await window.api.stopBroadcast(activeGroupId);
  $('#room-status').textContent = 'Menghentikan…';
});

$('#room-send').addEventListener('click', async () => {
  const text = $('#room-input').value.trim();
  if (!text || !activeGroupId) return;
  const status = $('#room-status');
  const group = groups.find((g) => g.id === activeGroupId);
  $('#room-input').value = '';
  addMyBubble(text);
  // Gelembung "sedang menjawab" per anggota, seperti grup chat beneran.
  for (const memberId of group.memberIds) {
    const acc = accounts.find((a) => a.id === memberId);
    if (!acc) continue;
    const isBrain = group.brainId && group.brainId === memberId;
    addTypingBubble(acc, isBrain, isBrain ? 'menunggu jawaban anggota lain dulu…' : 'mengirim…');
  }
  $('#room-stop').classList.remove('hidden');
  status.textContent = 'Grup sedang bekerja di latar belakang…';
  const res = await window.api.broadcast(activeGroupId, text);
  $('#room-stop').classList.add('hidden');
  if (res && res.error) {
    status.textContent = res.error;
    return;
  }
  const results = (res && res.results) || [];
  status.textContent =
    'Selesai. Terkirim ke ' + results.filter((r) => r.ok).length + ' dari ' + results.length + ' akun.';
});

// Isi balasan tiba dari proses utama -> gantikan isi gelembung akunnya.
window.api.onReply(({ accountId, groupId, text }) => {
  if (groupId !== activeGroupId) return;
  const row = document.getElementById('chip-' + accountId);
  if (!row) return;
  const body = row.querySelector('.msg-body');
  body.textContent = text;
  scrollRoom();
});

// Status balasan dari proses utama: waiting / unread / timeout / failed / stopped.
window.api.onReplyStatus(({ accountId, groupId, status }) => {
  if (groupId !== activeGroupId) return;
  if (status === 'waiting') setBubbleStatus(accountId, 'sedang menjawab…', true);
  else if (status === 'unread') setBubbleStatus(accountId, '', false);
  else if (status === 'timeout') setBubbleStatus(accountId, 'balasan belum terdeteksi otomatis — cek di jendela akunnya (klik Buka di kartu akun).', false);
  else if (status === 'failed') setBubbleStatus(accountId, 'gagal mengirim — pastikan akun ini sudah login.', false);
  else if (status === 'stopped') setBubbleStatus(accountId, 'dihentikan.', false);
});

// Lencana "Balasan baru" di kartu akun.
window.api.onUnreadChanged((ids) => {
  unreadIds = ids;
  renderAccounts();
});

refresh();
