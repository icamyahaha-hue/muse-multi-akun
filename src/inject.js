// Skrip yang disuntikkan ke halaman muse.ai di jendela akun.
// Semua fungsi di sini BEST-EFFORT: bekerja lewat tampilan web muse.ai
// (pintu depan), bukan protokol internal. Kalau muse.ai mengubah tampilan
// halamannya, fungsi-fungsi ini mungkin perlu disesuaikan.

// Kirim prompt ke kolom chat lalu klik tombol kirim.
//
// Pelajaran dari tes v0.9.1: pesan bisa sudah TERKETIK tapi tidak TERKIRIM
// — teksnya kelihatan di kolom, tapi tombol kirim tidak merespons. Itu
// terjadi bila state internal aplikasi tidak ikut ter-update oleh pengetikan
// programatik (kolom terisi di DOM, tapi aplikasi menganggapnya kosong,
// jadi tombol kirim tetap nonaktif). Karena itu skrip ini:
//  1) mengetik dengan InputEvent (bukan Event biasa) supaya state ikut,
//  2) memeriksa tombol kirim aktif/tidak, mengetik ulang pemicu bila perlu,
//  3) mencoba 3 cara kirim (klik tombol, submit form, Enter),
//  4) menganggap berhasil hanya bila kolom kosong lagi ATAU prompt sudah
//     muncul sebagai gelembung di halaman — bukan sekadar "tombol diklik".
function buildSendScript(text) {
  const t = JSON.stringify(text);
  const marker = JSON.stringify(text.replace(/\s+/g, ' ').trim().slice(0, 40));
  return `(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const marker = ${marker};
    const result = { ok: false, via: null, buttonFound: false, buttonDisabled: false, typed: 0 };
    const composerText = () => (el.value !== undefined ? el.value : (el.innerText || ''));
    const sent = () => composerText() === '' || document.body.innerText.includes(marker);
    let el = document.querySelector('textarea');
    if (!el) el = document.querySelector('[contenteditable="true"]');
    if (!el) return { ...result, error: 'Kolom chat tidak ditemukan — pastikan halaman chat Muse sudah terbuka penuh.' };
    const typeText = () => {
      el.focus();
      if (el.tagName === 'TEXTAREA') {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
        setter.call(el, ${t});
        el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: ${t} }));
      } else {
        document.execCommand('selectAll', false, null);
        document.execCommand('insertText', false, ${t});
        el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
      }
    };
    typeText();
    await sleep(900);
    result.typed = composerText().length;
    const findSendBtn = () => {
      const buttons = Array.from(document.querySelectorAll('button'));
      let btn = buttons.find((b) => /send|kirim/i.test(b.getAttribute('aria-label') || ''));
      if (!btn) btn = buttons.find((b) => b.type === 'submit');
      return btn || null;
    };
    for (let attempt = 0; attempt < 3; attempt++) {
      const btn = findSendBtn();
      if (btn) {
        result.buttonFound = true;
        result.buttonDisabled = !!btn.disabled;
        if (!btn.disabled) {
          btn.click();
          await sleep(1200);
          if (sent()) { result.ok = true; result.via = 'tombol'; return result; }
        }
      }
      if (attempt === 0) { typeText(); await sleep(500); }
      const form = el.closest('form');
      if (form) {
        try { form.requestSubmit(); } catch (_) { try { form.submit(); } catch (_) {} }
        await sleep(1200);
        if (sent()) { result.ok = true; result.via = 'form'; return result; }
      }
      el.focus();
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
      el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
      await sleep(1200);
      if (sent()) { result.ok = true; result.via = 'enter'; return result; }
    }
    result.error = 'Pesan sudah terketik tapi tombol kirim tidak merespons (tombol ' + (result.buttonFound ? (result.buttonDisabled ? 'nonaktif' : 'ditemukan tapi tidak mengirim') : 'tidak ditemukan') + ').';
    return result;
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
