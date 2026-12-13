import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { getDb, query } from '../../../app/server/db.js';
import { createApp } from '../../../app/server/create-app.js';
import { bootRun, createPlayer } from '../../../tests/game/helpers.js';
import { getWalletState, grantCurrencyForPlayer } from '../../../app/server/services/wallet-service.js';

const phase = process.argv[2];
const dir = fileURLToPath(new URL('./tmp/', import.meta.url));
assert.ok(['start', 'resume'].includes(phase));
assert.ok(!process.env.DATABASE_URL && !existsSync('.env'));
assert.equal(path.dirname(path.dirname(process.env.SQLITE_STORAGE)), dir.slice(0, -1));
assert.equal(existsSync(process.env.SQLITE_STORAGE), phase === 'resume');
// Initialize the disposable file before selecting the test-only application
// adapter. db.js normally uses :memory: for the node:test suite.
const { sequelize, dialect } = await getDb();
assert.equal(dialect, 'sqlite');
assert.equal(sequelize.__storagePath, process.env.SQLITE_STORAGE);
Object.assign(process.env, { NODE_ENV: 'test', HOME_FIELD_ENABLED: 'true', HOME_FIELD_FRAMES_ENABLED: 'true' });
const paid = 'frame.fixture_paid';
const app = await createApp({ testFrameCatalog: () => [
  { assetId: 'frame.base', access: 'default' },
  { assetId: paid, access: 'offer', price: 6, currencyCode: 'soft_coin' }
] });
const user = await createPlayer({ telegramId: 1010101 });
const playerId = user.player.id;
if (phase === 'start') await bootRun({ telegramId: 1010101 });
async function gameplay() {
  return {
    run: (await query('SELECT * FROM game_run_players WHERE player_id = $1', [playerId])).rows,
    heroes: (await query('SELECT * FROM player_mushrooms WHERE player_id = $1 ORDER BY mushroom_id', [playerId])).rows
  };
}
const before = await gameplay();
assert.equal(before.run.length, 1);
assert.ok(before.heroes.length > 0);
const server = createServer((req, res) => {
  if (phase === 'start' && req.url.endsWith('/purchase')) {
    // Express receives a committed success. Hold response until client timeout.
    const end = res.end;
    res.end = function (...args) {
      assert.equal(res.statusCode, 200);
      console.log('committed 200 held for timeout');
      setTimeout(() => end.apply(this, args), 1000);
      return this;
    };
  }
  app(req, res);
});
server.listen(4612, '127.0.0.1');
await once(server, 'listening');
async function call(endpoint, body, signal) {
  const response = await fetch('http://127.0.0.1:4612/api/assets/' + endpoint, {
    method: body ? 'POST' : 'GET', signal,
    headers: { 'X-Session-Key': user.session.sessionKey, 'Idempotency-Key': 'disk-intent', 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  assert.equal(response.status, 200);
  return (await response.json()).data;
}
try {
  const profile = await call('frames');
  const { offerVersion, owned } = profile.items[1];
  assert.equal(profile.selectedId, 'frame.base');
  if (phase === 'start') {
    assert.equal(owned, false);
    await grantCurrencyForPlayer({ playerId, amount: 16, reason: 'test_wallet_grant', sourceType: 'test' });
    await assert.rejects(call(paid + '/purchase', { offerVersion }, AbortSignal.timeout(500)), { name: 'TimeoutError' });
    assert.equal((await call('frames')).items[1].owned, true);
  } else {
    assert.equal(owned, true);
    assert.equal((await getWalletState(playerId)).balance, 10);
    const retry = await call(paid + '/purchase', { offerVersion });
    assert.equal(retry.purchase.alreadyOwned, true);
    await call(paid + '/equip', {});
    assert.equal((await call('frames')).selectedId, paid);
  }
  const ledger = await query("SELECT delta FROM player_wallet_transactions WHERE reason = 'asset_purchase'");
  assert.deepEqual(ledger.rows, [{ delta: -6 }]);
  assert.equal((await query("SELECT * FROM player_asset_instances WHERE asset_id = $1", [paid])).rowCount, 1);
  assert.equal((await getWalletState(playerId)).balance, 10);
  assert.deepEqual(await gameplay(), before);
  console.log('PASS', phase, 'balance 10, one debit -6, one grant, unchanged active run and heroes');
} finally {
  server.close();
  server.closeAllConnections();
  await sequelize.close();
}
