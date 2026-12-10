export function createRadioController({ invoke, onChange = () => {} }) {
  let stations = [];
  let searchResults = [];
  let searchFilters = { query: '', country: '', state: '', language: '' };
  let isSearching = false;

  function notify() {
    onChange({
      stations,
      searchResults,
      searchFilters: { ...searchFilters },
      isSearching
    });
  }

  async function persist() {
    stations = await invoke('save_radio_stations', { stations });
    notify();
    return stations;
  }

  async function load() {
    stations = await invoke('load_radio_stations');
    notify();
    return stations;
  }

  function stationToTrack(station) {
    return {
      name: station.name,
      title: station.name,
      artist: [station.state, station.country].filter(Boolean).join(', ') || station.language || 'Radio stream',
      album: '',
      url: station.url,
      stationUrl: station.url,
      artwork: station.imageUrl || '',
      isRadio: true
    };
  }

  function stationSubtitle(station) {
    const location = [station.state, station.country || station.countryCode].filter(Boolean).join(', ');
    const details = [
      station.language,
      station.codec,
      station.bitrate ? `${station.bitrate} kbps` : ''
    ].filter(Boolean).join(' - ');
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

  async function addStation(station) {
    if (!station?.name?.trim() || !station?.url?.trim()) {
      throw new Error('Station name and stream URL are required');
    }
    const normalized = { ...station, name: station.name.trim(), url: station.url.trim() };
    if (!/^https?:\/\//i.test(normalized.url)) {
      throw new Error('Stream URL must start with http:// or https://');
    }

    const index = stations.findIndex(item => item.url === normalized.url);
    if (index >= 0) stations[index] = { ...stations[index], ...normalized };
    else stations.push(normalized);
    await persist();
    return normalized;
  }

  async function addSearchResult(result) {
    if (!result) return null;
    return addStation(searchResultToStation(result));
  }

  async function removeStation(url) {
    const removed = stations.find(station => station.url === url) || null;
    stations = stations.filter(station => station.url !== url);
    await persist();
    return removed;
  }

  async function search(filters) {
    searchFilters = {
      query: String(filters.query || '').trim(),
      country: String(filters.country || '').trim(),
      state: String(filters.state || '').trim(),
      language: String(filters.language || '').trim()
    };
    if (!Object.values(searchFilters).some(Boolean)) {
      throw new Error('Add at least one search filter');
    }

    isSearching = true;
    searchResults = [];
    notify();
    try {
      searchResults = await invoke('search_radio_stations', { filters: searchFilters });
      return searchResults;
    } catch (error) {
      searchResults = [];
      throw error;
    } finally {
      isSearching = false;
      notify();
    }
  }

  return {
    get stations() { return stations; },
    get searchResults() { return searchResults; },
    get searchFilters() { return { ...searchFilters }; },
    get isSearching() { return isSearching; },
    load,
    addStation,
    addSearchResult,
    removeStation,
    search,
    stationToTrack,
    stationSubtitle,
    searchResultToStation
  };
}
