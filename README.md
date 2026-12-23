<div align="center">
  <a id="top"></a>
  <img src="docs/branding/logo-banner.png" alt="Wired Downloader" width="580" />

  <br /><br />

  <a href="https://github.com/Wired-Lain/Wired-Downloader/releases/latest"><img src="https://img.shields.io/badge/Release-v1.0.0-ff477e?style=for-the-badge&labelColor=0c0d10" alt="Latest Release v1.0.0" /></a>
  <a href="https://github.com/Wired-Lain/Wired-Downloader/releases"><img src="https://img.shields.io/github/downloads/Wired-Lain/Wired-Downloader/total?style=for-the-badge&label=Downloads&labelColor=0c0d10&color=ff9248&cacheSeconds=300" alt="Total Downloads" /></a>
  <img src="https://img.shields.io/badge/Platform-Windows-ff6b6b?style=for-the-badge&logo=windows&logoColor=white&labelColor=0c0d10" alt="Platform Windows" />
  <img src="https://img.shields.io/badge/Engine-yt--dlp_%2B_FFmpeg-ff9248?style=for-the-badge&labelColor=0c0d10" alt="Engine yt-dlp + FFmpeg" />
  <img src="https://img.shields.io/badge/Themes-15_Light_%26_Dark-ff477e?style=for-the-badge&labelColor=0c0d10" alt="15 Light & Dark Themes" />

  <br /><br />

  <h3>A YouTube video &amp; audio downloader desktop app with 8K/4K HDR quality selection, lossless audio extraction, exact stream picking, playlist batch queuing, and 15 Light &amp; Dark Wired themes.</h3>

  <br />

  <a href="https://github.com/Wired-Lain/Wired-Downloader/releases/latest/download/Wired-Downloader-Setup.exe"><img src="https://img.shields.io/badge/Windows-.exe-ff477e?style=for-the-badge&logo=windows&logoColor=white&labelColor=0c0d10" alt="Download for Windows (.exe)" /></a>
  <a href="https://github.com/Wired-Lain/Wired-Downloader/releases"><img src="https://img.shields.io/badge/Releases-Changelog-ff9248?style=for-the-badge&logo=github&logoColor=white&labelColor=0c0d10" alt="Releases & Changelog" /></a>
  <a href="#features"><img src="https://img.shields.io/badge/Explore-Features-ff6b6b?style=for-the-badge&labelColor=0c0d10" alt="Features" /></a>

  <br /><br />

  <img src="docs/branding/theme-split.png" alt="Wired Downloader — Wired Neon (Dark) & Wired Daylight (Light)" width="100%" />
</div>

<br />

# Download

| Platform | Architecture | Installer |
| --- | --- | --- |
| **Windows 10 / 11** | 64-bit | [**`Wired-Downloader-Setup.exe`**](https://github.com/Wired-Lain/Wired-Downloader/releases/latest/download/Wired-Downloader-Setup.exe) |

Run the `.exe` installer to set up **Wired Downloader** with an optional Desktop shortcut.

> [!NOTE]
> **Ready out of the box:** `yt-dlp` and `FFmpeg` (`ffmpeg.exe` + `ffprobe.exe`) are bundled right inside the Windows installer—no manual setup required. You can update `yt-dlp` or reinstall `FFmpeg` anytime with one click inside **Settings**.

<br />

# Features

### Any Video Quality, Codec & Exact Stream Matrix
Inspect any YouTube video to see real available resolution cards up to **8K / 4K 60fps HDR**, pick your preferred codec (**Auto**, **H.264**, **VP9**, **AV1**) and container (**MP4**, **MKV**, **WebM**), toggle **Universal AAC audio compatibility** for MP4 files, or expand the **Exact Stream Matrix** to select raw `yt-dlp` video and audio stream IDs directly.

<img src="docs/screenshots/downloader.png" alt="Wired Downloader — Video Quality & Stream Inspector" width="100%" />

<br />

### Lossless & Lossy Audio Extraction
Switch to **Audio Only** to extract audio straight to **MP3**, **M4A**, **OPUS**, **FLAC**, **WAV**, or **OGG** with bitrate presets (`Best`, `320k`, `256k`, `192k`, `128k`, `96k`, `64k`) and automatic lossless handling for FLAC and WAV.

<img src="docs/screenshots/audio-mode.png" alt="Wired Downloader — Audio Only Extraction" width="100%" />

<br />

### Concurrent Queue & Live Telemetry
Queue single videos or entire playlists with **1–4 concurrent downloads**, real-time percentage, speed, and ETA telemetry, live tab badge status, cancel/retry controls, and quick **Open** and **Show in Folder** actions.

<img src="docs/screenshots/queue.png" alt="Wired Downloader — Concurrent Download Queue" width="100%" />

<br />

<a id="themes"></a>

### 15 Wired Light & Dark Themes + Custom Theme Builder
Matches the **Wired Music** color ecosystem out of the box—**Wired Neon** (default), **The Wired (Lain)** with CRT scanlines, **Wired Daylight**, **OLED Pitch Black**, **Midnight Indigo**, **Sakura Rosé**, **Nordic Frost**, **Matcha Forest**, **Espresso Mocha**, and more—plus a global **Accent glow** toggle, live Custom Theme Builder, and `.json` import/export compatible with Wired Music themes.

<img src="docs/screenshots/themes.png" alt="Wired Downloader — 15 Built-In Light & Dark Themes" width="100%" />

<br />

### Power-User Toolkit

| Feature | What It Does |
| --- | --- |
| **Playlist Batch Queue** | Detects playlist URLs (and linked `?list=` parameters), lets you search/filter entries, and queues tracks individually |
| **Clip / Time-Range Trim** | Download only the section you need using `Start` and `End` timestamps with keyframe-accurate cuts |
| **Subtitles** | Embed English or all available subtitles directly, or save external `.srt` files |
| **SponsorBlock** | Automatically remove sponsor segments or mark them as chapters |
| **Rich Metadata** | Embed cover thumbnails, title/channel/date tags, and YouTube chapters |
| **Custom Templates & Speed Limits** | Customize `yt-dlp` output filename templates, cap download bandwidth, and pass browser cookies |
| **Searchable History** | Filter completed downloads by **Video** or **Audio**, jump to files, or re-queue in one click |

<br />

# Supported Formats

| Mode | Formats / Codecs | Containers |
| --- | --- | --- |
| **Video + Audio** | Auto, H.264 / AVC, VP9, AV1 (SDR & HDR, up to 8K 60fps) + Best / AAC compat | `MP4`, `MKV`, `WebM` |
| **Audio Only** | MP3, AAC (M4A), Opus, FLAC (Lossless), WAV (PCM), Vorbis (OGG) | `mp3`, `m4a`, `opus`, `flac`, `wav`, `ogg` |
| **Video Only** | Auto, H.264 / AVC, VP9, AV1 (up to 8K 60fps HDR) | `MP4`, `MKV`, `WebM` |

<br />

# Build from Source

```bash
git clone https://github.com/Wired-Lain/Wired-Downloader.git
cd Wired-Downloader
npm install
npm start
```

| Command | Description |
| --- | --- |
| `npm start` | Launch **Wired Downloader** locally with Electron |
| `npm test` | Run core unit tests (`node --test tests/core.test.js`) |
| `npm run dist` | Package a Windows NSIS installer at `dist/Wired-Downloader-Setup.exe` |

<br />

<div align="center">
  <a href="#download">Download</a>
  &nbsp;•&nbsp;
  <a href="#features">Features</a>
  &nbsp;•&nbsp;
  <a href="#themes">Themes</a>
  &nbsp;•&nbsp;
  <a href="#build-from-source">Build from Source</a>
  &nbsp;•&nbsp;
  <a href="#top">Back to Top</a>
</div>
