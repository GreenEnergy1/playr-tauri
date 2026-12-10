# Playr Tauri Architecture

This document describes the implementation in this repository. It is not a specification for the planned full Rust rewrite.

## Runtime layers

### Frontend — `app/`

- `index.html` defines the player interface.
- `style.css` provides layout, appearance, and themes.
- `renderer.js` coordinates interface state, playback interactions, queue management, search, keyboard shortcuts, and the library views (including a collapsible folder hierarchy).

The frontend runs inside the Tauri webview. It is responsible for presenting the music library and managing user-facing playback interactions.

### Native host — `src-tauri/`

- `src/main.rs` is the Rust application entry point and native integration layer.
- Folder scanning and filesystem operations are handled by Rust-side code.
- Metadata processing uses the `lofty` crate.
- Embedded artwork is extracted on demand; the `image` crate downsizes supported JPEG/PNG artwork to compact 320-pixel thumbnails before it is sent to the frontend.
- The frontend caches artwork on each in-memory track record and hydrates visible thumbnails lazily, rather than requesting every cover as soon as a library view opens.
- The Now Playing view presents the active track, artwork, progress controls, and an adjacent lyrics panel.
- Timestamped `.lrc` files are read by a bounded native command from beside the audio file; the frontend parses timestamps, applies offsets, highlights the active line, and supports seeking by selecting a lyric.
- Application state is serialized with `serde` and `serde_json`.
- Native folder selection uses `rfd`.
- The Tauri configuration defines the app identity, window, asset protocol, content security policy, and bundle targets.

## Main data flow

1. The user selects a music folder through the desktop interface.
2. The native layer scans the folder and returns library information to the UI.
3. The frontend keeps a consistent in-memory track record for the current library session, derives a nested folder browser from each track's relative path, and lets the user search or build a queue.
4. When a row becomes visible, the frontend requests its embedded artwork once; the native layer returns a downsized image and the frontend reuses it for subsequent views and playback.
5. Playback controls update the current listening session; the audio element's clock drives synchronized `.lrc` highlighting.
6. Persistent state stores the selected folder, queue, track and playback settings so the session can be restored on a later launch.

The `load_track_lyrics` command reads only the sibling `.lrc` file for a selected audio path and rejects files larger than 1 MiB. Exact command names and payload details should be verified against the current source before treating this overview as an API contract.

## Dependencies and build

The JavaScript package provides the Tauri CLI and npm scripts. Rust dependencies are declared in `src-tauri/Cargo.toml`.

- `npm run dev` launches the Tauri development workflow.
- `npm run build` builds the application.
- `npm run dist` invokes the configured Tauri build/bundle workflow.

Build requirements vary by operating system. Refer to the [official Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) before setting up a native build environment.


The configured Tauri PNG bundle icon must be RGBA. `scripts/prepare_icons.py` converts `src-tauri/icons/icon.png` to RGBA before packaging; CI installs Pillow and runs this preparation on all three operating systems. The workflow also runs `node --check app/renderer.js` and cancels superseded builds on the same ref to avoid accumulating redundant matrix runs.

## Security and platform notes

Tauri's asset protocol and content security policy are configured in `src-tauri/tauri.conf.json`. Changes to frontend/native communication, asset access, or CSP should be reviewed carefully and tested with the actual packaged app.

The bundle configuration currently lists MSI and RPM targets. Do not assume every installer format or platform is supported until it is configured and built successfully.

## Evolution

The Electron edition is maintained separately at [playr-electron](https://github.com/GreenEnergy1/playr-electron). The Tauri edition reduces reliance on a bundled Chromium runtime by using the system webview. A complete native Rust rewrite is a possible future direction, not part of this codebase's current architecture.
