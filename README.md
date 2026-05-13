# Playr

Playr is a minimalist desktop music player for people who want their music without the noise around it.

No feeds. No recommendations. No accounts. No visual clutter. Choose a folder, press play, and let the app get out of the way.

Current version: `2.0.1`

Playr now uses a Rust/Tauri desktop shell, so it relies on the operating system webview instead of bundling Electron and Chromium with every install.

## What It Is

Playr is built around a simple idea: your local music library should feel immediate, quiet, and yours.

Open one folder and Playr turns it into a small, focused listening space. It remembers where you left off, keeps your queue intact, restores your theme, and brings you back to the track you were playing. The interface stays intentionally restrained: album art, playback controls, search, and a queue that does exactly what it needs to do.

## Why Playr

- Zero-distraction listening with no ads, feeds, popups, or cloud features
- Local-first playback from the music folders already on your machine
- A persistent queue that survives app restarts
- Fast library browsing by tracks, artists, and albums
- Searchable internet radio streams with location filters and station images
- Light and dark themes designed to stay soft in the background
- Fullscreen mode when you want the music to take over the room

## Features

- Open a local music folder and scan supported audio files
- Search by title, artist, album, or filename
- Build a queue from tracks, artists, or albums
- Search internet radio stations by name, country, state, or language
- Save and play radio stations from search results or direct stream URLs
- Drag, reorder, and remove queued tracks
- Play, pause, skip, shuffle, and loop
- Show album art and metadata when available
- Restore the last folder, queue, track, playback position, theme, shuffle, and loop mode
- Use keyboard shortcuts and media keys

## Supported Audio Formats

Playr scans folders for:

`aac`, `aiff`, `alac`, `flac`, `m4a`, `mp3`, `ogg`, `opus`, `wav`, `webm`, and `wma`

## Requirements

- Node.js
- Rust and Cargo
- Tauri CLI is installed via `npm install` and required for development

## Getting Started

Install dependencies:

```bash
npm install
```

Start the app in development:

```bash
npm run dev
```

You can also use the alias:

```bash
npm start
```

Build the app:

```bash
npm run build
```

Create a distributable bundle:

```bash
npm run dist
```

## Project Structure

```text
.
|-- app/
|   |-- index.html      # App markup
|   |-- style.css       # Player styling and themes
|   `-- renderer.js     # UI, queue, playback, and shortcuts
|-- src-tauri/
|   |-- src/main.rs     # Rust window host, folder scanning, metadata, and persistence
|   |-- Cargo.toml      # Rust dependencies
|   `-- tauri.conf.json # Tauri app and bundle config
`-- package.json        # Tauri CLI scripts
```

## Author

Joel Kajubi

## License

ISC
