// Only the local Playwright worker imports this single-item simulator.
import path from 'node:path';
import { repoRoot } from '../../../app/shared/repo-root.js';
import { getDb, query, withTransaction } from '../../../app/server/db.js';
import { readHomeBase } from '../../../app/server/services/home-base-service.js';
import { WALLET_CURRENCY_CODE, spendCurrency, withWalletMutationLock } from '../../../app/server/services/wallet-service.js';
import { createId, nowIso } from '../../../app/server/lib/utils.js';

const id = 'oyster_bench';
const price = 5;
export const endpoint = '/api/local-tests/estate';
export function isolated() {
  const env = process.env;
  return env.NODE_ENV === 'test-sqlite' && env.DATABASE_URL === '' &&
    [['23810', '23910'], ['23818', '23918']].some(([back, front]) =>
      env.PLAYWRIGHT_TEST_BACKEND_PORT === back && env.PLAYWRIGHT_TEST_FRONTEND_PORT === front &&
      env.SQLITE_STORAGE === 'tmp/playwright-e2e-' + back + '.sqlite');
}
function refuse(statusCode) {
  throw Object.assign(new Error('estate_test_unavailable'), { statusCode });
}
async function guard() {
  if (!isolated()) refuse(403);
  const db = await getDb();
  if (db.dialect !== 'sqlite' || db.sequelize.options.storage !== path.resolve(repoRoot, process.env.SQLITE_STORAGE)) refuse(403);
}

async function inventory(playerId, client) {
  await guard();
  const { rows } = await query(
    `SELECT w.balance, a.status FROM player_wallet_balances w
     LEFT JOIN player_asset_instances a ON a.player_id=w.player_id AND a.asset_id=$2
     WHERE w.player_id=$1 AND w.currency_code=$3`, [playerId, id, WALLET_CURRENCY_CODE], client
  );
  if (rows.length !== 1 || ![null, 'active'].includes(rows[0].status)) refuse(409);
  const owned = rows[0].status === 'active' ? [id] : [];
  return { owned, offer: { id, price, owned: owned.includes(id), balance: rows[0].balance } };
}

async function buy(playerId, body) {
  await guard();
  if (body?.id !== id || body.price !== price || Object.keys(body).length !== 2) refuse(400);
  return withWalletMutationLock(playerId, () => withTransaction(async client => {
    const base = await readHomeBase(playerId, client, simulator);
    if (!base.level) refuse(403);
    if (base.offer.owned) return base;
    await spendCurrency(client, {
      playerId, amount: price, reason: 'estate_simulation', sourceType: 'test',
      sourceId: id, idempotencyKey: 'estate:' + playerId + ':' + id
    });
    await client.query(
      `INSERT INTO player_asset_instances
       (id, player_id, asset_id, acquisition_source, acquisition_source_id, status, acquired_at, metadata_json)
       VALUES ($1,$2,$3,'test',$3,'active',$4,'{}')`, [createId('asset'), playerId, id, nowIso()]
    );
    return readHomeBase(playerId, client, simulator);
  }));
}

export const simulator = {
  inventory,
  mount(app, auth, route) {
    if (!isolated()) refuse(403);
    app.post(endpoint, auth, route(async (req, res) => {
      res.json({ success: true, data: await buy(req.user.id, req.body) });
    }));
  }
};
