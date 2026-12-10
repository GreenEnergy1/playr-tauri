# Architecture

This document describes the code that currently exists in the repository's `master` branch. It is an implementation guide, not a specification for a future native Rust rewrite.

## Overview

Playr is a Tauri 2 desktop application with three main parts:

1. **Rust host (`src-tauri/`)** — filesystem access, audio-library scanning, metadata and artwork extraction, configuration persistence, lyrics file access, and Radio Browser directory requests.
2. **Frontend (`app/`)** — the library interface, HTML audio playback, queue interaction, lyrics synchronization, radio controls, and presentation.
3. **Tauri bridge** — frontend modules call registered Rust commands through `@tauri-apps/api/core`'s `invoke` function.

The frontend runs in the operating system's webview. This is not an Electron application, and the current code does not decode audio in a custom Rust playback engine.

## Repository map

```text
app/
├── index.html                 # Interface structure and element IDs
├── renderer.js                # App composition, DOM events, and view rendering
├── style.css                  # Layout, themes, Now Playing, and radio presentation
├── modules/
│   ├── artwork.js             # Artwork request and cache coordination
│   ├── catalog.js             # Normalize scanned tracks into frontend records
│   ├── folders.js             # Build the nested folder tree
│   ├── library.js             # Library filtering, grouping, and view state
│   ├── lyrics.js              # LRC parsing, TXT fallback presentation, synchronization
│   ├── media-session.js       # OS media-session metadata and transport actions
│   ├── playback.js            # Playback modes and track navigation
│   ├── queue.js               # Queue state, mutation, and ordering
│   ├── radio.js               # Saved stations, search state, and station conversion
│   ├── shortcuts.js           # Keyboard shortcut registration
│   └── theme.js               # Theme persistence and presentation
├── assets/                    # App icons and fallback artwork
├── fonts/                     # Locally bundled typefaces
└── vendor/                    # Locally bundled icon styles and fonts

src-tauri/
├── src/main.rs                # Rust entry point, data types, and Tauri commands
├── capabilities/default.json # Tauri permissions
├── icons/                     # Native bundle icons
├── Cargo.toml                 # Rust dependencies
└── tauri.conf.json            # Window, security, frontend, and bundle configuration

scripts/
├── copy-flaticon-icons.mjs    # Copy icon CSS and fonts into app/vendor
└── prepare_icons.py           # Normalize PNG bundle icon

.github/workflows/build.yml    # Linux, Windows, and macOS build matrix
package.json                   # Tauri CLI and npm scripts
```

## Frontend responsibilities

### Application composition — `app/renderer.js`

The renderer is the integration layer. It:
- Imports and instantiates the feature controllers.
- Connects controllers to DOM elements and Tauri's `invoke` API.
- Renders the queue, tracks, albums, artists, folders, and radio views.
- Coordinates the current track, playback list, and Now Playing metadata.
- Connects the mini-player and full-screen controls to the same playback actions.
- Saves current track, queue, and playback position as the listening session changes.

The renderer is still substantial, but feature logic has been split into focused modules. New behavior should generally live in the appropriate module rather than expanding the renderer with another unrelated controller.

### Feature modules

| Module | Responsibility |
| --- | --- |
| `theme.js` | Load and save the selected theme; update theme controls and titlebar icon. |
| `lyrics.js` | Parse LRC timestamps and offsets, render timed or plain-text lyrics, synchronize the active line, and seek when a timed line is selected. |
| `playback.js` | Play/pause, previous/next, shuffle, repeat modes, playback-state persistence, and automatic track advancement. |
| `library.js` | Search and filter tracks, group by album or artist, and manage library view state. |
| `queue.js` | Restore, append, remove, and reorder queue entries while preserving the active item. |
| `folders.js` | Convert track paths into a nested folder tree. |
| `artwork.js` | Coordinate artwork extraction requests and avoid duplicate requests. |
| `catalog.js` | Normalize native scan results into the frontend's track representation. |
| `radio.js` | Search filters/results, station persistence, validation, and conversion between station records and playable track records. |
| `shortcuts.js` | Register keyboard shortcuts while avoiding conflicts with editable controls. |
| `media-session.js` | Publish browser and native desktop media metadata, playback state, and transport actions. |

Controllers receive dependencies through their factory functions. This keeps most feature behavior testable in isolation and avoids making every module depend directly on global DOM state.

## Playback model

The actual audio output is handled by the frontend's HTML audio element. The renderer selects a track URL and assigns it to the audio element; the playback controller coordinates transport actions and track selection. The media-session controller publishes metadata and playback state through the browser Media Session API and the native `tauri-plugin-media` integration. On Linux this exposes MPRIS controls to GNOME and other D-Bus desktop environments; the plugin also provides Windows and macOS system media integrations.

For local music, the URL is derived from the scanned file path using Tauri's asset protocol. The Rust host is responsible for finding files and reading metadata, not for decoding the audio stream.

A radio station is normalized into a track-like record with `isRadio: true` and a direct stream URL. The same audio element and transport controls are reused. The active playback list is set to the saved station list, allowing previous and next to move between stations. The full-screen player detects radio records and applies a separate presentation:
- Shows the station's artwork and metadata.
- Hides the lyrics panel.
- Hides the seek/progress controls because live streams are not seekable in the same way as local tracks.
- Hides shuffle and repeat controls.
- Keeps previous, play/pause, and next controls.

The station's stream must be reachable and supported by the platform webview. The implementation does not guarantee that every directory result or user-supplied URL will play successfully.

## Lyrics pipeline

The Rust command `load_track_lyrics` looks beside the selected audio file:
1. Prefer a same-basename `.lrc` file.
2. If no `.lrc` file exists, use a same-basename `.txt` file.
3. Reject files larger than 1 MiB.
4. Read the file as UTF-8 text.

The artwork command prefers embedded album art, then checks the track's directory for common cover filenames (`cover`, `folder`, `front`, `album`, or `artwork`, in JPEG/PNG formats). Returned images are reduced to 320-pixel thumbnails and cached by the frontend artwork controller. Library thumbnails are hydrated lazily as they approach the visible area.

The frontend lyrics controller parses LRC timestamps and optional offsets. It renders timed lines, highlights the line corresponding to the audio element's current time, and scrolls the active line into view. Selecting a timed lyric line seeks the audio element. Plain-text lyrics are displayed without synchronization. Radio tracks and tracks without a local lyrics file do not display lyrics.

## Native Rust host

The Rust entry point is `src-tauri/src/main.rs`. Its main responsibilities are:

- Recursively scan a selected music folder using `walkdir`.
- Recognize the configured audio extensions and extract metadata using `lofty`.
- Read embedded artwork and produce resized JPEG/PNG image data for the frontend.
- Open the native folder picker through `rfd`.
- Read and write application configuration using `serde` and `serde_json`.
- Query the Radio Browser API using `reqwest`.
- Read local lyrics files with a size limit.
- Register commands with Tauri and initialize the single-instance plugin.

### Frontend-to-Rust command surface

The current `invoke_handler` registers these commands:

| Command | Purpose |
| --- | --- |
| `select_music_folder` | Open the folder picker and scan the selected library. |
| `load_last_music_folder` | Restore the previously selected folder and its scan result. |
| `load_theme` / `save_theme` | Read or persist the theme preference. |
| `clear_remembered_folder` | Clear the remembered library folder. |
| `save_current_track` | Persist the current track path. |
| `save_queue_state` | Persist queue paths, active track path, and playback position. |
| `load_playback_state` / `save_playback_state` | Read or persist shuffle and repeat settings. |
| `load_radio_stations` / `save_radio_stations` | Read or persist saved radio stations. |
| `search_radio_stations` | Search the Radio Browser directory using the supplied filters. |
| `get_album_art` | Extract and return embedded artwork for a local track. |
| `load_track_lyrics` | Read the adjacent LRC or TXT lyrics file. |
| `update_media_metadata` | Legacy compatibility placeholder; active media metadata is published through the native media plugin. |
| `setup_taskbar_buttons` | Current placeholder command for taskbar-button integration. |

Command payloads use camelCase serialization where configured on the Rust structs. When changing a command, update its frontend invocation and the relevant Rust input/output type together.

## Persistent state

The Rust host stores configuration in the platform's application configuration directory. The serialized configuration includes:
- Last selected music folder.
- Last selected track path.
- Queue track paths.
- Current playback time.
- Saved radio stations.
- Selected theme.
- Shuffle state and repeat mode.

The frontend restores the library and queue from this information when the app starts. The audio element itself is not persisted; playback is reconstructed from the restored track and position.

## Styling and assets

- `app/style.css` contains the compact library layout, light/dark theme variables, bottom playback bar, immersive music player, and responsive radio-specific rules.
- The application uses locally bundled fonts and artwork assets.
- Flaticon UIcons rounded-regular CSS and font files are copied from the npm package into `app/vendor/flaticon-uicons/` by the post-install script. This avoids requiring a remote icon font at runtime.
- `scripts/prepare_icons.py` normalizes the PNG application icon for Tauri bundling.

## Build and development

### Local commands

```bash
python -m pip install Pillow
python scripts/prepare_icons.py
npm install
npm run dev       # Run the Tauri app in development
npm run build     # Build the application
npm run dist      # Build distributable bundles
```

The npm `postinstall` script runs `scripts/copy-flaticon-icons.mjs`. The Tauri CLI is provided by the project's npm development dependency.

### Continuous integration

`.github/workflows/build.yml`:
- Runs on pushes and pull requests targeting `gtk-build` or `master`, and on tags matching `v*`.
- Builds on Ubuntu, Windows, and macOS runners.
- Installs the Linux native build dependencies on Ubuntu.
- Uses Node.js 22, Python 3.12, and stable Rust.
- Prepares the bundle icon, checks `app/renderer.js` syntax, installs npm dependencies, and runs `npm run build`.
- Uploads the generated bundle directory as a workflow artifact with a 14-day retention period.
- Cancels older in-progress runs for the same ref when a newer run starts.

A workflow run being queued, cancelled, or in progress is not proof of a successful build. Check each matrix job's result and logs.

## Tauri configuration and security

The Tauri configuration sets the frontend directory to `app/`, defines a custom undecorated window, enables the asset protocol, and declares the content security policy. The default capability file defines the permissions available to the main window.

Changes involving filesystem access, asset protocol scope, CSP, or command registration should be reviewed as security-sensitive. Do not broaden permissions or remote content access without a concrete need.

## Design constraints

- Keep the library interface focused and consistent across views.
- Preserve the distinction between local music playback and live radio playback.
- Do not show lyrics or seek controls for radio streams.
- Keep frontend feature logic in its corresponding module when practical.
- Keep native filesystem and configuration operations in Rust.
- Do not describe planned integrations or the future native Rust rewrite as implemented functionality.

## Project history

The original Electron edition is maintained separately at [playr-electron](https://github.com/GreenEnergy1/playr-electron). This repository is the Tauri implementation. A complete native Rust playback engine is not present in this branch.
