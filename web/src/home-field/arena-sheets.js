// Register only reviewed orientations here. Five 128px cells, foot line y=124:
// idle, wind-up, contact, guard, recoil. A side never implies a CSS mirror.
const poses = ['idle', 'wind', 'contact', 'guard', 'recoil'];

export async function loadArenaSheets(snapshots) {
  // Field admission belongs to the caller. Bound both the lazy chunk and PNGs.
  let timer;
  try {
    return await Promise.race([
      decodePair(snapshots),
      new Promise(resolve => { timer = setTimeout(() => resolve(null), 1200); })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function decodePair(snapshots) {
  try {
    const { default: sheets } = await import('./duel/sheets.js');
    const pair = {};
    for (const side of ['left', 'right']) {
      const snapshot = snapshots[side];
      const id = snapshot.characterId ?? snapshot.mushroomId;
      if (typeof id !== 'string' || (snapshot.mushroomId != null && snapshot.mushroomId !== id)) return null;
      const look = snapshot.portraitId ?? snapshot.activePortrait;
      if (typeof look !== 'string' || (snapshot.activePortrait != null && snapshot.activePortrait !== look)) return null;
      const sheet = sheets[id]?.[look]?.[side];
      if (!sheet) return null;
      pair[side] = { ...sheet };
    }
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

// The replay never waits for optional ending art. Update only this battle's
// copies. On a missing or invalid strip the combat idle remains available.
export async function prepareFinalPose(sheet) {
  if (!sheet.finals) return;
  const image = new Image();
  image.src = sheet.finals;
  try {
    await image.decode();
    sheet.finalReady = image.naturalWidth === 384 && image.naturalHeight === 128;
  } catch {
    sheet.finalReady = false;
  }
}
