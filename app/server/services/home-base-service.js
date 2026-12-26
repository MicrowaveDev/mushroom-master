import { mapVersion, placementError, validHomeBase } from '../../shared/home-base/index.js';
import { getDb, query, withTransaction } from '../db.js';
import { getHomeFieldConfig } from './home-field-config.js';

export function homeBaseEnabled() {
  const { enabled, forceFallback, renderer } = getHomeFieldConfig();
  return enabled && !forceFallback && renderer === 'phaser' && process.env.HOME_BASE_PILOT === '1';
}

function fail(statusCode, message) {
  throw Object.assign(new Error(message), { statusCode });
}

export async function readHomeBase(playerId, client, shop) {
  if (!homeBaseEnabled()) fail(403, 'home_base_disabled');
  const { rows: [row] } = await query(
    `SELECT h.*, (SELECT SUM(mycelium) FROM player_mushrooms WHERE player_id = p.id) AS xp
     FROM players p LEFT JOIN player_home_state h ON h.player_id = p.id
     WHERE p.id = $1`, [playerId], client
  );
  if (!row) fail(403, 'home_base_unavailable');
  const level = Number(row.xp) >= 1 ? 1 : 0;
  const extras = shop && level ? { offer: await shop.offer(playerId, client) } : {};
  if (row.player_id === null) return { mapVersion, revision: 0, introduced: false, placements: [], level, ...extras };

  let placements;
  try {
    placements = JSON.parse(row.placements_json);
  } catch {
    fail(409, 'home_base_unreadable');
  }
  const state = {
    mapVersion: row.map_version, revision: row.revision, level, placements, ...extras,
    introduced: row.introduced === 1 ? true : row.introduced === 0 ? false : row.introduced
  };
  if (!validHomeBase(state) || state.revision < 1) fail(409, 'home_base_unreadable');
  return state;
}

export async function saveHomeBase(playerId, input, shop) {
  if (!homeBaseEnabled()) fail(403, 'home_base_disabled');
  if (input?.mapVersion !== mapVersion || Object.keys(input).length !== 4 ||
      !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0 ||
      typeof input.introduced !== 'boolean') fail(400, 'invalid_home_base');
  const reason = placementError(input.placements, null, shop?.id);
  if (reason) fail(400, reason);

  const { dialect } = await getDb();
  return withTransaction(async client => {
    // SQLite reserves the writer at BEGIN IMMEDIATE. In PostgreSQL lock the
    // existing owner, since on first save there is no plot row to lock yet.
    if (dialect === 'postgres') {
      await client.query('SELECT id FROM players WHERE id = $1 FOR UPDATE', [playerId]);
    }
    const current = await readHomeBase(playerId, client, shop);
    if (!current.level) fail(403, 'home_base_locked');
    if (shop && !current.offer?.owned && input.placements.some(p => p.objectId === shop.id)) {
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
      await client.query(
        `UPDATE player_home_state SET revision = $3, introduced = $4, placements_json = $5
         WHERE player_id = $1 AND map_version = $2`, values
      );
    }
    return { ...current, revision, introduced, placements: input.placements };
  });
}
