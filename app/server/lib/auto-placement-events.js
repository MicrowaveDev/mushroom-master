import { query } from '../db.js';

const outcomes = new Set(['confirmed', 'unchanged', 'no_space', 'locked', 'blocked', 'not_sent',
  'http_error', 'network_error', 'unconfirmed', 'client_error']);

// Never echo the board into the HTTP or application log. Only the two
// diagnostic event types participate in expiry. Season events are independent.
export function autoPlacementDetail(event, detail) {
  if (event !== 'auto_start' && event !== 'auto_result') return null;
  const { attemptId, source, round } = detail;
  if (typeof attemptId !== 'string' || !/^[a-z0-9-]{8,48}$/i.test(attemptId) ||
      !['menu', 'footer'].includes(source) || !Number.isSafeInteger(round)) return false;
  const common = { attemptId, source, round };
  if (event === 'auto_result') {
    if (!outcomes.has(detail.outcome)) return false;
    const result = { ...common, outcome: detail.outcome };
    for (const key of ['status', 'x', 'y', 'rotated']) {
      if (Number.isSafeInteger(detail[key])) result[key] = detail[key];
    }
    return result;
  }
  const { rows, selected } = detail;
  if (!Array.isArray(rows) || rows.length > 256 || !Number.isInteger(selected) ||
      selected < -1 || selected >= rows.length || !rows.every(row =>
        Array.isArray(row) && row.length === 7 && typeof row[0] === 'string' &&
        /^[a-z0-9_]{1,80}$/.test(row[0]) && row.slice(1).every(Number.isSafeInteger))) return false;
  return { ...common, rows, selected, truncated: detail.truncated === true };
}

export function pruneAutoPlacementEvents(now = Date.now()) {
  const cutoff = new Date(now - 14 * 86400000).toISOString();
  return query("DELETE FROM client_events WHERE event IN ('auto_start', 'auto_result') AND created_at < $1", [cutoff]);
}
