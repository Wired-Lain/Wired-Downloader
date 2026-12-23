const {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  dialog,
  shell,
  clipboard,
  Notification,
} = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const {
  BUILTIN_THEMES,
  normalizeTheme,
  normalizeGlobalEffects,
  generateAppThemeCSS,
  loadThemeStore,
  saveThemeStore,
  getActiveTheme,
} = require('./src/themes');
const {
  loadSettings,
  saveSettings,
  loadHistory,
  removeHistoryEntry,
  clearHistory,
} = require('./src/store');
const {
  getEngineStatus,
  downloadYtdlp,
  downloadFfmpeg,
} = require('./src/binaries');
const { DownloadManager } = require('./src/downloadManager');
const { isValidMediaUrl } = require('./src/formatParser');
const { AppUpdater, GITHUB_REPO_URL } = require('./src/updater');

const IS_MAC = process.platform === 'darwin';
const APP_ICON_PATH = path.join(__dirname, 'assets', IS_MAC ? 'icon-mac.png' : 'icon.ico');
const LOGO_PATH = path.join(__dirname, 'assets', 'logo.png');

if (!IS_MAC) {
  app.disableHardwareAcceleration();
}
if (process.platform === 'win32') {
  app.setAppUserModelId('com.wireddownloader.app');
}

let mainWindow = null;
let themeStore = null;
let settings = null;
let downloadManager = null;
let appUpdater = null;
let logoDataUrl = '';

function loadLogoDataUrl() {
  try {
    if (fs.existsSync(LOGO_PATH)) {
      const buf = fs.readFileSync(LOGO_PATH);
      return `data:image/png;base64,${buf.toString('base64')}`;
    }
  } catch (_e) {}
  return '';
}

function getWindowState() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return {
      isMaximized: false,
      isFullScreen: false,
      platform: process.platform,
      version: app.getVersion(),
    };
  }
  return {
    isMaximized: mainWindow.isMaximized(),
    isFullScreen: mainWindow.isFullScreen(),
    platform: process.platform,
    version: app.getVersion(),
  };
}

function sendWindowState() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('window:state-updated', getWindowState());
  }
}

function buildThemePayload() {
  const activeTheme = getActiveTheme(themeStore);
  return {
    activeThemeId: activeTheme.id,
    activeTheme,
    builtInThemes: BUILTIN_THEMES,
    customThemes: themeStore.customThemes || [],
    globalEffects: normalizeGlobalEffects(themeStore.globalEffects),
    css: generateAppThemeCSS(activeTheme, themeStore.globalEffects),
  };
}

function createWindow() {
  const activeTheme = getActiveTheme(themeStore);
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    frame: false,
    titleBarStyle: IS_MAC ? 'hiddenInset' : 'hidden',
    backgroundColor: activeTheme.colors.bg,
    icon: APP_ICON_PATH,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  Menu.setApplicationMenu(null);
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  mainWindow.on('maximize', sendWindowState);
  mainWindow.on('unmaximize', sendWindowState);
  mainWindow.on('enter-full-screen', sendWindowState);
  mainWindow.on('leave-full-screen', sendWindowState);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function getBinaryInstallBaseDir() {
  return app.isPackaged ? app.getPath('userData') : __dirname;
}

function registerIpc() {
  // App & Window
  ipcMain.handle('app:get-info', () => ({
    name: 'Wired Downloader',
    version: app.getVersion(),
    platform: process.platform,
    logoDataUrl,
  }));

  ipcMain.handle('window:get-state', () => getWindowState());
  ipcMain.handle('window:minimize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
  });
  ipcMain.handle('window:toggle-maximize', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.handle('window:close', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
  });

  // Clipboard & OS Shell
  ipcMain.handle('clipboard:read-text', () => {
    try {
      return clipboard.readText() || '';
    } catch (_e) {
      return '';
    }
  });

  ipcMain.handle('dialog:pick-folder', async (_evt, currentPath) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose download folder',
      defaultPath: currentPath && fs.existsSync(currentPath) ? currentPath : settings.outputDir,
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || !result.filePaths.length) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('shell:open-path', async (_evt, targetPath) => {
    if (!targetPath || !fs.existsSync(targetPath)) {
      return { ok: false, error: 'File not found on disk' };
    }
    const err = await shell.openPath(targetPath);
    return err ? { ok: false, error: err } : { ok: true };
  });

  ipcMain.handle('shell:show-in-folder', (_evt, targetPath) => {
    if (!targetPath || !fs.existsSync(targetPath)) {
      return { ok: false, error: 'File not found on disk' };
    }
    shell.showItemInFolder(targetPath);
    return { ok: true };
  });

  ipcMain.handle('shell:open-external', async (_evt, url) => {
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
      return { ok: true };
    }
    return { ok: false };
  });

  // Engines
  ipcMain.handle('engine:status', () =>
    getEngineStatus(__dirname, app.getPath('userData'))
  );

  ipcMain.handle('engine:install-ytdlp', async () => {
    const targetDir = path.join(getBinaryInstallBaseDir(), 'bin');
    const res = await downloadYtdlp(targetDir, (progress) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('engine:install-progress', progress);
      }
    });
    return res;
  });

  ipcMain.handle('engine:install-ffmpeg', async () => {
    const targetBase = getBinaryInstallBaseDir();
    const res = await downloadFfmpeg(targetBase, (progress) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('engine:install-progress', progress);
      }
    });
    return res;
  });

  // Themes
  ipcMain.handle('themes:get-state', () => buildThemePayload());

  ipcMain.handle('themes:select', (_evt, themeId) => {
    themeStore.activeThemeId = String(themeId || 'wired-neon');
    themeStore = saveThemeStore(app.getPath('userData'), themeStore);
    const active = getActiveTheme(themeStore);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setBackgroundColor(active.colors.bg);
    }
    return buildThemePayload();
  });

  ipcMain.handle('themes:set-global-effects', (_evt, effects) => {
    themeStore.globalEffects = normalizeGlobalEffects(effects);
    themeStore = saveThemeStore(app.getPath('userData'), themeStore);
    return buildThemePayload();
  });

  ipcMain.handle('themes:save-custom', (_evt, rawTheme) => {
    const normalized = normalizeTheme(rawTheme, true);
    if (!normalized.id.startsWith('custom-')) {
      normalized.id = `custom-${Date.now()}`;
    }
    const existingIdx = themeStore.customThemes.findIndex((t) => t.id === normalized.id);
    if (existingIdx >= 0) {
      themeStore.customThemes[existingIdx] = normalized;
    } else {
      themeStore.customThemes.push(normalized);
    }
    themeStore.activeThemeId = normalized.id;
    themeStore = saveThemeStore(app.getPath('userData'), themeStore);
    const active = getActiveTheme(themeStore);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setBackgroundColor(active.colors.bg);
    }
    return buildThemePayload();
  });

  ipcMain.handle('themes:delete-custom', (_evt, themeId) => {
    themeStore.customThemes = themeStore.customThemes.filter((t) => t.id !== themeId);
    if (themeStore.activeThemeId === themeId) {
      themeStore.activeThemeId = 'wired-neon';
    }
    themeStore = saveThemeStore(app.getPath('userData'), themeStore);
    const active = getActiveTheme(themeStore);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setBackgroundColor(active.colors.bg);
    }
    return buildThemePayload();
  });

  ipcMain.handle('themes:import-json', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Import Wired Theme (.json)',
      filters: [{ name: 'Theme JSON', extensions: ['json'] }],
      properties: ['openFile'],
    });
    if (res.canceled || !res.filePaths.length) return { cancelled: true };
    const rawText = fs.readFileSync(res.filePaths[0], 'utf8');
    const parsed = JSON.parse(rawText);
    const imported = normalizeTheme(
      { ...parsed, id: `custom-${Date.now()}` },
      true
    );
    themeStore.customThemes.push(imported);
    themeStore.activeThemeId = imported.id;
    themeStore = saveThemeStore(app.getPath('userData'), themeStore);
    return { cancelled: false, payload: buildThemePayload(), importedName: imported.name };
  });

  ipcMain.handle('themes:export-json', async (_evt, themeObj) => {
    const theme = normalizeTheme(themeObj || getActiveTheme(themeStore));
    const safeName = theme.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'wired-theme';
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Wired Theme (.json)',
      defaultPath: `${safeName}.json`,
      filters: [{ name: 'Theme JSON', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePath) return { cancelled: true };
    fs.writeFileSync(res.filePath, JSON.stringify(theme, null, 2), 'utf8');
    return { cancelled: false, filePath: res.filePath };
  });

  // Settings & History
  ipcMain.handle('settings:get', () => ({ ...settings }));

  ipcMain.handle('settings:update', (_evt, partial) => {
    settings = saveSettings(app.getPath('userData'), partial);
    if (downloadManager) {
      downloadManager.setMaxConcurrent(settings.maxConcurrent);
    }
    return { ...settings };
  });

  ipcMain.handle('history:list', () => loadHistory(app.getPath('userData')));
  ipcMain.handle('history:remove', (_evt, id) => removeHistoryEntry(app.getPath('userData'), id));
  ipcMain.handle('history:clear', () => clearHistory(app.getPath('userData')));

  // Media Inspection & Download Queue
  ipcMain.handle('media:inspect', async (_evt, { url, forcePlaylist } = {}) => {
    const cleanUrl = String(url || '').trim();
    if (!isValidMediaUrl(cleanUrl)) {
      throw new Error('Please paste a valid HTTP/HTTPS video or playlist URL.');
    }
    return downloadManager.inspectUrl(cleanUrl, {
      forcePlaylist: Boolean(forcePlaylist),
      cookiesBrowser: settings.cookiesBrowser,
    });
  });

  ipcMain.handle('downloads:list', () => downloadManager.getJobs());
  ipcMain.handle('downloads:enqueue', (_evt, spec) => downloadManager.enqueue(spec));
  ipcMain.handle('downloads:enqueue-many', (_evt, specs) =>
    Array.isArray(specs) ? downloadManager.enqueueMany(specs) : []
  );
  ipcMain.handle('downloads:cancel', (_evt, id) => downloadManager.cancelJob(id));
  ipcMain.handle('downloads:retry', (_evt, id) => downloadManager.retryJob(id));
  ipcMain.handle('downloads:remove', (_evt, id) => downloadManager.removeJob(id));
  ipcMain.handle('downloads:clear-completed', () => downloadManager.clearCompleted());
  ipcMain.handle('downloads:retry-failed', () => downloadManager.retryFailed());

  // App Auto-Updater
  ipcMain.handle('updater:get-status', () =>
    appUpdater ? appUpdater.getStatus() : null
  );
  ipcMain.handle('updater:check', () =>
    appUpdater ? appUpdater.checkForUpdates({ silent: false }) : null
  );
  ipcMain.handle('updater:download', () =>
    appUpdater ? appUpdater.downloadUpdate() : null
  );
  ipcMain.handle('updater:install', () =>
    appUpdater
      ? appUpdater.installUpdate(() => {
          if (downloadManager) downloadManager.shutdown();
          setTimeout(() => app.quit(), 500);
        })
      : null
  );
  ipcMain.handle('updater:open-release', (_evt, url) => {
    const target =
      typeof url === 'string' && url.startsWith('https://github.com/')
        ? url
        : `${GITHUB_REPO_URL}/releases`;
    shell.openExternal(target);
    return { ok: true };
  });
}

app.whenReady().then(() => {
  const userDataPath = app.getPath('userData');
  logoDataUrl = loadLogoDataUrl();
  themeStore = loadThemeStore(userDataPath);
  settings = loadSettings(userDataPath);

  downloadManager = new DownloadManager({
    appBaseDir: __dirname,
    userDataPath,
    maxConcurrent: settings.maxConcurrent,
  });

  downloadManager.on('updated', (jobs) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('downloads:updated', jobs);
    }
  });

  downloadManager.on('job-completed', (job) => {
    if (settings.notifyOnComplete && Notification.isSupported()) {
      try {
        const note = new Notification({
          title: 'Wired Downloader',
          body: `Finished: ${job.title}`,
          icon: APP_ICON_PATH,
        });
        note.on('click', () => {
          if (job.finalPath && fs.existsSync(job.finalPath)) {
            shell.showItemInFolder(job.finalPath);
          }
        });
        note.show();
      } catch (_e) {}
    }
  });

  appUpdater = new AppUpdater(app.getVersion(), {
    onStatusChange: (status) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('updater:status-updated', status);
      }
    },
  });

  registerIpc();
  createWindow();

  const startupUpdateTimer = setTimeout(() => {
    if (appUpdater) appUpdater.checkForUpdates({ silent: true });
  }, 6000);
  if (typeof startupUpdateTimer.unref === 'function') startupUpdateTimer.unref();

  const periodicUpdateTimer = setInterval(() => {
    if (appUpdater) appUpdater.checkForUpdates({ silent: true });
  }, 4 * 60 * 60 * 1000);
  if (typeof periodicUpdateTimer.unref === 'function') periodicUpdateTimer.unref();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  if (downloadManager) {
    downloadManager.shutdown();
  }
});

app.on('window-all-closed', () => {
  if (!IS_MAC) app.quit();
});
