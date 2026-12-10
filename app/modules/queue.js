export function createQueueController() {
  function restore(libraryTracks, savedPaths = []) {
    if (!Array.isArray(savedPaths) || savedPaths.length === 0) return [...libraryTracks];
    const tracksByPath = new Map(libraryTracks.filter(track => track.path).map(track => [track.path, track]));
    const remembered = savedPaths.map(path => tracksByPath.get(path)).filter(Boolean);
    return remembered.length > 0 ? remembered : [...libraryTracks];
  }

  function append(queue, tracks) {
    return [...queue, ...(tracks || []).filter(Boolean)];
  }

  function removeAt(queue, index) {
    if (index < 0 || index >= queue.length) return { queue, removedTrack: null };
    const nextQueue = [...queue];
    const [removedTrack] = nextQueue.splice(index, 1);
    return { queue: nextQueue, removedTrack };
  }

  function reorder(queue, fromIndex, toIndex, activeTrack = null) {
    if (fromIndex === null || fromIndex === toIndex || fromIndex < 0 ||
        toIndex < 0 || fromIndex >= queue.length || toIndex >= queue.length) {
      return { queue, currentIndex: activeTrack ? queue.indexOf(activeTrack) : -1, changed: false };
    }
    const nextQueue = [...queue];
    const [track] = nextQueue.splice(fromIndex, 1);
    nextQueue.splice(toIndex, 0, track);
    return { queue: nextQueue, currentIndex: activeTrack ? nextQueue.indexOf(activeTrack) : -1, changed: true };
  }

  return { restore, append, removeAt, reorder };
}
