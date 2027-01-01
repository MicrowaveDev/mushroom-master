import { captureScreenshot } from './screenshot-capture.js';

/**
 * Shared helpers for Playwright E2E specs.
 *
 * All four spec files (solo-run, challenge-run, coverage-gaps, screenshots)
 * duplicated these functions. Centralising them here prevents drift and
 * makes the test-setup boilerplate a one-liner.
 */

export async function resetDevDb(request) {
  const response = await request.post('/api/dev/reset', { data: {} });
  const json = await response.json();
  if (!json.success) throw new Error(`dev reset failed: ${JSON.stringify(json)}`);
}

export async function createSession(request, payload) {
  const { tutorialEnabled = false, ...sessionPayload } = payload;
  const response = await request.post('/api/dev/session', { data: sessionPayload });
  const json = await response.json();
  if (!json.success) throw new Error(`dev session failed: ${JSON.stringify(json)}`);
  if (!tutorialEnabled) {
    await api(request, json.data.sessionKey, '/api/settings', 'POST', {
      tutorial: { versionSeen: 1, disabled: true, replayPending: false, seenStepIds: [] }
    });
  }
  return json.data;
}

export async function api(request, sessionKey, url, method = 'GET', data = undefined) {
  const response = await request.fetch(url, {
    method,
    headers: { 'X-Session-Key': sessionKey },
    data
  });
  const json = await response.json();
  if (!json.success) throw new Error(`api call failed for ${url}: ${JSON.stringify(json)}`);
  return json.data;
}

export function makeSaveShot(screenshotDir) {
  return async function saveShot(page, name) {
    await captureScreenshot(page, screenshotDir, name, { preserveScroll: true });
  };
}

/**
 * Wait for the prep screen's deterministic "ready" signal. PrepScreen sets
 * `data-testid="prep-ready"` on the root only after `refreshBootstrap`
 * finishes projecting `loadoutItems` into `containerItems`. Tests should
 * always wait on this before interacting, to avoid racing Vue's reactive
 * update against the server response. See docs/flaky-tests.md.
 */
export async function waitForPrepReady(page, timeout = 15000) {
  await page.locator('[data-testid="prep-ready"]').waitFor({ timeout });
}

// Canonical viewport per docs/user-flows.md preamble + AGENTS.md.
export const MOBILE_VIEWPORT = { width: 375, height: 667 };
export const DESKTOP_VIEWPORT = { width: 1280, height: 800 };

// Fixed replay fixtures need a complete round to edit its final event.
// Settle an offered reaction through the real skip path before editing.
export async function settledReadyResponse(route) {
  const opening = await route.fetch();
  const { data } = await opening.json();
  if (!data.pendingReaction) return opening;
  return route.fetch({ postData: { reactionId: data.pendingReaction.id,
    windowId: data.pendingReaction.windowId, action: data.pendingReaction.windowId ? 'auto' : 'skip' } });
}
