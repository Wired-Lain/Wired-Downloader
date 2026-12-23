const CODEC_LABELS = {
  av1: 'AV1',
  vp9: 'VP9',
  h264: 'H.264',
  hevc: 'HEVC',
  other: 'Other',
};

function isValidMediaUrl(raw) {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch (_e) {
    return false;
  }
}

function extractPlaylistUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const listId = parsed.searchParams.get('list');
    if (!listId) return null;
    if (/youtube\.com|youtu\.be/i.test(parsed.hostname)) {
      return `https://www.youtube.com/playlist?list=${encodeURIComponent(listId)}`;
    }
    return null;
  } catch (_e) {
    return null;
  }
}

function isPurePlaylistUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return /\/playlist\/?$/i.test(parsed.pathname) && parsed.searchParams.has('list');
  } catch (_e) {
    return false;
  }
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  if (!total) return '';
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

function detectCodecFamily(vcodec) {
  const v = String(vcodec || '').toLowerCase();
  if (!v || v === 'none') return 'none';
  if (v.startsWith('av01') || v.includes('av1')) return 'av1';
  if (v.startsWith('vp9') || v.startsWith('vp09')) return 'vp9';
  if (v.startsWith('avc1') || v.startsWith('avc3') || v.includes('h264')) return 'h264';
  if (v.startsWith('hev1') || v.startsWith('hvc1') || v.includes('hevc')) return 'hevc';
  return 'other';
}

function isHdrFormat(fmt) {
  const dr = String(fmt?.dynamic_range || '').toUpperCase();
  if (dr.includes('HDR') || dr.includes('HLG') || dr.includes('DV')) return true;
  const vcodec = String(fmt?.vcodec || '').toLowerCase();
  if (vcodec.startsWith('vp9.2') || vcodec.startsWith('vp09.02')) return true;
  if (/^av01\.0\.(0[9]|1[0-9])m\.10/i.test(vcodec)) return true;
  const note = String(fmt?.format_note || '').toUpperCase();
  return note.includes('HDR');
}

function estimateStreamBytes(fmt, duration) {
  const direct = Number(fmt?.filesize) || Number(fmt?.filesize_approx) || 0;
  if (direct > 0) return direct;
  const kbps = Number(fmt?.tbr) || Number(fmt?.vbr) || Number(fmt?.abr) || 0;
  if (kbps > 0 && duration > 0) {
    return Math.round((kbps * 1000 * duration) / 8);
  }
  return 0;
}

function resolutionLabel(height, maxFps, hasHdr) {
  const h = Number(height) || 0;
  let base;
  if (h >= 4320) base = '8K (4320p)';
  else if (h >= 2160) base = '4K (2160p)';
  else if (h >= 1440) base = '1440p QHD';
  else if (h >= 1080) base = '1080p HD';
  else if (h >= 720) base = '720p HD';
  else if (h >= 480) base = '480p SD';
  else if (h >= 360) base = '360p';
  else if (h >= 240) base = '240p';
  else base = `${h}p`;

  const tags = [];
  if (maxFps >= 50) tags.push(`${Math.round(maxFps)}fps`);
  if (hasHdr) tags.push('HDR');
  return tags.length ? `${base} ${tags.join(' ')}` : base;
}

function pickBestThumbnail(raw) {
  if (Array.isArray(raw?.thumbnails) && raw.thumbnails.length > 0) {
    const sorted = [...raw.thumbnails]
      .filter((t) => t && typeof t.url === 'string' && t.url.startsWith('http'))
      .sort((a, b) => {
        const aArea = (Number(a.width) || 0) * (Number(a.height) || 0);
        const bArea = (Number(b.width) || 0) * (Number(b.height) || 0);
        if (bArea !== aArea) return bArea - aArea;
        const aNonWebp = /\.webp(\?|$)/i.test(a.url) ? 0 : 1;
        const bNonWebp = /\.webp(\?|$)/i.test(b.url) ? 0 : 1;
        return bNonWebp - aNonWebp;
      });
    const jpg = sorted.find((t) => !/\.webp(\?|$)/i.test(t.url) && (Number(t.width) || 0) >= 480);
    if (jpg) return jpg.url;
    if (sorted[0]) return sorted[0].url;
  }
  return typeof raw?.thumbnail === 'string' ? raw.thumbnail : '';
}

function parseMediaInfo(rawJson, originalUrl) {
  if (!rawJson || typeof rawJson !== 'object') {
    throw new Error('Empty metadata returned by yt-dlp');
  }

  // Playlist response
  if (rawJson._type === 'playlist' && Array.isArray(rawJson.entries)) {
    const entries = rawJson.entries
      .filter((entry) => entry && (entry.id || entry.url))
      .map((entry, idx) => {
        const url =
          entry.webpage_url ||
          (typeof entry.url === 'string' && entry.url.startsWith('http')
            ? entry.url
            : entry.id
              ? `https://www.youtube.com/watch?v=${entry.id}`
              : '');
        const dur = Number(entry.duration) || 0;
        return {
          index: idx + 1,
          id: entry.id || `entry-${idx + 1}`,
          title: entry.title || `Video ${idx + 1}`,
          uploader: entry.uploader || entry.channel || rawJson.uploader || '',
          duration: dur,
          durationString: entry.duration_string || formatDuration(dur),
          thumbnail:
            pickBestThumbnail(entry) ||
            (entry.id ? `https://i.ytimg.com/vi/${entry.id}/hqdefault.jpg` : ''),
          url,
        };
      });

    return {
      type: 'playlist',
      id: rawJson.id || '',
      title: rawJson.title || 'Playlist',
      uploader: rawJson.uploader || rawJson.channel || '',
      playlistCount: entries.length,
      webpageUrl: rawJson.webpage_url || originalUrl || '',
      thumbnail: entries[0]?.thumbnail || pickBestThumbnail(rawJson),
      entries,
    };
  }

  // Single video response
  const duration = Number(rawJson.duration) || 0;
  const formats = Array.isArray(rawJson.formats) ? rawJson.formats : [];

  const videoStreams = [];
  const audioStreams = [];

  for (const fmt of formats) {
    if (!fmt || !fmt.format_id) continue;
    const protocol = String(fmt.protocol || '');
    if (protocol.includes('mhtml')) continue;

    const vcodec = String(fmt.vcodec || 'none');
    const acodec = String(fmt.acodec || 'none');
    const hasVideo = vcodec !== 'none' && Number(fmt.height) > 0;
    const hasAudio = acodec !== 'none';
    const estBytes = estimateStreamBytes(fmt, duration);

    if (hasVideo) {
      const codecFamily = detectCodecFamily(vcodec);
      videoStreams.push({
        formatId: String(fmt.format_id),
        height: Number(fmt.height) || 0,
        width: Number(fmt.width) || 0,
        fps: Number(fmt.fps) || 0,
        ext: String(fmt.ext || 'mp4'),
        vcodec,
        codecFamily,
        codecLabel: CODEC_LABELS[codecFamily] || codecFamily.toUpperCase(),
        vbr: Math.round(Number(fmt.vbr) || Number(fmt.tbr) || 0),
        tbr: Math.round(Number(fmt.tbr) || 0),
        filesize: estBytes,
        dynamicRange: isHdrFormat(fmt) ? 'HDR' : 'SDR',
        hasAudio,
        formatNote: String(fmt.format_note || ''),
      });
    } else if (hasAudio) {
      audioStreams.push({
        formatId: String(fmt.format_id),
        ext: String(fmt.ext || 'm4a'),
        acodec,
        abr: Math.round(Number(fmt.abr) || Number(fmt.tbr) || 0),
        asr: Number(fmt.asr) || 0,
        filesize: estBytes,
        language: String(fmt.language || ''),
        formatNote: String(fmt.format_note || ''),
      });
    }
  }

  videoStreams.sort((a, b) => {
    if (b.height !== a.height) return b.height - a.height;
    if (b.fps !== a.fps) return b.fps - a.fps;
    if ((b.dynamicRange === 'HDR') !== (a.dynamicRange === 'HDR')) {
      return b.dynamicRange === 'HDR' ? 1 : -1;
    }
    return b.tbr - a.tbr;
  });

  audioStreams.sort((a, b) => {
    if (b.abr !== a.abr) return b.abr - a.abr;
    return b.asr - a.asr;
  });

  const bestAudioBytes = audioStreams.reduce(
    (max, s) => (s.filesize > max ? s.filesize : max),
    0
  );

  // Group video streams into clean resolution preset cards
  const byHeight = new Map();
  for (const s of videoStreams) {
    if (!byHeight.has(s.height)) {
      byHeight.set(s.height, {
        height: s.height,
        maxFps: s.fps,
        hasHdr: s.dynamicRange === 'HDR',
        codecs: new Set([s.codecFamily]),
        maxVideoBytes: s.filesize,
      });
    } else {
      const bucket = byHeight.get(s.height);
      if (s.fps > bucket.maxFps) bucket.maxFps = s.fps;
      if (s.dynamicRange === 'HDR') bucket.hasHdr = true;
      bucket.codecs.add(s.codecFamily);
      if (s.filesize > bucket.maxVideoBytes) bucket.maxVideoBytes = s.filesize;
    }
  }

  const codecOrder = ['av1', 'vp9', 'h264', 'hevc', 'other'];
  const videoPresets = [...byHeight.values()]
    .sort((a, b) => b.height - a.height)
    .map((b) => {
      const codecs = [...b.codecs]
        .filter((c) => c !== 'none')
        .sort((x, y) => codecOrder.indexOf(x) - codecOrder.indexOf(y));
      return {
        height: b.height,
        label: resolutionLabel(b.height, b.maxFps, b.hasHdr),
        maxFps: Math.round(b.maxFps || 0),
        hasHdr: b.hasHdr,
        codecs,
        videoBytes: b.maxVideoBytes,
        estimatedBytes: b.maxVideoBytes > 0 ? b.maxVideoBytes + bestAudioBytes : 0,
      };
    });

  // Subtitle languages (manual + automatic)
  const subLangs = new Set();
  if (rawJson.subtitles && typeof rawJson.subtitles === 'object') {
    for (const k of Object.keys(rawJson.subtitles)) subLangs.add(k);
  }
  const hasAutoSubs = Boolean(
    rawJson.automatic_captions &&
      typeof rawJson.automatic_captions === 'object' &&
      Object.keys(rawJson.automatic_captions).length > 0
  );

  const webpageUrl = rawJson.webpage_url || originalUrl || '';
  const linkedPlaylistUrl = extractPlaylistUrl(originalUrl || webpageUrl);

  return {
    type: 'video',
    id: rawJson.id || '',
    title: rawJson.title || 'Untitled Video',
    uploader: rawJson.uploader || rawJson.channel || '',
    duration,
    durationString: rawJson.duration_string || formatDuration(duration),
    viewCount: Number(rawJson.view_count) || 0,
    uploadDate: rawJson.upload_date || '',
    thumbnail: pickBestThumbnail(rawJson),
    webpageUrl,
    chapters: Array.isArray(rawJson.chapters)
      ? rawJson.chapters.map((ch) => ({
          title: ch.title || '',
          startTime: Number(ch.start_time) || 0,
          endTime: Number(ch.end_time) || 0,
        }))
      : [],
    isLive: Boolean(rawJson.is_live),
    subtitlesLanguages: [...subLangs].slice(0, 40),
    hasAutoSubs,
    hasLinkedPlaylist: Boolean(linkedPlaylistUrl),
    playlistUrl: linkedPlaylistUrl || '',
    bestAudioBytes,
    bestAudioAbr: audioStreams[0]?.abr || 0,
    videoPresets,
    videoStreams,
    audioStreams,
  };
}

module.exports = {
  isValidMediaUrl,
  extractPlaylistUrl,
  isPurePlaylistUrl,
  formatDuration,
  parseMediaInfo,
};
