import { fieldMode } from '../eligibility.js';
import { validHomeBase } from '../../../../app/shared/home-base/index.js';
import { createMushroomGameApiClient } from '../../api.js';

export function unlocked(bootstrap, flags) {
  const { activeCharacterId, homeField, homeBase } = bootstrap;
  return !!activeCharacterId && homeField?.enabled === true && fieldMode(bootstrap, flags) === 'field' &&
    validHomeBase(homeBase) && homeBase.level === 1;
}

export function change(base, placements, introduced = base.introduced) {
  return { mapVersion: base.mapVersion, expectedRevision: base.revision, introduced, placements };
}

export function reconcile(sent, state) {
  if (!validHomeBase(state) || state.level !== 1) return 'closed';
  if ((!sent.introduced || state.introduced) && sent.placements.length === state.placements.length &&
      sent.placements.every(p => state.placements.some(q =>
        p.objectId === q.objectId && p.col === q.col && p.row === q.row))) return 'saved';
  return state.revision === sent.expectedRevision ? 'retry' : 'conflict';
}

// The same draft can be checked again after a failed read. Never replay a
// write automatically, even if its response disappeared after commit.
export async function saveBase(sessionKey, sent, verifyOnly = false) {
  const client = createMushroomGameApiClient(sessionKey);
  async function send(body) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const state = await client.request('/api/home-base', {
        method: body ? 'PUT' : 'GET', body, signal: controller.signal
      });
      return { result: reconcile(sent, state), state };
    } catch (error) {
      if ([401, 403, 404].includes(error.status) || error.payload?.error === 'home_base_unreadable') {
        return { result: 'closed' };
      }
      if (error.status === 400) return { result: 'invalid' };
      return { result: 'check' };
    } finally {
      clearTimeout(timer);
    }
  }
  if (verifyOnly) return send();
  const response = await send(sent);
  return response.result === 'check' ? send() : response;
}
