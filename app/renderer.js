const tauri = window.__TAURI__;
const invoke = (command, args = {}) => tauri.core.invoke(command, args);
const appWindow = tauri.window.getCurrentWindow();

function assetUrl(assetPath) {
  return new URL(assetPath, window.location.href).href;
}

function toAudioUrl(filePath) {
  return tauri.core.convertFileSrc(filePath);
}

const TITLEBAR_ICONS = {
  light: assetUrl('assets/icon.png'),
  dark: assetUrl('assets/icon-dark.png')
};
const NO_ART_IMAGE = assetUrl('assets/no-art.png');
// Use a hidden Audio object for playback
const audio = new Audio();
audio.preload = 'auto';
audio.style.display = 'none';
const appTitlebarIcon = document.getElementById('app-titlebar-icon');
const appStatus = document.getElementById('app-status');
const albumArt = document.getElementById('album-art');
const titleDiv = document.getElementById('title');
const artistDiv = document.getElementById('artist');
const queueDiv = document.getElementById('queue');
const playPauseBtn = document.getElementById('play-pause');
const fullscreenPlayer = document.getElementById('fullscreen-player');
const fullscreenCloseBtn = document.getElementById('fullscreen-close');
const fullscreenAlbumArt = document.getElementById('fullscreen-album-art');
const nowPlayingCover = document.getElementById('now-playing-cover');
const lyricsContent = document.getElementById('lyrics-content');
const lyricsStatus = document.getElementById('lyrics-status');
const fullscreenTitleDiv = document.getElementById('fullscreen-title');
const fullscreenArtistDiv = document.getElementById('fullscreen-artist');
const fullscreenPlayPauseBtn = document.getElementById('fullscreen-play-pause');
const fullscreenNextBtn = document.getElementById('fullscreen-next');
const fullscreenPrevBtn = document.getElementById('fullscreen-prev');
const fullscreenShuffleBtn = document.getElementById('fullscreen-shuffle');
const fullscreenLoopBtn = document.getElementById('fullscreen-loop');
const miniProgressBar = document.getElementById('mini-progress-bar');
const miniCurrentTimeLabel = document.getElementById('mini-current-time');
const miniDurationLabel = document.getElementById('mini-duration');
const progressBar = document.getElementById('progress-bar');
const currentTimeLabel = document.getElementById('current-time');
const durationLabel = document.getElementById('duration');
const nextBtn = document.getElementById('next');
const prevBtn = document.getElementById('prev');
const shuffleBtn = document.getElementById('shuffle');
const loopBtn = document.getElementById('loop');
const themeToggleBtn = document.getElementById('theme-toggle');
const windowMinimizeBtn = document.getElementById('window-minimize');
const windowMaximizeBtn = document.getElementById('window-maximize');
const windowCloseBtn = document.getElementById('window-close');
let isScrubbing = false;
let activeLibraryView = 'queue';
let searchQuery = '';
let pendingRestoreTime = 0;
let hasRestoredPosition = false;
let lastSavedPositionSecond = -1;
let appStatusTimeout = null;
let radioStations = [];
let radioSearchResults = [];
let radioSearchFilters = { query: '', country: '', state: '', language: '' };
let isSearchingRadio = false;
let currentLyrics = [];
let activeLyricIndex = -1;
let lyricsTrackPath = '';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));
}

function applyTheme(theme) {
  document.body.dataset.theme = theme;
  localStorage.setItem('playr-theme', theme);
  if (appTitlebarIcon) {
    appTitlebarIcon.src = TITLEBAR_ICONS[theme] || TITLEBAR_ICONS.light;
  }
  const nextTheme = theme === 'dark' ? 'light' : 'dark';
  themeToggleBtn.setAttribute('aria-label', `Switch to ${nextTheme} theme`);
  themeToggleBtn.title = `Switch to ${nextTheme} theme`;
}

function setAlbumArt(imageUrl = NO_ART_IMAGE) {
  const value = imageUrl ? `url("${imageUrl}")` : '';
  albumArt.style.backgroundImage = value;
  fullscreenAlbumArt.style.backgroundImage = value;
  if (nowPlayingCover) nowPlayingCover.style.backgroundImage = value;
}

function showAppStatus(message) {
  if (!appStatus || !message) return;

  window.clearTimeout(appStatusTimeout);
  appStatus.textContent = message;
  appStatus.classList.add('is-visible');
  appStatusTimeout = window.setTimeout(() => {
    appStatus.classList.remove('is-visible');
  }, 2200);
}

function formatTrackCount(count) {
  return `${count} ${count === 1 ? 'track' : 'tracks'}`;
}

function isRadioTrack(track) {
  return Boolean(track?.isRadio);
}

function stationToTrack(station) {
  return {
    name: station.name,
    title: station.name,
    artist: [station.state, station.country].filter(Boolean).join(', ') || station.language || 'Radio stream',
    album: '',
    url: station.url,
    stationUrl: station.url,
    artwork: station.imageUrl,
    isRadio: true
  };
}

function stationSubtitle(station) {
  const location = [station.state, station.country || station.countryCode].filter(Boolean).join(', ');
  const details = [station.language, station.codec, station.bitrate ? `${station.bitrate} kbps` : ''].filter(Boolean).join(' - ');
  return [location, details].filter(Boolean).join(' - ') || station.url;
}

function searchResultToStation(result) {
  return {
    name: result.name,
    url: result.url,
    imageUrl: result.imageUrl || '',
    country: result.country || '',
    countryCode: result.countryCode || '',
    state: result.state || '',
    language: result.language || '',
    tags: result.tags || '',
    codec: result.codec || '',
    bitrate: result.bitrate || 0,
    stationUuid: result.stationUuid || ''
  };
}

async function loadSavedTheme() {
  const savedTheme = await invoke('load_theme');
  applyTheme(savedTheme);
}

async function toggleTheme() {
  const nextTheme = document.body.dataset.theme === 'dark' ? 'light' : 'dark';
  const savedTheme = await invoke('save_theme', { theme: nextTheme });
  applyTheme(savedTheme);
}

function updatePlayPauseButton() {
  const isPlaying = !audio.paused;
  const label = isPlaying ? 'Pause' : 'Play';
  const icon = `<i class="fi fi-rr-${isPlaying ? 'pause' : 'play'}" aria-hidden="true"></i>`;

  [playPauseBtn, fullscreenPlayPauseBtn].forEach(button => {
    button.title = label;
    button.setAttribute('aria-label', label);
    button.innerHTML = icon;
  });
}

async function togglePlayPause() {
  if (audio.paused) {
    if (!audio.src && playbackTracks.length > 0) {
      await playTrack(currentIndex);
      return;
    }

    await audio.play();
  } else {
    audio.pause();
  }
}

// Handle folder selection and add all audio files to queue

// Helper to extract metadata for a file
async function getTrackMetadata(file) {
  return { title: file.name, artist: '', album: '' };
}

async function buildQueueFromFolderResult(result, autoplay = false, notify = false) {
  if (!result || result.canceled) return;

  libraryTracks = [];
  queue = [];
  playbackTracks = queue;
  currentIndex = 0;

  for (const file of result.files) {
    libraryTracks.push({
      name: file.name,
      path: file.path,
      url: toAudioUrl(file.path),
      title: file.title || file.name,
      artist: file.artist || '',
      album: file.album || ''
    });
  }

  queue = getRememberedQueue(result.queueTrackPaths);
  playbackTracks = queue;
  pendingRestoreTime = Number.isFinite(result.currentTime) ? Math.max(0, result.currentTime) : 0;
  hasRestoredPosition = false;

  if (queue.length > 0) {
    currentIndex = Math.max(0, queue.findIndex(track => track.path && track.path === result.lastTrackPath));

    if (autoplay) {
      await playTrack(currentIndex);
    } else {
      audio.src = queue[currentIndex].url;
      updateTrackMeta(queue[currentIndex]);
      await Promise.all([extractAlbumArt(queue[currentIndex]), loadTrackLyrics(queue[currentIndex])]);
      updateLibraryDisplay();
    }
    if (notify) showAppStatus(`Library refreshed · ${formatTrackCount(libraryTracks.length)}`);
    return;
  }

  updateTrackMeta();
  setAlbumArt();
  updateLibraryDisplay();
  if (notify) showAppStatus('Library refreshed · no tracks found');
}

function getRememberedQueue(queueTrackPaths = []) {
  if (!Array.isArray(queueTrackPaths) || queueTrackPaths.length === 0) {
    return [...libraryTracks];
  }

  const tracksByPath = new Map(libraryTracks.filter(track => track.path).map(track => [track.path, track]));
  const rememberedTracks = queueTrackPaths
    .map(trackPath => tracksByPath.get(trackPath))
    .filter(Boolean);

  return rememberedTracks.length > 0 ? rememberedTracks : [...libraryTracks];
}

async function openMusicFolder() {
  const result = await invoke('select_music_folder');
  await buildQueueFromFolderResult(result, true, true);
}

let queue = [];
let libraryTracks = [];
let playbackTracks = queue;
let currentIndex = 0;
let isShuffling = false;
let loopMode = 'off';
let draggedQueueIndex = null;

function getCurrentTrack() {
  return playbackTracks[currentIndex] || null;
}

function updatePlaybackModeButtons() {
  [shuffleBtn, fullscreenShuffleBtn].forEach(button => {
    button.classList.toggle('is-active', isShuffling);
    button.setAttribute('aria-pressed', String(isShuffling));
  });
  [loopBtn, fullscreenLoopBtn].forEach(button => {
    button.classList.toggle('is-active', loopMode !== 'off');
    button.setAttribute('aria-pressed', String(loopMode !== 'off'));
  });
  audio.loop = loopMode === 'one';

  const modeLabels = {
    off: 'Loop off',
    one: 'Loop one',
    all: 'Loop all'
  };
  const modeBadges = {
    off: '',
    one: '<span class="loop-mode-indicator">1</span>',
    all: '<span class="loop-mode-indicator">A</span>'
  };

  [loopBtn, fullscreenLoopBtn].forEach(button => {
    button.title = modeLabels[loopMode];
    button.setAttribute('aria-label', modeLabels[loopMode]);
    button.innerHTML = `<i class="fi fi-rr-refresh" aria-hidden="true"></i>${modeBadges[loopMode]}`;
  });
}

function savePlaybackState() {
  invoke('save_playback_state', { playbackState: { isShuffling, loopMode } });
}

async function loadPlaybackState() {
  const playbackState = await invoke('load_playback_state');
  isShuffling = Boolean(playbackState.isShuffling);
  loopMode = ['off', 'one', 'all'].includes(playbackState.loopMode)
    ? playbackState.loopMode
    : (playbackState.isLooping ? 'one' : 'off');
  updatePlaybackModeButtons();
}

function updateTrackMeta(track) {
  titleDiv.textContent = track?.title || track?.name || 'No track selected';
  artistDiv.textContent = track?.artist || (track ? 'Unknown artist' : 'Choose a folder to start listening');
  fullscreenTitleDiv.textContent = titleDiv.textContent;
  fullscreenArtistDiv.textContent = track
    ? [track.artist || 'Unknown artist', track.album].filter(Boolean).join(' · ')
    : 'Choose a folder to start listening';
}

function getFilteredTracks() {
  if (!searchQuery) return libraryTracks;

  return libraryTracks.filter(track =>
    (track.title && track.title.toLowerCase().includes(searchQuery)) ||
    (track.artist && track.artist.toLowerCase().includes(searchQuery)) ||
    (track.album && track.album.toLowerCase().includes(searchQuery)) ||
    (track.name && track.name.toLowerCase().includes(searchQuery))
  );
}

function groupTracks(tracks, key, fallback) {
  const groups = new Map();

  tracks.forEach(track => {
    const label = (track[key] || fallback).trim() || fallback;
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(track);
  });

  return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0]));
}

function updateLibraryHeading() {
  const labels = {
    queue: 'Queue',
    folders: 'Folders',
    tracks: 'Tracks',
    artists: 'Artists',
    albums: 'Albums',
    radio: 'Radio'
  };
  const label = labels[activeLibraryView] || 'Library';
  document.getElementById('library-page-title').textContent = label;
  const count = activeLibraryView === 'queue'
    ? formatTrackCount(queue.length)
    : activeLibraryView === 'radio'
      ? `${radioStations.length} ${radioStations.length === 1 ? 'station' : 'stations'}`
      : activeLibraryView === 'albums'
        ? `${groupTracks(getFilteredTracks(), 'album', 'Unknown album').length} albums`
        : activeLibraryView === 'artists'
          ? `${groupTracks(getFilteredTracks(), 'artist', 'Unknown artist').length} artists`
          : formatTrackCount(getFilteredTracks().length);
  document.getElementById('library-item-count').textContent = count;
  document.querySelectorAll('.library-nav-item[data-view]').forEach(button => {
    const active = button.dataset.view === activeLibraryView;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
  });
}

function bindLibraryNavigation() {
  const tabs = Array.from(document.querySelectorAll('.library-nav-item[data-view]'));
  tabs.forEach((button, index) => {
    button.addEventListener('click', () => {
      activeLibraryView = button.dataset.view;
      updateLibraryDisplay();
    });
    button.addEventListener('keydown', event => {
      let nextIndex = index;
      if (event.key === 'ArrowDown' || event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
      else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = tabs.length - 1;
      else return;
      event.preventDefault();
      tabs[nextIndex].focus();
      tabs[nextIndex].click();
    });
  });
  document.getElementById('open-music-folder').addEventListener('click', openMusicFolder);
}

function updateQueueDisplay(tracks = getFilteredTracks()) {
  tracks = queue.filter(track => !searchQuery || (
    (track.title && track.title.toLowerCase().includes(searchQuery)) ||
    (track.artist && track.artist.toLowerCase().includes(searchQuery)) ||
    (track.album && track.album.toLowerCase().includes(searchQuery)) ||
    (track.name && track.name.toLowerCase().includes(searchQuery))
  ));
  const trackCount = tracks.length;
  const currentTrack = getCurrentTrack();
  const tracksHtml = trackCount
    ? tracks.map((track, i) => {
      const actualIndex = queue.indexOf(track);
      return `<div class="queue-track${track === currentTrack ? ' active' : ''}" data-index="${actualIndex}" draggable="true">
        <span class="queue-number">${i + 1}</span>
        ${trackThumbnailHtml(actualIndex)}
        <span class="track-info">
          <span class="track-title">${escapeHtml(track.title || track.name)}</span>
          <span class="track-artist">${escapeHtml(track.artist || 'Unknown artist')}</span>
        </span>
        <span class="track-duration">${formatTime(Number(track.durationSeconds) || 0)}</span>
        <button class="queue-remove" title="Remove from queue" aria-label="Remove from queue" data-index="${actualIndex}">
          <i class="fi fi-rr-cross-small" aria-hidden="true"></i>
        </button>
      </div>`;
    }).join('')
    : '<div class="queue-empty">Choose a folder or drop audio files here to build your queue.</div>';

  queueDiv.innerHTML = `
    <div class="queue-header">
      
      <div class="queue-actions">
        <span class="queue-count">${trackCount} ${trackCount === 1 ? 'track' : 'tracks'}</span>
        <button id="clear-queue" title="Clear queue" aria-label="Clear queue"${trackCount === 0 ? ' disabled' : ''}>
          <i class="fi fi-rr-trash" aria-hidden="true"></i>
        </button>
      </div>
    </div>
    ${tracksHtml}
  `;

  applyTrackThumbnails(queueDiv, queue);
  document.getElementById('clear-queue').onclick = clearQueue;

  Array.from(document.getElementsByClassName('queue-remove')).forEach(button => {
    button.onclick = (e) => {
      e.stopPropagation();
      removeFromQueue(Number(button.getAttribute('data-index')));
    };
    button.ondragstart = (e) => e.preventDefault();
  });

  // Add click listeners to play from queue
  Array.from(document.getElementsByClassName('queue-track')).forEach(el => {
    el.onclick = (e) => {
      const idx = Number(el.getAttribute('data-index'));
      playTrack(idx, queue);
    };
    el.ondragstart = (e) => {
      draggedQueueIndex = Number(el.getAttribute('data-index'));
      el.classList.add('is-dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(draggedQueueIndex));
    };
    el.ondragover = (e) => {
      e.preventDefault();
      if (Number(el.getAttribute('data-index')) !== draggedQueueIndex) {
        el.classList.add('is-drop-target');
      }
    };
    el.ondragleave = () => {
      el.classList.remove('is-drop-target');
    };
    el.ondrop = (e) => {
      e.preventDefault();
      const dropIndex = Number(el.getAttribute('data-index'));
      reorderQueue(draggedQueueIndex, dropIndex);
    };
    el.ondragend = () => {
      draggedQueueIndex = null;
      clearQueueDragState();
    };
  });
}

function buildFolderTree(tracks) {
  const root = { name: '', path: '', folders: new Map(), tracks: [] };

  for (const track of tracks) {
    const segments = String(track.name || '').split('/').filter(Boolean);
    const fileName = segments.pop() || track.title || 'Untitled track';
    let node = root;
    let currentPath = '';

    for (const segment of segments) {
      currentPath = currentPath ? `${currentPath}/${segment}` : segment;
      if (!node.folders.has(segment)) {
        node.folders.set(segment, { name: segment, path: currentPath, folders: new Map(), tracks: [] });
      }
      node = node.folders.get(segment);
    }

    node.tracks.push({ track, fileName });
  }

  return root;
}

function renderFolderNode(node, visibleTracks, depth = 0) {
  const childFolders = Array.from(node.folders.values())
    .sort((a, b) => a.name.localeCompare(b.name));
  const ownTracks = node.tracks
    .filter(entry => visibleTracks.includes(entry.track))
    .sort((a, b) => a.fileName.localeCompare(b.fileName));
  const visibleChildFolders = childFolders
    .map(folder => renderFolderNode(folder, visibleTracks, depth + 1))
    .filter(Boolean);
  const count = ownTracks.length + visibleChildFolders.reduce((sum, html) => sum + Number(html.count || 0), 0);

  if (count === 0) return null;

  const folderId = `folder-${renderFolderNode.nextId++}`;
  const folderHeader = `<div class="folder-node-heading">
    <span class="folder-node-icon"><i class="fi fi-rr-folder" aria-hidden="true"></i></span>
    <span class="folder-node-name">${escapeHtml(node.name || 'Music folder')}</span>
    <span class="folder-node-count">${count}</span>
  </div>`;
  const filesHtml = ownTracks.map(({ track, fileName }) => {
    const index = visibleTracks.indexOf(track);
    return `<div class="library-track folder-track">
      <button class="library-track-play" data-index="${index}" title="Play track" aria-label="Play ${escapeHtml(track.title || fileName)}">
        ${trackThumbnailHtml(index)}
        <span class="folder-file-info">
          <span class="track-title">${escapeHtml(track.title || fileName)}</span>
          <span class="track-artist">${escapeHtml(track.artist || track.album || fileName)}</span>
        </span>
        <span class="track-duration">${formatTime(Number(track.durationSeconds) || 0)}</span>
      </button>
      <button class="library-add" title="Add to queue" aria-label="Add ${escapeHtml(track.title || fileName)} to queue" data-index="${index}">
        <i class="fi fi-rr-plus" aria-hidden="true"></i>
      </button>
    </div>`;
  }).join('');
  const nestedHtml = visibleChildFolders.map(item => item.html).join('');
  return {
    count,
    html: `<details class="folder-node" data-folder-id="${folderId}" ${depth < 1 ? 'open' : ''}>
      <summary>${folderHeader}</summary>
      <div class="folder-node-content">
        ${nestedHtml}
        ${filesHtml}
      </div>
    </details>`
  };
}
renderFolderNode.nextId = 0;

function updateFoldersDisplay() {
  const tracks = getFilteredTracks();
  renderFolderNode.nextId = 0;
  const tree = buildFolderTree(tracks);
  const rendered = renderFolderNode(tree, tracks);
  queueDiv.innerHTML = `
    <div class="queue-header">
      
      <span class="queue-count">${formatTrackCount(tracks.length)}</span>
    </div>
    <div class="folder-tree">
      ${rendered ? rendered.html : '<div class="queue-empty">No folders or tracks match your search.</div>'}
    </div>
  `;

  applyTrackThumbnails(queueDiv, tracks);
  Array.from(queueDiv.getElementsByClassName('library-track-play')).forEach(button => {
    button.onclick = () => playAsQueue(Number(button.getAttribute('data-index')), tracks);
  });
  Array.from(queueDiv.getElementsByClassName('library-add')).forEach(button => {
    button.onclick = (event) => {
      event.stopPropagation();
      addTracksToQueue([tracks[Number(button.getAttribute('data-index'))]]);
    };
  });
}

function updateTracksDisplay() {
  const tracks = getFilteredTracks();
  const currentTrack = getCurrentTrack();
  const tracksHtml = tracks.length
    ? tracks.map((track, i) => {
      return `<div class="library-track${track === currentTrack ? ' active' : ''}">
        <button class="library-track-play" data-index="${i}" title="Play track" aria-label="Play ${escapeHtml(track.title || track.name)}">
          ${trackThumbnailHtml(i)}
          <span class="track-info"><span class="track-title">${escapeHtml(track.title || track.name)}</span>
          <span class="track-artist">${escapeHtml(track.artist || 'Unknown artist')}${track.album ? ` - ${escapeHtml(track.album)}` : ''}</span></span>
          <span class="track-duration">${formatTime(Number(track.durationSeconds) || 0)}</span>
        </button>
        <button class="library-add" title="Add to queue" aria-label="Add ${escapeHtml(track.title || track.name)} to queue" data-index="${i}">
          <i class="fi fi-rr-plus" aria-hidden="true"></i>
        </button>
      </div>`;
    }).join('')
    : '<div class="queue-empty">No tracks found.</div>';

  queueDiv.innerHTML = `
    <div class="queue-header">
      
      <span class="queue-count">${tracks.length} ${tracks.length === 1 ? 'track' : 'tracks'}</span>
    </div>
    <div class="library-track-list">
      ${tracksHtml}
    </div>
  `;

  applyTrackThumbnails(queueDiv, tracks);
  Array.from(document.getElementsByClassName('library-track-play')).forEach(button => {
    button.onclick = () => playAsQueue(Number(button.getAttribute('data-index')), tracks);
  });
  Array.from(document.getElementsByClassName('library-add')).forEach(button => {
    button.onclick = (event) => {
      event.stopPropagation();
      addTracksToQueue([tracks[Number(button.getAttribute('data-index'))]]);
    };
  });
}

function getFilteredRadioStations() {
  if (!searchQuery) return radioStations;

  return radioStations.filter(station =>
    station.name.toLowerCase().includes(searchQuery) ||
    station.url.toLowerCase().includes(searchQuery)
  );
}

function updateGroupedLibraryDisplay(view) {
  const tracks = getFilteredTracks();
  const key = view === 'artists' ? 'artist' : 'album';
  const fallback = view === 'artists' ? 'Unknown artist' : 'Unknown album';
  const title = view === 'artists' ? 'Artists' : 'Albums';
  const groups = groupTracks(tracks, key, fallback);
  const currentTrack = getCurrentTrack();
  const groupsHtml = groups.length
    ? groups.map(([label, groupTracks]) => `
      <section class="library-group">
        <div class="library-group-header">
          <button class="library-group-play" data-index="0" data-track-list="${escapeHtml(label)}" title="Play ${escapeHtml(label)}" aria-label="Play ${escapeHtml(label)}">
          ${trackThumbnailHtml(tracks.indexOf(groupTracks[0]))}
          <span class="library-group-summary">
            <span class="library-group-title">${escapeHtml(label)}</span>
            <span class="library-group-count">${view === 'albums' ? escapeHtml(groupTracks[0].artist || 'Various artists') + ' · ' : ''}${groupTracks.length} ${groupTracks.length === 1 ? 'track' : 'tracks'}</span>
          </span>
          <i class="fi fi-rr-angle-down" aria-hidden="true"></i>
          </button>
          <button class="library-add library-group-add" title="Add to queue" aria-label="Add ${escapeHtml(label)} to queue" data-track-list="${escapeHtml(label)}">
            <i class="fi fi-rr-plus" aria-hidden="true"></i>
          </button>
        </div>
        <div class="library-group-tracks">
          ${groupTracks.map((track, groupIndex) => {
            return `<div class="library-track${track === currentTrack ? ' active' : ''}">
              <button class="library-track-play" data-index="${groupIndex}" data-track-list="${escapeHtml(label)}" title="Play track" aria-label="Play ${escapeHtml(track.title || track.name)}">
                ${trackThumbnailHtml(tracks.indexOf(track))}
                <span class="track-info"><span class="track-title">${escapeHtml(track.title || track.name)}</span>
                <span class="track-artist">${escapeHtml(view === 'artists' ? (track.album || 'Unknown album') : (track.artist || 'Unknown artist'))}</span></span>
                <span class="track-duration">${formatTime(Number(track.durationSeconds) || 0)}</span>
              </button>
              <button class="library-add" title="Add to queue" aria-label="Add ${escapeHtml(track.title || track.name)} to queue" data-index="${groupIndex}" data-track-list="${escapeHtml(label)}">
                <i class="fi fi-rr-plus" aria-hidden="true"></i>
              </button>
            </div>`;
          }).join('')}
        </div>
      </section>
    `).join('')
    : `<div class="queue-empty">No ${title.toLowerCase()} found.</div>`;

  queueDiv.innerHTML = `
    <div class="queue-header">
      
      <span class="queue-count">${groups.length} ${groups.length === 1 ? title.slice(0, -1).toLowerCase() : title.toLowerCase()}</span>
    </div>
    ${groupsHtml}
  `;

  applyTrackThumbnails(queueDiv, tracks);
  Array.from(document.getElementsByClassName('library-group-play')).forEach(button => {
    button.setAttribute('aria-expanded', 'false');
    button.onclick = () => {
      const group = button.closest('.library-group');
      const expanded = group.classList.toggle('is-expanded');
      button.setAttribute('aria-expanded', String(expanded));
      button.title = expanded ? 'Hide tracks' : `Show tracks in ${button.getAttribute('data-track-list')}`;
    };
  });
  Array.from(document.getElementsByClassName('library-track-play')).forEach(button => {
    button.onclick = () => {
      const scopedTracks = getScopedTracks(view, button.getAttribute('data-track-list'));
      playAsQueue(Number(button.getAttribute('data-index')), scopedTracks);
    };
  });
  Array.from(document.getElementsByClassName('library-add')).forEach(button => {
    button.onclick = (event) => {
      event.stopPropagation();
      const scopedTracks = getScopedTracks(view, button.getAttribute('data-track-list'));
      const trackIndex = button.getAttribute('data-index');
      addTracksToQueue(trackIndex === null ? scopedTracks : [scopedTracks[Number(trackIndex)]]);
    };
  });
}

function updateRadioDisplay() {
  const stations = getFilteredRadioStations();
  const currentTrack = getCurrentTrack();
  const activeUrl = isRadioTrack(currentTrack) ? currentTrack.stationUrl : '';
  const resultsHtml = radioSearchResults.length
    ? radioSearchResults.map((result, i) => {
      const isSaved = radioStations.some(station => station.url === result.url);
      return `<div class="radio-result">
        <button class="radio-play radio-result-play" data-index="${i}" title="Preview station" aria-label="Preview ${escapeHtml(result.name)}">
          <span class="radio-result-main">
            <span class="radio-thumb" data-image-url="${escapeHtml(result.imageUrl || '')}"></span>
            <span class="track-info">
              <span class="track-title">${escapeHtml(result.name)}</span>
              <span class="track-artist">${escapeHtml(stationSubtitle(result))}</span>
            </span>
          </span>
        </button>
        <button class="radio-save-result" title="${isSaved ? 'Saved' : 'Save station'}" aria-label="${isSaved ? 'Station saved' : `Save ${escapeHtml(result.name)}`}" data-index="${i}"${isSaved ? ' disabled' : ''}>
          <i class="fi fi-rr-${isSaved ? 'check' : 'plus'}" aria-hidden="true"></i>
        </button>
      </div>`;
    }).join('')
    : `<div class="queue-empty">${isSearchingRadio ? 'Searching stations...' : 'Search by name, country, state, or language.'}</div>`;
  const stationsHtml = stations.length
    ? stations.map((station, i) => `
      <div class="radio-station${station.url === activeUrl ? ' active' : ''}">
        <button class="radio-play radio-station-play" data-index="${i}" title="Play station" aria-label="Play ${escapeHtml(station.name)}">
          <span class="radio-result-main">
            <span class="radio-thumb" data-image-url="${escapeHtml(station.imageUrl || '')}"></span>
            <span class="track-info">
              <span class="track-title">${escapeHtml(station.name)}</span>
              <span class="track-artist">${escapeHtml(stationSubtitle(station))}</span>
            </span>
          </span>
        </button>
        <button class="radio-remove" title="Remove station" aria-label="Remove ${escapeHtml(station.name)}" data-url="${escapeHtml(station.url)}">
          <i class="fi fi-rr-cross-small" aria-hidden="true"></i>
        </button>
      </div>
    `).join('')
    : '<div class="queue-empty">Add an internet radio stream URL to start listening.</div>';

  queueDiv.innerHTML = `
    <div class="queue-header">
      <span class="queue-count">${radioStations.length} ${radioStations.length === 1 ? 'station' : 'stations'}</span>
    </div>
    <div class="radio-section-header">
      <span>Saved Stations</span>
      <span>${radioStations.length}</span>
      <button id="radio-add-url" type="button"><i class="fi fi-rr-link" aria-hidden="true"></i> Add by URL</button>
    </div>
    <form id="radio-form" class="radio-form is-collapsed">
      <input id="radio-name" type="text" placeholder="Station name" aria-label="Station name" autocomplete="off">
      <input id="radio-url" type="url" placeholder="https://stream.example/radio" aria-label="Stream URL" autocomplete="off">
      <button type="submit" title="Add station" aria-label="Add station">
        <i class="fi fi-rr-plus" aria-hidden="true"></i>
      </button>
    </form>
    <div class="radio-list">
      ${stationsHtml}
    </div>
    <div class="radio-section-header">
      <span>Find stations</span>
      <span>${radioSearchResults.length} found</span>
    </div>
    <form id="radio-search-form" class="radio-search-form">
      <input id="radio-search-query" type="search" placeholder="Station name" aria-label="Station name" autocomplete="off" value="${escapeHtml(radioSearchFilters.query)}">
      <input id="radio-search-country" type="text" placeholder="Country or code" aria-label="Country or country code" autocomplete="off" value="${escapeHtml(radioSearchFilters.country)}">
      <input id="radio-search-state" type="text" placeholder="State / region" aria-label="State or region" autocomplete="off" value="${escapeHtml(radioSearchFilters.state)}">
      <input id="radio-search-language" type="text" placeholder="Language" aria-label="Language" autocomplete="off" value="${escapeHtml(radioSearchFilters.language)}">
      <button type="submit" title="Search stations" aria-label="Search stations">
        <i class="fi fi-rr-search" aria-hidden="true"></i>
      </button>
    </form>
    <div class="radio-results">
      ${resultsHtml}
    </div>
  `;

  applyRadioThumbnails();
  document.getElementById('radio-search-form').onsubmit = searchRadioStationsFromForm;
  const addUrlForm = document.getElementById('radio-form');
  document.getElementById('radio-add-url').onclick = () => {
    addUrlForm.classList.toggle('is-collapsed');
    if (!addUrlForm.classList.contains('is-collapsed')) document.getElementById('radio-name').focus();
  };
  addUrlForm.onsubmit = addRadioStationFromForm;
  Array.from(document.getElementsByClassName('radio-result-play')).forEach(button => {
    button.onclick = () => playRadioStation(searchResultToStation(radioSearchResults[Number(button.getAttribute('data-index'))]));
  });
  Array.from(document.getElementsByClassName('radio-save-result')).forEach(button => {
    button.onclick = (event) => {
      event.stopPropagation();
      addRadioStationFromSearchResult(radioSearchResults[Number(button.getAttribute('data-index'))]);
    };
  });
  Array.from(document.getElementsByClassName('radio-station-play')).forEach(button => {
    button.onclick = () => playRadioStation(stations[Number(button.getAttribute('data-index'))]);
  });
  Array.from(document.getElementsByClassName('radio-remove')).forEach(button => {
    button.onclick = (event) => {
      event.stopPropagation();
      removeRadioStation(button.getAttribute('data-url'));
    };
  });
}

function applyRadioThumbnails() {
  Array.from(document.getElementsByClassName('radio-thumb')).forEach(thumb => {
    const imageUrl = thumb.getAttribute('data-image-url');
    if (imageUrl) {
      thumb.style.backgroundImage = `url("${imageUrl}")`;
      thumb.style.backgroundSize = 'cover';
    }
  });
}

function getScopedTracks(view, label) {
  const key = view === 'artists' ? 'artist' : 'album';
  const fallback = view === 'artists' ? 'Unknown artist' : 'Unknown album';
  return getFilteredTracks().filter(track => ((track[key] || fallback).trim() || fallback) === label);
}

function updateLibraryDisplay() {
  updateLibraryHeading();
  if (activeLibraryView === 'queue') {
    updateQueueDisplay();
    return;
  }

  if (activeLibraryView === 'folders') {
    updateFoldersDisplay();
    return;
  }

  if (activeLibraryView === 'tracks') {
    updateTracksDisplay();
    return;
  }

  if (activeLibraryView === 'radio') {
    updateRadioDisplay();
    return;
  }

  updateGroupedLibraryDisplay(activeLibraryView);
}

function resetPlaybackState() {
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  updateTrackMeta();
  setAlbumArt();
  clearTrackLyrics('Waiting for a track');
  updatePlayPauseButton();
  updateProgress();
}

async function clearQueue() {
  const removedCount = queue.length;
  const wasQueuePlayback = playbackTracks === queue;
  queue = [];
  draggedQueueIndex = null;
  if (wasQueuePlayback) {
    playbackTracks = [];
    currentIndex = 0;
    resetPlaybackState();
    invoke('save_current_track', { trackPath: '' });
  }
  saveQueueState();
  updateLibraryDisplay();
  if (removedCount > 0) showAppStatus(`Removed ${formatTrackCount(removedCount)} from queue`);
}

async function removeFromQueue(index) {
  if (index < 0 || index >= queue.length) return;

  const removedTrack = queue[index];
  const wasCurrentTrack = playbackTracks === queue && index === currentIndex;
  const wasPlaying = !audio.paused;
  queue.splice(index, 1);

  if (queue.length === 0) {
    if (playbackTracks === queue) {
      playbackTracks = [];
      currentIndex = 0;
      resetPlaybackState();
      invoke('save_current_track', { trackPath: '' });
    }
    saveQueueState();
    updateLibraryDisplay();
    showAppStatus(`Removed "${removedTrack.title || removedTrack.name}" from queue`);
    return;
  }

  if (playbackTracks === queue) {
    if (index < currentIndex) {
      currentIndex -= 1;
    } else if (currentIndex >= queue.length) {
      currentIndex = 0;
    }
  }

  if (playbackTracks === queue && wasCurrentTrack) {
    if (wasPlaying) {
      showAppStatus(`Removed "${removedTrack.title || removedTrack.name}" from queue`);
      await playTrack(currentIndex);
      return;
    }

    audio.src = queue[currentIndex].url;
    saveCurrentTrack();
    updateTrackMeta(queue[currentIndex]);
    await Promise.all([extractAlbumArt(queue[currentIndex]), loadTrackLyrics(queue[currentIndex])]);
  }

  saveQueueState();
  updateLibraryDisplay();
  showAppStatus(`Removed "${removedTrack.title || removedTrack.name}" from queue`);
}

function clearQueueDragState() {
  Array.from(document.getElementsByClassName('queue-track')).forEach(el => {
    el.classList.remove('is-dragging', 'is-drop-target');
  });
}

function reorderQueue(fromIndex, toIndex) {
  if (
    fromIndex === null ||
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= queue.length ||
    toIndex >= queue.length
  ) {
    clearQueueDragState();
    return;
  }

  const activeTrack = getCurrentTrack();
  const [movedTrack] = queue.splice(fromIndex, 1);
  queue.splice(toIndex, 0, movedTrack);
  if (playbackTracks === queue) {
    currentIndex = queue.indexOf(activeTrack);
  }
  draggedQueueIndex = null;
  saveQueueState();
  updateLibraryDisplay();
}

async function playTrack(index, tracks = playbackTracks) {
  if (!tracks || tracks.length === 0 || index < 0 || index >= tracks.length) return;
  playbackTracks = tracks;
  currentIndex = index;
  const track = getCurrentTrack();
  pendingRestoreTime = 0;
  hasRestoredPosition = true;
  audio.src = track.url;
  if (!isRadioTrack(track)) saveCurrentTrack();
  updateTrackMeta(track);
  await Promise.all([extractAlbumArt(track), loadTrackLyrics(track)]);
  await audio.play();
  if (!isRadioTrack(track)) saveQueueState();
  updateLibraryDisplay();
}

async function playRadioStation(station) {
  if (!station) return;
  const savedStationIndex = radioStations.findIndex(item => item.url === station.url);
  const radioTracks = savedStationIndex >= 0
    ? radioStations.map(stationToTrack)
    : [stationToTrack(station)];
  const stationIndex = savedStationIndex >= 0 ? savedStationIndex : 0;
  playbackTracks = radioTracks;
  currentIndex = stationIndex;
  pendingRestoreTime = 0;
  hasRestoredPosition = true;
  const track = getCurrentTrack();
  audio.loop = false;
  audio.src = track.url;
  updateTrackMeta(track);
  clearTrackLyrics('Lyrics are not available for radio streams');
  setAlbumArt(track.artwork || NO_ART_IMAGE);
  await audio.play();
  updateLibraryDisplay();
  showAppStatus(`Tuned to ${station.name}`);
}

async function playAsQueue(index, tracks) {
  if (!tracks || tracks.length === 0 || index < 0 || index >= tracks.length) return;
  queue = [...tracks];
  playbackTracks = queue;
  saveQueueState();
  await playTrack(index, queue);
}

async function addTracksToQueue(tracksToAdd) {
  const tracks = (tracksToAdd || []).filter(Boolean);
  if (tracks.length === 0) return;

  const hadQueue = queue.length > 0;
  const hadActiveTrack = Boolean(getCurrentTrack());
  queue.push(...tracks);

  if (playbackTracks === queue) {
    if (!hadQueue) currentIndex = 0;
  } else if (!hadActiveTrack) {
    playbackTracks = queue;
    currentIndex = 0;
  }

  if (!audio.src && playbackTracks === queue && queue.length > 0) {
    audio.src = queue[currentIndex].url;
    updateTrackMeta(queue[currentIndex]);
    await Promise.all([extractAlbumArt(queue[currentIndex]), loadTrackLyrics(queue[currentIndex])]);
  }

  saveQueueState();
  updateLibraryDisplay();
  showAppStatus(`Added ${formatTrackCount(tracks.length)} to queue`);
}

function saveCurrentTrack() {
  if (isRadioTrack(getCurrentTrack())) return;
  const trackPath = getCurrentTrack()?.path || '';
  invoke('save_current_track', { trackPath });
}

function saveQueueState() {
  if (isRadioTrack(getCurrentTrack())) return;
  invoke('save_queue_state', { queueState: {
    queueTrackPaths: queue.map(track => track.path).filter(Boolean),
    lastTrackPath: getCurrentTrack()?.path || '',
    currentTime: Number.isFinite(audio.currentTime) ? audio.currentTime : 0
  } });
}

function saveCurrentPlaybackPosition(force = false) {
  if (isRadioTrack(getCurrentTrack())) return;
  if (!Number.isFinite(audio.currentTime)) return;

  const currentSecond = Math.floor(audio.currentTime);
  if (!force && currentSecond === lastSavedPositionSecond) return;

  lastSavedPositionSecond = currentSecond;
  saveQueueState();
}

function nextTrack() {
  if (playbackTracks.length === 0) return;

  if (isShuffling) {
    if (playbackTracks.length === 1) {
      currentIndex = 0;
    } else {
      let nextIndex = currentIndex;
      while (nextIndex === currentIndex) {
        nextIndex = Math.floor(Math.random() * playbackTracks.length);
      }
      currentIndex = nextIndex;
    }
  } else {
    currentIndex = (currentIndex + 1) % playbackTracks.length;
  }
  playTrack(currentIndex, playbackTracks);
}

function prevTrack() {
  if (playbackTracks.length === 0) return;
  currentIndex = (currentIndex - 1 + playbackTracks.length) % playbackTracks.length;
  playTrack(currentIndex, playbackTracks);
}

function toggleShuffle() {
  isShuffling = !isShuffling;
  updatePlaybackModeButtons();
  savePlaybackState();
}

function toggleLoop() {
  const modes = ['off', 'one', 'all'];
  loopMode = modes[(modes.indexOf(loopMode) + 1) % modes.length];
  updatePlaybackModeButtons();
  savePlaybackState();
}

function playNextAfterTrackEnd() {
  if (playbackTracks.length === 0 || loopMode === 'one') return;

  if (isShuffling) {
    nextTrack();
    return;
  }

  const hasNextTrack = currentIndex < playbackTracks.length - 1;
  if (hasNextTrack || loopMode === 'all') {
    nextTrack();
  }
}

function clearTrackLyrics(message = 'No synced lyrics found') {
  currentLyrics = [];
  activeLyricIndex = -1;
  lyricsTrackPath = '';
  if (lyricsStatus) lyricsStatus.textContent = message;
  if (lyricsContent) lyricsContent.innerHTML = '<p class="lyrics-empty">Add a same-name .lrc or .txt file beside the audio track to see lyrics here.</p>';
}

function parseLrcLyrics(source) {
  const lines = [];
  let offset = 0;
  const timestampPattern = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  for (const rawLine of String(source || '').split(/\r?\n/)) {
    const offsetMatch = rawLine.match(/^\[offset:([+-]?\d+)\]/i);
    if (offsetMatch) {
      offset = Number(offsetMatch[1]) / 1000;
      continue;
    }
    const text = rawLine.replace(timestampPattern, '').trim();
    if (!text) continue;
    timestampPattern.lastIndex = 0;
    let match;
    while ((match = timestampPattern.exec(rawLine)) !== null) {
      const fraction = match[3] || '0';
      const milliseconds = Number(fraction.padEnd(3, '0').slice(0, 3));
      const time = Number(match[1]) * 60 + Number(match[2]) + milliseconds / 1000 + offset;
      if (time >= 0) lines.push({ time, text });
    }
    timestampPattern.lastIndex = 0;
  }
  return lines.sort((a, b) => a.time - b.time);
}

async function loadTrackLyrics(track) {
  if (!track || isRadioTrack(track) || !track.path) {
    clearTrackLyrics(isRadioTrack(track) ? 'Radio stream' : 'No track selected');
    return;
  }
  const requestedPath = track.path;
  lyricsTrackPath = requestedPath;
  currentLyrics = [];
  activeLyricIndex = -1;
  lyricsStatus.textContent = 'Looking for lyrics';
  lyricsContent.innerHTML = '<p class="lyrics-empty">Looking for a matching lyrics file…</p>';
  try {
    const source = await invoke('load_track_lyrics', { trackPath: requestedPath });
    if (lyricsTrackPath !== requestedPath || getCurrentTrack()?.path !== requestedPath) return;
    currentLyrics = parseLrcLyrics(source || '');
    if (!currentLyrics.length) {
      const plainLines = String(source || '').split(/\r?\n/);
      if (plainLines.some(line => line.trim())) {
        lyricsStatus.textContent = 'Plain text lyrics';
        lyricsContent.innerHTML = plainLines
          .map(line => line.trim()
            ? '<p class="lyric-line lyric-plain-line">' + escapeHtml(line.trim()) + '</p>'
            : '<div class="lyric-spacer"></div>')
          .join('');
        return;
      }
      lyricsStatus.textContent = 'No lyrics file';
      lyricsContent.innerHTML = '<p class="lyrics-empty">No lyrics found. Add a same-name .lrc or .txt file beside this track.</p>';
      return;
    }
    lyricsStatus.textContent = `${currentLyrics.length} synced lines`;
    renderSyncedLyrics();
    syncLyricsToPlayback();
  } catch (error) {
    console.warn('Could not load track lyrics', error);
    if (lyricsTrackPath === requestedPath) {
      lyricsStatus.textContent = 'Lyrics unavailable';
      lyricsContent.innerHTML = '<p class="lyrics-empty">Could not read the matching .lrc file.</p>';
    }
  }
}

function renderSyncedLyrics() {
  lyricsContent.innerHTML = currentLyrics.map((line, index) =>
    `<button class="lyric-line" data-lyric-index="${index}" type="button">${escapeHtml(line.text)}</button>`
  ).join('');
  Array.from(lyricsContent.querySelectorAll('.lyric-line')).forEach(button => {
    button.onclick = () => {
      const line = currentLyrics[Number(button.dataset.lyricIndex)];
      if (!line || !Number.isFinite(line.time)) return;
      audio.currentTime = Math.min(line.time, Number.isFinite(audio.duration) ? audio.duration : line.time);
      if (audio.paused) audio.play().catch(error => console.warn('Could not resume playback', error));
      syncLyricsToPlayback(true);
    };
  });
}

function syncLyricsToPlayback(forceScroll = false) {
  if (!currentLyrics.length) return;
  const time = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
  let nextIndex = -1;
  for (let index = 0; index < currentLyrics.length; index += 1) {
    if (currentLyrics[index].time <= time) nextIndex = index;
    else break;
  }
  if (nextIndex === activeLyricIndex && !forceScroll) return;
  activeLyricIndex = nextIndex;
  const lines = lyricsContent.querySelectorAll('.lyric-line');
  lines.forEach((line, index) => {
    line.classList.toggle('is-active', index === activeLyricIndex);
  });
  if (activeLyricIndex >= 0) {
    const activeLine = lines[activeLyricIndex];
    const targetTop = activeLine.offsetTop - (lyricsContent.clientHeight - activeLine.offsetHeight) / 2;
    lyricsContent.scrollTo({ top: Math.max(0, targetTop), behavior: forceScroll ? 'smooth' : 'auto' });
  }
}

async function loadTrackArtwork(track) {
  if (!track || isRadioTrack(track)) return track?.artwork || '';
  if (track.artworkLoaded) return track.artwork || '';
  if (track.artworkPromise) return track.artworkPromise;

  track.artworkPromise = (async () => {
    try {
      if (track.path) {
        const artwork = await invoke('get_album_art', { trackPath: track.path });
        if (artwork) track.artwork = artwork;
      }
    } catch (error) {
      console.warn('Could not read embedded artwork', error);
    } finally {
      track.artworkLoaded = true;
      track.artworkPromise = null;
    }
    return track.artwork || '';
  })();

  return track.artworkPromise;
}

function hydrateTrackThumbnail(image) {
  const track = image?._playrTrack;
  if (!track || image.dataset.artworkLoaded === 'true') return;
  image.dataset.artworkLoaded = 'true';
  loadTrackArtwork(track).then(artwork => {
    if (artwork && image.isConnected) {
      image.src = artwork;
      image.classList.add('has-artwork');
    }
  });
}

const artworkObserver = typeof IntersectionObserver === 'function'
  ? new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      artworkObserver.unobserve(entry.target);
      hydrateTrackThumbnail(entry.target);
    });
  }, { root: queueDiv, rootMargin: '160px' })
  : null;

function applyTrackThumbnails(container, tracks) {
  if (!container) return;
  const images = Array.from(container.querySelectorAll('[data-artwork-index]'));
  images.forEach(image => {
    const track = tracks[Number(image.getAttribute('data-artwork-index'))];
    if (!track) return;
    image._playrTrack = track;
    if (artworkObserver) artworkObserver.observe(image);
    else hydrateTrackThumbnail(image);
  });
}

function trackThumbnailHtml(index) {
  return `<span class="track-thumb"><img data-artwork-index="${index}" src="${NO_ART_IMAGE}" alt="" aria-hidden="true" loading="lazy"></span>`;
}

async function extractAlbumArt(track) {
  if (isRadioTrack(track)) {
    setAlbumArt(track.artwork || NO_ART_IMAGE);
    return;
  }
  const artwork = await loadTrackArtwork(track);
  setAlbumArt(artwork || NO_ART_IMAGE);
}

async function loadRadioStations() {
  radioStations = await invoke('load_radio_stations');
  updateLibraryDisplay();
}

async function saveRadioStations() {
  radioStations = await invoke('save_radio_stations', { stations: radioStations });
  updateLibraryDisplay();
}

async function addRadioStationFromForm(event) {
  event.preventDefault();
  const nameInput = document.getElementById('radio-name');
  const urlInput = document.getElementById('radio-url');
  const name = nameInput.value.trim();
  const url = urlInput.value.trim();

  if (!name || !url) {
    showAppStatus('Station name and stream URL are required');
    return;
  }

  if (!/^https?:\/\//i.test(url)) {
    showAppStatus('Stream URL must start with http:// or https://');
    return;
  }

  const existingIndex = radioStations.findIndex(station => station.url === url);
  if (existingIndex >= 0) {
    radioStations[existingIndex] = { ...radioStations[existingIndex], name, url };
  } else {
    radioStations.push({ name, url });
  }

  nameInput.value = '';
  urlInput.value = '';
  await saveRadioStations();
  showAppStatus(`Saved ${name}`);
}

async function addRadioStationFromSearchResult(result) {
  if (!result) return;
  const station = searchResultToStation(result);
  const existingIndex = radioStations.findIndex(savedStation => savedStation.url === station.url);
  if (existingIndex >= 0) {
    radioStations[existingIndex] = { ...radioStations[existingIndex], ...station };
  } else {
    radioStations.push(station);
  }

  await saveRadioStations();
  showAppStatus(`Saved ${station.name}`);
}

async function searchRadioStationsFromForm(event) {
  event.preventDefault();
  const filters = {
    query: document.getElementById('radio-search-query').value.trim(),
    country: document.getElementById('radio-search-country').value.trim(),
    state: document.getElementById('radio-search-state').value.trim(),
    language: document.getElementById('radio-search-language').value.trim()
  };
  radioSearchFilters = filters;

  if (!filters.query && !filters.country && !filters.state && !filters.language) {
    showAppStatus('Add at least one search filter');
    return;
  }

  isSearchingRadio = true;
  updateRadioDisplay();

  try {
    radioSearchResults = await invoke('search_radio_stations', { filters });
    if (radioSearchResults.length === 0) {
      showAppStatus('No stations found');
    }
  } catch (error) {
    radioSearchResults = [];
    showAppStatus('Radio search failed');
    console.error(error);
  } finally {
    isSearchingRadio = false;
    updateRadioDisplay();
  }
}

async function removeRadioStation(url) {
  const station = radioStations.find(station => station.url === url);
  radioStations = radioStations.filter(station => station.url !== url);

  if (isRadioTrack(getCurrentTrack()) && getCurrentTrack().stationUrl === url) {
    resetPlaybackState();
    playbackTracks = [];
    currentIndex = 0;
  }

  await saveRadioStations();
  if (station) showAppStatus(`Removed ${station.name}`);
}

function openFullscreenPlayer() {
  fullscreenPlayer.classList.add('is-open');
  document.body.classList.add('now-playing-open');
  fullscreenPlayer.setAttribute('aria-hidden', 'false');
  updateProgress();
}

function closeFullscreenPlayer() {
  fullscreenPlayer.classList.remove('is-open');
  document.body.classList.remove('now-playing-open');
  fullscreenPlayer.setAttribute('aria-hidden', 'true');
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60).toString().padStart(2, '0');
  return `${minutes}:${remainingSeconds}`;
}

function updateProgress() {
  const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
  const currentTime = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;

  [progressBar, miniProgressBar].forEach(bar => {
    bar.max = duration || 100;
  });

  if (!isScrubbing) {
    progressBar.value = duration ? currentTime : 0;
    miniProgressBar.value = duration ? currentTime : 0;
  }

  [progressBar, miniProgressBar].forEach(bar => {
    const percent = duration ? Math.max(0, Math.min(100, (Number(bar.value) / duration) * 100)) : 0;
    bar.style.background = `linear-gradient(to right, var(--teal) 0%, var(--teal) ${percent}%, #d9dfd9 ${percent}%, #d9dfd9 100%)`;
  });
  currentTimeLabel.textContent = formatTime(currentTime);
  durationLabel.textContent = formatTime(duration);
  miniCurrentTimeLabel.textContent = currentTimeLabel.textContent;
  miniDurationLabel.textContent = durationLabel.textContent;
}

function restorePendingPlaybackPosition() {
  if (hasRestoredPosition || !pendingRestoreTime || !Number.isFinite(audio.duration)) return;

  audio.currentTime = Math.min(pendingRestoreTime, Math.max(0, audio.duration - 1));
  hasRestoredPosition = true;
  pendingRestoreTime = 0;
  updateProgress();
}

function scrubToProgress(progressInput) {
  if (!Number.isFinite(audio.duration)) return;
  audio.currentTime = Number(progressInput.value);
  updateProgress();
}

playPauseBtn.onclick = togglePlayPause;
fullscreenPlayPauseBtn.onclick = togglePlayPause;
nextBtn.onclick = nextTrack;
prevBtn.onclick = prevTrack;
fullscreenNextBtn.onclick = nextTrack;
fullscreenPrevBtn.onclick = prevTrack;
fullscreenShuffleBtn.onclick = toggleShuffle;
fullscreenLoopBtn.onclick = toggleLoop;
shuffleBtn.onclick = toggleShuffle;
loopBtn.onclick = toggleLoop;
albumArt.onclick = openFullscreenPlayer;
albumArt.onkeydown = (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    openFullscreenPlayer();
  }
};
fullscreenCloseBtn.onclick = closeFullscreenPlayer;
progressBar.oninput = () => {
  isScrubbing = true;
  currentTimeLabel.textContent = formatTime(Number(progressBar.value));
  miniCurrentTimeLabel.textContent = currentTimeLabel.textContent;
  progressBar.style.background = `linear-gradient(to right, var(--teal) 0%, var(--teal) ${Number(progressBar.value) / Number(progressBar.max || 100) * 100}%, #d9dfd9 ${Number(progressBar.value) / Number(progressBar.max || 100) * 100}%, #d9dfd9 100%)`;
};
progressBar.onchange = () => {
  scrubToProgress(progressBar);
  isScrubbing = false;
};
miniProgressBar.oninput = () => {
  isScrubbing = true;
  miniCurrentTimeLabel.textContent = formatTime(Number(miniProgressBar.value));
  currentTimeLabel.textContent = miniCurrentTimeLabel.textContent;
  miniProgressBar.style.background = `linear-gradient(to right, var(--teal) 0%, var(--teal) ${Number(miniProgressBar.value) / Number(miniProgressBar.max || 100) * 100}%, #d9dfd9 ${Number(miniProgressBar.value) / Number(miniProgressBar.max || 100) * 100}%, #d9dfd9 100%)`;
};
miniProgressBar.onchange = () => {
  scrubToProgress(miniProgressBar);
  isScrubbing = false;
};
themeToggleBtn.onclick = toggleTheme;
windowMinimizeBtn.onclick = () => appWindow.minimize();
windowMaximizeBtn.onclick = () => appWindow.toggleMaximize();
windowCloseBtn.onclick = () => appWindow.close();
window.addEventListener('beforeunload', () => saveCurrentPlaybackPosition(true));
audio.onplay = updatePlayPauseButton;
audio.onpause = () => {
  updatePlayPauseButton();
  saveCurrentPlaybackPosition(true);
};
audio.ontimeupdate = () => {
  updateProgress();
  syncLyricsToPlayback();
  saveCurrentPlaybackPosition();
};
audio.ondurationchange = updateProgress;
audio.onloadedmetadata = () => {
  restorePendingPlaybackPosition();
  updateProgress();
  syncLyricsToPlayback(true);
  saveCurrentPlaybackPosition(true);
};
audio.onended = () => {
  updatePlayPauseButton();
  updateProgress();
  playNextAfterTrackEnd();
};

// MVP: Drag & drop files to queue
window.ondragover = window.ondrop = e => { e.preventDefault(); };
window.addEventListener('drop', e => {
  e.preventDefault();
  (async () => {
    let addedCount = 0;
    for (const file of e.dataTransfer.files) {
      if (file.type.startsWith('audio/')) {
        const { title, artist, album } = await getTrackMetadata(file);
        const track = {
          name: file.name,
          url: URL.createObjectURL(file),
          title,
          artist,
          album
        };
        libraryTracks.push(track);
        queue.push(track);
        addedCount += 1;
      }
    }
    if (queue.length === 1) playTrack(0, queue);
    saveQueueState();
    updateLibraryDisplay();
    if (addedCount > 0) showAppStatus(`Added ${formatTrackCount(addedCount)} to queue`);
  })();
});

applyTheme(localStorage.getItem('playr-theme') || document.body.dataset.theme || 'light');
loadSavedTheme();
updateTrackMeta();
setAlbumArt();
updatePlayPauseButton();
updateProgress();
loadPlaybackState();
bindLibraryNavigation();
updateLibraryDisplay();
invoke('load_last_music_folder').then(result => buildQueueFromFolderResult(result));
loadRadioStations();

// --- Keyboard Shortcuts ---
document.addEventListener('keydown', (event) => {
  // Space or MediaPlayPause: Play/Pause
  if ((event.code === 'Space' || event.code === 'MediaPlayPause') && !event.target.matches('input, textarea')) {
    event.preventDefault();
    togglePlayPause();
  }
  // Next track
  if ((event.ctrlKey && event.key === 'ArrowRight') || event.code === 'MediaTrackNext') {
    event.preventDefault();
    nextTrack();
  }
  // Previous track
  if ((event.ctrlKey && event.key === 'ArrowLeft') || event.code === 'MediaTrackPrevious') {
    event.preventDefault();
    prevTrack();
  }
  // Shuffle
  if (event.ctrlKey && event.key.toLowerCase() === 's') {
    event.preventDefault();
    toggleShuffle();
  }
  // Loop
  if (event.ctrlKey && event.key.toLowerCase() === 'l') {
    event.preventDefault();
    toggleLoop();
  }
  // Focus search bar
  if (event.ctrlKey && event.key.toLowerCase() === 'f') {
    event.preventDefault();
    document.getElementById('search-bar').focus();
  }
});

// --- Search Bar Logic ---
const searchBar = document.getElementById('search-bar');
searchBar.addEventListener('input', (e) => {
  searchQuery = e.target.value.trim().toLowerCase();
  updateLibraryDisplay();
});

// --- Media Session API for OS Mini Player ---
if ('mediaSession' in navigator) {
  navigator.mediaSession.metadata = new window.MediaMetadata({
    title: 'Playr',
    artist: '',
    album: '',
    artwork: []
  });
  
  const updateMediaSession = (track) => {
    if (!track) return;
    navigator.mediaSession.metadata.title = track.title || track.name || 'Playr';
    navigator.mediaSession.metadata.artist = track.artist || '';
    if (track.artwork) {
      navigator.mediaSession.metadata.artwork = [{ src: track.artwork, sizes: '512x512', type: 'image/png' }];
    }
  };
  
  navigator.mediaSession.setActionHandler('play', () => togglePlayPause());
  navigator.mediaSession.setActionHandler('pause', () => togglePlayPause());
  navigator.mediaSession.setActionHandler('previoustrack', () => prevTrack());
  navigator.mediaSession.setActionHandler('nexttrack', () => nextTrack());
}

invoke('setup_taskbar_buttons').catch(console.error);
