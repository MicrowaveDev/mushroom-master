import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
const baseURL=process.env.H13_ORIGIN;
assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(baseURL));
export default {
  testDir:process.cwd()+'/tests/game',testMatch:'session-recovery.spec.js',
  workers:1,retries:0,timeout:45000,reporter:'line',outputDir:process.cwd()+'/tmp/stale-results',
  use:{baseURL,launchOptions:{executablePath:puppeteer.executablePath()},viewport:{width:390,height:844},hasTouch:true}
};
