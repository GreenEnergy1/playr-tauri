export function buildFolderTree(tracks = []) {
  const root = { name: '', path: '', folders: new Map(), tracks: [] };

  for (const track of tracks) {
    const segments = String(track.name || '').split('/').filter(Boolean);
    const fileName = segments.pop() || track.title || 'Untitled track';
    let node = root;
    let currentPath = '';

    for (const segment of segments) {
      currentPath = currentPath ? `${currentPath}/${segment}` : segment;
      if (!node.folders.has(segment)) {
        node.folders.set(segment, {
          name: segment,
          path: currentPath,
          folders: new Map(),
          tracks: []
        });
      }
      node = node.folders.get(segment);
    }

    node.tracks.push({ track, fileName });
  }

  return root;
}
