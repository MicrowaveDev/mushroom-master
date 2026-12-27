import { characterId } from '../lib/morra.js';
import { createMushroomPlayerServicePort } from '@microwavedev/backpack-game-core/server/ports/mushroom/gameplay';
import { getDb, query, withTransaction } from '../db.js';
import {
  getMushroomById,
  getTier,
  mushrooms,
  STARTER_PRESET_VARIANTS
} from '../game-data.js';
import {
  computeCharacterLevel,
  createId,
  nowIso
} from '../lib/utils.js';
import { getSeasonLevel } from '../../shared/season-levels.js';
import { createBotGhostSnapshot } from './bot-loadout.js';
import {
  equipPortrait,
  getPlayerCosmeticState,
  getRuntimeAssetCatalog,
  getRuntimePortraitVariantsForResponse,
  parsePortraitAssetId,
  shapePortraitVariantsForCharacter
} from './asset-service.js';
import { getWalletState } from './wallet-service.js';

const playerServiceOptions = {
  query,
  withTransaction,
  getMushroomById,
  getTier,
  mushrooms,
  starterPresetVariants: STARTER_PRESET_VARIANTS,
  computeCharacterLevel,
  createId,
  nowIso,
  getSeasonLevel,
  createBotGhostSnapshot,
  equipPortrait,
  getPlayerCosmeticState,
  getRuntimeAssetCatalog,
  getRuntimePortraitVariantsForResponse,
  parsePortraitAssetId,
  shapePortraitVariantsForCharacter,
  getWalletState,
  createChallengeRun: async (challengerId, inviteeId, challengeId) => {
    // Mushroom §1-G allows parallel solo runs across heroes. Recheck both
    // accounts after the invitation, independent of the currently selected hero.
    const active = await query(
      'SELECT 1 FROM game_run_players WHERE player_id IN ($1, $2) AND is_active = 1 LIMIT 1',
      [challengerId, inviteeId]
    );
    if (active.rowCount) throw new Error('A player already has an active game run');
    const { createChallengeRun } = await import('./run-service.js');
    return createChallengeRun(challengerId, inviteeId, challengeId);
  }
};
const playerServicePort = createMushroomPlayerServicePort(playerServiceOptions);

async function withInvitationTransaction(work) {
  const { dialect } = await getDb();
  return withTransaction(client => {
    const port = createMushroomPlayerServicePort({
      ...playerServiceOptions,
      query: client.query,
      withTransaction: callback => callback(client)
    });
    return work(port, client, dialect === 'postgres' ? ' FOR UPDATE' : '');
  });
}

export function createRunChallenge(playerId, inviteePlayerId) {
  return withInvitationTransaction(async (port, client, lock) => {
    // Serialize both directions on the friendship. SQLite already uses BEGIN IMMEDIATE.
    if (lock) {
      const friendship = await client.query(
        `SELECT id FROM friendships WHERE player_low_id = $1 AND player_high_id = $2${lock}`,
        [playerId, inviteePlayerId].sort()
      );
      if (!friendship.rowCount) throw new Error('You can only challenge friends');
    }
    // Keep the port's error precedence. A conflict rolls back the uncommitted insert.
    const challenge = await port.createRunChallenge(playerId, inviteePlayerId);
    const incoming = await client.query(
      `SELECT 1 FROM friend_challenges
       WHERE challenger_player_id = $1 AND invitee_player_id = $2
         AND challenge_type = 'run' AND status = 'pending' AND expires_at > $3 LIMIT 1`,
      [inviteePlayerId, playerId, challenge.createdAt]
    );
    if (incoming.rowCount) throw new Error('You already have a pending challenge from this player');
    return challenge;
  });
}

export function declineFriendChallenge(challengeId, playerId) {
  return withInvitationTransaction(async (port, client, lock) => {
    const pending = await client.query(
      `SELECT expires_at FROM friend_challenges
       WHERE id = $1 AND invitee_player_id = $2 AND status = 'pending'${lock}`,
      [challengeId, playerId]
    );
    const expiresAt = pending.rows[0]?.expires_at;
    if (expiresAt && new Date(expiresAt) <= new Date()) throw new Error('Challenge has expired');
    return port.declineFriendChallenge(challengeId, playerId);
  });
}

export const {
  acceptFriendChallenge,
  addFriendByCode,
  getFriendChallenge,
  getFriends,
  getInventoryReviewSamples,
  getLeaderboard,
  getPlayerState,
  saveLocalTestRun,
  switchPortrait,
  switchPreset,
  updateSettings
} = playerServicePort;

export function selectActiveMushroom(playerId, id) {
  return playerServicePort.selectActiveMushroom(playerId, characterId(id));
}

// Field inbox projection. Never return invitation tokens or an opponent's run data.
export async function getChallengeInbox(playerId) {
  const pending = await query(
    `SELECT c.id, c.invitee_player_id, c.expires_at, p.id AS opponent_id, p.name,
            EXISTS (SELECT 1 FROM game_run_players WHERE player_id = p.id AND is_active = 1) AS busy
     FROM friend_challenges c
     JOIN players p ON p.id = CASE WHEN c.invitee_player_id = $1
       THEN c.challenger_player_id ELSE c.invitee_player_id END
     WHERE (c.challenger_player_id = $1 OR c.invitee_player_id = $1)
       AND c.challenge_type = 'run' AND c.status = 'pending' AND c.expires_at > $2
     ORDER BY c.created_at DESC`, [playerId, nowIso()]
  );
  const active = await query(
    `SELECT r.id, r.mode FROM game_run_players p JOIN game_runs r ON r.id = p.game_run_id
     WHERE p.player_id = $1 AND p.is_active = 1`, [playerId]
  );
  return {
    active: active.rows.length > 0,
    challengeRunId: active.rows.find(row => row.mode === 'challenge')?.id || null,
    invitations: pending.rows.map(row => ({
      id: row.id, incoming: row.invitee_player_id === playerId, expiresAt: row.expires_at,
      opponentId: row.opponent_id, name: row.name, busy: Boolean(row.busy)
    }))
  };
}
