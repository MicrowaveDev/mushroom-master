import config from '../../../tests/game/playwright.config.js';
import {fileURLToPath} from 'node:url';
config.testDir=fileURLToPath(new URL('.',import.meta.url));
for(const s of config.webServer) s.timeout=200000;
export default config;
