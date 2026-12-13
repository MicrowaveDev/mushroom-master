import { test } from '@playwright/test';
import { tutorialJourney } from './tutorial-journey.js';

for (const [width,height,lang] of [[390,844,'ru'],[1280,800,'en'],[1440,900,'en'],[375,667,'ru']]) {
  test.describe(String(width), () => {
    test.use({ viewport:{width,height}, hasTouch:width<720, reducedMotion:'reduce' });
    test('[Req 8-A, 2-G, 4-E, 15-K] challenge return and item menu defer the current tutorial step', async ({page,request}) => {
      await tutorialJourney(page,request,lang,{field:'?field=1'});
    });
  });
}
