const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { parseMediaInfo, isValidMediaUrl, extractPlaylistUrl } = require('../src/formatParser');
const { buildYtdlpArgs } = require('../src/downloadManager');
const {
  BUILTIN_THEMES,
  generateAppThemeCSS,
  loadThemeStore,
  saveThemeStore,
  getActiveTheme,
  isLightHex,
} = require('../src/themes');
const {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  loadHistory,
  addHistoryEntry,
  removeHistoryEntry,
  clearHistory,
} = require('../src/store');

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('formatParser parses single video presets, HDR, codecs, and linked playlist', () => {
  const sample = {
    id: 'abc12345678',
    title: 'Sample 4K HDR Video',
    uploader: 'Wired Channel',
    duration: 120,
    duration_string: '2:00',
    view_count: 50000,
    upload_date: '20261201',
    webpage_url: 'https://www.youtube.com/watch?v=abc12345678&list=PL12345',
    thumbnails: [
      { url: 'https://i.ytimg.com/vi/abc12345678/mqdefault.jpg', width: 320, height: 180 },
      { url: 'https://i.ytimg.com/vi/abc12345678/maxresdefault.jpg', width: 1280, height: 720 },
    ],
    chapters: [{ title: 'Intro', start_time: 0, end_time: 30 }],
    formats: [
      {
        format_id: '337',
        height: 2160,
        width: 3840,
        fps: 60,
        ext: 'webm',
        vcodec: 'vp9.2',
        acodec: 'none',
        dynamic_range: 'HDR10',
        tbr: 20000,
      },
      {
        format_id: '401',
        height: 2160,
        width: 3840,
        fps: 60,
        ext: 'mp4',
        vcodec: 'av01.0.13M.08',
        acodec: 'none',
        filesize: 150000000,
      },
      {
        format_id: '299',
        height: 1080,
        width: 1920,
        fps: 60,
        ext: 'mp4',
        vcodec: 'avc1.64002a',
        acodec: 'none',
        filesize: 80000000,
      },
      {
        format_id: '251',
        ext: 'webm',
        vcodec: 'none',
        acodec: 'opus',
        abr: 160,
        asr: 48000,
        filesize: 2400000,
      },
      {
        format_id: '140',
        ext: 'm4a',
        vcodec: 'none',
        acodec: 'mp4a.40.2',
        abr: 128,
        asr: 44100,
        filesize: 1900000,
      },
    ],
  };

  const parsed = parseMediaInfo(sample, sample.webpage_url);
  assert.equal(parsed.type, 'video');
  assert.equal(parsed.title, 'Sample 4K HDR Video');
  assert.equal(parsed.hasLinkedPlaylist, true);
  assert.equal(parsed.playlistUrl, 'https://www.youtube.com/playlist?list=PL12345');
  assert.equal(parsed.thumbnail, 'https://i.ytimg.com/vi/abc12345678/maxresdefault.jpg');
  assert.equal(parsed.videoPresets.length, 2);
  assert.equal(parsed.videoPresets[0].height, 2160);
  assert.equal(parsed.videoPresets[0].hasHdr, true);
  assert.equal(parsed.videoPresets[0].maxFps, 60);
  assert.deepEqual(parsed.videoPresets[0].codecs, ['av1', 'vp9']);
  assert.equal(parsed.videoPresets[1].height, 1080);
  assert.equal(parsed.videoPresets[1].hasHdr, false);
  assert.equal(parsed.audioStreams[0].formatId, '251');
  assert.equal(parsed.bestAudioAbr, 160);
});

test('formatParser parses playlist entries and validates URLs', () => {
  assert.equal(isValidMediaUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), true);
  assert.equal(isValidMediaUrl('not-a-url'), false);
  assert.equal(
    extractPlaylistUrl('https://www.youtube.com/watch?v=xyz&list=PLABC'),
    'https://www.youtube.com/playlist?list=PLABC'
  );

  const pl = parseMediaInfo(
    {
      _type: 'playlist',
      id: 'PLABC',
      title: 'My Mix',
      uploader: 'Creator',
      entries: [
        { id: 'vid1', title: 'Track One', duration: 185 },
        { id: 'vid2', title: 'Track Two', duration: 240, url: 'https://www.youtube.com/watch?v=vid2' },
      ],
    },
    'https://www.youtube.com/playlist?list=PLABC'
  );

  assert.equal(pl.type, 'playlist');
  assert.equal(pl.playlistCount, 2);
  assert.equal(pl.entries[0].durationString, '3:05');
  assert.equal(pl.entries[0].url, 'https://www.youtube.com/watch?v=vid1');
});

test('buildYtdlpArgs builds Video+Audio MP4 with AAC compat and --no-simulate', () => {
  const args = buildYtdlpArgs(
    {
      url: 'https://www.youtube.com/watch?v=abc12345678',
      outputDir: 'C:\\Downloads',
      options: {
        mode: 'video-audio',
        videoQuality: '1080',
        videoCodec: 'h264',
        container: 'mp4',
        audioBitrate: '192',
        compatAac: true,
        embedThumbnail: true,
        embedMetadata: true,
        embedChapters: true,
        sponsorBlock: 'remove',
        subtitles: 'embed-en',
        clipStart: '0:10',
        clipEnd: '1:00',
      },
    },
    'C:\\ffmpeg\\bin'
  );

  assert.ok(args.includes('--no-simulate'));
  assert.ok(args.includes('--print'));
  assert.ok(args.includes('--ffmpeg-location'));
  assert.ok(args.includes('C:\\ffmpeg\\bin'));
  assert.ok(args.includes('--merge-output-format'));
  assert.ok(args.includes('mp4'));
  assert.ok(args.includes('--postprocessor-args'));
  assert.ok(args.some((a) => a.includes('-c:a aac -b:a 192k')));
  assert.ok(args.includes('--download-sections'));
  assert.ok(args.includes('*0:10-1:00'));
  assert.ok(args.includes('--force-keyframes-at-cuts'));
  assert.ok(args.includes('--sponsorblock-remove'));
  assert.ok(args.includes('--embed-subs'));
  assert.ok(args.includes('--embed-thumbnail'));
  assert.ok(args.includes('--embed-metadata'));
  assert.ok(args.includes('--embed-chapters'));
});

test('buildYtdlpArgs handles MP3 320k, lossless FLAC, WAV (no thumbnail), and custom streams', () => {
  const mp3Args = buildYtdlpArgs({
    url: 'https://youtu.be/abc',
    outputDir: 'C:\\Music',
    options: { mode: 'audio-only', audioFormat: 'mp3', audioBitrate: '320', embedThumbnail: true },
  });
  assert.ok(mp3Args.includes('--audio-format'));
  assert.ok(mp3Args.includes('mp3'));
  assert.ok(mp3Args.includes('--audio-quality'));
  assert.ok(mp3Args.includes('320K'));
  assert.ok(mp3Args.includes('--embed-thumbnail'));

  const flacArgs = buildYtdlpArgs({
    url: 'https://youtu.be/abc',
    outputDir: 'C:\\Music',
    options: { mode: 'audio-only', audioFormat: 'flac', audioBitrate: '320', embedThumbnail: true },
  });
  assert.ok(flacArgs.includes('flac'));
  assert.ok(!flacArgs.includes('--audio-quality'));

  const wavArgs = buildYtdlpArgs({
    url: 'https://youtu.be/abc',
    outputDir: 'C:\\Music',
    options: { mode: 'audio-only', audioFormat: 'wav', audioBitrate: 'best', embedThumbnail: true },
  });
  assert.ok(wavArgs.includes('wav'));
  assert.ok(!wavArgs.includes('--embed-thumbnail'));

  const customArgs = buildYtdlpArgs({
    url: 'https://youtu.be/abc',
    outputDir: 'C:\\Video',
    options: { mode: 'video-audio', container: 'mkv', customVideoFormatId: '401', customAudioFormatId: '251' },
  });
  assert.ok(customArgs.includes('401+251'));
  assert.ok(customArgs.includes('mkv'));
});

test('themes engine exposes all 15 Wired themes and persists store', () => {
  assert.equal(BUILTIN_THEMES.length, 15);
  assert.equal(BUILTIN_THEMES[0].id, 'wired-neon');
  assert.equal(isLightHex('#f7f6fb'), true);
  assert.equal(isLightHex('#0b0812'), false);

  const lain = BUILTIN_THEMES.find((t) => t.id === 'wired-lain');
  assert.ok(lain);
  const lainCss = generateAppThemeCSS(lain, { accentGlow: true });
  assert.ok(lainCss.includes('--wd-accent: #ff2a6d;'));
  assert.ok(lainCss.includes('CRT scanline sheen'));

  const tmp = makeTempDir('wd-themes-');
  try {
    const initial = loadThemeStore(tmp);
    assert.equal(initial.activeThemeId, 'wired-neon');
    saveThemeStore(tmp, {
      activeThemeId: 'wired-daylight',
      customThemes: [{ id: 'custom-1', name: 'Test Pink', colors: { bg: '#100010', accent: '#ff00aa' } }],
      globalEffects: { accentGlow: false },
    });
    const loaded = loadThemeStore(tmp);
    assert.equal(loaded.activeThemeId, 'wired-daylight');
    assert.equal(loaded.globalEffects.accentGlow, false);
    assert.equal(loaded.customThemes.length, 1);
    assert.equal(getActiveTheme(loaded).id, 'wired-daylight');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('store persists settings and download history', () => {
  const tmp = makeTempDir('wd-store-');
  try {
    const defaults = loadSettings(tmp);
    assert.equal(defaults.defaultContainer, DEFAULT_SETTINGS.defaultContainer);

    const updated = saveSettings(tmp, { maxConcurrent: 9, defaultAudioFormat: 'flac', notifyOnComplete: false });
    assert.equal(updated.maxConcurrent, 4);
    assert.equal(updated.defaultAudioFormat, 'flac');
    assert.equal(updated.notifyOnComplete, false);

    assert.equal(loadHistory(tmp).length, 0);
    addHistoryEntry(tmp, { id: 'h1', title: 'First', mode: 'audio-only', fileSize: 1234 });
    addHistoryEntry(tmp, { id: 'h2', title: 'Second', mode: 'video-audio', fileSize: 5678 });
    assert.equal(loadHistory(tmp).length, 2);
    assert.equal(loadHistory(tmp)[0].id, 'h2');

    removeHistoryEntry(tmp, 'h1');
    assert.equal(loadHistory(tmp).length, 1);

    clearHistory(tmp);
    assert.equal(loadHistory(tmp).length, 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('updater compares versions, selects platform assets, and validates installers', () => {
  const {
    compareVersions,
    selectReleaseAsset,
    selectLatestReleaseForPlatform,
    isValidInstallerFile,
  } = require('../src/updater');

  assert.equal(compareVersions('1.1.0', '1.0.0'), 1);
  assert.equal(compareVersions('v1.0.0', '1.0.0'), 0);
  assert.equal(compareVersions('1.0.0', '1.2.3'), -1);

  const winAssets = [
    { name: 'Wired-Downloader-Setup.exe.blockmap', size: 1000 },
    { name: 'Wired-Downloader-uninstaller.exe', size: 200000 },
    { name: 'Wired-Downloader-Setup.exe', size: 225000000 },
  ];
  assert.equal(selectReleaseAsset(winAssets, 'win32', 'x64')?.name, 'Wired-Downloader-Setup.exe');

  const macAssets = [
    { name: 'Wired-Downloader-mac-x64.dmg', size: 200000000 },
    { name: 'Wired-Downloader-mac-arm64.dmg', size: 200000000 },
  ];
  assert.equal(selectReleaseAsset(macAssets, 'darwin', 'arm64')?.name, 'Wired-Downloader-mac-arm64.dmg');
  assert.equal(selectReleaseAsset(macAssets, 'darwin', 'x64')?.name, 'Wired-Downloader-mac-x64.dmg');

  const releases = [
    { tag_name: 'v2.0.0', draft: true, prerelease: false, assets: winAssets },
    { tag_name: 'v1.5.0-beta', draft: false, prerelease: true, assets: winAssets },
    { tag_name: 'v1.3.0-mac', draft: false, prerelease: false, assets: macAssets },
    { tag_name: 'v1.1.0', draft: false, prerelease: false, assets: winAssets },
    { tag_name: 'v1.0.0', draft: false, prerelease: false, assets: winAssets },
  ];
  const latestWin = selectLatestReleaseForPlatform(releases, 'win32', 'x64');
  assert.equal(latestWin?.version, '1.1.0');

  const tmp = makeTempDir('wd-upd-');
  try {
    const validExe = path.join(tmp, 'setup.exe');
    const buf = Buffer.alloc(1024 * 1024 + 16);
    buf[0] = 0x4d;
    buf[1] = 0x5a;
    fs.writeFileSync(validExe, buf);
    assert.equal(isValidInstallerFile(validExe, 'win32'), true);

    const badExe = path.join(tmp, 'bad.exe');
    fs.writeFileSync(badExe, Buffer.from('not an exe'));
    assert.equal(isValidInstallerFile(badExe, 'win32'), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
