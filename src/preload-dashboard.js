const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  listAccounts: () => ipcRenderer.invoke('accounts:list'),
  addAccount: (name) => ipcRenderer.invoke('accounts:add', name),
  renameAccount: (id, name) => ipcRenderer.invoke('accounts:rename', id, name),
  removeAccount: (id) => ipcRenderer.invoke('accounts:remove', id),
  openAccount: (id) => ipcRenderer.invoke('accounts:open', id),
  listGroups: () => ipcRenderer.invoke('groups:list'),
  saveGroup: (group) => ipcRenderer.invoke('groups:save', group),
  removeGroup: (id) => ipcRenderer.invoke('groups:remove', id),
  broadcast: (groupId, text) => ipcRenderer.invoke('groups:broadcast', groupId, text),
  stopBroadcast: (groupId) => ipcRenderer.invoke('groups:stop', groupId),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),
  getUnread: () => ipcRenderer.invoke('accounts:unread'),
  onUnreadChanged: (cb) => ipcRenderer.on('accounts:unread-changed', (_e, ids) => cb(ids)),
  onReplyStatus: (cb) => ipcRenderer.on('groups:reply-status', (_e, payload) => cb(payload)),
  onReply: (cb) => ipcRenderer.on('groups:reply', (_e, payload) => cb(payload)),
});
