#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    collections::HashSet,
    fs,
    io::Cursor,
    path::{Path, PathBuf},
};

use base64::{engine::general_purpose, Engine as _};
use lofty::{file::{AudioFile, TaggedFileExt}, prelude::Accessor, read_from_path};
use reqwest::blocking::Client;
use serde::{Deserialize, Serialize};
use tauri::Manager;
use walkdir::WalkDir;

const AUDIO_EXTENSIONS: &[&str] = &[
    "aac", "aiff", "alac", "flac", "m4a", "mp3", "ogg", "opus", "wav", "webm", "wma",
];
const RADIO_BROWSER_BASE_URL: &str = "https://de1.api.radio-browser.info";

#[derive(Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Config {
    last_folder_path: Option<String>,
    last_track_path: Option<String>,
    queue_track_paths: Option<Vec<String>>,
    current_time: Option<f64>,
    radio_stations: Option<Vec<RadioStation>>,
    theme: Option<String>,
    is_shuffling: Option<bool>,
    is_looping: Option<bool>,
    loop_mode: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AudioEntry {
    name: String,
    path: String,
    title: String,
    artist: String,
    album: String,
    duration_seconds: f64,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct RadioStation {
    name: String,
    url: String,
    image_url: Option<String>,
    country: Option<String>,
    country_code: Option<String>,
    state: Option<String>,
    language: Option<String>,
    tags: Option<String>,
    codec: Option<String>,
    bitrate: Option<u32>,
    station_uuid: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RadioSearchInput {
    query: Option<String>,
    country: Option<String>,
    state: Option<String>,
    language: Option<String>,
}

#[derive(Deserialize)]
struct RadioBrowserStation {
    stationuuid: Option<String>,
    name: Option<String>,
    url: Option<String>,
    url_resolved: Option<String>,
    favicon: Option<String>,
    tags: Option<String>,
    country: Option<String>,
    countrycode: Option<String>,
    state: Option<String>,
    language: Option<String>,
    codec: Option<String>,
    bitrate: Option<u32>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RadioSearchResult {
    name: String,
    url: String,
    image_url: Option<String>,
    country: String,
    country_code: String,
    state: String,
    language: String,
    tags: String,
    codec: String,
    bitrate: u32,
    station_uuid: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct FolderResult {
    canceled: bool,
    folder_path: String,
    files: Vec<AudioEntry>,
    last_track_path: String,
    queue_track_paths: Vec<String>,
    current_time: f64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct QueueState {
    queue_track_paths: Option<Vec<String>>,
    last_track_path: Option<String>,
    current_time: Option<f64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct PlaybackState {
    is_shuffling: bool,
    is_looping: bool,
    loop_mode: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PlaybackStateInput {
    is_shuffling: Option<bool>,
    is_looping: Option<bool>,
    loop_mode: Option<String>,
}

fn config_path() -> Result<PathBuf, String> {
    let base =
        dirs_next::config_dir().ok_or_else(|| "Could not find a config directory".to_string())?;
    Ok(base.join("playr").join("playr-config.json"))
}

fn read_config() -> Config {
    let Ok(path) = config_path() else {
        return Config::default();
    };

    fs::read_to_string(path)
        .ok()
        .and_then(|contents| serde_json::from_str(&contents).ok())
        .unwrap_or_default()
}

fn write_config(config: &Config) -> Result<(), String> {
    let path = config_path()?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|err| err.to_string())?;
    }

    let contents = serde_json::to_string_pretty(config).map_err(|err| err.to_string())?;
    fs::write(path, contents).map_err(|err| err.to_string())
}

fn normalize_theme(theme: Option<String>) -> String {
    if theme.as_deref() == Some("dark") {
        "dark".to_string()
    } else {
        "light".to_string()
    }
}

fn normalize_loop_mode(loop_mode: Option<String>, is_looping: Option<bool>) -> String {
    match loop_mode.as_deref() {
        Some("one") => "one".to_string(),
        Some("all") => "all".to_string(),
        Some("off") => "off".to_string(),
        _ if is_looping.unwrap_or(false) => "one".to_string(),
        _ => "off".to_string(),
    }
}

fn normalize_radio_stations(stations: Vec<RadioStation>) -> Vec<RadioStation> {
    stations
        .into_iter()
        .filter_map(|station| {
            let name = station.name.trim();
            let url = station.url.trim();
            let image_url = station
                .image_url
                .as_deref()
                .map(str::trim)
                .filter(|url| url.starts_with("http://") || url.starts_with("https://"))
                .map(str::to_string);
            if name.is_empty() || !(url.starts_with("http://") || url.starts_with("https://")) {
                return None;
            }

            Some(RadioStation {
                name: name.to_string(),
                url: url.to_string(),
                image_url,
                country: station.country.filter(|value| !value.trim().is_empty()),
                country_code: station
                    .country_code
                    .filter(|value| !value.trim().is_empty()),
                state: station.state.filter(|value| !value.trim().is_empty()),
                language: station.language.filter(|value| !value.trim().is_empty()),
                tags: station.tags.filter(|value| !value.trim().is_empty()),
                codec: station.codec.filter(|value| !value.trim().is_empty()),
                bitrate: station.bitrate.filter(|value| *value > 0),
                station_uuid: station
                    .station_uuid
                    .filter(|value| !value.trim().is_empty()),
            })
        })
        .collect()
}

fn optional_string(value: String) -> Option<String> {
    let value = value.trim().to_string();
    if value.is_empty() {
        None
    } else {
        Some(value)
    }
}

fn radio_client() -> Result<Client, String> {
    Client::builder()
        .user_agent(format!("Playr/{}", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|err| err.to_string())
}

fn search_result_from_station(station: RadioBrowserStation) -> Option<RadioSearchResult> {
    let name = station.name.unwrap_or_default();
    let raw_url = station.url.unwrap_or_default();
    let resolved_url = station.url_resolved.unwrap_or_default();
    let url = if resolved_url.trim().is_empty() {
        raw_url.trim().to_string()
    } else {
        resolved_url.trim().to_string()
    };

    if name.trim().is_empty() || !(url.starts_with("http://") || url.starts_with("https://")) {
        return None;
    }

    let image_url = station
        .favicon
        .and_then(optional_string)
        .filter(|url| url.starts_with("http://") || url.starts_with("https://"));

    Some(RadioSearchResult {
        name: name.trim().to_string(),
        url,
        image_url,
        country: station.country.unwrap_or_default(),
        country_code: station.countrycode.unwrap_or_default(),
        state: station.state.unwrap_or_default(),
        language: station.language.unwrap_or_default(),
        tags: station.tags.unwrap_or_default(),
        codec: station.codec.unwrap_or_default(),
        bitrate: station.bitrate.unwrap_or_default(),
        station_uuid: station.stationuuid.unwrap_or_default(),
    })
}

fn metadata_for_path(path: &Path, fallback: &str) -> (String, String, String) {
    let Ok(tagged_file) = read_from_path(path) else {
        return (fallback.to_string(), String::new(), String::new());
    };

    let tag = tagged_file
        .primary_tag()
        .or_else(|| tagged_file.first_tag());
    let title = tag
        .and_then(|tag| tag.title())
        .map(|value| value.to_string())
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| fallback.to_string());
    let artist = tag
        .and_then(|tag| tag.artist())
        .map(|value| value.to_string())
        .unwrap_or_default();
    let album = tag
        .and_then(|tag| tag.album())
        .map(|value| value.to_string())
        .unwrap_or_default();

    (title, artist, album)
}

fn get_audio_files(folder_path: &Path) -> Vec<AudioEntry> {
    let extensions: HashSet<&str> = AUDIO_EXTENSIONS.iter().copied().collect();
    let mut files = Vec::new();

    for entry in WalkDir::new(folder_path)
        .follow_links(false)
        .into_iter()
        .filter_map(Result::ok)
    {
        if !entry.file_type().is_file() {
            continue;
        }

        let path = entry.path();
        let Some(extension) = path
            .extension()
            .and_then(|value| value.to_str())
            .map(str::to_ascii_lowercase)
        else {
            continue;
        };

        if !extensions.contains(extension.as_str()) {
            continue;
        }

        let name = path
            .strip_prefix(folder_path)
            .unwrap_or(path)
            .to_string_lossy()
            .replace('\\', "/");
        let (title, artist, album) = metadata_for_path(path, &name);
        let duration_seconds = read_from_path(path)
            .map(|tagged_file| tagged_file.properties().duration().as_secs_f64())
            .unwrap_or(0.0);

        files.push(AudioEntry {
            name,
            path: path.to_string_lossy().to_string(),
            title,
            artist,
            album,
            duration_seconds,
        });
    }

    files.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    files
}

fn load_folder(folder_path: Option<String>, config: &Config, canceled: bool) -> FolderResult {
    let folder_path = folder_path.unwrap_or_default();
    let files = if folder_path.is_empty() || !Path::new(&folder_path).exists() {
        Vec::new()
    } else {
        get_audio_files(Path::new(&folder_path))
    };

    FolderResult {
        canceled,
        folder_path,
        files,
        last_track_path: config.last_track_path.clone().unwrap_or_default(),
        queue_track_paths: config.queue_track_paths.clone().unwrap_or_default(),
        current_time: config
            .current_time
            .filter(|value| value.is_finite())
            .unwrap_or(0.0),
    }
}

#[tauri::command]
fn select_music_folder() -> Result<FolderResult, String> {
    let mut config = read_config();
    let mut dialog = rfd::FileDialog::new().set_title("Choose music folder");

    if let Some(path) = config
        .last_folder_path
        .as_deref()
        .filter(|path| !path.is_empty())
    {
        dialog = dialog.set_directory(path);
    }

    let Some(folder) = dialog.pick_folder() else {
        return Ok(load_folder(config.last_folder_path.clone(), &config, true));
    };

    let folder_path = folder.to_string_lossy().to_string();
    config.last_folder_path = Some(folder_path.clone());
    config.last_track_path = Some(String::new());
    config.queue_track_paths = Some(Vec::new());
    config.current_time = Some(0.0);
    write_config(&config)?;

    Ok(load_folder(Some(folder_path), &config, false))
}

#[tauri::command]
fn load_last_music_folder() -> FolderResult {
    let config = read_config();
    load_folder(config.last_folder_path.clone(), &config, false)
}

#[tauri::command]
fn load_theme() -> String {
    normalize_theme(read_config().theme)
}

#[tauri::command]
fn save_theme(theme: Option<String>) -> Result<String, String> {
    let mut config = read_config();
    let next_theme = normalize_theme(theme);
    config.theme = Some(next_theme.clone());
    write_config(&config)?;
    Ok(next_theme)
}

#[tauri::command]
fn clear_remembered_folder() -> Result<bool, String> {
    let mut config = read_config();
    config.last_folder_path = Some(String::new());
    config.last_track_path = Some(String::new());
    config.queue_track_paths = Some(Vec::new());
    config.current_time = Some(0.0);
    write_config(&config)?;
    Ok(true)
}

#[tauri::command]
fn save_current_track(track_path: Option<String>) -> Result<bool, String> {
    let mut config = read_config();
    config.last_track_path = Some(track_path.unwrap_or_default());
    write_config(&config)?;
    Ok(true)
}

#[tauri::command]
fn save_queue_state(queue_state: QueueState) -> Result<bool, String> {
    let mut config = read_config();
    config.queue_track_paths = Some(
        queue_state
            .queue_track_paths
            .unwrap_or_default()
            .into_iter()
            .filter(|path| !path.is_empty())
            .collect(),
    );
    config.last_track_path = Some(queue_state.last_track_path.unwrap_or_default());
    config.current_time = Some(
        queue_state
            .current_time
            .filter(|value| value.is_finite())
            .unwrap_or(0.0)
            .max(0.0),
    );
    write_config(&config)?;
    Ok(true)
}

#[tauri::command]
fn load_playback_state() -> PlaybackState {
    let config = read_config();
    let loop_mode = normalize_loop_mode(config.loop_mode, config.is_looping);

    PlaybackState {
        is_shuffling: config.is_shuffling.unwrap_or(false),
        is_looping: loop_mode != "off",
        loop_mode,
    }
}

#[tauri::command]
fn save_playback_state(playback_state: PlaybackStateInput) -> Result<PlaybackState, String> {
    let mut config = read_config();
    let loop_mode = normalize_loop_mode(playback_state.loop_mode, playback_state.is_looping);
    let next_state = PlaybackState {
        is_shuffling: playback_state.is_shuffling.unwrap_or(false),
        is_looping: loop_mode != "off",
        loop_mode,
    };

    config.is_shuffling = Some(next_state.is_shuffling);
    config.is_looping = Some(next_state.is_looping);
    config.loop_mode = Some(next_state.loop_mode.clone());
    write_config(&config)?;

    Ok(next_state)
}

#[tauri::command]
fn load_radio_stations() -> Vec<RadioStation> {
    normalize_radio_stations(read_config().radio_stations.unwrap_or_default())
}

#[tauri::command]
fn save_radio_stations(stations: Vec<RadioStation>) -> Result<Vec<RadioStation>, String> {
    let mut config = read_config();
    let stations = normalize_radio_stations(stations);
    config.radio_stations = Some(stations.clone());
    write_config(&config)?;
    Ok(stations)
}

#[tauri::command]
fn search_radio_stations(filters: RadioSearchInput) -> Result<Vec<RadioSearchResult>, String> {
    let client = radio_client()?;
    let mut params = vec![
        ("hidebroken".to_string(), "true".to_string()),
        ("order".to_string(), "votes".to_string()),
        ("reverse".to_string(), "true".to_string()),
        ("limit".to_string(), "30".to_string()),
    ];

    if let Some(query) = filters
        .query
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
    {
        params.push(("name".to_string(), query));
    }

    if let Some(country) = filters
        .country
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
    {
        if country.len() == 2 && country.chars().all(|char| char.is_ascii_alphabetic()) {
            params.push(("countrycode".to_string(), country.to_ascii_uppercase()));
        } else {
            params.push(("country".to_string(), country));
        }
    }

    if let Some(state) = filters
        .state
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
    {
        params.push(("state".to_string(), state));
    }

    if let Some(language) = filters
        .language
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
    {
        params.push(("language".to_string(), language));
    }

    let stations = client
        .get(format!("{RADIO_BROWSER_BASE_URL}/json/stations/search"))
        .query(&params)
        .send()
        .map_err(|err| err.to_string())?
        .error_for_status()
        .map_err(|err| err.to_string())?
        .json::<Vec<RadioBrowserStation>>()
        .map_err(|err| err.to_string())?;

    Ok(stations
        .into_iter()
        .filter_map(search_result_from_station)
        .collect())
}

fn folder_artwork(path: &Path) -> Option<Vec<u8>> {
    let directory = path.parent()?;
    let preferred_names = [
        "cover.jpg", "cover.jpeg", "cover.png",
        "folder.jpg", "folder.jpeg", "folder.png",
        "front.jpg", "front.jpeg", "front.png",
        "album.jpg", "album.jpeg", "album.png",
        "artwork.jpg", "artwork.jpeg", "artwork.png",
    ];
    let entries = fs::read_dir(directory).ok()?;
    let mut candidates = entries
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .filter(|candidate| candidate.is_file())
        .collect::<Vec<_>>();

    candidates.sort_by_key(|candidate| {
        let name = candidate
            .file_name()
            .and_then(|value| value.to_str())
            .unwrap_or_default()
            .to_ascii_lowercase();
        preferred_names
            .iter()
            .position(|preferred| *preferred == name)
            .unwrap_or(usize::MAX)
    });

    for candidate in candidates {
        let name = candidate
            .file_name()
            .and_then(|value| value.to_str())
            .unwrap_or_default()
            .to_ascii_lowercase();
        if !preferred_names.iter().any(|preferred| *preferred == name) {
            continue;
        }
        if let Ok(bytes) = fs::read(candidate) {
            if image::load_from_memory(&bytes).is_ok() {
                return Some(bytes);
            }
        }
    }

    None
}

fn encode_artwork_thumbnail(image_data: &[u8]) -> Option<String> {
    let decoded = image::load_from_memory(image_data).ok()?;
    let thumbnail = decoded.thumbnail(320, 320);
    let mut output = Cursor::new(Vec::new());
    thumbnail.write_to(&mut output, image::ImageFormat::Jpeg).ok()?;

    let encoded = general_purpose::STANDARD.encode(output.into_inner());
    Some(format!("data:image/jpeg;base64,{encoded}"))
}

#[tauri::command]
fn get_album_art(track_path: String) -> Result<Option<String>, String> {
    let audio_path = Path::new(&track_path);
    if !audio_path.is_file() {
        return Ok(None);
    }

    // Embedded tags take priority. Folder-level cover files are the fallback
    // used by many album-ripped and carefully organized music libraries.
    let embedded_artwork = read_from_path(audio_path)
        .ok()
        .and_then(|tagged_file| {
            tagged_file
                .primary_tag()
                .or_else(|| tagged_file.first_tag())
                .and_then(|tag| tag.pictures().first().map(|picture| picture.data().to_vec()))
        });

    let artwork = embedded_artwork.or_else(|| folder_artwork(audio_path));
    Ok(artwork.as_deref().and_then(encode_artwork_thumbnail))
}

#[tauri::command]
fn load_track_lyrics(track_path: String) -> Result<Option<String>, String> {
    let audio_path = Path::new(&track_path);
    if !audio_path.is_file() {
        return Ok(None);
    }

    const MAX_LYRICS_BYTES: u64 = 1024 * 1024;
    // Prefer timed lyrics; use a same-name plain-text file only when no LRC exists.
    let lyrics_path = [audio_path.with_extension("lrc"), audio_path.with_extension("txt")]
        .into_iter()
        .find(|path| path.is_file());

    let Some(lyrics_path) = lyrics_path else {
        return Ok(None);
    };
    let metadata = fs::metadata(&lyrics_path).map_err(|err| err.to_string())?;
    if metadata.len() > MAX_LYRICS_BYTES {
        return Err("Lyrics file exceeds the 1 MiB limit".to_string());
    }

    fs::read_to_string(lyrics_path)
        .map(Some)
        .map_err(|err| err.to_string())
}

#[tauri::command]
fn update_media_metadata() -> bool {
    true
}

#[tauri::command]
fn setup_taskbar_buttons() -> bool {
    true
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_media::init())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .invoke_handler(tauri::generate_handler![
            select_music_folder,
            load_last_music_folder,
            load_theme,
            save_theme,
            clear_remembered_folder,
            save_current_track,
            save_queue_state,
            load_playback_state,
            save_playback_state,
            load_radio_stations,
            save_radio_stations,
            search_radio_stations,
            get_album_art,
            load_track_lyrics,
            update_media_metadata,
            setup_taskbar_buttons
        ])
        .run(tauri::generate_context!())
        .expect("error while running Playr");
}
