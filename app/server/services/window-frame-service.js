import { createWindowFrameService } from '@microwavedev/backpack-game-core/modules/assets';
import { getDb, query, withTransaction } from '../db.js';
import { createId, nowIso } from '../lib/utils.js';
import { getHomeFieldConfig } from './home-field-config.js';
import { spendCurrency, withWalletMutationLock } from './wallet-service.js';

const frames = [
  { assetId: 'frame.mushroom_edge', access: 'default' },
  { assetId: 'frame.mycelium', access: 'preview' },
  { assetId: 'frame.amber_leaves', access: 'preview' }
];

function unavailable() {
  return Object.assign(new Error('Frame unavailable'), { statusCode: 403 });
}

async function snapshot(client, playerId, catalog) {
  const equipped = await client.query(
    `SELECT * FROM player_equipped_assets
     WHERE player_id = $1 AND slot = 'window_frame' AND target_type = 'profile' AND target_id = 'self'`,
    [playerId]
  );
  const instances = await client.query(
    `SELECT * FROM player_asset_instances
     WHERE player_id = $1 AND status = 'active' AND asset_id LIKE 'frame.%'`,
    [playerId]
  );
  return { catalog, equipped: equipped.rows, instances: instances.rows };
}

async function grant(client, input) {
  await client.query(
    `INSERT INTO player_asset_instances
     (id, player_id, asset_id, acquisition_source, acquisition_source_id, status, acquired_at, metadata_json)
     VALUES ($1, $2, $3, $4, $5, 'active', $6, $7)`,
    [createId('asset'), input.playerId, input.assetId, input.acquisitionSource,
      input.acquisitionSourceId, nowIso(), JSON.stringify(input.metadata)]
  );
}

async function setEquipment(client, input) {
  await client.query(
    `INSERT INTO player_equipped_assets
     (id, player_id, slot, target_type, target_id, asset_instance_id, asset_id, equipped_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (player_id, slot, target_type, (COALESCE(target_id, '')))
     DO UPDATE SET asset_instance_id = excluded.asset_instance_id,
                   asset_id = excluded.asset_id, equipped_at = excluded.equipped_at`,
    [createId('equip'), input.playerId, input.slot, input.targetType, input.targetId,
      input.assetInstanceId, input.assetId, nowIso()]
  );
}

export function createProfileFrames(testCatalog) {
  function enabled() {
    const { enabled, forceFallback } = getHomeFieldConfig();
    return enabled && !forceFallback && process.env.HOME_FIELD_FRAMES_ENABLED === 'true';
  }

  function catalog() {
    if (!enabled()) throw unavailable();
    if (testCatalog && process.env.NODE_ENV === 'test') return testCatalog();
    return frames;
  }

  const service = createWindowFrameService({
    read: playerId => snapshot({ query }, playerId, catalog()),
    atomic: (playerId, work) => withWalletMutationLock(playerId, () => withTransaction(async client => {
      // SQLite reserves the writer with BEGIN IMMEDIATE. Across PostgreSQL
      // workers, serialize on the player before reading grants or the offer.
      if ((await getDb()).dialect === 'postgres') {
        await client.query('SELECT id FROM players WHERE id = $1 FOR UPDATE', [playerId]);
      }
      return work({
        snapshot: await snapshot(client, playerId, catalog()),
        spend: input => spendCurrency(client, input),
        grant: input => grant(client, input),
        setEquipment: input => setEquipment(client, input)
      });
    }))
  });

  return {
    enabled,
    getState: service.getState,
    equip: service.equip,
    async acquire(playerId, assetId, request) {
      // No purchase or free claim endpoint for the pilot, including the default.
      if (!testCatalog || process.env.NODE_ENV !== 'test') throw unavailable();
      return service.acquire(playerId, assetId, request);
    }
  };
}
