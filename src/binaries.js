const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const http = require('node:http');
const { execFile } = require('node:child_process');

const YTDLP_URL = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe';
const FFMPEG_ZIP_URL =
  'https://github.com/yt-dlp/FFmpeg-Builds/releases/latest/download/ffmpeg-master-latest-win64-gpl.zip';

function getResourceBaseDirs(appBaseDir) {
  const dirs = [];
  if (appBaseDir) dirs.push(appBaseDir);
  if (process.resourcesPath) dirs.push(process.resourcesPath);
  return [...new Set(dirs)];
}

function findInPath(binaryName) {
  return new Promise((resolve) => {
    const cmd = process.platform === 'win32' ? 'where.exe' : 'which';
    execFile(cmd, [binaryName], { windowsHide: true, timeout: 4000 }, (err, stdout) => {
      if (err || !stdout) return resolve(null);
      const first = stdout
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find((line) => line && fs.existsSync(line));
      resolve(first || null);
    });
  });
}

function probeVersion(binPath, args) {
  return new Promise((resolve) => {
    execFile(
      binPath,
      args,
      { windowsHide: true, timeout: 8000 },
      (err, stdout, stderr) => {
        if (err && !stdout && !stderr) return resolve('');
        const text = String(stdout || stderr || '').trim();
        const firstLine = text.split(/\r?\n/)[0] || '';
        resolve(firstLine.trim());
      }
    );
  });
}

function parseFfmpegVersion(line) {
  const m = /ffmpeg version\s+([^\s]+)/i.exec(line || '');
  return m ? m[1] : (line || '').slice(0, 48);
}

async function resolveYtdlp(appBaseDir, userDataPath) {
  const exeName = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
  const candidates = [];
  for (const base of getResourceBaseDirs(appBaseDir)) {
    candidates.push(path.join(base, 'bin', exeName));
    candidates.push(path.join(base, exeName));
  }
  if (userDataPath) {
    candidates.push(path.join(userDataPath, 'bin', exeName));
  }

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return findInPath(exeName);
}

async function resolveFfmpeg(appBaseDir, userDataPath) {
  const exeName = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  const candidates = [];
  for (const base of getResourceBaseDirs(appBaseDir)) {
    candidates.push(path.join(base, 'ffmpeg', 'bin', exeName));
    candidates.push(path.join(base, 'ffmpeg', exeName));
    candidates.push(path.join(base, 'ffmpeg-master-latest-win64-gpl', 'bin', exeName));
  }
  if (userDataPath) {
    candidates.push(path.join(userDataPath, 'ffmpeg', 'bin', exeName));
    candidates.push(path.join(userDataPath, 'ffmpeg', exeName));
  }

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return { exePath: candidate, binDir: path.dirname(candidate) };
    }
  }

  const fromPath = await findInPath(exeName);
  if (fromPath) {
    return { exePath: fromPath, binDir: path.dirname(fromPath) };
  }
  return { exePath: null, binDir: null };
}

async function getEngineStatus(appBaseDir, userDataPath) {
  const [ytdlpPath, ffmpegInfo] = await Promise.all([
    resolveYtdlp(appBaseDir, userDataPath),
    resolveFfmpeg(appBaseDir, userDataPath),
  ]);

  const [ytdlpVersion, ffmpegRawVersion] = await Promise.all([
    ytdlpPath ? probeVersion(ytdlpPath, ['--version']) : Promise.resolve(''),
    ffmpegInfo.exePath ? probeVersion(ffmpegInfo.exePath, ['-version']) : Promise.resolve(''),
  ]);

  return {
    ytdlp: {
      ready: Boolean(ytdlpPath),
      path: ytdlpPath || '',
      version: ytdlpVersion || '',
    },
    ffmpeg: {
      ready: Boolean(ffmpegInfo.exePath),
      binDir: ffmpegInfo.binDir || '',
      path: ffmpegInfo.exePath || '',
      version: parseFfmpegVersion(ffmpegRawVersion),
    },
  };
}

function downloadFileWithRedirects(url, destPath, onProgress, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    if (redirectCount > 8) {
      return reject(new Error('Too many redirects while downloading binary'));
    }

    const client = url.startsWith('http://') ? http : https;
    const req = client.get(
      url,
      { headers: { 'User-Agent': 'Wired-Downloader/1.0' } },
      (res) => {
        if (
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          res.resume();
          const nextUrl = new URL(res.headers.location, url).toString();
          return downloadFileWithRedirects(nextUrl, destPath, onProgress, redirectCount + 1)
            .then(resolve)
            .catch(reject);
        }

        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode} downloading ${url}`));
        }

        const total = Number.parseInt(res.headers['content-length'] || '0', 10) || 0;
        let downloaded = 0;

        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        const fileStream = fs.createWriteStream(destPath);

        res.on('data', (chunk) => {
          downloaded += chunk.length;
          if (typeof onProgress === 'function' && total > 0) {
            onProgress({
              downloaded,
              total,
              percent: Math.min(100, Math.round((downloaded / total) * 1000) / 10),
            });
          }
        });

        res.pipe(fileStream);

        fileStream.on('finish', () => {
          fileStream.close(() => resolve(destPath));
        });

        fileStream.on('error', (err) => {
          fs.unlink(destPath, () => {});
          reject(err);
        });
      }
    );

    req.on('error', (err) => {
      fs.unlink(destPath, () => {});
      reject(err);
    });
  });
}

async function downloadYtdlp(targetDir, onProgress) {
  const exeName = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
  const finalPath = path.join(targetDir, exeName);
  const tmpPath = `${finalPath}.tmp`;

  if (typeof onProgress === 'function') {
    onProgress({ engine: 'ytdlp', status: 'downloading', percent: 0, message: 'Downloading yt-dlp...' });
  }

  await downloadFileWithRedirects(YTDLP_URL, tmpPath, (p) => {
    if (typeof onProgress === 'function') {
      onProgress({
        engine: 'ytdlp',
        status: 'downloading',
        percent: p.percent,
        message: `Downloading yt-dlp... ${p.percent.toFixed(0)}%`,
      });
    }
  });

  if (fs.existsSync(finalPath)) {
    fs.unlinkSync(finalPath);
  }
  fs.renameSync(tmpPath, finalPath);

  const version = await probeVersion(finalPath, ['--version']);
  if (typeof onProgress === 'function') {
    onProgress({ engine: 'ytdlp', status: 'done', percent: 100, message: `yt-dlp ${version} ready` });
  }
  return { path: finalPath, version };
}

function extractZip(zipPath, destDir) {
  return new Promise((resolve, reject) => {
    if (process.platform === 'win32') {
      const cmd = `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${destDir.replace(/'/g, "''")}' -Force`;
      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', cmd],
        { windowsHide: true, timeout: 180000 },
        (err, _stdout, stderr) => {
          if (err) {
            return reject(new Error(stderr || err.message || 'Failed to extract FFmpeg archive'));
          }
          resolve();
        }
      );
    } else {
      execFile('unzip', ['-o', zipPath, '-d', destDir], { timeout: 180000 }, (err, _out, stderr) => {
        if (err) return reject(new Error(stderr || err.message || 'Failed to extract archive'));
        resolve();
      });
    }
  });
}

async function downloadFfmpeg(targetBaseDir, onProgress) {
  fs.mkdirSync(targetBaseDir, { recursive: true });
  const zipPath = path.join(targetBaseDir, 'ffmpeg-download.zip');
  const extractDir = path.join(targetBaseDir, 'ffmpeg-extract-tmp');
  const finalDir = path.join(targetBaseDir, 'ffmpeg');

  try {
    if (typeof onProgress === 'function') {
      onProgress({ engine: 'ffmpeg', status: 'downloading', percent: 0, message: 'Downloading FFmpeg...' });
    }

    await downloadFileWithRedirects(FFMPEG_ZIP_URL, zipPath, (p) => {
      if (typeof onProgress === 'function') {
        const scaled = Math.round(p.percent * 0.85 * 10) / 10;
        onProgress({
          engine: 'ffmpeg',
          status: 'downloading',
          percent: scaled,
          message: `Downloading FFmpeg... ${p.percent.toFixed(0)}%`,
        });
      }
    });

    if (typeof onProgress === 'function') {
      onProgress({ engine: 'ffmpeg', status: 'extracting', percent: 90, message: 'Extracting FFmpeg...' });
    }

    if (fs.existsSync(extractDir)) {
      fs.rmSync(extractDir, { recursive: true, force: true });
    }
    fs.mkdirSync(extractDir, { recursive: true });
    await extractZip(zipPath, extractDir);

    const extractedEntries = fs.readdirSync(extractDir, { withFileTypes: true });
    const innerDir = extractedEntries.find((e) => e.isDirectory());
    const sourceDir = innerDir ? path.join(extractDir, innerDir.name) : extractDir;

    if (fs.existsSync(finalDir)) {
      fs.rmSync(finalDir, { recursive: true, force: true });
    }
    fs.renameSync(sourceDir, finalDir);

    const exePath = path.join(finalDir, 'bin', 'ffmpeg.exe');
    const rawVersion = await probeVersion(exePath, ['-version']);
    const version = parseFfmpegVersion(rawVersion);

    if (typeof onProgress === 'function') {
      onProgress({ engine: 'ffmpeg', status: 'done', percent: 100, message: `FFmpeg ${version} ready` });
    }
    return { path: exePath, binDir: path.dirname(exePath), version };
  } finally {
    try {
      if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
      if (fs.existsSync(extractDir)) fs.rmSync(extractDir, { recursive: true, force: true });
    } catch (_e) {}
  }
}

module.exports = {
  resolveYtdlp,
  resolveFfmpeg,
  getEngineStatus,
  downloadYtdlp,
  downloadFfmpeg,
};
