import {
  createProfileRuntimeService,
  shapeAuthUserProfile
} from '@microwavedev/backpack-game-core/modules/auth';
import {
  loginWithDevSession,
  loginWithTelegram,
  loginWithWebSession
} from '../auth.js';
import { getBootstrap } from './game-service.js';
import { loginWithGoogle } from '../google-auth.js';
import {
  getPlayerState,
  selectActiveMushroom,
  updateSettings
} from './player-service.js';

// Keep optional cosmetics out of combat snapshots and off the login critical
// path when disabled. Both reads use the same app-scoped catalog as /assets.
async function withFrames(read, { playerId, profileFrames }) {
  const data = await read(playerId);
  if (!profileFrames?.enabled()) return data;
  try {
    return { ...data, windowFrames: await profileFrames.getState(playerId) };
  } catch {
    // A failed cosmetic read must never lock a player out.
    console.warn('window_frames_read_failed');
    return data;
  }
}

export const profileRuntimeService = createProfileRuntimeService({
  loginProviders: {
    google: (payload) => loginWithGoogle(payload),
    dev: (payload) => loginWithDevSession(payload),
    telegram: ({ initData, botToken }) => loginWithTelegram(initData, botToken),
    web: (payload) => loginWithWebSession(payload)
  },
  adapters: {
    getBootstrap: context => withFrames(getBootstrap, context),
    getProfile: context => withFrames(getPlayerState, context),
    setActiveCharacter: ({ playerId, characterId }) => selectActiveMushroom(playerId, characterId),
    updateSettings: ({ playerId, settings }) => updateSettings(playerId, settings)
  },
  presentPlayer: shapeAuthUserProfile,
  tokenField: 'sessionKey',
  userField: 'user'
});
