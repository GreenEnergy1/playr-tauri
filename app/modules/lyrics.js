export function createLyricsController({
  audio,
  invoke,
  lyricsContent,
  lyricsStatus,
  escapeHtml,
  getCurrentTrack,
  isRadioTrack
}) {
  let currentLyrics = [];
  let activeLyricIndex = -1;
  let lyricsTrackPath = '';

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

  return { clearTrackLyrics, loadTrackLyrics, syncLyricsToPlayback };
}
