# Playr

**A focused desktop music player for your local library, with internet radio built in.**

Playr is designed around the music you already have. Choose a folder, browse your collection, build a queue, and listen. When you want something different, search for radio stations or add a direct stream URL. No accounts, recommendation feeds, or unnecessary interface clutter.

> **Version:** 2.0.1  
> **Development branch:** `master`  
> **Status:** In development  
> **Stack:** Rust, Tauri 2, HTML, CSS, and JavaScript

This repository contains the Tauri edition of Playr. It follows the original Electron application and is a step toward a leaner, cross-platform desktop player. A complete native Rust rewrite remains a possible future direction; it is not the architecture implemented here.

## What Playr does

### Your music library
- Scan a selected folder and its subfolders for supported audio files.
- Browse tracks, albums, artists, folders, and the current queue.
- Search your collection by title, artist, album, or filename.
- View track durations and artwork from embedded tags, with folder-level `cover.jpg`, `folder.jpg`, `front.jpg`, `album.jpg`, or `artwork.jpg` fallbacks.
- Add tracks or grouped collections to the queue, then reorder or remove queued tracks.

### Playback
- Play, pause, skip, shuffle, and cycle through repeat modes: off, one, and all.
- Restore the previous library folder, queue, track, and playback position.
- Use keyboard shortcuts and native desktop media controls, including Linux MPRIS support on GNOME/KDE, Windows system media controls, and macOS Now Playing integration.
- Open the immersive Now Playing view, with blurred artwork, prominent cover art, and playback controls.

### Lyrics
- Load a same-name `.lrc` file beside a track and synchronize highlighted lines with playback.
- Select a lyric line to seek to its timestamp.
- Fall back to a same-name `.txt` file when no `.lrc` file exists.
- Lyrics are read locally; Playr does not fetch or generate lyrics from an online service.

### Internet radio
- Search the Radio Browser directory by station name, country, state, or language.
- Save stations to your own station list, or add a station using its direct HTTP(S) stream URL.
- Play a station from the Radio library view.
- Use the dedicated radio presentation in Now Playing: live station artwork and metadata, with no lyrics pane or seek bar.

Radio playback uses the station's stream URL. Availability, format support, and playback reliability depend on the station and the stream itself.

### Appearance
- Switch between light and dark themes.
- Browse a compact library interface with horizontal navigation.
- Use the artwork-led full-screen player for music and a simplified live-radio layout for stations.

## Supported audio formats

The folder scanner recognizes these file extensions:

```
aac  aiff  alac  flac  m4a  mp3  ogg  opus  wav  webm  wma
```

Recognizing an extension does not guarantee that every file will decode on every system. Actual playback depends on the platform's webview and media support.

## Platforms

Playr is built with Tauri 2 and is intended for **Linux, Windows, and macOS**. The GitHub Actions workflow builds a platform matrix for all three operating systems.

Native dependencies and available bundle formats differ by platform. The actual installers produced by a build depend on Tauri's configuration and the host environment. Consult the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) before setting up a local build machine.

## Getting started

### Requirements
- Node.js and npm
- Rust stable toolchain and Cargo
- Python 3 and pip
- Pillow (used to normalize the application PNG icon)
- The native dependencies required by Tauri 2 on your operating system

### Clone and install

```bash
git clone https://github.com/GreenEnergy1/playr-tauri.git
cd playr-tauri
python -m pip install Pillow
python scripts/prepare_icons.py
npm install
```

The npm post-install script copies the Flaticon UIcons rounded-regular stylesheet and font files into `app/vendor/`, so the app does not depend on a font CDN at runtime.

### Run in development

```bash
npm run dev
```

`npm start` is an alias for the same Tauri development command.

### Build

```bash
npm run build
```

Create distributable bundles with:

```bash
npm run dist
```

Tauri writes build output under `src-tauri/target/release/bundle/`. Bundle formats depend on the current platform and Tauri configuration.

## Project layout

```text
playr-tauri/
├── app/
│   ├── index.html
│   ├── renderer.js
│   ├── style.css
│   ├── modules/
│   │   ├── artwork.js
│   │   ├── catalog.js
│   │   ├── folders.js
│   │   ├── library.js
│   │   ├── lyrics.js
│   │   ├── media-session.js
│   │   ├── playback.js
│   │   ├── queue.js
│   │   ├── radio.js
│   │   ├── shortcuts.js
│   │   └── theme.js
│   ├── assets/
│   ├── fonts/
│   └── vendor/
├── docs/
│   └── architecture.md
├── scripts/
│   ├── copy-flaticon-icons.mjs
│   └── prepare_icons.py
├── src-tauri/
│   ├── capabilities/
│   ├── icons/
│   ├── src/main.rs
│   ├── Cargo.toml
│   └── tauri.conf.json
├── .github/workflows/build.yml
├── package.json
└── README.md
```

See [docs/architecture.md](docs/architecture.md) for the frontend modules, Rust commands, data flow, and persistence model.

## Build automation

The `Build Playr` workflow runs on pushes and pull requests targeting `gtk-build` or `master`, and on version tags matching `v*`. It builds on Linux, Windows, and macOS, prepares the application icon, checks the renderer JavaScript syntax, installs dependencies, and uploads generated bundles as workflow artifacts.

The workflow uses concurrency cancellation for a ref, so a newer push can cancel an older in-progress build. A cancelled run is not a successful build. Check the individual platform jobs and their logs when diagnosing a failure.

## Contributing

Bug reports, focused improvements, and documentation contributions are welcome.

1. Check existing issues before opening a duplicate.
2. Describe the problem and the expected behavior.
3. Keep pull requests focused and explain how the change was tested.
4. Test the affected workflow on the platforms you can access.
5. Update the documentation when behavior, setup, or architecture changes.

Playr is intentionally restrained. New features should make listening, browsing, or managing a library better—not make the interface busier.

## Project evolution

- **Electron:** the original desktop implementation.
- **Tauri:** the current Rust-hosted desktop implementation, using the system webview.
- **Cross-platform development:** the `gtk-build` branch, where the interface and native integration are being refined for Linux, Windows, and macOS.
- **Native Rust:** a possible future rewrite, not a claim about the current codebase.

## Author

Joel Kajubi

## License

Playr is released under the [ISC License](LICENSE).

### Icon attribution

The interface uses the Flaticon UIcons rounded-regular icon font, provided by [Flaticon](https://www.flaticon.com/uicons) under its free license with attribution.
