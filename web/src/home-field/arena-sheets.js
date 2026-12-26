// Register only reviewed orientations here. Five 128px cells, foot line y=124:
// idle, wind-up, contact, guard, recoil. A side never implies a CSS mirror.
const approved = {};
const poses = ['idle', 'wind', 'contact', 'guard', 'recoil'];

export async function loadArenaSheets(snapshots) {
  const sheets = import.meta.env?.MODE === 'home-field-test'
    ? window.__arenaTestSheets || approved : approved;
  const pair = {};
  for (const side of ['left', 'right']) {
    const snapshot = snapshots[side];
    const id = snapshot.characterId || snapshot.mushroomId;
    const look = snapshot.portraitId || snapshot.activePortrait || 'default';
    const sheet = sheets[id]?.[look]?.[side];
    if (!sheet) return null;
    pair[side] = sheet;
  }
  try {
    await Promise.all(Object.values(pair).map(async sheet => {
      const image = new Image();
      image.src = sheet.src;
      await image.decode();
      if (image.naturalWidth !== poses.length * 128 || image.naturalHeight !== 128) {
        throw new Error('Invalid arena sheet dimensions');
      }
    }));
    return pair;
  } catch {
    return null;
  }
}
