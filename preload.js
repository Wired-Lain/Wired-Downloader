const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, handler) {
  const wrapped = (_evt, payload) => handler(payload);
  ipcRenderer.on(channel, wrapped);
  return () => ipcRenderer.removeListener(channel, wrapped);
}

contextBridge.exposeInMainWorld('wiredApi', {
  app: {
    getInfo: () => ipcRenderer.invoke('app:get-info'),
  },
  window: {
    getState: () => ipcRenderer.invoke('window:get-state'),
    minimize: () => ipcRenderer.invoke('window:minimize'),
    toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    onStateUpdated: (cb) => subscribe('window:state-updated', cb),
  },
  clipboard: {
    readText: () => ipcRenderer.invoke('clipboard:read-text'),
  },
  dialog: {
    pickFolder: (currentPath) => ipcRenderer.invoke('dialog:pick-folder', currentPath),
  },
  shell: {
    openPath: (targetPath) => ipcRenderer.invoke('shell:open-path', targetPath),
    showInFolder: (targetPath) => ipcRenderer.invoke('shell:show-in-folder', targetPath),
    openExternal: (url) => ipcRenderer.invoke('shell:open-external', url),
  },
  engine: {
    getStatus: () => ipcRenderer.invoke('engine:status'),
    installYtdlp: () => ipcRenderer.invoke('engine:install-ytdlp'),
    installFfmpeg: () => ipcRenderer.invoke('engine:install-ffmpeg'),
    onProgress: (cb) => subscribe('engine:install-progress', cb),
  },
  themes: {
    getState: () => ipcRenderer.invoke('themes:get-state'),
    select: (themeId) => ipcRenderer.invoke('themes:select', themeId),
    setGlobalEffects: (effects) => ipcRenderer.invoke('themes:set-global-effects', effects),
    saveCustom: (theme) => ipcRenderer.invoke('themes:save-custom', theme),
    deleteCustom: (themeId) => ipcRenderer.invoke('themes:delete-custom', themeId),
    importJson: () => ipcRenderer.invoke('themes:import-json'),
    exportJson: (theme) => ipcRenderer.invoke('themes:export-json', theme),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (partial) => ipcRenderer.invoke('settings:update', partial),
  },
  history: {
    list: () => ipcRenderer.invoke('history:list'),
    remove: (id) => ipcRenderer.invoke('history:remove', id),
    clear: () => ipcRenderer.invoke('history:clear'),
  },
  media: {
    inspect: (url, forcePlaylist = false) =>
      ipcRenderer.invoke('media:inspect', { url, forcePlaylist }),
  },
  downloads: {
    list: () => ipcRenderer.invoke('downloads:list'),
    enqueue: (spec) => ipcRenderer.invoke('downloads:enqueue', spec),
    enqueueMany: (specs) => ipcRenderer.invoke('downloads:enqueue-many', specs),
    cancel: (id) => ipcRenderer.invoke('downloads:cancel', id),
    retry: (id) => ipcRenderer.invoke('downloads:retry', id),
    remove: (id) => ipcRenderer.invoke('downloads:remove', id),
    clearCompleted: () => ipcRenderer.invoke('downloads:clear-completed'),
    retryFailed: () => ipcRenderer.invoke('downloads:retry-failed'),
    onUpdated: (cb) => subscribe('downloads:updated', cb),
  },
  updater: {
    getStatus: () => ipcRenderer.invoke('updater:get-status'),
    check: () => ipcRenderer.invoke('updater:check'),
    download: () => ipcRenderer.invoke('updater:download'),
    install: () => ipcRenderer.invoke('updater:install'),
    openRelease: (url) => ipcRenderer.invoke('updater:open-release', url),
    onStatusUpdated: (cb) => subscribe('updater:status-updated', cb),
  },
});
