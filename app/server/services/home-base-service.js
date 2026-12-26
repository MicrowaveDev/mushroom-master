import { catalog, mapVersion, placementError, validHomeBase } from '../../shared/home-base/index.js';
import { getDb, query, withTransaction } from '../db.js';
import { getHomeFieldConfig } from './home-field-config.js';

export function homeBaseEnabled() {
  const { enabled, forceFallback, renderer } = getHomeFieldConfig();
  return enabled && !forceFallback && renderer === 'phaser' && process.env.HOME_BASE_PILOT === '1';
}

function fail(statusCode, message) {
  throw Object.assign(new Error(message), { statusCode });
}

// Keep the old 4×2 positions in the first four columns of the north wing.
// Verify the old bounds and the third house column before shrinking it.
// Normal v2 validation still checks shape, ownership, counts and overlaps.
function fromV1(placements) {
  if (!Array.isArray(placements) || placements.length > 3 || placements.some(p =>
    !Number.isInteger(p?.col) || !Number.isInteger(p?.row) ||
    p.col < 0 || p.col > 3 || p.row < 0 || p.row > 1)) return null;
  const house = placements.find(p => p.objectId === 'mushroom_house');
  if (house && (house.col > 1 || house.row !== 0 ||
      placements.some(p => p !== house && p.col === house.col + 2))) return null;
  return placements.map(p => ({ ...p, col: p.col + 6 }));
}

export async function readHomeBase(playerId, client, shop) {
  const { state } = await loadHomeBase(playerId, client, shop);
  return state;
}

async function loadHomeBase(playerId, client, shop) {
  if (!homeBaseEnabled()) fail(403, 'home_base_disabled');
  const { rows: [row] } = await query(
    `SELECT h.*, (SELECT SUM(mycelium) FROM player_mushrooms WHERE player_id = p.id) AS xp
     FROM players p LEFT JOIN player_home_state h ON h.player_id = p.id
     WHERE p.id = $1`, [playerId], client
  );
  if (!row) fail(403, 'home_base_unavailable');
  const level = Number(row.xp) >= 1 ? 1 : 0;
  const extras = shop && level ? await shop.inventory(playerId, client) : {};
  if (row.player_id === null) {
    return { state: { mapVersion, revision: 0, introduced: false, placements: [], level, ...extras } };
  }

  let placements;
  try {
    placements = JSON.parse(row.placements_json);
  } catch {
    fail(409, 'home_base_unreadable');
  }
  const legacy = row.map_version === 1;
  const state = {
    mapVersion: legacy ? mapVersion : row.map_version, revision: row.revision, level, ...extras,
    placements: legacy ? fromV1(placements) : placements,
    introduced: row.introduced === 1 ? true : row.introduced === 0 ? false : row.introduced
  };
  if (!validHomeBase(state) || state.revision < 1) fail(409, 'home_base_unreadable');
  // GET and bootstrap only project. Preserve the exact old JSON, revision
  // and tutorial flag in the same transaction as the first confirmed edit.
  const backup = legacy ? JSON.stringify({
    revision: row.revision, introduced: state.introduced, placements_json: row.placements_json
  }) : null;
  return { state, backup };
}

export async function saveHomeBase(playerId, input, shop) {
  if (!homeBaseEnabled()) fail(403, 'home_base_disabled');
  if (input?.mapVersion !== mapVersion || Object.keys(input).length !== 4 ||
      !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0 ||
      typeof input.introduced !== 'boolean') fail(400, 'invalid_home_base');
  // Validate shape before opening a transaction. The catalog is only the
  // upper bound here. Check actual ownership under the player lock below.
  const reason = placementError(input.placements, null, shop ? Object.keys(catalog) : []);
  if (reason) fail(400, reason);

  const { dialect } = await getDb();
  return withTransaction(async client => {
    // SQLite reserves the writer at BEGIN IMMEDIATE. In PostgreSQL lock the
    // existing owner, since on first save there is no plot row to lock yet.
    if (dialect === 'postgres') {
      await client.query('SELECT id FROM players WHERE id = $1 FOR UPDATE', [playerId]);
    }
    const { state: current, backup } = await loadHomeBase(playerId, client, shop);
    if (!current.level) fail(403, 'home_base_locked');
    if (placementError(input.placements, null, current.owned)) {
      fail(403, 'home_base_unowned');
    }
    if (input.expectedRevision !== current.revision) fail(409, 'home_base_conflict');

    const revision = current.revision + 1;
    const introduced = current.introduced || input.introduced || input.placements.length > 0;
    const values = [playerId, mapVersion, revision, introduced, JSON.stringify(input.placements)];
    if (current.revision === 0) {
      await client.query(
        `INSERT INTO player_home_state (player_id, map_version, revision, introduced, placements_json)
         VALUES ($1, $2, $3, $4, $5)`, values
      );
    } else {
      const { rows } = await client.query(
        `UPDATE player_home_state SET map_version = $2, revision = $3, introduced = $4,
         placements_json = $5, v1_backup_json = COALESCE($6, v1_backup_json)
         WHERE player_id = $1 AND map_version = $7 AND revision = $8 RETURNING revision`,
        [...values, backup, backup ? 1 : mapVersion, current.revision]
      );
      if (rows[0]?.revision !== revision) fail(409, 'home_base_conflict');
    }
    return { ...current, revision, introduced, placements: input.placements };
  });
}
