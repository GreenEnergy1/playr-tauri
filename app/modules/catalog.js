export function buildLibraryTracks(files = [], toAudioUrl) {
  if (typeof toAudioUrl !== 'function') {
    throw new TypeError('buildLibraryTracks requires a file URL converter');
  }

  return files.map(file => ({
    name: file.name,
    path: file.path,
    url: toAudioUrl(file.path),
    title: file.title || file.name,
    artist: file.artist || '',
    album: file.album || '',
    durationSeconds: Number(file.durationSeconds) || 0
  }));
}
