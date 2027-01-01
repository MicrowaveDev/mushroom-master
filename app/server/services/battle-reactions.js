import { REACTION_INPUT_MS } from '../../shared/battle-reaction-timing.js';
import { selectReaction } from '@microwavedev/backpack-game-core/modules/battle';
import { getDb, query } from '../db.js';
import { createId } from '../lib/utils.js';
import { withRunLock } from './ready-manager.js';

export const reactionsEnabled = () => (process.env.BATTLE_REACTIONS || '1') === '1';

// SQLite already reserves the writer in withTransaction. PostgreSQL needs
// the same lock order across ready, the sweeper and preparation mutations.
async function lockRow(client, sql, id) {
  const suffix = (await getDb()).dialect === 'postgres' ? ' FOR UPDATE' : '';
  await client.query(sql + suffix, [id]);
}

const lockRun = (client, id) => lockRow(client, 'SELECT id FROM game_runs WHERE id = $1', id);

export async function assertRoundEditable(client, gameRunId) {
  await lockRun(client, gameRunId);
  const pending = await client.query(
    'SELECT id FROM battle_reactions WHERE game_run_id = $1 AND expires_at IS NOT NULL', [gameRunId]
  );
  if (pending.rowCount) throw Object.assign(new Error('Battle reaction pending'), { status: 409 });
}

export async function pendingReaction(playerId, gameRunId) {
  if (!gameRunId) return null;
  const { rows } = await query(
    'SELECT id FROM battle_reactions WHERE game_run_id = $1 AND player_id = $2 AND expires_at IS NOT NULL',
    [gameRunId, playerId]
  );
  return rows.length ? { id: rows[0].id, gameRunId } : null;
}

async function saveHistory(client, playerId, history) {
  await client.query(
    `INSERT INTO player_reaction_history (player_id, history_json) VALUES ($1, $2)
     ON CONFLICT (player_id) DO UPDATE SET history_json = EXCLUDED.history_json`,
    [playerId, JSON.stringify(history)]
  );
}

export const reactionStore = {
  periodic: true,
  continueAfterTimeouts: true,
  spreadLongBattles: true,
  constantReactionTempo: true,
  enabled: reactionsEnabled,
  rated: true,
  openTimeoutMs: 120_000,
  answerTimeoutMs: REACTION_INPUT_MS + 250, // input window plus a bounded network allowance
  select: selectReaction,
  assertEditable: assertRoundEditable,

  async lockAndRead(client, gameRunId, playerId, reactionId, roundNumber) {
    await lockRun(client, gameRunId);
    const filter = reactionId ? 'id = $3' : roundNumber != null ? 'round_number = $3' : 'expires_at IS NOT NULL';
    const params = [gameRunId, playerId];
    if (reactionId || roundNumber != null) params.push(reactionId ?? roundNumber);
    const { rows } = await client.query(
      `SELECT state_json, result_json FROM battle_reactions WHERE game_run_id = $1 AND player_id = $2 AND ${filter}`,
      params
    );
    if (!rows.length) return null;
    const row = rows[0];
    return row.result_json ? { result: JSON.parse(row.result_json) } : { state: JSON.parse(row.state_json) };
  },

  async history(client, playerId) {
    // One deck across all of the player's simultaneous character runs.
    await lockRow(client, 'SELECT id FROM players WHERE id = $1', playerId);
    const { rows } = await client.query('SELECT history_json FROM player_reaction_history WHERE player_id = $1', [playerId]);
    return rows.length ? JSON.parse(rows[0].history_json) : {};
  },

  async create(client, gameRunId, playerId, round, state, history) {
    await client.query(
      `INSERT INTO battle_reactions (id, game_run_id, player_id, round_number, expires_at, state_json)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [state.id, gameRunId, playerId, round, state.openBy, JSON.stringify(state)]
    );
    await saveHistory(client, playerId, history);
  },

  async advance(client, playerId, state, history) {
    await reactionStore.open(client, state);
    await saveHistory(client, playerId, history);
  },

  async open(client, state) {
    await client.query('UPDATE battle_reactions SET expires_at = $2, state_json = $3 WHERE id = $1',
      [state.id, state.expiresAt ?? state.openBy, JSON.stringify(state)]);
  },

  async finish(client, gameRunId, playerId, round, id, result, state) {
    // Canonical events are stored once by recordBattle, including on retries.
    const { battle, ...receipt } = result;
    if (id) {
      // Keep aggregate-friendly timing and outcome only, discarding the
      // private draft and the sequence. Retries read the original receipt.
      const { kind, openBy, expiresAt, eventIndex, outcomes, schedule } = state;
      const now = Date.now();
      const summary = outcomes ? {
        schedule,
        windows: outcomes.some(hit => hit.eventIndex === eventIndex) ? outcomes
          : [...outcomes, { kind, eventIndex, outcome: 'automatic' }]
      } : {
        kind,
        outcome: battle.events[eventIndex]?.reaction ? 'success' : 'skipped',
        elapsedMs: Math.max(0, now - (openBy - reactionStore.openTimeoutMs)),
        responseMs: expiresAt == null ? null : Math.max(0, now - (expiresAt - reactionStore.answerTimeoutMs))
      };
      await client.query(
        'UPDATE battle_reactions SET expires_at = NULL, state_json = $3, result_json = $2 WHERE id = $1',
        [id, JSON.stringify(receipt), JSON.stringify(summary)]
      );
    } else {
      await client.query(
        `INSERT INTO battle_reactions (id, game_run_id, player_id, round_number, result_json)
         VALUES ($1, $2, $3, $4, $5)`,
        [createId('reaction'), gameRunId, playerId, round, JSON.stringify(receipt)]
      );
    }
  }
};

// Independent of SSE connections. Revalidate under both locks before settling.
// A failed request stays eligible for the next sweep, including after restart.
export async function sweepReactions(resolveRound, log) {
  const { rows } = await query(
    'SELECT id, game_run_id, player_id FROM battle_reactions WHERE expires_at <= $1 ORDER BY expires_at LIMIT 50',
    [reactionsEnabled() ? Date.now() : Number.MAX_SAFE_INTEGER]
  );
  for (const row of rows) {
    try {
      await withRunLock(row.game_run_id, () => resolveRound(row.player_id, row.game_run_id, {
        reactionId: row.id, action: 'resume'
      }));
    } catch (error) {
      log.error('Battle reaction recovery failed: ' + error.message);
    }
  }
}

let sweepTimer;
export function startReactionSweep(resolveRound, log) {
  if (sweepTimer) return;
  const tick = async () => {
    try {
      await sweepReactions(resolveRound, log);
    } catch (error) {
      log.error('Battle reaction sweep failed: ' + error.message);
    } finally {
      sweepTimer = setTimeout(tick, 1000);
      sweepTimer.unref();
    }
  };
  sweepTimer = setTimeout(tick, 0);
  sweepTimer.unref();
}
