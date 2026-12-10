export function createArtworkController({ invoke, isRadioTrack }) {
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

  return { loadTrackArtwork };
}
