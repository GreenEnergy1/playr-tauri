const PLAYBACK_STATUS = {
  playing: 'playing',
  paused: 'paused',
  stopped: 'stopped'
};

const REPEAT_MODE = {
  off: 'none',
  one: 'track',
  all: 'list'
};

export function createMediaSessionController({
  mediaSession = globalThis.navigator?.mediaSession,
  MediaMetadata = globalThis.MediaMetadata,
  invoke,
  listen,
  actions = {}
} = {}) {
  let nativeReady = false;
  let unlistenNativeEvents = null;
  let lastNativePosition = -Infinity;
  let lastNativeStatus = '';
  let lastNativeShuffle = null;
  let lastNativeRepeatMode = '';
  let currentTrack = null;
  let currentPlaybackState = {
    isPlaying: false,
    position: 0,
    duration: 0,
    shuffle: false,
    loopMode: 'off'
  };

  const browserSupported = Boolean(mediaSession && typeof MediaMetadata === 'function');

  if (browserSupported) {
    mediaSession.metadata = new MediaMetadata({
      title: 'Playr',
      artist: '',
      album: '',
      artwork: []
    });

    const handlers = {
      play: actions.play,
      pause: actions.pause,
      previoustrack: actions.previous,
      nexttrack: actions.next,
      seekto: event => actions.seekTo?.(event.seekTime)
    };

    for (const [name, handler] of Object.entries(handlers)) {
      if (typeof handler !== 'function') continue;
      try {
        mediaSession.setActionHandler(name, handler);
      } catch (error) {
        console.warn(`Media Session action "${name}" is unavailable`, error);
      }
    }
  }

  async function initialize() {
    if (typeof invoke !== 'function') return false;

    try {
      await invoke('plugin:media|initialize_session', {
        request: {
          appId: 'com.minimalist.playr',
          appName: 'Playr'
        }
      });

      if (typeof listen === 'function') {
        unlistenNativeEvents = await listen('media-control-event', event => {
          const payload = event?.payload || {};
          const type = payload.eventType;
          if (typeof type === 'object' && type !== null) {
            const [name, value] = Object.entries(type)[0] || [];
            if (name === 'seekTo' || name === 'setPosition') actions.seekTo?.(Number(value));
            return;
          }

          switch (String(type || '').toLowerCase()) {
            case 'play':
              actions.play?.();
              break;
            case 'pause':
              actions.pause?.();
              break;
            case 'playpause':
            case 'toggle':
              actions.toggle?.();
              break;
            case 'next':
              actions.next?.();
              break;
            case 'previous':
              actions.previous?.();
              break;
            case 'stop':
              actions.pause?.();
              break;
            case 'seekto':
            case 'setposition':
              actions.seekTo?.(Number(payload.data?.position ?? payload.data));
              break;
          }
        });
      }

      nativeReady = true;
      update(currentTrack);
      updatePlaybackState(currentPlaybackState);
      return true;
    } catch (error) {
      // Native media integration is optional; browser Media Session remains available.
      console.warn('Native media controls are unavailable', error);
      return false;
    }
  }

  function update(track) {
    currentTrack = track || null;
    if (browserSupported) {
      mediaSession.metadata = new MediaMetadata({
        title: track?.title || track?.name || 'Playr',
        artist: track?.artist || '',
        album: track?.album || '',
        artwork: track?.artwork
          ? [{ src: track.artwork, sizes: '512x512', type: 'image/jpeg' }]
          : []
      });
    }

    if (!nativeReady) return;
    if (!track) {
      invoke('plugin:media|clear_metadata').catch(error =>
        console.warn('Could not clear native media metadata', error)
      );
      return;
    }

    const metadata = {
      title: track.title || track.name || 'Playr',
      artist: track.artist || '',
      album: track.album || ''
    };
    if (track.artwork?.startsWith('data:')) metadata.artworkData = track.artwork;
    else if (/^https?:\/\//i.test(track.artwork || '')) metadata.artworkUrl = track.artwork;

    invoke('plugin:media|set_metadata', { metadata }).catch(error =>
      console.warn('Could not update native media metadata', error)
    );
  }

  function updatePlaybackState({
    isPlaying = false,
    position = 0,
    duration = 0,
    shuffle = false,
    loopMode = 'off'
  } = {}) {
    currentPlaybackState = { isPlaying, position, duration, shuffle, loopMode };
    const status = isPlaying ? PLAYBACK_STATUS.playing : PLAYBACK_STATUS.paused;

    if (browserSupported) {
      try {
        mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
        if (Number.isFinite(duration) && duration > 0 && typeof mediaSession.setPositionState === 'function') {
          mediaSession.setPositionState({
            duration,
            playbackRate: 1,
            position: Math.max(0, Math.min(position, duration))
          });
        }
      } catch (error) {
        console.warn('Could not update browser playback state', error);
      }
    }

    if (!nativeReady) return;
    const safePosition = Number.isFinite(position) ? Math.max(0, position) : 0;
    const repeatMode = REPEAT_MODE[loopMode] || REPEAT_MODE.off;
    const playbackModesChanged = Boolean(shuffle) !== lastNativeShuffle || repeatMode !== lastNativeRepeatMode;
    const statusChanged = status !== lastNativeStatus;
    if (!statusChanged && !playbackModesChanged && Math.abs(safePosition - lastNativePosition) < 5) return;

    lastNativeStatus = status;
    lastNativePosition = safePosition;
    lastNativeShuffle = Boolean(shuffle);
    lastNativeRepeatMode = repeatMode;
    invoke('plugin:media|set_playback_info', {
      info: {
        status,
        position: safePosition,
        shuffle: Boolean(shuffle),
        repeatMode,
        playbackRate: 1
      }
    }).catch(error => console.warn('Could not update native playback state', error));
  }

  function destroy() {
    if (typeof unlistenNativeEvents === 'function') unlistenNativeEvents();
    unlistenNativeEvents = null;
  }

  return {
    supported: browserSupported,
    initialize,
    update,
    updatePlaybackState,
    destroy
  };
}
