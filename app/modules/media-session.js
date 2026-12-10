export function createMediaSessionController({
  mediaSession = globalThis.navigator?.mediaSession,
  MediaMetadata = globalThis.MediaMetadata,
  actions = {}
} = {}) {
  if (!mediaSession || typeof MediaMetadata !== 'function') {
    return { supported: false, update() {} };
  }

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
    nexttrack: actions.next
  };

  for (const [name, handler] of Object.entries(handlers)) {
    if (typeof handler !== 'function') continue;
    try {
      mediaSession.setActionHandler(name, handler);
    } catch (error) {
      console.warn(`Media Session action "${name}" is unavailable`, error);
    }
  }

  function update(track) {
    mediaSession.metadata = new MediaMetadata({
      title: track?.title || track?.name || 'Playr',
      artist: track?.artist || '',
      album: track?.album || '',
      artwork: track?.artwork
        ? [{ src: track.artwork, sizes: '512x512', type: 'image/png' }]
        : []
    });
  }

  return { supported: true, update };
}
