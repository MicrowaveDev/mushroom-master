import path from 'node:path';
import { test } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
import { checkSurfaces } from './woodland-surfaces.js';

test.use({ hasTouch: true, reducedMotion: 'reduce' });

for (const lang of ['ru', 'en']) {
  test('[Req 15-B/J, 4-D, 13-B] menu → workshop → arena without URL flags · ' + lang, async ({page, request}) => {
    await resetDevDb(request);
    const { sessionKey } = await createSession(request, { telegramId: 18181, tutorialEnabled: false });
    await api(request, sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
    // Exercise the pilot build gate even with the test server's default flag off.
    await page.route('**/api/bootstrap', async route => {
      const response = await route.fetch();
      const json = await response.json();
      json.data.homeField.enabled = true;
      await route.fulfill({ response, json });
    });
    await checkSurfaces(page, request, sessionKey, lang, path.join(repoRoot, 'tmp/h18-e2e'), true);
  });
}
