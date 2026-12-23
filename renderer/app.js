(() => {
  'use strict';

  const api = window.wiredApi;

  const COLOR_FIELDS = [
    { key: 'bg', label: 'Background' },
    { key: 'surface', label: 'Surface' },
    { key: 'surfaceHover', label: 'Hover / Chips' },
    { key: 'playerBar', label: 'Sidebar & Title Bar' },
    { key: 'accent', label: 'Primary Accent' },
    { key: 'accentSecondary', label: 'Secondary Accent' },
    { key: 'text', label: 'Primary Text' },
    { key: 'textMuted', label: 'Muted Text' },
  ];

  const AUDIO_FORMATS = [
    { id: 'mp3', label: 'MP3', desc: 'Universal lossy' },
    { id: 'm4a', label: 'M4A', desc: 'AAC · Apple / mobile' },
    { id: 'opus', label: 'OPUS', desc: 'Best quality per MB' },
    { id: 'flac', label: 'FLAC', desc: 'Lossless archive' },
    { id: 'wav', label: 'WAV', desc: 'Uncompressed PCM' },
    { id: 'vorbis', label: 'OGG', desc: 'Vorbis open codec' },
  ];

  const AUDIO_BITRATES = [
    { id: 'best', label: 'Best' },
    { id: '320', label: '320k' },
    { id: '256', label: '256k' },
    { id: '192', label: '192k' },
    { id: '128', label: '128k' },
    { id: '96', label: '96k' },
    { id: '64', label: '64k' },
  ];

  const LOSSY_FORMATS = new Set(['mp3', 'm4a', 'opus', 'vorbis']);

  const state = {
    appInfo: { name: 'Wired Downloader', version: '1.0.0', platform: 'win32', logoDataUrl: '' },
    activeView: 'downloader',
    settings: null,
    themeState: null,
    themeFilter: 'all',
    editorDraft: null,
    editorOpen: false,
    engines: { ytdlp: { ready: false, path: '', version: '' }, ffmpeg: { ready: false, path: '', binDir: '', version: '' } },
    engineProgress: {},
    jobs: [],
    history: [],
    historyQuery: '',
    historyFilter: 'all',
    urlInput: '',
    inspecting: false,
    inspectError: '',
    mediaInfo: null,
    config: {
      mode: 'video-audio',
      videoQuality: 'best',
      videoCodec: 'auto',
      container: 'mp4',
      audioFormat: 'mp3',
      audioBitrate: '320',
      compatAac: true,
      embedThumbnail: true,
      embedMetadata: true,
      embedChapters: true,
      sponsorBlock: 'off',
      subtitles: 'off',
      clipStart: '',
      clipEnd: '',
      filenameTemplate: '%(title)s.%(ext)s',
      cookiesBrowser: 'none',
      outputDir: '',
      customVideoFormatId: '',
      customAudioFormatId: '',
    },
    showStreamMatrix: false,
    showAdvanced: false,
    playlistSearch: '',
    playlistSelected: new Set(),
    updater: {
      currentVersion: '1.0.0',
      status: 'idle',
      latestVersion: '',
      releaseName: '',
      releaseNotes: '',
      releaseUrl: 'https://github.com/Wired-Lain/Wired-Downloader/releases',
      downloadUrl: '',
      assetName: '',
      assetSize: 0,
      downloadProgress: 0,
      downloadedPath: '',
      lastCheckedAt: null,
      error: '',
    },
    popupHiddenForDownload: false,
  };

  const DISMISSED_UPDATE_KEY = 'wd_dismissed_update_version';

  function getDismissedUpdateVersion() {
    try {
      return typeof localStorage !== 'undefined'
        ? String(localStorage.getItem(DISMISSED_UPDATE_KEY) || '')
        : '';
    } catch (_e) {
      return '';
    }
  }

  function dismissUpdateVersion(ver) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(DISMISSED_UPDATE_KEY, String(ver || ''));
      }
    } catch (_e) {}
    renderUpdatePopup();
  }

  // --- Safe DOM Helper ---
  function appendChildSafe(parent, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) {
      for (const item of child) appendChildSafe(parent, item);
    } else if (typeof child === 'string' || typeof child === 'number') {
      parent.appendChild(document.createTextNode(String(child)));
    } else {
      parent.appendChild(child);
    }
  }

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    let hasDeferredValue = false;
    let deferredValue = '';
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'className') node.className = v;
      else if (k === 'textContent') node.textContent = String(v);
      else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
      else if (k.startsWith('on') && typeof v === 'function') {
        node.addEventListener(k.slice(2).toLowerCase(), v);
      } else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'hidden') {
        node[k] = Boolean(v);
      } else if (k === 'value') {
        hasDeferredValue = true;
        deferredValue = String(v);
      } else {
        node.setAttribute(k, String(v));
      }
    }
    appendChildSafe(node, children);
    if (hasDeferredValue) {
      node.value = deferredValue;
    }
    return node;
  }

  function svgIcon(paths, strokeWidth = 1.8, size = 16) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', String(strokeWidth));
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    for (const d of paths) {
      const p = document.createElementNS(ns, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    }
    return svg;
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return '—';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let i = 0;
    let val = n;
    while (val >= 1024 && i < units.length - 1) {
      val /= 1024;
      i += 1;
    }
    return `${val >= 100 || i === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[i]}`;
  }

  function formatEta(seconds) {
    const s = Math.max(0, Math.floor(Number(seconds) || 0));
    if (!s) return '—';
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${sec}s`;
    return `${sec}s`;
  }

  function formatViews(num) {
    const n = Number(num) || 0;
    if (!n) return '';
    if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B views`;
    if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M views`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K views`;
    return `${n} views`;
  }

  function formatUploadDate(ymd) {
    if (!/^\d{8}$/.test(String(ymd || ''))) return '';
    return `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
  }

  function showToast(message, isError = false) {
    const container = document.getElementById('wd-toast-container');
    if (!container) return;
    const node = el('div', {
      className: `wd-toast${isError ? ' error' : ''}`,
      textContent: message,
    });
    container.appendChild(node);
    setTimeout(() => node.remove(), 3400);
  }

  function applyThemeCss(themePayload) {
    state.themeState = themePayload;
    const styleEl = document.getElementById('wd-theme-style');
    if (styleEl && themePayload && typeof themePayload.css === 'string') {
      styleEl.textContent = themePayload.css;
    }
  }

  function syncConfigFromSettings(s) {
    state.config = {
      ...state.config,
      mode: s.defaultMode || 'video-audio',
      videoQuality: s.defaultVideoQuality || 'best',
      videoCodec: s.defaultVideoCodec || 'auto',
      container: s.defaultContainer || 'mp4',
      audioFormat: s.defaultAudioFormat || 'mp3',
      audioBitrate: s.defaultAudioBitrate || '320',
      compatAac: s.compatAac !== false,
      embedThumbnail: s.embedThumbnail !== false,
      embedMetadata: s.embedMetadata !== false,
      embedChapters: s.embedChapters !== false,
      sponsorBlock: s.sponsorBlock || 'off',
      filenameTemplate: s.filenameTemplate || '%(title)s.%(ext)s',
      cookiesBrowser: s.cookiesBrowser || 'none',
      outputDir: s.outputDir || '',
    };
  }

  function updateChrome() {
    const activeJobs = state.jobs.filter((j) =>
      j.status === 'downloading' || j.status === 'fetching' || j.status === 'processing'
    );
    const queuedCount = state.jobs.filter((j) => j.status === 'queued').length;
    const pendingTotal = activeJobs.length + queuedCount;

    const queueBadge = document.getElementById('wd-nav-queue-badge');
    if (queueBadge) {
      queueBadge.hidden = pendingTotal === 0;
      if (pendingTotal > 0) {
        const nodes = [];
        if (activeJobs.length > 0) {
          nodes.push(el('span', { className: 'wd-pulse-dot' }));
          const totalSpeed = activeJobs.reduce((sum, j) => sum + (Number(j.speedBytes) || 0), 0);
          const speedStr = totalSpeed > 0 ? ` • ${formatBytes(totalSpeed)}/s` : '';
          nodes.push(`${pendingTotal}${speedStr}`);
        } else {
          nodes.push(String(pendingTotal));
        }
        queueBadge.replaceChildren(...nodes.map((n) => (typeof n === 'string' ? document.createTextNode(n) : n)));
      }
    }

    const histBadge = document.getElementById('wd-nav-history-badge');
    if (histBadge) {
      histBadge.hidden = state.history.length === 0;
      histBadge.textContent = String(state.history.length);
    }

    const warnDot = document.getElementById('wd-settings-warn-dot');
    if (warnDot) {
      const enginesMissing = !(state.engines.ytdlp.ready && state.engines.ffmpeg.ready);
      const hasUpdate =
        state.updater.status === 'available' || state.updater.status === 'ready';
      warnDot.hidden = !(enginesMissing || hasUpdate);
    }

    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === state.activeView);
    });
  }

  function switchView(view) {
    state.activeView = view;
    updateChrome();
    renderView();
    renderUpdatePopup();
  }

  function computeFormatSummary() {
    const c = state.config;
    if (c.customVideoFormatId || c.customAudioFormatId) {
      const idStr = [c.customVideoFormatId, c.customAudioFormatId].filter(Boolean).join('+');
      return { qualityLabel: `Stream ${idStr}`, formatSummary: c.container.toUpperCase() };
    }
    if (c.mode === 'audio-only') {
      const fmt = c.audioFormat.toUpperCase();
      const rate = LOSSY_FORMATS.has(c.audioFormat)
        ? (c.audioBitrate === 'best' ? 'Best' : `${c.audioBitrate}k`)
        : 'Lossless';
      return { qualityLabel: `${fmt} ${rate}`, formatSummary: 'Audio Only' };
    }
    const q = c.videoQuality === 'best' ? 'Best Quality' : `${c.videoQuality}p`;
    const modeTag = c.mode === 'video-only' ? 'Video Only' : c.container.toUpperCase();
    const codecTag = c.videoCodec !== 'auto' ? ` · ${c.videoCodec.toUpperCase()}` : '';
    return { qualityLabel: q, formatSummary: `${modeTag}${codecTag}` };
  }

  function estimateSelectedBytes() {
    const info = state.mediaInfo;
    if (!info || info.type !== 'video') return 0;
    const c = state.config;
    if (c.customVideoFormatId || c.customAudioFormatId) {
      const v = info.videoStreams.find((s) => s.formatId === c.customVideoFormatId);
      const a = info.audioStreams.find((s) => s.formatId === c.customAudioFormatId);
      return (v?.filesize || 0) + (a?.filesize || 0);
    }
    if (c.mode === 'audio-only') {
      return info.bestAudioBytes || 0;
    }
    const targetH = c.videoQuality === 'best' ? null : Number(c.videoQuality);
    const preset = targetH
      ? info.videoPresets.find((p) => p.height === targetH)
      : info.videoPresets[0];
    if (!preset) return 0;
    return c.mode === 'video-only' ? preset.videoBytes : preset.estimatedBytes;
  }

  async function inspectCurrentUrl(forcePlaylist = false) {
    const url = state.urlInput.trim();
    if (!url) {
      showToast('Paste a YouTube video or playlist URL first', true);
      return;
    }
    state.inspecting = true;
    state.inspectError = '';
    renderView();

    try {
      const info = await api.media.inspect(url, forcePlaylist);
      state.mediaInfo = info;
      state.config.customVideoFormatId = '';
      state.config.customAudioFormatId = '';
      if (info.type === 'playlist') {
        state.playlistSearch = '';
        state.playlistSelected = new Set(info.entries.map((e) => e.id));
      } else if (info.videoPresets?.length) {
        const want = state.config.videoQuality;
        const exists =
          want === 'best' ||
          info.videoPresets.some((p) => String(p.height) === String(want));
        if (!exists) {
          state.config.videoQuality = 'best';
        }
      }
    } catch (err) {
      state.inspectError = err.message || String(err);
    } finally {
      state.inspecting = false;
      renderView();
    }
  }

  async function enqueueSingle(jumpToQueue) {
    const info = state.mediaInfo;
    if (!info || info.type !== 'video') return;
    const summary = computeFormatSummary();
    await api.downloads.enqueue({
      url: info.webpageUrl || state.urlInput.trim(),
      title: info.title,
      thumbnail: info.thumbnail,
      channel: info.uploader,
      qualityLabel: summary.qualityLabel,
      formatSummary: summary.formatSummary,
      outputDir: state.config.outputDir || state.settings.outputDir,
      options: {
        ...state.config,
        speedLimit: state.settings.speedLimit || '',
      },
    });
    showToast(`Added "${info.title}" to queue`);
    if (jumpToQueue) {
      switchView('queue');
    }
  }

  async function enqueuePlaylistSelected() {
    const info = state.mediaInfo;
    if (!info || info.type !== 'playlist') return;
    const selectedEntries = info.entries.filter((e) => state.playlistSelected.has(e.id));
    if (!selectedEntries.length) {
      showToast('Select at least one playlist item', true);
      return;
    }
    const summary = computeFormatSummary();
    const specs = selectedEntries.map((entry) => ({
      url: entry.url,
      title: entry.title,
      thumbnail: entry.thumbnail,
      channel: entry.uploader || info.uploader,
      qualityLabel: summary.qualityLabel,
      formatSummary: summary.formatSummary,
      outputDir: state.config.outputDir || state.settings.outputDir,
      options: {
        ...state.config,
        customVideoFormatId: '',
        customAudioFormatId: '',
        speedLimit: state.settings.speedLimit || '',
      },
    }));
    await api.downloads.enqueueMany(specs);
    showToast(`Queued ${specs.length} item${specs.length === 1 ? '' : 's'}`);
    switchView('queue');
  }

  // --- Shared Configurator Controls ---
  function renderToggleRow(title, subtitle, checked, onToggle) {
    const sw = el('button', {
      type: 'button',
      className: `wd-switch${checked ? ' on' : ''}`,
      'aria-pressed': String(checked),
      onClick: () => onToggle(!checked),
    });
    return el('div', { className: 'wd-toggle-row' }, [
      el('div', {}, [
        el('div', { className: 'wd-toggle-title', textContent: title }),
        subtitle ? el('div', { className: 'wd-toggle-sub', textContent: subtitle }) : null,
      ]),
      sw,
    ]);
  }

  function renderQualityConfigurator(info) {
    const c = state.config;
    const isSingleVideo = info && info.type === 'video';

    const modeTabs = el('div', { className: 'wd-segmented' }, [
      { id: 'video-audio', label: 'Video + Audio' },
      { id: 'audio-only', label: 'Audio Only' },
      { id: 'video-only', label: 'Video Only' },
    ].map((m) =>
      el('button', {
        type: 'button',
        className: `wd-seg-btn${c.mode === m.id ? ' active' : ''}`,
        textContent: m.label,
        onClick: () => {
          c.mode = m.id;
          c.customVideoFormatId = '';
          c.customAudioFormatId = '';
          renderView();
        },
      })
    ));

    const bodyNodes = [];

    if (c.mode === 'audio-only') {
      const fmtGrid = el(
        'div',
        { className: 'wd-preset-grid' },
        AUDIO_FORMATS.map((f) =>
          el(
            'button',
            {
              type: 'button',
              className: `wd-preset-card${c.audioFormat === f.id ? ' selected' : ''}`,
              onClick: () => {
                c.audioFormat = f.id;
                renderView();
              },
            },
            [
              el('div', { className: 'wd-preset-title', textContent: f.label }),
              el('div', { className: 'wd-preset-meta', textContent: f.desc }),
            ]
          )
        )
      );

      const isLossy = LOSSY_FORMATS.has(c.audioFormat);
      const bitrateRow = el('div', { style: { marginTop: '14px' } }, [
        el('div', {
          className: 'wd-field-label',
          style: { marginBottom: '7px' },
          textContent: isLossy
            ? 'Audio Quality / Bitrate'
            : `Lossless ${c.audioFormat.toUpperCase()} (maximum original fidelity — bitrate cap not needed)`,
        }),
        isLossy
          ? el(
              'div',
              { className: 'wd-filter-pills', style: { flexWrap: 'wrap' } },
              AUDIO_BITRATES.map((b) =>
                el('button', {
                  type: 'button',
                  className: `wd-filter-pill${c.audioBitrate === b.id ? ' active' : ''}`,
                  textContent: b.label,
                  onClick: () => {
                    c.audioBitrate = b.id;
                    renderView();
                  },
                })
              )
            )
          : null,
      ]);

      bodyNodes.push(fmtGrid, bitrateRow);
    } else {
      // Video preset cards
      const presets = isSingleVideo && info.videoPresets.length
        ? [
            {
              height: 'best',
              label: 'Best Available',
              meta: info.videoPresets[0]?.label || 'Auto max',
              hasHdr: info.videoPresets[0]?.hasHdr,
              codecs: info.videoPresets[0]?.codecs || [],
              estimatedBytes: info.videoPresets[0]?.estimatedBytes || 0,
            },
            ...info.videoPresets.map((p) => ({
              height: String(p.height),
              label: p.label,
              meta: p.codecs.map((x) => x.toUpperCase()).join(' · '),
              hasHdr: p.hasHdr,
              codecs: p.codecs,
              estimatedBytes: c.mode === 'video-only' ? p.videoBytes : p.estimatedBytes,
            })),
          ]
        : [
            { height: 'best', label: 'Best Available', meta: 'Auto max', estimatedBytes: 0 },
            { height: '2160', label: '4K (2160p)', meta: 'UHD', estimatedBytes: 0 },
            { height: '1440', label: '1440p QHD', meta: '2K', estimatedBytes: 0 },
            { height: '1080', label: '1080p HD', meta: 'Full HD', estimatedBytes: 0 },
            { height: '720', label: '720p HD', meta: 'HD', estimatedBytes: 0 },
            { height: '480', label: '480p SD', meta: 'SD', estimatedBytes: 0 },
          ];

      const grid = el(
        'div',
        { className: 'wd-preset-grid' },
        presets.map((p) => {
          const isSelected = !c.customVideoFormatId && String(c.videoQuality) === String(p.height);
          return el(
            'button',
            {
              type: 'button',
              className: `wd-preset-card${isSelected ? ' selected' : ''}`,
              onClick: () => {
                c.videoQuality = String(p.height);
                c.customVideoFormatId = '';
                renderView();
              },
            },
            [
              el('div', { className: 'wd-preset-top' }, [
                el('span', { className: 'wd-preset-title', textContent: p.label }),
                p.hasHdr ? el('span', { className: 'wd-mini-tag hdr', textContent: 'HDR' }) : null,
              ]),
              el('div', { className: 'wd-preset-meta' }, [
                p.meta ? el('span', { textContent: p.meta }) : null,
                p.estimatedBytes > 0
                  ? el('span', { textContent: `• ~${formatBytes(p.estimatedBytes)}` })
                  : null,
              ]),
            ]
          );
        })
      );

      const optsGrid = el('div', { className: 'wd-options-grid' }, [
        el('div', { className: 'wd-field' }, [
          el('span', { className: 'wd-field-label', textContent: 'Video Codec Preference' }),
          el(
            'select',
            {
              className: 'wd-select',
              value: c.videoCodec,
              onChange: (e) => {
                c.videoCodec = e.target.value;
                renderView();
              },
            },
            [
              el('option', { value: 'auto', textContent: 'Auto (Highest Quality)' }),
              el('option', { value: 'h264', textContent: 'H.264 / AVC (Max Compat)' }),
              el('option', { value: 'vp9', textContent: 'VP9 (Balanced)' }),
              el('option', { value: 'av1', textContent: 'AV1 (Smallest / Modern)' }),
            ]
          ),
        ]),
        el('div', { className: 'wd-field' }, [
          el('span', { className: 'wd-field-label', textContent: 'Container Format' }),
          el(
            'select',
            {
              className: 'wd-select',
              value: c.container,
              onChange: (e) => {
                c.container = e.target.value;
                renderView();
              },
            },
            [
              el('option', { value: 'mp4', textContent: 'MP4 (Plays Everywhere)' }),
              el('option', { value: 'mkv', textContent: 'MKV (Best for 4K / Subs)' }),
              el('option', { value: 'webm', textContent: 'WebM (Native VP9 / Opus)' }),
            ]
          ),
        ]),
        c.mode === 'video-audio'
          ? el('div', { className: 'wd-field' }, [
              el('span', { className: 'wd-field-label', textContent: 'Audio Quality' }),
              el(
                'select',
                {
                  className: 'wd-select',
                  value: c.audioBitrate,
                  onChange: (e) => {
                    c.audioBitrate = e.target.value;
                    renderView();
                  },
                },
                [
                  el('option', { value: 'best', textContent: 'Best Original Audio' }),
                  el('option', { value: '256', textContent: 'Up to 256 kbps' }),
                  el('option', { value: '192', textContent: 'Up to 192 kbps' }),
                  el('option', { value: '128', textContent: 'Up to 128 kbps' }),
                  el('option', { value: '96', textContent: 'Up to 96 kbps' }),
                  el('option', { value: '64', textContent: 'Up to 64 kbps' }),
                ]
              ),
            ])
          : null,
      ]);

      bodyNodes.push(grid, optsGrid);

      if (c.mode === 'video-audio' && c.container === 'mp4') {
        bodyNodes.push(
          el('div', { style: { marginTop: '8px' } }, [
            renderToggleRow(
              'Universal AAC audio compatibility',
              'Transcodes Opus/non-AAC streams to AAC inside MP4 so Windows Media Player & editors always have sound',
              c.compatAac,
              (val) => {
                c.compatAac = val;
                renderView();
              }
            ),
          ])
        );
      }
    }

    return el('div', { className: 'wd-card' }, [
      el('div', { className: 'wd-card-title' }, [
        el('span', { textContent: 'Format & Quality' }),
        modeTabs,
      ]),
      ...bodyNodes,
    ]);
  }

  function renderStreamMatrixCard(info) {
    const c = state.config;
    const activeCustom = Boolean(c.customVideoFormatId || c.customAudioFormatId);
    const chevron = svgIcon(['M6 9l6 6 6-6'], 2);

    const head = el(
      'button',
      {
        type: 'button',
        className: `wd-collapsible-head${state.showStreamMatrix ? ' open' : ''}`,
        onClick: () => {
          state.showStreamMatrix = !state.showStreamMatrix;
          renderView();
        },
      },
      [
        el('span', {}, [
          'Exact Stream Matrix ',
          el('span', {
            className: 'wd-card-sub',
            textContent: `(${info.videoStreams.length} video · ${info.audioStreams.length} audio)`,
          }),
          activeCustom
            ? el('span', {
                className: 'wd-pill accent',
                style: { marginLeft: '8px' },
                textContent: `Override: ${[c.customVideoFormatId, c.customAudioFormatId].filter(Boolean).join('+')}`,
              })
            : null,
        ]),
        chevron,
      ]
    );

    if (!state.showStreamMatrix) {
      return el('div', { className: 'wd-card' }, [head]);
    }

    const clearBtn = activeCustom
      ? el('button', {
          type: 'button',
          className: 'wd-btn wd-btn-ghost wd-btn-sm',
          textContent: 'Clear Override',
          onClick: () => {
            c.customVideoFormatId = '';
            c.customAudioFormatId = '';
            renderView();
          },
        })
      : null;

    const videoTable = el('div', { className: 'wd-stream-table-wrap', style: { marginBottom: '12px' } }, [
      el('table', { className: 'wd-stream-table' }, [
        el('thead', {}, [
          el('tr', {}, [
            el('th', { textContent: 'ID' }),
            el('th', { textContent: 'Resolution' }),
            el('th', { textContent: 'FPS' }),
            el('th', { textContent: 'Codec' }),
            el('th', { textContent: 'Range' }),
            el('th', { textContent: 'Bitrate' }),
            el('th', { textContent: 'Size' }),
          ]),
        ]),
        el(
          'tbody',
          {},
          info.videoStreams.map((s) =>
            el(
              'tr',
              {
                className: c.customVideoFormatId === s.formatId ? 'selected' : '',
                onClick: () => {
                  c.customVideoFormatId = c.customVideoFormatId === s.formatId ? '' : s.formatId;
                  renderView();
                },
              },
              [
                el('td', { style: { fontFamily: 'var(--wd-mono)' }, textContent: s.formatId }),
                el('td', { textContent: `${s.width}×${s.height}${s.hasAudio ? ' (muxed)' : ''}` }),
                el('td', { textContent: s.fps ? `${Math.round(s.fps)}` : '—' }),
                el('td', { textContent: `${s.codecLabel} (${s.ext})` }),
                el('td', { textContent: s.dynamicRange }),
                el('td', { textContent: s.tbr ? `${s.tbr}k` : '—' }),
                el('td', { textContent: formatBytes(s.filesize) }),
              ]
            )
          )
        ),
      ]),
    ]);

    const audioTable = el('div', { className: 'wd-stream-table-wrap' }, [
      el('table', { className: 'wd-stream-table' }, [
        el('thead', {}, [
          el('tr', {}, [
            el('th', { textContent: 'ID' }),
            el('th', { textContent: 'Codec' }),
            el('th', { textContent: 'Container' }),
            el('th', { textContent: 'Bitrate' }),
            el('th', { textContent: 'Sample Rate' }),
            el('th', { textContent: 'Lang / Note' }),
            el('th', { textContent: 'Size' }),
          ]),
        ]),
        el(
          'tbody',
          {},
          info.audioStreams.map((s) =>
            el(
              'tr',
              {
                className: c.customAudioFormatId === s.formatId ? 'selected' : '',
                onClick: () => {
                  c.customAudioFormatId = c.customAudioFormatId === s.formatId ? '' : s.formatId;
                  renderView();
                },
              },
              [
                el('td', { style: { fontFamily: 'var(--wd-mono)' }, textContent: s.formatId }),
                el('td', { textContent: s.acodec }),
                el('td', { textContent: s.ext.toUpperCase() }),
                el('td', { textContent: s.abr ? `${s.abr} kbps` : '—' }),
                el('td', { textContent: s.asr ? `${(s.asr / 1000).toFixed(1)} kHz` : '—' }),
                el('td', { textContent: [s.language, s.formatNote].filter(Boolean).join(' · ') || '—' }),
                el('td', { textContent: formatBytes(s.filesize) }),
              ]
            )
          )
        ),
      ]),
    ]);

    return el('div', { className: 'wd-card' }, [
      head,
      el('div', { className: 'wd-collapsible-body' }, [
        el('div', { className: 'wd-card-title', style: { marginBottom: '8px' } }, [
          el('span', { className: 'wd-card-sub', textContent: 'Click any video and/or audio row to pick exact raw stream IDs.' }),
          clearBtn,
        ]),
        el('div', { className: 'wd-field-label', style: { marginBottom: '6px' }, textContent: 'Video Streams' }),
        videoTable,
        el('div', { className: 'wd-field-label', style: { marginBottom: '6px' }, textContent: 'Audio Streams' }),
        audioTable,
      ]),
    ]);
  }

  function renderAdvancedCard() {
    const c = state.config;
    const chevron = svgIcon(['M6 9l6 6 6-6'], 2);

    const head = el(
      'button',
      {
        type: 'button',
        className: `wd-collapsible-head${state.showAdvanced ? ' open' : ''}`,
        onClick: () => {
          state.showAdvanced = !state.showAdvanced;
          renderView();
        },
      },
      [
        el('span', {}, [
          'Advanced Options ',
          el('span', { className: 'wd-card-sub', textContent: '(Clip trim, Subtitles, SponsorBlock, Metadata, Cookies)' }),
        ]),
        chevron,
      ]
    );

    if (!state.showAdvanced) {
      return el('div', { className: 'wd-card' }, [head]);
    }

    return el('div', { className: 'wd-card' }, [
      head,
      el('div', { className: 'wd-collapsible-body' }, [
        el('div', { className: 'wd-options-grid', style: { marginTop: '0' } }, [
          el('div', { className: 'wd-field' }, [
            el('span', { className: 'wd-field-label', textContent: 'Clip Start (optional)' }),
            el('input', {
              className: 'wd-input',
              placeholder: 'e.g. 0:30 or 1:05:10',
              value: c.clipStart,
              onInput: (e) => { c.clipStart = e.target.value; },
            }),
          ]),
          el('div', { className: 'wd-field' }, [
            el('span', { className: 'wd-field-label', textContent: 'Clip End (optional)' }),
            el('input', {
              className: 'wd-input',
              placeholder: 'e.g. 2:45',
              value: c.clipEnd,
              onInput: (e) => { c.clipEnd = e.target.value; },
            }),
          ]),
          el('div', { className: 'wd-field' }, [
            el('span', { className: 'wd-field-label', textContent: 'Subtitles' }),
            el(
              'select',
              {
                className: 'wd-select',
                value: c.subtitles,
                onChange: (e) => { c.subtitles = e.target.value; },
              },
              [
                el('option', { value: 'off', textContent: 'None' }),
                el('option', { value: 'embed-en', textContent: 'Embed English' }),
                el('option', { value: 'embed-all', textContent: 'Embed All Languages' }),
                el('option', { value: 'srt-en', textContent: 'Save English (.srt)' }),
                el('option', { value: 'srt-all', textContent: 'Save All (.srt)' }),
              ]
            ),
          ]),
          el('div', { className: 'wd-field' }, [
            el('span', { className: 'wd-field-label', textContent: 'SponsorBlock' }),
            el(
              'select',
              {
                className: 'wd-select',
                value: c.sponsorBlock,
                onChange: (e) => { c.sponsorBlock = e.target.value; },
              },
              [
                el('option', { value: 'off', textContent: 'Off' }),
                el('option', { value: 'remove', textContent: 'Remove Sponsor Segments' }),
                el('option', { value: 'mark', textContent: 'Mark Sponsor as Chapters' }),
              ]
            ),
          ]),
          el('div', { className: 'wd-field' }, [
            el('span', { className: 'wd-field-label', textContent: 'Filename Template' }),
            el('input', {
              className: 'wd-input',
              value: c.filenameTemplate,
              onInput: (e) => { c.filenameTemplate = e.target.value; },
            }),
          ]),
          el('div', { className: 'wd-field' }, [
            el('span', { className: 'wd-field-label', textContent: 'Browser Cookies' }),
            el(
              'select',
              {
                className: 'wd-select',
                value: c.cookiesBrowser,
                onChange: (e) => { c.cookiesBrowser = e.target.value; },
              },
              [
                el('option', { value: 'none', textContent: 'None' }),
                el('option', { value: 'chrome', textContent: 'Chrome' }),
                el('option', { value: 'edge', textContent: 'Edge' }),
                el('option', { value: 'firefox', textContent: 'Firefox' }),
                el('option', { value: 'brave', textContent: 'Brave' }),
                el('option', { value: 'opera', textContent: 'Opera' }),
              ]
            ),
          ]),
        ]),
        el('div', { style: { marginTop: '10px' } }, [
          renderToggleRow('Embed Thumbnail', 'Saves cover art into supported video and audio containers', c.embedThumbnail, (v) => { c.embedThumbnail = v; renderView(); }),
          renderToggleRow('Embed Metadata', 'Writes title, uploader, upload date, and description tags', c.embedMetadata, (v) => { c.embedMetadata = v; renderView(); }),
          renderToggleRow('Embed Chapters', 'Preserves YouTube chapter markers in output file', c.embedChapters, (v) => { c.embedChapters = v; renderView(); }),
        ]),
      ]),
    ]);
  }

  function renderActionFooter(isPlaylist = false) {
    const est = isPlaylist ? 0 : estimateSelectedBytes();
    const folder = state.config.outputDir || state.settings?.outputDir || '';
    const count = isPlaylist ? state.playlistSelected.size : 1;

    return el('div', { className: 'wd-card' }, [
      el('div', { className: 'wd-action-bar' }, [
        el('div', { className: 'wd-folder-picker' }, [
          svgIcon(['M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z']),
          el('span', { className: 'wd-folder-path', textContent: folder, title: folder }),
          el('button', {
            type: 'button',
            className: 'wd-btn wd-btn-sm',
            textContent: 'Browse',
            onClick: async () => {
              const picked = await api.dialog.pickFolder(folder);
              if (picked) {
                state.config.outputDir = picked;
                renderView();
              }
            },
          }),
        ]),
        el('div', { className: 'wd-action-cta' }, [
          est > 0 ? el('span', { className: 'wd-est-size', textContent: `Est. ${formatBytes(est)}` }) : null,
          ...(isPlaylist
            ? [
                el(
                  'button',
                  {
                    type: 'button',
                    className: 'wd-btn wd-btn-primary wd-btn-lg',
                    disabled: count === 0,
                    onClick: () => void enqueuePlaylistSelected(),
                  },
                  [
                    svgIcon(['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M7 10l5 5 5-5', 'M12 15V3']),
                    `Queue Selected (${count})`,
                  ]
                ),
              ]
            : [
                el(
                  'button',
                  {
                    type: 'button',
                    className: 'wd-btn wd-btn-lg',
                    onClick: () => void enqueueSingle(false),
                  },
                  ['Add to Queue']
                ),
                el(
                  'button',
                  {
                    type: 'button',
                    className: 'wd-btn wd-btn-primary wd-btn-lg',
                    onClick: () => void enqueueSingle(true),
                  },
                  [
                    svgIcon(['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M7 10l5 5 5-5', 'M12 15V3']),
                    'Download Now',
                  ]
                ),
              ]),
        ]),
      ]),
    ]);
  }

  // --- Views ---
  function renderDownloaderView() {
    const enginesReady = state.engines.ytdlp.ready && state.engines.ffmpeg.ready;
    const nodes = [
      !enginesReady
        ? el('div', { className: 'wd-engine-alert' }, [
            el('span', { textContent: 'Download engine setup needed (yt-dlp or FFmpeg missing).' }),
            el('button', {
              type: 'button',
              className: 'wd-btn wd-btn-sm',
              textContent: 'Open Settings',
              onClick: () => switchView('settings'),
            }),
          ])
        : null,
      el('div', { className: 'wd-card wd-url-card' }, [
        el('div', { className: 'wd-url-row' }, [
          el('div', { className: 'wd-url-input-wrap' }, [
            el('div', { className: 'wd-url-icon' }, [
              svgIcon(['M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71', 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71']),
            ]),
            el('input', {
              id: 'wd-url-input',
              className: 'wd-input wd-url-input',
              type: 'text',
              placeholder: 'https://www.youtube.com/watch?v=... or playlist URL',
              value: state.urlInput,
              onInput: (e) => { state.urlInput = e.target.value; },
              onKeydown: (e) => {
                if (e.key === 'Enter') void inspectCurrentUrl(false);
              },
              onPaste: (e) => {
                if (state.settings?.autoInspectOnPaste) {
                  setTimeout(() => {
                    const input = document.getElementById('wd-url-input');
                    if (input && /^https?:\/\//i.test(input.value.trim())) {
                      state.urlInput = input.value.trim();
                      void inspectCurrentUrl(false);
                    }
                  }, 40);
                }
              },
            }),
          ]),
          el('button', {
            type: 'button',
            className: 'wd-btn',
            style: { height: '44px' },
            textContent: 'Paste',
            onClick: async () => {
              const txt = (await api.clipboard.readText()).trim();
              if (txt) {
                state.urlInput = txt;
                if (state.settings?.autoInspectOnPaste && /^https?:\/\//i.test(txt)) {
                  void inspectCurrentUrl(false);
                } else {
                  renderView();
                }
              }
            },
          }),
          el(
            'button',
            {
              type: 'button',
              className: 'wd-btn wd-btn-primary',
              style: { height: '44px', padding: '0 20px' },
              disabled: state.inspecting,
              onClick: () => void inspectCurrentUrl(false),
            },
            [state.inspecting ? 'Inspecting...' : 'Inspect']
          ),
        ]),
        state.inspecting ? el('div', { className: 'wd-loading-bar' }) : null,
        state.inspectError ? el('div', { className: 'wd-error-banner', textContent: state.inspectError }) : null,
      ]),
    ];

    if (!state.mediaInfo && !state.inspecting) {
      nodes.push(
        el('div', { className: 'wd-card wd-empty-hero' }, [
          state.appInfo.logoDataUrl
            ? el('img', { className: 'wd-hero-logo', src: state.appInfo.logoDataUrl, alt: 'Wired Downloader' })
            : null,
          el('h2', { className: 'wd-hero-title', textContent: 'Ready to grab anything in full quality' }),
          el('p', {
            className: 'wd-hero-sub',
            textContent: 'Download 8K / 4K HDR video, pick exact AV1 / VP9 / H.264 streams, extract lossless FLAC or 320 kbps MP3 audio, trim clips, and queue entire playlists.',
          }),
          el('div', { className: 'wd-feature-pills' }, [
            '8K / 4K HDR',
            'MP3 · FLAC · OPUS · M4A · WAV',
            'Exact Stream Picker',
            'Playlist Batch Queue',
            'Clip Trim',
            'Subtitles & SponsorBlock',
            '15 Wired Themes',
          ].map((t) => el('span', { className: 'wd-pill', textContent: t }))),
        ])
      );
      return nodes;
    }

    if (!state.mediaInfo) return nodes;

    if (state.mediaInfo.type === 'playlist') {
      const info = state.mediaInfo;
      const q = state.playlistSearch.trim().toLowerCase();
      const filtered = info.entries.filter(
        (e) => !q || e.title.toLowerCase().includes(q) || (e.uploader || '').toLowerCase().includes(q)
      );

      nodes.push(
        el('div', { className: 'wd-card' }, [
          el('div', { className: 'wd-card-title' }, [
            el('div', {}, [
              el('div', { style: { fontSize: '16px', fontWeight: '800' }, textContent: info.title }),
              el('div', { className: 'wd-card-sub', textContent: `${info.uploader ? `${info.uploader} · ` : ''}${info.playlistCount} videos` }),
            ]),
            el('div', { className: 'wd-header-actions' }, [
              el('button', {
                type: 'button',
                className: 'wd-btn wd-btn-sm',
                textContent: 'Select All',
                onClick: () => {
                  for (const e of filtered) state.playlistSelected.add(e.id);
                  renderView();
                },
              }),
              el('button', {
                type: 'button',
                className: 'wd-btn wd-btn-sm wd-btn-ghost',
                textContent: 'Clear Selection',
                onClick: () => {
                  state.playlistSelected.clear();
                  renderView();
                },
              }),
            ]),
          ]),
          el('input', {
            id: 'wd-playlist-search',
            className: 'wd-input',
            style: { width: '100%' },
            placeholder: 'Filter playlist videos...',
            value: state.playlistSearch,
            onInput: (e) => {
              const pos = e.target.selectionStart;
              state.playlistSearch = e.target.value;
              renderView();
              const next = document.getElementById('wd-playlist-search');
              if (next) {
                next.focus();
                if (typeof pos === 'number') next.setSelectionRange(pos, pos);
              }
            },
          }),
          el(
            'div',
            { className: 'wd-playlist-list' },
            filtered.map((entry) => {
              const checked = state.playlistSelected.has(entry.id);
              return el(
                'label',
                { className: 'wd-pl-item' },
                [
                  el('input', {
                    type: 'checkbox',
                    checked,
                    onChange: (e) => {
                      if (e.target.checked) state.playlistSelected.add(entry.id);
                      else state.playlistSelected.delete(entry.id);
                      renderView();
                    },
                  }),
                  el('img', { className: 'wd-pl-thumb', src: entry.thumbnail, alt: '' }),
                  el('div', { className: 'wd-pl-meta' }, [
                    el('div', { className: 'wd-pl-title', textContent: `${entry.index}. ${entry.title}` }),
                    el('div', { className: 'wd-pl-sub', textContent: [entry.uploader, entry.durationString].filter(Boolean).join(' • ') }),
                  ]),
                ]
              );
            })
          ),
        ]),
        renderQualityConfigurator(null),
        renderAdvancedCard(),
        renderActionFooter(true)
      );
      return nodes;
    }

    // Single Video View
    const info = state.mediaInfo;
    const maxRes = info.videoPresets[0]?.label || '';

    nodes.push(
      el('div', { className: 'wd-card' }, [
        el('div', { className: 'wd-media-header' }, [
          el('div', { className: 'wd-thumb-wrap' }, [
            info.thumbnail ? el('img', { src: info.thumbnail, alt: info.title }) : null,
            maxRes ? el('span', { className: 'wd-thumb-res', textContent: maxRes }) : null,
            info.durationString ? el('span', { className: 'wd-thumb-duration', textContent: info.durationString }) : null,
          ]),
          el('div', { className: 'wd-media-meta' }, [
            el('h2', { className: 'wd-media-title', textContent: info.title }),
            el('div', { className: 'wd-media-sub' }, [
              info.uploader ? el('span', { textContent: info.uploader }) : null,
              info.viewCount ? el('span', { textContent: formatViews(info.viewCount) }) : null,
              info.uploadDate ? el('span', { textContent: formatUploadDate(info.uploadDate) }) : null,
            ]),
            el('div', { className: 'wd-media-badges' }, [
              el('span', { className: 'wd-pill accent', textContent: `${info.videoPresets.length} qualities` }),
              info.bestAudioAbr ? el('span', { className: 'wd-pill', textContent: `Audio up to ${info.bestAudioAbr} kbps` }) : null,
              info.chapters.length ? el('span', { className: 'wd-pill', textContent: `${info.chapters.length} chapters` }) : null,
              info.isLive ? el('span', { className: 'wd-pill danger', textContent: 'LIVE' }) : null,
              info.hasLinkedPlaylist
                ? el('button', {
                    type: 'button',
                    className: 'wd-btn wd-btn-sm',
                    textContent: 'Load Full Playlist',
                    onClick: () => {
                      state.urlInput = info.playlistUrl;
                      void inspectCurrentUrl(true);
                    },
                  })
                : null,
            ]),
          ]),
        ]),
      ]),
      renderQualityConfigurator(info),
      renderStreamMatrixCard(info),
      renderAdvancedCard(),
      renderActionFooter(false)
    );

    return nodes;
  }

  function statusPill(status) {
    if (status === 'completed') return el('span', { className: 'wd-pill ok', textContent: 'Completed' });
    if (status === 'failed') return el('span', { className: 'wd-pill danger', textContent: 'Failed' });
    if (status === 'cancelled') return el('span', { className: 'wd-pill', textContent: 'Cancelled' });
    if (status === 'downloading') return el('span', { className: 'wd-pill accent', textContent: 'Downloading' });
    if (status === 'processing') return el('span', { className: 'wd-pill warn', textContent: 'Processing' });
    if (status === 'fetching') return el('span', { className: 'wd-pill warn', textContent: 'Starting' });
    return el('span', { className: 'wd-pill', textContent: 'Queued' });
  }

  function renderQueueView() {
    const activeCount = state.jobs.filter((j) =>
      j.status === 'downloading' || j.status === 'fetching' || j.status === 'processing'
    ).length;
    const queuedCount = state.jobs.filter((j) => j.status === 'queued').length;
    const doneCount = state.jobs.filter((j) => j.status === 'completed').length;
    const failCount = state.jobs.filter((j) => j.status === 'failed' || j.status === 'cancelled').length;

    const nodes = [
      el('div', { className: 'wd-page-header' }, [
        el('div', {}, [
          el('h1', { className: 'wd-page-title', textContent: 'Download Queue' }),
          el('p', { className: 'wd-page-sub', textContent: `Running up to ${state.settings?.maxConcurrent || 2} concurrent downloads.` }),
        ]),
        el('div', { className: 'wd-header-actions' }, [
          failCount > 0
            ? el('button', {
                type: 'button',
                className: 'wd-btn wd-btn-sm',
                textContent: `Retry Failed (${failCount})`,
                onClick: () => void api.downloads.retryFailed(),
              })
            : null,
          el('button', {
            type: 'button',
            className: 'wd-btn wd-btn-sm wd-btn-ghost',
            textContent: 'Clear Completed',
            onClick: () => void api.downloads.clearCompleted(),
          }),
        ]),
      ]),
      el('div', { className: 'wd-stats-row' }, [
        el('div', { className: 'wd-stat-card' }, [el('div', { className: 'wd-stat-value', textContent: String(activeCount) }), el('div', { className: 'wd-stat-label', textContent: 'Active' })]),
        el('div', { className: 'wd-stat-card' }, [el('div', { className: 'wd-stat-value', textContent: String(queuedCount) }), el('div', { className: 'wd-stat-label', textContent: 'Queued' })]),
        el('div', { className: 'wd-stat-card' }, [el('div', { className: 'wd-stat-value', textContent: String(doneCount) }), el('div', { className: 'wd-stat-label', textContent: 'Completed' })]),
        el('div', { className: 'wd-stat-card' }, [el('div', { className: 'wd-stat-value', textContent: String(failCount) }), el('div', { className: 'wd-stat-label', textContent: 'Failed / Stopped' })]),
      ]),
    ];

    if (!state.jobs.length) {
      nodes.push(
        el('div', { className: 'wd-card wd-empty-box' }, [
          el('strong', { textContent: 'Your queue is empty' }),
          el('div', { textContent: 'Inspect a YouTube URL in the Downloader tab to start downloading.' }),
        ])
      );
      return nodes;
    }

    for (const job of state.jobs) {
      const pct = Math.min(100, Math.max(0, Number(job.progress) || 0));
      const fillClass =
        job.status === 'completed'
          ? 'wd-progress-fill done'
          : job.status === 'failed'
            ? 'wd-progress-fill failed'
            : 'wd-progress-fill';

      const rightStats =
        job.status === 'downloading'
          ? `${pct.toFixed(1)}% • ${formatBytes(job.speedBytes)}/s • ETA ${formatEta(job.etaSeconds)}`
          : job.status === 'completed' && job.fileSize
            ? formatBytes(job.fileSize)
            : job.status === 'failed'
              ? (job.error || 'Error').slice(0, 120)
              : `${pct.toFixed(0)}%`;

      const actions = [];
      if (job.status === 'downloading' || job.status === 'fetching' || job.status === 'queued' || job.status === 'processing') {
        actions.push(el('button', {
          type: 'button',
          className: 'wd-btn wd-btn-sm wd-btn-danger',
          textContent: 'Cancel',
          onClick: () => void api.downloads.cancel(job.id),
        }));
      }
      if (job.status === 'failed' || job.status === 'cancelled') {
        actions.push(el('button', {
          type: 'button',
          className: 'wd-btn wd-btn-sm',
          textContent: 'Retry',
          onClick: () => void api.downloads.retry(job.id),
        }));
      }
      if (job.status === 'completed' && job.finalPath) {
        actions.push(
          el('button', {
            type: 'button',
            className: 'wd-btn wd-btn-sm',
            textContent: 'Open',
            onClick: async () => {
              const r = await api.shell.openPath(job.finalPath);
              if (!r.ok) showToast(r.error || 'Could not open file', true);
            },
          }),
          el('button', {
            type: 'button',
            className: 'wd-btn wd-btn-sm wd-btn-ghost',
            textContent: 'Folder',
            onClick: async () => {
              const r = await api.shell.showInFolder(job.finalPath);
              if (!r.ok) showToast(r.error || 'File not found', true);
            },
          })
        );
      }
      actions.push(el('button', {
        type: 'button',
        className: 'wd-btn wd-btn-sm wd-btn-ghost',
        textContent: '×',
        title: 'Remove',
        onClick: () => void api.downloads.remove(job.id),
      }));

      nodes.push(
        el('div', { className: 'wd-job-card' }, [
          job.thumbnail
            ? el('img', { className: 'wd-job-thumb', src: job.thumbnail, alt: '' })
            : el('div', { className: 'wd-job-thumb' }),
          el('div', { className: 'wd-job-body' }, [
            el('div', { className: 'wd-job-top' }, [
              el('span', { className: 'wd-job-title', textContent: job.title, title: job.title }),
              statusPill(job.status),
            ]),
            el('div', { className: 'wd-job-meta' }, [
              job.channel ? el('span', { textContent: job.channel }) : null,
              job.qualityLabel ? el('span', { className: 'wd-pill', textContent: job.qualityLabel }) : null,
              job.formatSummary ? el('span', { className: 'wd-pill', textContent: job.formatSummary }) : null,
            ]),
            el('div', { className: 'wd-progress-track' }, [
              el('div', { className: fillClass, style: { width: `${pct}%` } }),
            ]),
            el('div', { className: 'wd-job-stats' }, [
              el('span', { textContent: job.phaseText || '' }),
              el('span', { textContent: rightStats }),
            ]),
          ]),
          el('div', { className: 'wd-job-actions' }, actions),
        ])
      );
    }

    return nodes;
  }

  function renderHistoryView() {
    const q = state.historyQuery.trim().toLowerCase();
    const filtered = state.history.filter((item) => {
      if (state.historyFilter === 'audio' && item.mode !== 'audio-only') return false;
      if (state.historyFilter === 'video' && item.mode === 'audio-only') return false;
      if (!q) return true;
      return (
        (item.title || '').toLowerCase().includes(q) ||
        (item.channel || '').toLowerCase().includes(q) ||
        (item.qualityLabel || '').toLowerCase().includes(q)
      );
    });

    const nodes = [
      el('div', { className: 'wd-page-header' }, [
        el('div', {}, [
          el('h1', { className: 'wd-page-title', textContent: 'History' }),
          el('p', { className: 'wd-page-sub', textContent: `${state.history.length} completed download${state.history.length === 1 ? '' : 's'} saved.` }),
        ]),
        el('button', {
          type: 'button',
          className: 'wd-btn wd-btn-sm wd-btn-danger',
          disabled: state.history.length === 0,
          textContent: 'Clear History',
          onClick: async () => {
            state.history = await api.history.clear();
            updateChrome();
            renderView();
          },
        }),
      ]),
      el('div', { className: 'wd-search-row' }, [
        el('input', {
          id: 'wd-history-search',
          className: 'wd-input wd-search-input',
          placeholder: 'Search downloaded titles or channels...',
          value: state.historyQuery,
          onInput: (e) => {
            const pos = e.target.selectionStart;
            state.historyQuery = e.target.value;
            renderView();
            const next = document.getElementById('wd-history-search');
            if (next) {
              next.focus();
              if (typeof pos === 'number') next.setSelectionRange(pos, pos);
            }
          },
        }),
        el(
          'div',
          { className: 'wd-filter-pills' },
          ['all', 'video', 'audio'].map((f) =>
            el('button', {
              type: 'button',
              className: `wd-filter-pill${state.historyFilter === f ? ' active' : ''}`,
              textContent: f[0].toUpperCase() + f.slice(1),
              onClick: () => {
                state.historyFilter = f;
                renderView();
              },
            })
          )
        ),
      ]),
    ];

    if (!filtered.length) {
      nodes.push(
        el('div', { className: 'wd-card wd-empty-box' }, [
          el('strong', { textContent: state.history.length ? 'No matching downloads' : 'No history yet' }),
          el('div', { textContent: 'Completed downloads appear here for quick access and re-downloads.' }),
        ])
      );
      return nodes;
    }

    for (const item of filtered) {
      const dateStr = item.completedAt ? new Date(item.completedAt).toLocaleString() : '';
      nodes.push(
        el('div', { className: 'wd-job-card' }, [
          item.thumbnail
            ? el('img', { className: 'wd-job-thumb', src: item.thumbnail, alt: '' })
            : el('div', { className: 'wd-job-thumb' }),
          el('div', { className: 'wd-job-body' }, [
            el('div', { className: 'wd-job-title', textContent: item.title, title: item.title }),
            el('div', { className: 'wd-job-meta', style: { marginTop: '5px', marginBottom: '0' } }, [
              item.channel ? el('span', { textContent: item.channel }) : null,
              item.qualityLabel ? el('span', { className: 'wd-pill accent', textContent: item.qualityLabel }) : null,
              item.fileSize ? el('span', { className: 'wd-pill', textContent: formatBytes(item.fileSize) }) : null,
              dateStr ? el('span', { textContent: dateStr }) : null,
            ]),
          ]),
          el('div', { className: 'wd-job-actions' }, [
            item.finalPath
              ? el('button', {
                  type: 'button',
                  className: 'wd-btn wd-btn-sm',
                  textContent: 'Open',
                  onClick: async () => {
                    const r = await api.shell.openPath(item.finalPath);
                    if (!r.ok) showToast(r.error || 'File not found', true);
                  },
                })
              : null,
            item.finalPath
              ? el('button', {
                  type: 'button',
                  className: 'wd-btn wd-btn-sm wd-btn-ghost',
                  textContent: 'Folder',
                  onClick: async () => {
                    const r = await api.shell.showInFolder(item.finalPath);
                    if (!r.ok) showToast(r.error || 'File not found', true);
                  },
                })
              : null,
            el('button', {
              type: 'button',
              className: 'wd-btn wd-btn-sm wd-btn-ghost',
              textContent: 'Again',
              onClick: async () => {
                if (!item.url) return;
                await api.downloads.enqueue({
                  url: item.url,
                  title: item.title,
                  thumbnail: item.thumbnail,
                  channel: item.channel,
                  qualityLabel: item.qualityLabel,
                  formatSummary: item.formatSummary,
                  outputDir: item.outputDir || state.settings.outputDir,
                  options: item.options || { ...state.config },
                });
                showToast(`Re-queued "${item.title}"`);
                switchView('queue');
              },
            }),
            el('button', {
              type: 'button',
              className: 'wd-btn wd-btn-sm wd-btn-ghost',
              textContent: '×',
              onClick: async () => {
                state.history = await api.history.remove(item.id);
                updateChrome();
                renderView();
              },
            }),
          ]),
        ])
      );
    }

    return nodes;
  }

  function renderThemeCard(t, isCustom = false) {
    const active = state.themeState.activeThemeId === t.id;
    const c = t.colors;
    return el(
      'div',
      {
        className: `wd-theme-card${active ? ' active' : ''}`,
        onClick: async () => {
          const payload = await api.themes.select(t.id);
          applyThemeCss(payload);
          renderView();
        },
      },
      [
        el(
          'div',
          {
            className: 'wd-theme-swatch-box',
            style: { background: `linear-gradient(135deg, ${c.bg} 0%, ${c.surface} 100%)` },
          },
          [
            el('div', { className: 'wd-swatch-dots' }, [
              el('span', { className: 'wd-swatch-dot', style: { background: c.bg } }),
              el('span', { className: 'wd-swatch-dot', style: { background: c.accent } }),
              el('span', { className: 'wd-swatch-dot', style: { background: c.accentSecondary } }),
            ]),
            el('div', {
              className: 'wd-swatch-bar',
              style: { background: `linear-gradient(90deg, ${c.accent}, ${c.accentSecondary})` },
            }),
          ]
        ),
        el('div', { className: 'wd-theme-card-foot' }, [
          el('span', { className: 'wd-theme-name', textContent: t.name }),
          el('div', { style: { display: 'flex', alignItems: 'center', gap: '5px' } }, [
            active ? el('span', { className: 'wd-theme-badge', textContent: 'Active' }) : null,
            el('button', {
              type: 'button',
              className: 'wd-btn wd-btn-sm wd-btn-ghost wd-btn-icon',
              title: isCustom ? 'Edit theme' : 'Customize copy',
              textContent: '✎',
              onClick: (e) => {
                e.stopPropagation();
                state.editorDraft = JSON.parse(JSON.stringify(t));
                if (!isCustom) {
                  state.editorDraft.id = `custom-${Date.now()}`;
                  state.editorDraft.name = `${t.name} Custom`;
                  state.editorDraft.builtin = false;
                }
                state.editorOpen = true;
                renderView();
              },
            }),
          ]),
        ]),
      ]
    );
  }

  function renderThemesView() {
    const ts = state.themeState;
    if (!ts) return [];

    const nodes = [
      el('div', { className: 'wd-page-header' }, [
        el('div', {}, [
          el('h1', { className: 'wd-page-title', textContent: 'Themes' }),
          el('p', { className: 'wd-page-sub', textContent: 'All 15 built-in Wired Music light & dark themes, plus custom .json import & builder.' }),
        ]),
        el('div', { className: 'wd-header-actions' }, [
          el('button', {
            type: 'button',
            className: 'wd-btn wd-btn-sm',
            textContent: 'Import (.json)',
            onClick: async () => {
              try {
                const res = await api.themes.importJson();
                if (!res.cancelled && res.payload) {
                  applyThemeCss(res.payload);
                  showToast(`Imported "${res.importedName}"`);
                  renderView();
                }
              } catch (err) {
                showToast(`Import failed: ${err.message}`, true);
              }
            },
          }),
          el('button', {
            type: 'button',
            className: 'wd-btn wd-btn-primary wd-btn-sm',
            textContent: '+ New Theme',
            onClick: () => {
              const base = ts.activeTheme || ts.builtInThemes[0];
              state.editorDraft = {
                id: `custom-${Date.now()}`,
                name: 'My Wired Theme',
                description: 'Custom theme',
                builtin: false,
                colors: { ...base.colors },
                effects: { ...base.effects },
                customCss: '',
              };
              state.editorOpen = true;
              renderView();
            },
          }),
        ]),
      ]),
      el('div', { className: 'wd-card' }, [
        el('div', { className: 'wd-card-title', textContent: 'Visual Effects' }),
        renderToggleRow(
          'Accent glow',
          'Soft accent glow on progress bars, active highlights, and primary controls',
          Boolean(ts.globalEffects?.accentGlow),
          async (val) => {
            const payload = await api.themes.setGlobalEffects({ accentGlow: val });
            applyThemeCss(payload);
            renderView();
          }
        ),
      ]),
    ];

    if (state.editorOpen && state.editorDraft) {
      const d = state.editorDraft;
      const isExistingCustom = ts.customThemes.some((x) => x.id === d.id);
      nodes.push(
        el('div', { className: 'wd-card' }, [
          el('div', { className: 'wd-card-title' }, [
            el('span', { textContent: isExistingCustom ? 'Edit Custom Theme' : 'Custom Theme Builder' }),
            el('button', {
              type: 'button',
              className: 'wd-btn wd-btn-sm wd-btn-ghost',
              textContent: 'Close Builder',
              onClick: () => {
                state.editorOpen = false;
                renderView();
              },
            }),
          ]),
          el('div', { className: 'wd-options-grid', style: { marginTop: '0', marginBottom: '12px' } }, [
            el('div', { className: 'wd-field' }, [
              el('span', { className: 'wd-field-label', textContent: 'Theme Name' }),
              el('input', {
                className: 'wd-input',
                value: d.name,
                onInput: (e) => { d.name = e.target.value; },
              }),
            ]),
            el('div', { className: 'wd-field' }, [
              el('span', { className: 'wd-field-label', textContent: 'Wallpaper URL (optional)' }),
              el('input', {
                className: 'wd-input',
                placeholder: 'https://...',
                value: d.effects.wallpaperUrl || '',
                onInput: (e) => { d.effects.wallpaperUrl = e.target.value; },
              }),
            ]),
          ]),
          el(
            'div',
            { className: 'wd-color-grid' },
            COLOR_FIELDS.map((f) =>
              el('div', { className: 'wd-color-item' }, [
                el('input', {
                  type: 'color',
                  value: d.colors[f.key],
                  onInput: (e) => {
                    d.colors[f.key] = e.target.value;
                    const hexNode = e.target.nextSibling?.querySelector('.wd-color-hex');
                    if (hexNode) hexNode.textContent = e.target.value;
                  },
                }),
                el('div', { className: 'wd-color-meta' }, [
                  el('span', { className: 'wd-color-label', textContent: f.label }),
                  el('span', { className: 'wd-color-hex', textContent: d.colors[f.key] }),
                ]),
              ])
            )
          ),
          el('div', { className: 'wd-field', style: { marginBottom: '12px' } }, [
            el('span', { className: 'wd-field-label', textContent: 'Custom CSS' }),
            el('textarea', {
              className: 'wd-textarea',
              placeholder: '/* Optional custom CSS rules */',
              value: d.customCss || '',
              onInput: (e) => { d.customCss = e.target.value; },
            }),
          ]),
          el('div', { className: 'wd-header-actions' }, [
            el('button', {
              type: 'button',
              className: 'wd-btn wd-btn-primary wd-btn-sm',
              textContent: 'Save & Apply',
              onClick: async () => {
                const payload = await api.themes.saveCustom(d);
                applyThemeCss(payload);
                state.editorOpen = false;
                showToast(`Saved theme "${d.name}"`);
                renderView();
              },
            }),
            el('button', {
              type: 'button',
              className: 'wd-btn wd-btn-sm',
              textContent: 'Export .json',
              onClick: async () => {
                const r = await api.themes.exportJson(d);
                if (!r.cancelled) showToast('Theme exported');
              },
            }),
            isExistingCustom
              ? el('button', {
                  type: 'button',
                  className: 'wd-btn wd-btn-sm wd-btn-danger',
                  textContent: 'Delete Theme',
                  onClick: async () => {
                    const payload = await api.themes.deleteCustom(d.id);
                    applyThemeCss(payload);
                    state.editorOpen = false;
                    showToast('Deleted custom theme');
                    renderView();
                  },
                })
              : null,
          ]),
        ])
      );
    }

    const filterRow = el('div', { className: 'wd-theme-section-head' }, [
      el('span', { className: 'wd-theme-section-label', textContent: 'THEME PRESETS' }),
      el(
        'div',
        { className: 'wd-filter-pills' },
        ['all', 'dark', 'light'].map((m) =>
          el('button', {
            type: 'button',
            className: `wd-filter-pill${state.themeFilter === m ? ' active' : ''}`,
            textContent: m[0].toUpperCase() + m.slice(1),
            onClick: () => {
              state.themeFilter = m;
              renderView();
            },
          })
        )
      ),
    ]);
    nodes.push(filterRow);

    const darkThemes = ts.builtInThemes.filter((t) => t.mode !== 'light');
    const lightThemes = ts.builtInThemes.filter((t) => t.mode === 'light');

    if (state.themeFilter !== 'light') {
      nodes.push(
        el('div', { className: 'wd-theme-section-label', style: { marginBottom: '8px' }, textContent: 'DARK THEMES' }),
        el('div', { className: 'wd-theme-grid', style: { marginBottom: '16px' } }, darkThemes.map((t) => renderThemeCard(t, false)))
      );
    }
    if (state.themeFilter !== 'dark') {
      nodes.push(
        el('div', { className: 'wd-theme-section-label', style: { marginBottom: '8px' }, textContent: 'LIGHT THEMES' }),
        el('div', { className: 'wd-theme-grid', style: { marginBottom: '16px' } }, lightThemes.map((t) => renderThemeCard(t, false)))
      );
    }
    if (ts.customThemes.length > 0) {
      nodes.push(
        el('div', { className: 'wd-theme-section-label', style: { marginBottom: '8px' }, textContent: 'CUSTOM THEMES' }),
        el('div', { className: 'wd-theme-grid' }, ts.customThemes.map((t) => renderThemeCard(t, true)))
      );
    }

    return nodes;
  }

  function renderUpdatePopup() {
    const root = document.getElementById('wd-update-popup-root');
    if (!root) return;

    const u = state.updater || {};
    const ver = u.latestVersion ? String(u.latestVersion) : '';
    const status = u.status || 'idle';

    const shouldShowAvailable = status === 'available' && ver && getDismissedUpdateVersion() !== ver;
    const shouldShowDownloading = status === 'downloading' && ver && !state.popupHiddenForDownload;
    const shouldShowReady = status === 'ready' && ver && getDismissedUpdateVersion() !== ver;

    if (
      state.activeView === 'settings' ||
      !ver ||
      (!shouldShowAvailable && !shouldShowDownloading && !shouldShowReady)
    ) {
      root.replaceChildren();
      return;
    }

    let titleText = 'New Update Available';
    let msgText = `Wired Downloader v${ver} is out! Would you like to update now?`;
    let progressNode = null;
    let actionButtons = [];
    let onDismiss = () => dismissUpdateVersion(ver);

    if (shouldShowAvailable) {
      actionButtons = [
        el('button', {
          type: 'button',
          className: 'wd-btn wd-btn-primary wd-btn-sm',
          textContent: 'Update Now',
          onClick: () => {
            state.popupHiddenForDownload = false;
            api.updater.download().catch(() => {});
          },
        }),
        el('button', {
          type: 'button',
          className: 'wd-btn wd-btn-sm wd-btn-ghost',
          textContent: 'Not Now',
          onClick: onDismiss,
        }),
      ];
    } else if (shouldShowDownloading) {
      const pct = Math.max(0, Math.min(100, Math.round(u.downloadProgress || 0)));
      titleText = 'Downloading Update';
      msgText = `Downloading Wired Downloader v${ver}... ${pct}%`;
      onDismiss = () => {
        state.popupHiddenForDownload = true;
        renderUpdatePopup();
      };
      progressNode = el('div', { className: 'wd-progress-track', style: { marginTop: '10px' } }, [
        el('div', { className: 'wd-progress-fill', style: { width: `${pct}%` } }),
      ]);
      actionButtons = [
        el('button', {
          type: 'button',
          className: 'wd-btn wd-btn-primary wd-btn-sm',
          textContent: 'Downloading...',
          disabled: true,
        }),
        el('button', {
          type: 'button',
          className: 'wd-btn wd-btn-sm wd-btn-ghost',
          textContent: 'Hide',
          onClick: onDismiss,
        }),
      ];
    } else if (shouldShowReady) {
      const isMac = state.appInfo.platform === 'darwin';
      titleText = 'Update Ready';
      msgText = isMac
        ? `Wired Downloader v${ver} is downloaded. Open the .dmg installer now?`
        : `Wired Downloader v${ver} is ready. Restart now to install?`;
      actionButtons = [
        el('button', {
          type: 'button',
          className: 'wd-btn wd-btn-primary wd-btn-sm',
          textContent: isMac ? 'Open Installer' : 'Restart & Install',
          onClick: async () => {
            const res = await api.updater.install().catch(() => null);
            if (res && !res.ok && res.error) showToast(res.error, true);
          },
        }),
        el('button', {
          type: 'button',
          className: 'wd-btn wd-btn-sm wd-btn-ghost',
          textContent: 'Later',
          onClick: onDismiss,
        }),
      ];
    }

    const card = el('div', { className: 'wd-update-popup', role: 'dialog', 'aria-label': titleText }, [
      el('div', { className: 'wd-update-popup-header' }, [
        el('div', { className: 'wd-update-popup-title-wrap' }, [
          state.appInfo.logoDataUrl
            ? el('img', { className: 'wd-update-popup-logo', src: state.appInfo.logoDataUrl, alt: 'Wired Downloader' })
            : null,
          el('span', { className: 'wd-update-popup-title', textContent: titleText }),
          el('span', { className: 'wd-pill accent', textContent: `v${ver}` }),
        ]),
        el('button', {
          type: 'button',
          className: 'wd-btn wd-btn-sm wd-btn-ghost wd-btn-icon',
          textContent: '×',
          title: 'Dismiss',
          onClick: onDismiss,
        }),
      ]),
      el('div', { className: 'wd-update-popup-msg', textContent: msgText }),
      progressNode,
      el('div', { className: 'wd-update-popup-actions' }, actionButtons),
    ]);

    root.replaceChildren(card);
  }

  function buildUpdatesCard() {
    const u = state.updater || {};
    let pillClass = '';
    let badgeText = 'Ready to check for updates';
    if (u.status === 'checking') {
      pillClass = 'warn';
      badgeText = 'Checking GitHub Releases...';
    } else if (u.status === 'up-to-date') {
      pillClass = 'ok';
      badgeText = `Up to date (v${u.currentVersion || state.appInfo.version})`;
    } else if (u.status === 'available') {
      pillClass = 'accent';
      badgeText = `Update available: v${u.latestVersion}`;
    } else if (u.status === 'downloading') {
      pillClass = 'accent';
      badgeText = `Downloading... ${u.downloadProgress || 0}%`;
    } else if (u.status === 'ready') {
      pillClass = 'ok';
      badgeText = `v${u.latestVersion} ready to install`;
    } else if (u.status === 'error') {
      pillClass = 'danger';
      badgeText = 'Update Check Error';
    }

    const children = [
      el('div', { className: 'wd-card-title' }, [
        el('span', { textContent: 'App Updates' }),
        el('span', { className: `wd-pill ${pillClass}`, textContent: badgeText }),
      ]),
      el('div', { className: 'wd-toggle-row', style: { paddingTop: '0' } }, [
        el('div', {}, [
          el('div', { className: 'wd-toggle-title', textContent: `Wired Downloader v${u.currentVersion || state.appInfo.version}` }),
          el('div', { className: 'wd-toggle-sub', textContent: 'Checks GitHub Releases automatically on launch and every 4 hours.' }),
        ]),
        el('div', { className: 'wd-header-actions' }, [
          el('button', {
            type: 'button',
            className: 'wd-btn wd-btn-sm',
            disabled: u.status === 'checking' || u.status === 'downloading',
            textContent: u.status === 'checking' ? 'Checking...' : 'Check for Updates',
            onClick: async () => {
              const next = await api.updater.check();
              if (next) state.updater = next;
              updateChrome();
              renderUpdatePopup();
              renderView();
            },
          }),
          el('button', {
            type: 'button',
            className: 'wd-btn wd-btn-sm wd-btn-ghost',
            textContent: 'View on GitHub',
            onClick: () => void api.updater.openRelease(u.releaseUrl),
          }),
        ]),
      ]),
    ];

    if (u.error) {
      children.push(el('div', { className: 'wd-error-banner', textContent: u.error }));
    }

    if (u.status === 'available' || u.status === 'downloading' || u.status === 'ready') {
      const sizeMb = u.assetSize > 0 ? ` • ${(u.assetSize / (1024 * 1024)).toFixed(1)} MB` : '';
      const isMac = state.appInfo.platform === 'darwin';
      const actionBtn =
        u.status === 'ready'
          ? el('button', {
              type: 'button',
              className: 'wd-btn wd-btn-primary wd-btn-sm',
              textContent: isMac ? 'Open .dmg Installer' : 'Install & Restart',
              onClick: async () => {
                const res = await api.updater.install();
                if (res && !res.ok && res.error) showToast(res.error, true);
              },
            })
          : u.status === 'downloading'
            ? el('button', {
                type: 'button',
                className: 'wd-btn wd-btn-primary wd-btn-sm',
                disabled: true,
                textContent: `Downloading (${u.downloadProgress || 0}%)...`,
              })
            : u.downloadUrl
              ? el('button', {
                  type: 'button',
                  className: 'wd-btn wd-btn-primary wd-btn-sm',
                  textContent: `Download Update${sizeMb}`,
                  onClick: async () => {
                    state.popupHiddenForDownload = false;
                    const next = await api.updater.download();
                    if (next) state.updater = next;
                    updateChrome();
                    renderUpdatePopup();
                    renderView();
                  },
                })
              : el('button', {
                  type: 'button',
                  className: 'wd-btn wd-btn-primary wd-btn-sm',
                  textContent: 'Open Release Page',
                  onClick: () => void api.updater.openRelease(u.releaseUrl),
                });

      children.push(
        el('div', { className: 'wd-update-release-box' }, [
          el('div', { className: 'wd-update-release-head' }, [
            el('div', {}, [
              el('div', { className: 'wd-toggle-title', textContent: u.releaseName || `Wired Downloader v${u.latestVersion}` }),
              el('div', {
                className: 'wd-toggle-sub',
                textContent: u.assetName ? `Installer: ${u.assetName}${sizeMb}` : 'New release published on GitHub',
              }),
            ]),
            actionBtn,
          ]),
          u.status === 'downloading'
            ? el('div', { className: 'wd-progress-track', style: { marginTop: '10px' } }, [
                el('div', { className: 'wd-progress-fill', style: { width: `${u.downloadProgress || 0}%` } }),
              ])
            : null,
          u.releaseNotes ? el('div', { className: 'wd-update-notes', textContent: u.releaseNotes }) : null,
        ])
      );
    }

    return el('div', { className: 'wd-card' }, children);
  }

  function renderSettingsView() {
    const s = state.settings;
    if (!s) return [];

    const updateSetting = async (partial) => {
      state.settings = await api.settings.update(partial);
      showToast('Settings saved');
      renderView();
    };

    const ytdlpProg = state.engineProgress.ytdlp;
    const ffmpegProg = state.engineProgress.ffmpeg;

    return [
      el('div', { className: 'wd-page-header' }, [
        el('div', {}, [
          el('h1', { className: 'wd-page-title', textContent: 'Settings' }),
          el('p', { className: 'wd-page-sub', textContent: `Wired Downloader v${state.appInfo.version} • Updates, engines, and download defaults.` }),
        ]),
      ]),
      buildUpdatesCard(),
      el('div', { className: 'wd-card' }, [
        el('div', { className: 'wd-card-title', textContent: 'Download Engines' }),
        el('div', { className: 'wd-engine-grid' }, [
          el('div', { className: 'wd-engine-box' }, [
            el('div', { className: 'wd-engine-head' }, [
              el('strong', { textContent: 'yt-dlp' }),
              el('span', {
                className: `wd-pill ${state.engines.ytdlp.ready ? 'ok' : 'warn'}`,
                textContent: state.engines.ytdlp.ready ? `Ready ${state.engines.ytdlp.version}` : 'Missing',
              }),
            ]),
            el('div', { className: 'wd-engine-path', textContent: state.engines.ytdlp.path || 'Not found' }),
            ytdlpProg && ytdlpProg.status !== 'done'
              ? el('div', { className: 'wd-progress-track' }, [el('div', { className: 'wd-progress-fill', style: { width: `${ytdlpProg.percent || 0}%` } })])
              : null,
            el('button', {
              type: 'button',
              className: 'wd-btn wd-btn-sm',
              disabled: ytdlpProg?.status === 'downloading',
              textContent: state.engines.ytdlp.ready ? 'Update yt-dlp' : 'Download yt-dlp',
              onClick: async () => {
                try {
                  await api.engine.installYtdlp();
                  state.engines = await api.engine.getStatus();
                  updateChrome();
                  showToast('yt-dlp updated and ready');
                  renderView();
                } catch (err) {
                  showToast(err.message || 'yt-dlp download failed', true);
                }
              },
            }),
          ]),
          el('div', { className: 'wd-engine-box' }, [
            el('div', { className: 'wd-engine-head' }, [
              el('strong', { textContent: 'FFmpeg' }),
              el('span', {
                className: `wd-pill ${state.engines.ffmpeg.ready ? 'ok' : 'warn'}`,
                textContent: state.engines.ffmpeg.ready ? `Ready` : 'Missing',
              }),
            ]),
            el('div', { className: 'wd-engine-path', textContent: state.engines.ffmpeg.path || 'Not found' }),
            ffmpegProg && ffmpegProg.status !== 'done'
              ? el('div', { className: 'wd-progress-track' }, [el('div', { className: 'wd-progress-fill', style: { width: `${ffmpegProg.percent || 0}%` } })])
              : null,
            el('button', {
              type: 'button',
              className: 'wd-btn wd-btn-sm',
              disabled: ffmpegProg?.status === 'downloading' || ffmpegProg?.status === 'extracting',
              textContent: state.engines.ffmpeg.ready ? 'Reinstall FFmpeg' : 'Download FFmpeg',
              onClick: async () => {
                try {
                  await api.engine.installFfmpeg();
                  state.engines = await api.engine.getStatus();
                  updateChrome();
                  showToast('FFmpeg ready');
                  renderView();
                } catch (err) {
                  showToast(err.message || 'FFmpeg download failed', true);
                }
              },
            }),
          ]),
        ]),
      ]),
      el('div', { className: 'wd-card' }, [
        el('div', { className: 'wd-card-title', textContent: 'Download Defaults' }),
        el('div', { className: 'wd-field', style: { marginBottom: '12px' } }, [
          el('span', { className: 'wd-field-label', textContent: 'Default Output Folder' }),
          el('div', { className: 'wd-folder-picker' }, [
            el('span', { className: 'wd-folder-path', textContent: s.outputDir }),
            el('button', {
              type: 'button',
              className: 'wd-btn wd-btn-sm',
              textContent: 'Browse',
              onClick: async () => {
                const picked = await api.dialog.pickFolder(s.outputDir);
                if (picked) await updateSetting({ outputDir: picked });
              },
            }),
          ]),
        ]),
        el('div', { className: 'wd-options-grid', style: { marginTop: '0' } }, [
          el('div', { className: 'wd-field' }, [
            el('span', { className: 'wd-field-label', textContent: 'Max Concurrent Downloads' }),
            el(
              'select',
              {
                className: 'wd-select',
                value: String(s.maxConcurrent),
                onChange: (e) => void updateSetting({ maxConcurrent: Number(e.target.value) }),
              },
              [1, 2, 3, 4].map((n) => el('option', { value: String(n), textContent: `${n} at a time` }))
            ),
          ]),
          el('div', { className: 'wd-field' }, [
            el('span', { className: 'wd-field-label', textContent: 'Default Mode' }),
            el(
              'select',
              {
                className: 'wd-select',
                value: s.defaultMode,
                onChange: (e) => void updateSetting({ defaultMode: e.target.value }),
              },
              [
                el('option', { value: 'video-audio', textContent: 'Video + Audio' }),
                el('option', { value: 'audio-only', textContent: 'Audio Only' }),
                el('option', { value: 'video-only', textContent: 'Video Only' }),
              ]
            ),
          ]),
          el('div', { className: 'wd-field' }, [
            el('span', { className: 'wd-field-label', textContent: 'Default Container' }),
            el(
              'select',
              {
                className: 'wd-select',
                value: s.defaultContainer,
                onChange: (e) => void updateSetting({ defaultContainer: e.target.value }),
              },
              [
                el('option', { value: 'mp4', textContent: 'MP4' }),
                el('option', { value: 'mkv', textContent: 'MKV' }),
                el('option', { value: 'webm', textContent: 'WebM' }),
              ]
            ),
          ]),
          el('div', { className: 'wd-field' }, [
            el('span', { className: 'wd-field-label', textContent: 'Default Audio Format' }),
            el(
              'select',
              {
                className: 'wd-select',
                value: s.defaultAudioFormat,
                onChange: (e) => void updateSetting({ defaultAudioFormat: e.target.value }),
              },
              AUDIO_FORMATS.map((f) => el('option', { value: f.id, textContent: f.label }))
            ),
          ]),
          el('div', { className: 'wd-field' }, [
            el('span', { className: 'wd-field-label', textContent: 'Speed Limit (optional)' }),
            el('input', {
              className: 'wd-input',
              placeholder: 'e.g. 10M (blank = unlimited)',
              value: s.speedLimit,
              onBlur: (e) => void updateSetting({ speedLimit: e.target.value }),
            }),
          ]),
          el('div', { className: 'wd-field' }, [
            el('span', { className: 'wd-field-label', textContent: 'Browser Cookies' }),
            el(
              'select',
              {
                className: 'wd-select',
                value: s.cookiesBrowser,
                onChange: (e) => void updateSetting({ cookiesBrowser: e.target.value }),
              },
              [
                el('option', { value: 'none', textContent: 'None' }),
                el('option', { value: 'chrome', textContent: 'Chrome' }),
                el('option', { value: 'edge', textContent: 'Edge' }),
                el('option', { value: 'firefox', textContent: 'Firefox' }),
                el('option', { value: 'brave', textContent: 'Brave' }),
                el('option', { value: 'opera', textContent: 'Opera' }),
              ]
            ),
          ]),
        ]),
        el('div', { className: 'wd-field', style: { marginTop: '12px' } }, [
          el('span', { className: 'wd-field-label', textContent: 'Default Filename Template' }),
          el('input', {
            className: 'wd-input',
            value: s.filenameTemplate,
            onBlur: (e) => void updateSetting({ filenameTemplate: e.target.value }),
          }),
        ]),
        el('div', { style: { marginTop: '12px' } }, [
          renderToggleRow('Auto-inspect on paste', 'Automatically fetch video metadata when pasting a URL', s.autoInspectOnPaste, (v) => void updateSetting({ autoInspectOnPaste: v })),
          renderToggleRow('Desktop notifications', 'Show a system notification when downloads complete', s.notifyOnComplete, (v) => void updateSetting({ notifyOnComplete: v })),
          renderToggleRow('Universal AAC audio by default', 'Ensure MP4 downloads play sound everywhere', s.compatAac, (v) => void updateSetting({ compatAac: v })),
        ]),
      ]),
    ];
  }

  function renderView() {
    const container = document.getElementById('wd-view-container');
    if (!container) return;
    try {
      let content = [];
      if (state.activeView === 'downloader') content = renderDownloaderView();
      else if (state.activeView === 'queue') content = renderQueueView();
      else if (state.activeView === 'history') content = renderHistoryView();
      else if (state.activeView === 'themes') content = renderThemesView();
      else if (state.activeView === 'settings') content = renderSettingsView();

      const validNodes = content.filter(Boolean);
      container.replaceChildren(...validNodes);
    } catch (err) {
      console.error('Render error in view:', state.activeView, err);
      const errCard = el('div', { className: 'wd-card' }, [
        el('div', { className: 'wd-error-banner', style: { marginTop: '0' }, textContent: `UI render error: ${err?.message || err}` }),
      ]);
      container.replaceChildren(errCard);
    }
  }

  function wireStaticControls() {
    document.getElementById('wd-tb-min')?.addEventListener('click', () => api.window.minimize());
    document.getElementById('wd-tb-max')?.addEventListener('click', () => api.window.toggleMaximize());
    document.getElementById('wd-tb-close')?.addEventListener('click', () => api.window.close());

    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
  }

  async function init() {
    wireStaticControls();

    const [appInfo, themePayload, settings, engines, jobs, history, updaterStatus] = await Promise.all([
      api.app.getInfo(),
      api.themes.getState(),
      api.settings.get(),
      api.engine.getStatus(),
      api.downloads.list(),
      api.history.list(),
      api.updater ? api.updater.getStatus().catch(() => null) : Promise.resolve(null),
    ]);

    state.appInfo = appInfo;
    state.settings = settings;
    state.engines = engines;
    state.jobs = jobs;
    state.history = history;
    if (updaterStatus) state.updater = updaterStatus;

    applyThemeCss(themePayload);
    syncConfigFromSettings(settings);

    const tbLogo = document.getElementById('wd-tb-logo');
    if (tbLogo && appInfo.logoDataUrl) tbLogo.src = appInfo.logoDataUrl;

    api.downloads.onUpdated(async (updatedJobs) => {
      const hadCompleted = state.jobs.filter((j) => j.status === 'completed').length;
      state.jobs = updatedJobs;
      const nowCompleted = updatedJobs.filter((j) => j.status === 'completed').length;
      if (nowCompleted > hadCompleted) {
        state.history = await api.history.list();
      }
      updateChrome();
      if (state.activeView === 'queue' || state.activeView === 'history') {
        renderView();
      }
    });

    api.engine.onProgress((p) => {
      if (p && p.engine) {
        state.engineProgress[p.engine] = p;
        if (state.activeView === 'settings') renderView();
      }
    });

    api.window.onStateUpdated((ws) => {
      const maxBtn = document.getElementById('wd-tb-max');
      if (maxBtn) maxBtn.title = ws.isMaximized ? 'Restore' : 'Maximize';
    });

    if (api.updater && typeof api.updater.onStatusUpdated === 'function') {
      api.updater.onStatusUpdated((status) => {
        if (!status) return;
        state.updater = status;
        updateChrome();
        renderUpdatePopup();
        if (state.activeView === 'settings') renderView();
      });
    }

    updateChrome();
    renderView();
    renderUpdatePopup();
  }

  document.addEventListener('DOMContentLoaded', () => {
    void init();
  });
})();
