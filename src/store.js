const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const MAX_HISTORY_ENTRIES = 500;

const VALID_MODES = new Set(['video-audio', 'audio-only', 'video-only']);
const VALID_CODECS = new Set(['auto', 'h264', 'vp9', 'av1']);
const VALID_CONTAINERS = new Set(['mp4', 'mkv', 'webm']);
const VALID_AUDIO_FORMATS = new Set(['mp3', 'm4a', 'opus', 'flac', 'wav', 'vorbis']);
const VALID_AUDIO_BITRATES = new Set(['best', '320', '256', '192', '128', '96', '64']);
const VALID_SPONSORBLOCK = new Set(['off', 'remove', 'mark']);
const VALID_COOKIES = new Set(['none', 'chrome', 'edge', 'firefox', 'brave', 'opera']);

const DEFAULT_SETTINGS = {
  outputDir: path.join(os.homedir(), 'Downloads'),
  maxConcurrent: 2,
  defaultMode: 'video-audio',
  defaultVideoQuality: 'best',
  defaultVideoCodec: 'auto',
  defaultContainer: 'mp4',
  defaultAudioFormat: 'mp3',
  defaultAudioBitrate: '320',
  compatAac: true,
  embedThumbnail: true,
  embedMetadata: true,
  embedChapters: true,
  sponsorBlock: 'off',
  filenameTemplate: '%(title)s.%(ext)s',
  cookiesBrowser: 'none',
  speedLimit: '',
  autoInspectOnPaste: true,
  notifyOnComplete: true,
};

function getSettingsPath(userDataPath) {
  return path.join(userDataPath, 'wired-downloader-settings.json');
}

function getHistoryPath(userDataPath) {
  return path.join(userDataPath, 'wired-downloader-history.json');
}

function clampConcurrent(val) {
  const num = Number.parseInt(val, 10);
  if (!Number.isFinite(num)) return DEFAULT_SETTINGS.maxConcurrent;
  return Math.min(4, Math.max(1, num));
}

function normalizeSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    outputDir:
      typeof src.outputDir === 'string' && src.outputDir.trim()
        ? src.outputDir.trim()
        : DEFAULT_SETTINGS.outputDir,
    maxConcurrent: clampConcurrent(src.maxConcurrent),
    defaultMode: VALID_MODES.has(src.defaultMode)
      ? src.defaultMode
      : DEFAULT_SETTINGS.defaultMode,
    defaultVideoQuality:
      typeof src.defaultVideoQuality === 'string' && src.defaultVideoQuality.trim()
        ? src.defaultVideoQuality.trim()
        : DEFAULT_SETTINGS.defaultVideoQuality,
    defaultVideoCodec: VALID_CODECS.has(src.defaultVideoCodec)
      ? src.defaultVideoCodec
      : DEFAULT_SETTINGS.defaultVideoCodec,
    defaultContainer: VALID_CONTAINERS.has(src.defaultContainer)
      ? src.defaultContainer
      : DEFAULT_SETTINGS.defaultContainer,
    defaultAudioFormat: VALID_AUDIO_FORMATS.has(src.defaultAudioFormat)
      ? src.defaultAudioFormat
      : DEFAULT_SETTINGS.defaultAudioFormat,
    defaultAudioBitrate: VALID_AUDIO_BITRATES.has(String(src.defaultAudioBitrate))
      ? String(src.defaultAudioBitrate)
      : DEFAULT_SETTINGS.defaultAudioBitrate,
    compatAac:
      typeof src.compatAac === 'boolean'
        ? src.compatAac
        : DEFAULT_SETTINGS.compatAac,
    embedThumbnail:
      typeof src.embedThumbnail === 'boolean'
        ? src.embedThumbnail
        : DEFAULT_SETTINGS.embedThumbnail,
    embedMetadata:
      typeof src.embedMetadata === 'boolean'
        ? src.embedMetadata
        : DEFAULT_SETTINGS.embedMetadata,
    embedChapters:
      typeof src.embedChapters === 'boolean'
        ? src.embedChapters
        : DEFAULT_SETTINGS.embedChapters,
    sponsorBlock: VALID_SPONSORBLOCK.has(src.sponsorBlock)
      ? src.sponsorBlock
      : DEFAULT_SETTINGS.sponsorBlock,
    filenameTemplate:
      typeof src.filenameTemplate === 'string' && src.filenameTemplate.trim()
        ? src.filenameTemplate.trim()
        : DEFAULT_SETTINGS.filenameTemplate,
    cookiesBrowser: VALID_COOKIES.has(src.cookiesBrowser)
      ? src.cookiesBrowser
      : DEFAULT_SETTINGS.cookiesBrowser,
    speedLimit:
      typeof src.speedLimit === 'string'
        ? src.speedLimit.trim().replace(/\s+/g, '')
        : DEFAULT_SETTINGS.speedLimit,
    autoInspectOnPaste:
      typeof src.autoInspectOnPaste === 'boolean'
        ? src.autoInspectOnPaste
        : DEFAULT_SETTINGS.autoInspectOnPaste,
    notifyOnComplete:
      typeof src.notifyOnComplete === 'boolean'
        ? src.notifyOnComplete
        : DEFAULT_SETTINGS.notifyOnComplete,
  };
}

function loadSettings(userDataPath) {
  const filePath = getSettingsPath(userDataPath);
  try {
    if (!fs.existsSync(filePath)) {
      return { ...DEFAULT_SETTINGS };
    }
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return normalizeSettings(raw);
  } catch (err) {
    console.error('Failed to load settings:', err);
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(userDataPath, partial) {
  const current = loadSettings(userDataPath);
  const merged = normalizeSettings({ ...current, ...(partial || {}) });
  const filePath = getSettingsPath(userDataPath);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(merged, null, 2), 'utf8');
  return merged;
}

function loadHistory(userDataPath) {
  const filePath = getHistoryPath(userDataPath);
  try {
    if (!fs.existsSync(filePath)) {
      return [];
    }
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch (err) {
    console.error('Failed to load history:', err);
    return [];
  }
}

function writeHistory(userDataPath, entries) {
  const filePath = getHistoryPath(userDataPath);
  const capped = entries.slice(0, MAX_HISTORY_ENTRIES);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(capped, null, 2), 'utf8');
  return capped;
}

function addHistoryEntry(userDataPath, entry) {
  const list = loadHistory(userDataPath);
  const item = {
    id: entry.id || `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    url: entry.url || '',
    title: entry.title || 'Untitled',
    channel: entry.channel || '',
    thumbnail: entry.thumbnail || '',
    mode: entry.mode || 'video-audio',
    qualityLabel: entry.qualityLabel || '',
    formatSummary: entry.formatSummary || '',
    finalPath: entry.finalPath || '',
    outputDir: entry.outputDir || '',
    fileSize: Number(entry.fileSize) || 0,
    options: entry.options || null,
    completedAt: entry.completedAt || new Date().toISOString(),
  };
  const filtered = list.filter((x) => x.id !== item.id);
  return writeHistory(userDataPath, [item, ...filtered]);
}

function removeHistoryEntry(userDataPath, id) {
  const list = loadHistory(userDataPath);
  const next = list.filter((x) => x.id !== id);
  return writeHistory(userDataPath, next);
}

function clearHistory(userDataPath) {
  return writeHistory(userDataPath, []);
}

module.exports = {
  DEFAULT_SETTINGS,
  normalizeSettings,
  loadSettings,
  saveSettings,
  loadHistory,
  addHistoryEntry,
  removeHistoryEntry,
  clearHistory,
};
