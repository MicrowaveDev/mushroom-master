import base from '../../../tests/game/playwright.config.js';

if (process.env.PLAYWRIGHT_TEST_BACKEND_PORT !== '23809' ||
    process.env.PLAYWRIGHT_TEST_FRONTEND_PORT !== '23909') throw Error('Use isolated ports');
// The shared specs already isolate captures and install the estate art hook.
const cases = ['base-art','field-first','field-camera','field-movement','field-thalla','field-estate','field-effects','base-editor','base-return'];
export default { ...base, testMatch: cases.map(name => 'home-' + name + '.spec.js'), retries: 0 };
