# Wired Downloader

A fully featured YouTube video & audio downloader desktop app built with **Electron**, **`yt-dlp`**, and **FFmpeg**, designed with the same **Wired** branding and theme system as **Wired Music**.

## Features

- **Every Video Quality & Codec**: Inspect any YouTube video to see real available streams up to **8K / 4K HDR 60fps**, choose **AV1**, **VP9**, **H.264**, or **Auto**, and pick **MP4**, **MKV**, or **WebM**.
- **Every Audio Format & Bitrate**: Extract audio to **MP3**, **M4A**, **OPUS**, **FLAC**, **WAV**, or **OGG** with bitrate presets (`Best`, `320k`, `256k`, `192k`, `128k`, `96k`, `64k`).
- **Universal AAC Compatibility**: Automatically transcodes non-AAC audio inside MP4 containers so files play reliably everywhere.
- **Exact Stream Matrix**: Power-user collapsible table to pick exact raw `yt-dlp` video/audio stream IDs.
- **Playlist Batch Queue**: Load any playlist, search/filter entries, select items, and queue them individually with concurrent downloads (1–4 at a time), pause/cancel, retry, and live progress bars.
- **Advanced Tools**: Clip/time-range trimming, subtitles (embed or `.srt`), SponsorBlock (remove or mark), thumbnail/metadata/chapter embedding, custom filename templates, speed limiting, and browser cookie support.
- **Wired Branding & 15 Built-in Themes**: Frameless custom title bar with gradient accent line, hexagonal Wired logo, all **15 built-in Light & Dark themes** from Wired Music (`Wired Neon`, `The Wired (Lain)` with CRT scanlines, `Wired Daylight`, etc.), global **Accent Glow** toggle, custom theme builder, and `.json` theme import/export.
- **Engine Management**: Auto-detects bundled `bin/yt-dlp.exe` and `ffmpeg/bin/ffmpeg.exe` with 1-click in-app update/download buttons.
- **History**: Searchable, filterable download log with quick **Open**, **Show in Folder**, and **Re-download** actions.

## Running Locally

```bash
npm install
npm start
```

## Testing

```bash
npm test
```

## Building a Windows Installer

```bash
npm run dist
```

The NSIS installer will be output to `dist/Wired-Downloader-Setup.exe`.
