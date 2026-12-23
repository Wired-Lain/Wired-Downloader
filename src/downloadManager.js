const { EventEmitter } = require('node:events');
const { spawn, execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { resolveYtdlp, resolveFfmpeg } = require('./binaries');
const { parseMediaInfo, isPurePlaylistUrl } = require('./formatParser');
const { addHistoryEntry } = require('./store');

const LOSSY_AUDIO_FORMATS = new Set(['mp3', 'm4a', 'opus', 'vorbis']);

function codecSelector(codec) {
  if (codec === 'h264') return '[vcodec^=avc1]';
  if (codec === 'vp9') return '[vcodec^=vp9]';
  if (codec === 'av1') return '[vcodec^=av01]';
  return '';
}

function buildVideoAudioFormat(options) {
  const height = Number.parseInt(options.videoQuality, 10);
  const hFilter = Number.isFinite(height) && height > 0 ? `[height<=${height}]` : '';
  const cFilter = codecSelector(options.videoCodec);
  const bitrateNum = Number.parseInt(options.audioBitrate, 10);
  const aBitFilter =
    options.audioBitrate && options.audioBitrate !== 'best' && Number.isFinite(bitrateNum)
      ? `[abr<=${bitrateNum}]`
      : '';
  const preferM4a = options.compatAac && options.container === 'mp4';

  const candidates = [];

  if (preferM4a) {
    if (cFilter || aBitFilter) {
      candidates.push(`bestvideo${hFilter}${cFilter}+bestaudio[ext=m4a]${aBitFilter}`);
    }
    candidates.push(`bestvideo${hFilter}+bestaudio[ext=m4a]`);
  }

  if (cFilter || aBitFilter) {
    candidates.push(`bestvideo${hFilter}${cFilter}+bestaudio${aBitFilter}`);
  }
  candidates.push(`bestvideo${hFilter}+bestaudio`);
  if (hFilter) {
    candidates.push(`best${hFilter}`);
  }
  candidates.push('best');

  return [...new Set(candidates)].join('/');
}

function buildVideoOnlyFormat(options) {
  const height = Number.parseInt(options.videoQuality, 10);
  const hFilter = Number.isFinite(height) && height > 0 ? `[height<=${height}]` : '';
  const cFilter = codecSelector(options.videoCodec);

  const candidates = [];
  if (cFilter) {
    candidates.push(`bestvideo${hFilter}${cFilter}`);
  }
  candidates.push(`bestvideo${hFilter}`);
  if (hFilter) {
    candidates.push(`best${hFilter}`);
  }
  candidates.push('best');
  return [...new Set(candidates)].join('/');
}

function buildYtdlpArgs(job, ffmpegBinDir) {
  const opts = job.options || {};
  const mode = opts.mode || 'video-audio';
  const container = opts.container || 'mp4';
  const audioFormat = opts.audioFormat || 'mp3';
  const audioBitrate = String(opts.audioBitrate || 'best');
  const outputDir = job.outputDir || opts.outputDir || '';
  const template = opts.filenameTemplate || '%(title)s.%(ext)s';

  const args = [
    '--newline',
    '--no-warnings',
    '--no-playlist',
    '--encoding',
    'utf-8',
    '--concurrent-fragments',
    '4',
    '--no-simulate',
    '--print',
    'after_move:WD_FINAL|%(filepath)s',
    '--progress-template',
    'download:WD_PROG|%(progress.status)s|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s|%(progress._percent_str)s|%(info.ext)s',
    '--progress-template',
    'postprocess:WD_POST|%(progress.status)s|%(progress.postprocessor)s',
  ];

  if (ffmpegBinDir) {
    args.push('--ffmpeg-location', ffmpegBinDir);
  }

  args.push('-o', outputDir ? path.join(outputDir, template) : template);

  // Format selection
  const customV = opts.customVideoFormatId ? String(opts.customVideoFormatId).trim() : '';
  const customA = opts.customAudioFormatId ? String(opts.customAudioFormatId).trim() : '';
  const isWavAudio = mode === 'audio-only' && audioFormat === 'wav';

  if (customV || customA) {
    const expr = customV && customA ? `${customV}+${customA}` : customV || customA;
    args.push('-f', expr);
    if (customV && customA) {
      args.push('--merge-output-format', container);
    }
  } else if (mode === 'audio-only') {
    args.push('-f', 'bestaudio/best', '-x', '--audio-format', audioFormat);
    if (LOSSY_AUDIO_FORMATS.has(audioFormat)) {
      if (audioBitrate === 'best') {
        args.push('--audio-quality', '0');
      } else {
        args.push('--audio-quality', `${audioBitrate}K`);
      }
    }
  } else if (mode === 'video-only') {
    args.push('-f', buildVideoOnlyFormat(opts));
    if (container) {
      args.push('--remux-video', container);
    }
  } else {
    args.push('-f', buildVideoAudioFormat(opts));
    args.push('--merge-output-format', container);
    if (opts.compatAac && container === 'mp4') {
      const targetAacBitrate =
        audioBitrate !== 'best' && Number.isFinite(Number.parseInt(audioBitrate, 10))
          ? Number.parseInt(audioBitrate, 10)
          : 192;
      args.push(
        '--postprocessor-args',
        `Merger+ffmpeg:-c:v copy -c:a aac -b:a ${targetAacBitrate}k`
      );
    }
  }

  // Clip / trim range
  const clipStart = String(opts.clipStart || '').trim();
  const clipEnd = String(opts.clipEnd || '').trim();
  if (clipStart || clipEnd) {
    args.push('--download-sections', `*${clipStart || '0:00'}-${clipEnd || 'inf'}`);
    args.push('--force-keyframes-at-cuts');
  }

  // Subtitles
  const subs = opts.subtitles || 'off';
  if (subs === 'embed-en') {
    args.push('--write-subs', '--write-auto-subs', '--sub-langs', 'en.*', '--embed-subs');
  } else if (subs === 'embed-all') {
    args.push('--write-subs', '--write-auto-subs', '--sub-langs', 'all', '--embed-subs');
  } else if (subs === 'srt-en') {
    args.push('--write-subs', '--write-auto-subs', '--sub-langs', 'en.*', '--convert-subs', 'srt');
  } else if (subs === 'srt-all') {
    args.push('--write-subs', '--write-auto-subs', '--sub-langs', 'all', '--convert-subs', 'srt');
  }

  // Metadata / Thumbnail / Chapters
  if (opts.embedThumbnail && !isWavAudio && mode !== 'video-only') {
    args.push('--embed-thumbnail');
  }
  if (opts.embedMetadata) {
    args.push('--embed-metadata');
  }
  if (opts.embedChapters) {
    args.push('--embed-chapters');
  }

  // SponsorBlock
  if (opts.sponsorBlock === 'remove') {
    args.push('--sponsorblock-remove', 'sponsor');
  } else if (opts.sponsorBlock === 'mark') {
    args.push('--sponsorblock-mark', 'sponsor');
  }

  // Cookies
  if (opts.cookiesBrowser && opts.cookiesBrowser !== 'none') {
    args.push('--cookies-from-browser', opts.cookiesBrowser);
  }

  // Speed limit
  if (opts.speedLimit && String(opts.speedLimit).trim()) {
    args.push('--limit-rate', String(opts.speedLimit).trim());
  }

  args.push(job.url);
  return args;
}

function parseNum(val) {
  if (!val || val === 'NA' || val === 'None') return 0;
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

function parsePercent(str) {
  if (!str) return 0;
  const m = /([\d.]+)%/.exec(String(str));
  return m ? Math.min(100, Math.max(0, Number(m[1]) || 0)) : 0;
}

function humanPostprocessor(name) {
  const n = String(name || '');
  if (/Merger/i.test(n)) return 'Merging video & audio...';
  if (/ExtractAudio/i.test(n)) return 'Converting audio...';
  if (/EmbedThumbnail/i.test(n)) return 'Embedding thumbnail...';
  if (/Metadata/i.test(n)) return 'Embedding metadata...';
  if (/Subtitle/i.test(n)) return 'Processing subtitles...';
  if (/SponsorBlock/i.test(n)) return 'Applying SponsorBlock...';
  if (/Remux/i.test(n)) return 'Remuxing container...';
  return 'Post-processing...';
}

function killProcessTree(pid) {
  if (!pid) return;
  if (process.platform === 'win32') {
    execFile('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true }, () => {});
  } else {
    try {
      process.kill(-pid, 'SIGTERM');
    } catch (_e) {
      try {
        process.kill(pid, 'SIGTERM');
      } catch (_e2) {}
    }
  }
}

class DownloadManager extends EventEmitter {
  constructor({ appBaseDir, userDataPath, maxConcurrent = 2 }) {
    super();
    this.appBaseDir = appBaseDir;
    this.userDataPath = userDataPath;
    this.maxConcurrent = Math.min(4, Math.max(1, Number(maxConcurrent) || 2));
    this.jobs = [];
    this.activeProcs = new Map();
    this._emitTimer = null;
  }

  setMaxConcurrent(n) {
    this.maxConcurrent = Math.min(4, Math.max(1, Number(n) || 2));
    this._pump();
  }

  getJobs() {
    return this.jobs.map((j) => ({ ...j }));
  }

  _emitNow() {
    if (this._emitTimer) {
      clearTimeout(this._emitTimer);
      this._emitTimer = null;
    }
    this.emit('updated', this.getJobs());
  }

  _emitThrottled() {
    if (this._emitTimer) return;
    this._emitTimer = setTimeout(() => {
      this._emitTimer = null;
      this.emit('updated', this.getJobs());
    }, 100);
  }

  async inspectUrl(url, opts = {}) {
    const ytdlpPath = await resolveYtdlp(this.appBaseDir, this.userDataPath);
    if (!ytdlpPath) {
      throw new Error('yt-dlp is not installed yet. Go to Settings → Engines to download it.');
    }

    const isPlaylist = Boolean(opts.forcePlaylist) || isPurePlaylistUrl(url);
    const args = [
      '--dump-single-json',
      '--no-warnings',
      '--encoding',
      'utf-8',
      '--ignore-errors',
    ];

    if (isPlaylist) {
      args.push('--flat-playlist', '--yes-playlist');
    } else {
      args.push('--no-playlist');
    }

    if (opts.cookiesBrowser && opts.cookiesBrowser !== 'none') {
      args.push('--cookies-from-browser', opts.cookiesBrowser);
    }

    args.push(url);

    return new Promise((resolve, reject) => {
      execFile(
        ytdlpPath,
        args,
        {
          windowsHide: true,
          timeout: 60000,
          maxBuffer: 40 * 1024 * 1024,
        },
        (err, stdout, stderr) => {
          const rawOut = String(stdout || '').trim();
          if (!rawOut) {
            const msg = String(stderr || err?.message || 'Failed to inspect URL').trim();
            return reject(new Error(msg));
          }
          try {
            // Find the JSON object line if extra output preceded it
            const jsonText = rawOut.startsWith('{')
              ? rawOut
              : rawOut.slice(rawOut.indexOf('{'));
            const parsed = JSON.parse(jsonText);
            const result = parseMediaInfo(parsed, url);
            resolve(result);
          } catch (parseErr) {
            reject(new Error(`Could not parse metadata: ${parseErr.message}`));
          }
        }
      );
    });
  }

  _buildJob(spec) {
    const now = new Date().toISOString();
    const id = `job-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    return {
      id,
      url: spec.url,
      title: spec.title || spec.url,
      thumbnail: spec.thumbnail || '',
      channel: spec.channel || '',
      mode: spec.options?.mode || 'video-audio',
      qualityLabel: spec.qualityLabel || '',
      formatSummary: spec.formatSummary || '',
      outputDir: spec.outputDir || spec.options?.outputDir || '',
      options: { ...(spec.options || {}) },
      status: 'queued',
      progress: 0,
      speedBytes: 0,
      etaSeconds: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      phaseText: 'Waiting in queue...',
      finalPath: '',
      fileSize: 0,
      error: '',
      createdAt: now,
      completedAt: null,
    };
  }

  enqueue(spec) {
    const job = this._buildJob(spec);
    this.jobs.unshift(job);
    this._emitNow();
    this._pump();
    return { ...job };
  }

  enqueueMany(specs) {
    const created = [];
    for (let i = specs.length - 1; i >= 0; i -= 1) {
      const job = this._buildJob(specs[i]);
      this.jobs.unshift(job);
      created.unshift({ ...job });
    }
    this._emitNow();
    this._pump();
    return created;
  }

  cancelJob(id) {
    const job = this.jobs.find((j) => j.id === id);
    if (!job) return false;
    const proc = this.activeProcs.get(id);
    if (proc) {
      job.status = 'cancelled';
      job.phaseText = 'Cancelled';
      job.speedBytes = 0;
      job.etaSeconds = 0;
      this.activeProcs.delete(id);
      killProcessTree(proc.pid);
      this._emitNow();
      this._pump();
      return true;
    }
    if (job.status === 'queued') {
      job.status = 'cancelled';
      job.phaseText = 'Cancelled';
      this._emitNow();
      return true;
    }
    return false;
  }

  retryJob(id) {
    const job = this.jobs.find((j) => j.id === id);
    if (!job) return false;
    if (job.status !== 'failed' && job.status !== 'cancelled') return false;
    job.status = 'queued';
    job.progress = 0;
    job.speedBytes = 0;
    job.etaSeconds = 0;
    job.downloadedBytes = 0;
    job.totalBytes = 0;
    job.error = '';
    job.finalPath = '';
    job.fileSize = 0;
    job.completedAt = null;
    job.phaseText = 'Waiting in queue...';
    this._emitNow();
    this._pump();
    return true;
  }

  retryFailed() {
    let count = 0;
    for (const job of this.jobs) {
      if (job.status === 'failed' || job.status === 'cancelled') {
        job.status = 'queued';
        job.progress = 0;
        job.speedBytes = 0;
        job.etaSeconds = 0;
        job.error = '';
        job.phaseText = 'Waiting in queue...';
        count += 1;
      }
    }
    if (count > 0) {
      this._emitNow();
      this._pump();
    }
    return count;
  }

  removeJob(id) {
    if (this.activeProcs.has(id)) {
      this.cancelJob(id);
    }
    const before = this.jobs.length;
    this.jobs = this.jobs.filter((j) => j.id !== id);
    if (this.jobs.length !== before) {
      this._emitNow();
      return true;
    }
    return false;
  }

  clearCompleted() {
    const before = this.jobs.length;
    this.jobs = this.jobs.filter(
      (j) => j.status !== 'completed' && j.status !== 'cancelled'
    );
    if (this.jobs.length !== before) {
      this._emitNow();
    }
    return before - this.jobs.length;
  }

  _pump() {
    while (this.activeProcs.size < this.maxConcurrent) {
      const next = [...this.jobs]
        .reverse()
        .find((j) => j.status === 'queued');
      if (!next) break;
      void this._runJob(next);
    }
  }

  async _runJob(job) {
    job.status = 'fetching';
    job.phaseText = 'Starting engine...';
    this._emitNow();

    const [ytdlpPath, ffmpegInfo] = await Promise.all([
      resolveYtdlp(this.appBaseDir, this.userDataPath),
      resolveFfmpeg(this.appBaseDir, this.userDataPath),
    ]);

    if (job.status === 'cancelled') {
      this._pump();
      return;
    }

    if (!ytdlpPath) {
      job.status = 'failed';
      job.error = 'yt-dlp binary not found. Open Settings → Engines to install it.';
      job.phaseText = 'Failed';
      this._emitNow();
      this._pump();
      return;
    }

    if (job.outputDir) {
      try {
        fs.mkdirSync(job.outputDir, { recursive: true });
      } catch (_e) {}
    }

    const args = buildYtdlpArgs(job, ffmpegInfo.binDir);
    let stdoutBuffer = '';
    let stderrTail = '';

    const proc = spawn(ytdlpPath, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    this.activeProcs.set(job.id, proc);

    const handleLine = (line) => {
      if (!line || job.status === 'cancelled') return;

      if (line.startsWith('WD_PROG|')) {
        const parts = line.split('|');
        const status = parts[1];
        const downloaded = parseNum(parts[2]);
        const totalDirect = parseNum(parts[3]);
        const totalEst = parseNum(parts[4]);
        const total = totalDirect || totalEst;
        const speed = parseNum(parts[5]);
        const eta = parseNum(parts[6]);
        const pctStr = parts[7];
        const ext = parts[8] || '';

        if (status === 'downloading') {
          job.status = 'downloading';
          job.downloadedBytes = downloaded;
          job.totalBytes = total;
          job.speedBytes = speed;
          job.etaSeconds = eta;
          job.progress =
            total > 0
              ? Math.min(99.9, Math.round((downloaded / total) * 1000) / 10)
              : parsePercent(pctStr);
          job.phaseText = ext ? `Downloading stream (.${ext})...` : 'Downloading...';
          this._emitThrottled();
        } else if (status === 'finished') {
          job.status = 'processing';
          job.speedBytes = 0;
          job.etaSeconds = 0;
          job.progress = 100;
          job.phaseText = 'Stream downloaded, processing...';
          this._emitNow();
        }
      } else if (line.startsWith('WD_POST|')) {
        const parts = line.split('|');
        const postName = parts[2] || '';
        job.status = 'processing';
        job.speedBytes = 0;
        job.etaSeconds = 0;
        job.progress = 100;
        job.phaseText = humanPostprocessor(postName);
        this._emitNow();
      } else if (line.startsWith('WD_FINAL|')) {
        const finalPath = line.slice('WD_FINAL|'.length).trim();
        if (finalPath) {
          job.finalPath = finalPath;
        }
      }
    };

    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (chunk) => {
      stdoutBuffer += chunk;
      const lines = stdoutBuffer.split(/\r?\n/);
      stdoutBuffer = lines.pop() || '';
      for (const line of lines) handleLine(line.trim());
    });

    proc.stderr.setEncoding('utf8');
    proc.stderr.on('data', (chunk) => {
      stderrTail = (stderrTail + chunk).slice(-4000);
    });

    proc.on('error', (err) => {
      if (job.status === 'cancelled') return;
      this.activeProcs.delete(job.id);
      job.status = 'failed';
      job.error = err.message || 'Failed to launch yt-dlp';
      job.phaseText = 'Failed';
      this._emitNow();
      this._pump();
    });

    proc.on('close', (code) => {
      if (stdoutBuffer.trim()) handleLine(stdoutBuffer.trim());
      if (job.status === 'cancelled') {
        this.activeProcs.delete(job.id);
        this._pump();
        return;
      }

      this.activeProcs.delete(job.id);

      if (code === 0) {
        job.status = 'completed';
        job.progress = 100;
        job.speedBytes = 0;
        job.etaSeconds = 0;
        job.phaseText = 'Completed';
        job.completedAt = new Date().toISOString();

        if (job.finalPath && fs.existsSync(job.finalPath)) {
          try {
            const st = fs.statSync(job.finalPath);
            job.fileSize = st.size;
            job.totalBytes = st.size;
            job.downloadedBytes = st.size;
          } catch (_e) {}
        }

        if (this.userDataPath) {
          addHistoryEntry(this.userDataPath, {
            id: job.id,
            url: job.url,
            title: job.title,
            channel: job.channel,
            thumbnail: job.thumbnail,
            mode: job.mode,
            qualityLabel: job.qualityLabel,
            formatSummary: job.formatSummary,
            finalPath: job.finalPath,
            outputDir: job.outputDir,
            fileSize: job.fileSize,
            options: job.options,
            completedAt: job.completedAt,
          });
        }

        this.emit('job-completed', { ...job });
      } else {
        job.status = 'failed';
        job.speedBytes = 0;
        job.etaSeconds = 0;
        job.phaseText = 'Failed';
        const cleanErr = stderrTail
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l && !l.startsWith('WARNING:'))
          .slice(-3)
          .join(' ');
        job.error = cleanErr || `yt-dlp exited with code ${code}`;
      }

      this._emitNow();
      this._pump();
    });
  }

  shutdown() {
    for (const proc of this.activeProcs.values()) {
      killProcessTree(proc.pid);
    }
    this.activeProcs.clear();
  }
}

module.exports = {
  buildYtdlpArgs,
  buildVideoAudioFormat,
  buildVideoOnlyFormat,
  DownloadManager,
};
