import path from 'node:path';
import sqlite3 from 'sqlite3';
import { expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
const endpoint = '/api/home-base';

export async function open(page, request, earned = true) {
  await resetDevDb(request);
  const { sessionKey } = await createSession(request, { telegramId: 63806, username: 'gardener', name: 'Gardener' });
  await api(request, sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  if (earned) {
    // Match playwright.config.js exactly. Never create or open a development DB.
    const port = Number(process.env.PLAYWRIGHT_TEST_BACKEND_PORT || 3321);
    const file = path.join(repoRoot, 'tmp', 'playwright-e2e-' + port + '.sqlite');
    const { player } = await api(request, sessionKey, '/api/bootstrap');
    await new Promise((resolve, reject) => {
      const db = new sqlite3.Database(file, sqlite3.OPEN_READWRITE, err => {
        if (err) return reject(err);
        db.run("UPDATE player_mushrooms SET mycelium=1 WHERE mushroom_id='thalla' AND player_id=?", [player.id],
          error => db.close(() => error ? reject(error) : resolve()));
      });
    });
    expect((await api(request, sessionKey, endpoint)).level).toBe(1);
  }
  await page.addInitScript(key => {
    localStorage.sessionKey = key;
    window.battles = 0;
    window.fieldMock = () => window.battles++;
    const callbacks = new Set();
    window.Telegram = { WebApp: { BackButton: {
      onClick(fn) { callbacks.add(fn); }, offClick(fn) { callbacks.delete(fn); }, show() {}, hide() {}
    } } };
    window.nativeBack = () => callbacks.forEach(fn => fn());
  }, sessionKey);
  await page.goto('/home');
  const stage = page.getByTestId('home-field-stage');
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  const ui = name => page.getByTestId('base-' + name);
  const frame = () => stage.evaluate(el => {
    const scene = el.fieldGame.scene.scenes[0];
    const { walk, view, children } = scene;
    return { foot: walk.foot, target: walk.target, origin: view.origin, scale: children.getByName('player').displayWidth * view.zoom,
      walls: scene.game.fieldAssets.map.collision.map(r => r.id), paused: el.fieldGame.isPaused };
  });
  const read = () => api(request, sessionKey, endpoint);
  return { ui, frame, stage, sessionKey, read };
}
