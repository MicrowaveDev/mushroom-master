import base from '../../../tests/game/playwright.config.js';
import {fileURLToPath} from 'node:url';
export default {...base,retries:0,testDir:fileURLToPath(new URL('.',import.meta.url)),testMatch:'route.spec.mjs'};
