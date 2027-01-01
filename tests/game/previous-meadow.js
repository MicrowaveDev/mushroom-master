import { overrideField } from './qa-conditions.js';
// Keep the original camera, grass teaching and teardown contracts executable
// after the release switch. Roots has its own G4/R5 and first-visit suites.
import { test as base, expect } from '@playwright/test';

export { expect };
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route('**/api/bootstrap', async route => {
      const response = await route.fetch();
      const json = await response.json();
      overrideField(page, json.data.homeField, { roots: false });
      await route.fulfill({ response, json });
    });
    await use(page);
  }
});
