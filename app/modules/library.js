export function createLibraryController() {
  let activeView = 'queue';
  let searchQuery = '';

  function getFilteredTracks(tracks = []) {
    if (!searchQuery) return tracks;
    return tracks.filter(track =>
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

  function getFilteredRadioStations(stations = []) {
    if (!searchQuery) return stations;
    return stations.filter(station =>
      station.name.toLowerCase().includes(searchQuery) ||
      station.url.toLowerCase().includes(searchQuery)
    );
  }

  function getScopedTracks(tracks, view, label) {
    const key = view === 'artists' ? 'artist' : 'album';
    const fallback = view === 'artists' ? 'Unknown artist' : 'Unknown album';
    return getFilteredTracks(tracks).filter(track =>
      ((track[key] || fallback).trim() || fallback) === label
    );
  }

  return {
    get activeView() { return activeView; },
    get searchQuery() { return searchQuery; },
    setView(view) { activeView = view; },
    setSearchQuery(value) { searchQuery = String(value || '').trim().toLowerCase(); },
    getFilteredTracks,
    groupTracks,
    getFilteredRadioStations,
    getScopedTracks
  };
}
