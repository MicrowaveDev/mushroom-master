import { replayPortraitConfigByMushroom } from '../replay-portrait-config.js';

// Register only reviewed orientations here. Five 256px cells, foot line y=248:
// idle, wind-up, contact, guard, recoil. A side never implies a CSS mirror.
const cellSize = 256;
const poses = ['idle', 'wind', 'contact', 'guard', 'recoil'];

export async function loadArenaSheets(snapshots) {
  // Field admission belongs to the caller. Bound both the lazy chunk and WebPs.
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

export function arenaSheetFor(sheets, snapshot, side) {
  const id = snapshot?.characterId ?? snapshot?.mushroomId;
  if (typeof id !== 'string' || (snapshot.mushroomId != null && snapshot.mushroomId !== id)) return null;
  const look = snapshot.portraitId ?? snapshot.activePortrait;
  if (typeof look !== 'string' || (snapshot.activePortrait != null && snapshot.activePortrait !== look)) return null;
  if (!Object.hasOwn(replayPortraitConfigByMushroom, id) ||
      !Object.hasOwn(replayPortraitConfigByMushroom[id], look)) return null;
  // Only a missing registration can use the base drawing. Decode errors
  // on a registered orientation still invalidate the whole pair.
  const views = sheets[id]?.[look];
  return views && Object.hasOwn(views, side) ? views[side] : sheets[id]?.default?.[side];
}

async function decodePair(snapshots) {
  try {
    const { default: sheets } = await import('./duel/sheets.js');
    const pair = {};
    for (const side of ['left', 'right']) {
      const sheet = arenaSheetFor(sheets, snapshots[side], side);
      if (!sheet?.src) return null;
      pair[side] = { ...sheet };
    }
    await Promise.all(Object.values(pair).map(async sheet => {
      const image = new Image();
      image.src = sheet.src;
      await image.decode();
      if (image.naturalWidth !== poses.length * cellSize || image.naturalHeight !== cellSize) {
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
    sheet.finalReady = image.naturalWidth === 3 * cellSize && image.naturalHeight === cellSize;
  } catch {
    sheet.finalReady = false;
  }
}
