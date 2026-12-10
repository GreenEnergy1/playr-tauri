export function createPlaybackController({
  audio,
  invoke,
  getTracks,
  getIndex,
  setIndex,
  getCurrentTrack,
  playTrack,
  updateButtons,
  isRadioTrack
}) {
  let isShuffling = false;
  let loopMode = 'off';

  function savePlaybackState() {
    invoke('save_playback_state', { playbackState: { isShuffling, loopMode } });
  }

  async function loadPlaybackState() {
    const playbackState = await invoke('load_playback_state');
    isShuffling = Boolean(playbackState.isShuffling);
    loopMode = ['off', 'one', 'all'].includes(playbackState.loopMode)
      ? playbackState.loopMode
      : (playbackState.isLooping ? 'one' : 'off');
    updateButtons();
  }

  async function togglePlayPause() {
    if (audio.paused) {
      if (!audio.src && getTracks().length > 0) {
        await playTrack(getIndex());
        return;
      }
      await audio.play();
    } else {
      audio.pause();
    }
  }

  function nextTrack() {
    const tracks = getTracks();
    if (tracks.length === 0) return;

    if (isShuffling) {
      if (tracks.length === 1) {
        setIndex(0);
      } else {
        let nextIndex = getIndex();
        while (nextIndex === getIndex()) {
          nextIndex = Math.floor(Math.random() * tracks.length);
        }
        setIndex(nextIndex);
      }
    } else {
      setIndex((getIndex() + 1) % tracks.length);
    }
    playTrack(getIndex(), tracks);
  }

  function prevTrack() {
    const tracks = getTracks();
    if (tracks.length === 0) return;
    setIndex((getIndex() - 1 + tracks.length) % tracks.length);
    playTrack(getIndex(), tracks);
  }

  function toggleShuffle() {
    isShuffling = !isShuffling;
    updateButtons();
    savePlaybackState();
  }

  function toggleLoop() {
    const modes = ['off', 'one', 'all'];
    loopMode = modes[(modes.indexOf(loopMode) + 1) % modes.length];
    updateButtons();
    savePlaybackState();
  }

  function playNextAfterTrackEnd() {
    const tracks = getTracks();
    if (tracks.length === 0 || loopMode === 'one') return;
    if (isShuffling) {
      nextTrack();
      return;
    }
    const hasNextTrack = getIndex() < tracks.length - 1;
    if (hasNextTrack || loopMode === 'all') nextTrack();
  }

  return {
    togglePlayPause,
    nextTrack,
    prevTrack,
    toggleShuffle,
    toggleLoop,
    playNextAfterTrackEnd,
    savePlaybackState,
    loadPlaybackState,
    get isShuffling() { return isShuffling; },
    get loopMode() { return loopMode; }
  };
}
