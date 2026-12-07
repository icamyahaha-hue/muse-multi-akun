// Penyimpanan sederhana berbasis JSON di folder userData Electron.
// Isi: daftar akun (nama + warna) dan daftar grup (nama + anggota + mode).
// Sesi login TIDAK disimpan di sini — sesi dipegang partition Electron per akun.
const fs = require('fs');
const path = require('path');

class Store {
  constructor(userDataDir) {
    this.file = path.join(userDataDir, 'muse-multi-akun.json');
    this.data = { accounts: [], groups: [], settings: { theme: 'dark', accent: '#F5B700' } };
    try {
      const raw = fs.readFileSync(this.file, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.accounts) && Array.isArray(parsed.groups)) {
        this.data = parsed;
        if (!this.data.settings) this.data.settings = { theme: 'dark', accent: '#F5B700' };
      }
    } catch (_) {
      // file belum ada / rusak -> mulai kosong
    }
  }

  save() {
    fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2), 'utf8');
  }

  // ---- Pengaturan tampilan ----
  getSettings() {
    return this.data.settings || { theme: 'dark', accent: '#F5B700' };
  }

  saveSettings(settings) {
    this.data.settings = {
      theme: settings && settings.theme === 'light' ? 'light' : 'dark',
      accent: settings && typeof settings.accent === 'string' ? settings.accent : '#F5B700',
    };
    this.save();
    return this.data.settings;
  }

  // ---- Akun ----
  listAccounts() {
    return this.data.accounts;
  }

  addAccount(name) {
    const n = this.data.accounts.length + 1;
    const id = 'acc-' + String(n).padStart(2, '0') + '-' + Date.now().toString(36);
    const colors = ['#F5B700', '#4C9AFF', '#FF7A93', '#52C41A', '#B37FEB', '#FF9C6E', '#36CFC9', '#F759AB', '#95DE64', '#FFC53D'];
    const account = { id, name: name || 'Akun ' + n, color: colors[(n - 1) % colors.length] };
    this.data.accounts.push(account);
    this.save();
    return account;
  }

  renameAccount(id, name) {
    const a = this.data.accounts.find((x) => x.id === id);
    if (a && name) {
      a.name = name;
      this.save();
    }
    return a;
  }

  removeAccount(id) {
    this.data.accounts = this.data.accounts.filter((x) => x.id !== id);
    // keluarkan juga dari semua grup
    for (const g of this.data.groups) {
      g.memberIds = g.memberIds.filter((m) => m !== id);
    }
    this.save();
  }

  // ---- Grup ----
  listGroups() {
    return this.data.groups;
  }

  saveGroup(group) {
    if (!group.id) {
      group.id = 'grp-' + Date.now().toString(36);
      this.data.groups.push(group);
    } else {
      const i = this.data.groups.findIndex((g) => g.id === group.id);
      if (i >= 0) this.data.groups[i] = group;
      else this.data.groups.push(group);
    }
    this.save();
    return group;
  }

  removeGroup(id) {
    this.data.groups = this.data.groups.filter((g) => g.id !== id);
    this.save();
  }
}

module.exports = Store;
