// Skrip yang disuntikkan ke halaman muse.ai di jendela akun.
// Semua fungsi di sini BEST-EFFORT: bekerja lewat tampilan web muse.ai
// (pintu depan), bukan protokol internal. Kalau muse.ai mengubah tampilan
// halamannya, fungsi-fungsi ini mungkin perlu disesuaikan.

// Kirim prompt ke kolom chat lalu klik tombol kirim.
function buildSendScript(text) {
  const t = JSON.stringify(text);
  return `(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    let el = document.querySelector('textarea');
    if (!el) el = document.querySelector('[contenteditable="true"]');
    if (!el) return { ok: false, error: 'Kolom chat tidak ditemukan — pastikan halaman chat Muse sudah terbuka penuh.' };
    el.focus();
    if (el.tagName === 'TEXTAREA') {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      setter.call(el, ${t});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      document.execCommand('selectAll', false, null);
      document.execCommand('insertText', false, ${t});
    }
    await sleep(700);
    const buttons = Array.from(document.querySelectorAll('button'));
    let btn = buttons.find((b) => /send|kirim/i.test(b.getAttribute('aria-label') || ''));
    if (!btn) btn = buttons.find((b) => b.type === 'submit' && !b.disabled);
    if (btn && !btn.disabled) { btn.click(); return { ok: true, via: 'tombol' }; }
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    return { ok: true, via: 'enter' };
  })()`;
}

// Ambil SELURUH teks halaman. Dipakai untuk mendeteksi balasan selesai
// (teks bertumbuh lalu berhenti) dan sebagai cadangan ekstraksi.
function buildTextProbeScript() {
  return `(() => (document.body ? document.body.innerText : ''))()`;
}

// Coba mulai chat baru: klik kontrol "new chat" bila ketemu di halaman.
// Mengembalikan true bila ada yang diklik.
function buildNewChatScript() {
  return `(() => {
    const els = Array.from(document.querySelectorAll('a, button, [role="button"]'));
    const target = els.find((e) => {
      const t = ((e.innerText || '') + ' ' + (e.getAttribute('aria-label') || '')).toLowerCase();
      return t.includes('new chat') || t.includes('chat baru') || t.includes('percakapan baru') || t.trim() === '+ new';
    });
    if (target) { target.click(); return true; }
    return false;
  })()`;
}

// Ekstraksi balasan yang DITARGETKAN ke kolom percakapan:
// 1) Temukan elemen terdalam yang memuat teks prompt (gelembung pesan user).
// 2) Balasan = teks elemen-elemen saudara SETELAH gelembung itu di dalam
//    wadah pesan yang sama, berhenti sebelum gelembung user berikutnya.
function buildReplyScript(promptText) {
  const key = JSON.stringify(promptText.replace(/\s+/g, ' ').trim().slice(0, 50));
  return `(() => {
    const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
    const key = norm(${key});
    if (!key) return null;
    const all = Array.from(document.querySelectorAll('div, article, section, li, main *'));
    let bubble = null;
    for (const el of all) {
      const t = norm(el.innerText);
      if (!t || !t.includes(key)) continue;
      // terdalam: tidak ada anak elemen yang juga memuat key
      const hasChildWithKey = Array.from(el.children).some((c) => norm(c.innerText).includes(key));
      if (!hasChildWithKey) bubble = el; // ambil kemunculan terakhir
    }
    if (!bubble) return null;
    // Naik ke wadah yang punya beberapa anak (daftar pesan).
    let container = bubble;
    while (container.parentElement && container.parentElement.children.length < 2) {
      container = container.parentElement;
    }
    const list = container.parentElement || container;
    const kids = Array.from(list.children);
    const start = kids.indexOf(container);
    if (start < 0) return null;
    const parts = [];
    for (let i = start + 1; i < kids.length && parts.length < 4; i++) {
      const t = norm(kids[i].innerText);
      if (!t) continue;
      if (t.includes(key)) break; // gelembung user berikutnya
      parts.push(kids[i].innerText.trim());
    }
    const reply = parts.join('\\n\\n').trim();
    return reply ? reply.slice(0, 6000) : null;
  })()`;
}

module.exports = { buildSendScript, buildTextProbeScript, buildNewChatScript, buildReplyScript };
