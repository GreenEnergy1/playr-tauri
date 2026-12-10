export function bindKeyboardShortcuts({
  document,
  togglePlayPause,
  nextTrack,
  prevTrack,
  toggleShuffle,
  toggleLoop,
  focusSearch
}) {
  const isEditable = target => Boolean(target?.matches?.(
    'input, textarea, select, [contenteditable="true"], [role="textbox"]'
  ));

  const handleKeydown = event => {
    if ((event.code === 'Space' || event.code === 'MediaPlayPause') && !isEditable(event.target)) {
      event.preventDefault();
      togglePlayPause();
      return;
    }

    if ((event.ctrlKey && event.key === 'ArrowRight') || event.code === 'MediaTrackNext') {
      event.preventDefault();
      nextTrack();
      return;
    }

    if ((event.ctrlKey && event.key === 'ArrowLeft') || event.code === 'MediaTrackPrevious') {
      event.preventDefault();
      prevTrack();
      return;
    }

    if (event.ctrlKey && event.key.toLowerCase() === 's') {
      event.preventDefault();
      toggleShuffle();
      return;
    }

    if (event.ctrlKey && event.key.toLowerCase() === 'l') {
      event.preventDefault();
      toggleLoop();
      return;
    }

    if (event.ctrlKey && event.key.toLowerCase() === 'f') {
      event.preventDefault();
      focusSearch();
    }
  };

  document.addEventListener('keydown', handleKeydown);
  return () => document.removeEventListener('keydown', handleKeydown);
}
