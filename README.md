# Playr

**A cross-platform desktop music player built around your local library.**

Playr keeps the focus on your local music library: open a folder, browse your tracks, build a queue, and listen. No feeds, recommendation engine, accounts, or unnecessary interface clutter.

> **Development track:** `gtk-build`  
> **Repository edition:** Tauri-based Playr 2.0.1  
> **Project status:** In development  
> **Technology:** Rust, Tauri 2, HTML, CSS, and JavaScript

This repository contains the Tauri iteration of Playr. It followed the original Electron implementation and is part of the project's ongoing evolution toward a native Rust application. The complete Rust rewrite is a future direction, not the implementation documented here.

## Why Playr?

- **Local-first listening** — play music from folders on your own device.
- **A persistent listening session** — restore your library folder, queue, current track, playback position, and playback modes.
- **Library browsing** — search and browse a collapsible folder tree, tracks, artists, and albums.
- **Queue control** — add tracks, artists, or albums; reorder and remove queued items.
- **Internet radio** — search stations by name, country, state, or language, and play results or direct stream URLs.
- **Now Playing** — an immersive listening view with prominent artwork, playback controls, progress, and synced lyrics.
- **Personal presentation** — light and dark themes, artwork, metadata, and a focused desktop interface.
- **Cross-platform direction** — Linux, Windows, and macOS builds from one codebase, with platform-aware integration rather than a Linux-only application.
- **Playback shortcuts** — keyboard shortcuts and media keys.

## Features

- Scan a selected folder for supported audio files.
- Browse nested folders and play or queue tracks directly from the folder hierarchy.
- Search by title, artist, album, or filename.
- Play, pause, skip, shuffle, and loop tracks.
- Build and manage a playback queue.
- Display embedded album artwork as compact thumbnails throughout the library and in the player.
- Browse artist and album collections with artwork-led group headers.
- Open an immersive Now Playing view with the current track, artwork, progress, and playback controls.
- Load adjacent `.lrc` files and highlight the current lyric line in sync with playback; click a lyric line to seek.
- Load artwork on demand and cache it for the current library session.
- Restore playback and interface state after restarting.
- Discover and play internet radio stations.

## Supported audio formats

The folder scanner currently recognizes these extensions:

`aac`, `aiff`, `alac`, `flac`, `m4a`, `mp3`, `ogg`, `opus`, `wav`, `webm`, and `wma`.

Format recognition does not guarantee that every file will decode or play correctly on every system; playback depends on the runtime and platform support.

## Platform support

Playr is intended to run on **Linux, Windows, and macOS**. The interface should adapt to each platform while keeping one consistent product identity. On Linux, the visual language will take cues from GNOME and modern desktop conventions; this does not make the application GNOME-only or require GTK widgets.

Native integrations will be implemented behind platform-specific code where necessary. For example, Linux MPRIS support should not become a dependency that prevents Windows or macOS builds.

The `gtk-build` development branch is the cross-platform redesign track. Features described as planned are not yet implemented merely because they appear in the roadmap.

## Requirements

- Node.js and npm
- Rust toolchain and Cargo
- Tauri 2 CLI (installed through the project's npm dependencies)
- Platform-specific Tauri build prerequisites

See the [Tauri prerequisites guide](https://v2.tauri.app/start/prerequisites/) for native dependencies required by your operating system.

## Building from source

Before running the Tauri build, normalize the bundle icon to RGBA:

```bash
python -m pip install Pillow
python scripts/prepare_icons.py
npm install
npm run build
```

The GitHub Actions workflow performs icon preparation automatically, checks the frontend JavaScript syntax, and builds Linux, Windows, and macOS bundles. New commits on the same branch cancel older in-progress matrix runs so CI does not build every intermediate commit.

## Getting started

Clone the repository and install JavaScript dependencies:

```bash
git clone https://github.com/GreenEnergy1/playr-tauri.git
cd playr-tauri
python -m pip install Pillow
python scripts/prepare_icons.py
npm install
```

Run the desktop app in development mode:

```bash
npm run dev
```

The `npm start` command is an alias for the Tauri development command.

Build the application:

```bash
npm run build
```

Create platform bundles:

```bash
npm run dist
```

The output and available package formats depend on the host platform. The GitHub Actions workflow builds on Linux, Windows, and macOS and uploads each platform's generated bundles as workflow artifacts.

## Architecture

Playr uses a small web-based interface hosted inside a Tauri desktop window. Rust handles native integration and filesystem-oriented work; the frontend handles presentation, playback controls, queue interaction, and user experience.

```text
playr-tauri/
├── app/
│   ├── index.html       # Interface markup
│   ├── style.css        # Styling and themes
│   └── renderer.js      # UI, playback, queue, and shortcuts
├── src-tauri/
│   ├── src/main.rs      # Native host, scanning, metadata, persistence
│   ├── Cargo.toml       # Rust dependencies
│   └── tauri.conf.json  # Window, security, and bundle configuration
├── .github/
│   └── workflows/
│       └── build.yml     # Linux, Windows, and macOS CI builds
├── package.json          # Development and build scripts
└── README.md
```

More detail is available in [docs/architecture.md](docs/architecture.md).

## Contributing

Contributions, bug reports, documentation improvements, and thoughtful feature proposals are welcome.

Before opening a pull request:

1. Check existing issues and discussions to avoid duplicate work.
2. Keep changes focused and explain the problem they solve.
3. Test the affected workflow locally, and note any platform-specific limitations.
4. Update documentation when behavior, setup, or supported platforms change.

Playr is intentionally minimal. Features should strengthen the listening experience rather than add noise or complexity.

## Project direction

The project has evolved through multiple desktop implementations:

- **Electron:** the original desktop iteration, with Chromium bundled into the app.
- **Tauri:** the newer iteration, using a Rust native host and the operating system's webview.
- **Cross-platform redesign:** the current `gtk-build` track, focused on a richer library experience and platform-aware desktop integration.
- **Native Rust rewrite:** a possible future direction; not represented as complete in this repository.

## Author

Joel Kajubi

## License

This repository is licensed under the [ISC License](LICENSE).


### Icon attribution

Playr uses the Flaticon UIcons rounded regular icon font. UIcons are provided by [Flaticon](https://www.flaticon.com/uicons) and used under the free license with attribution.
