import { pilotAtlas } from './home-field-pilot.js';
import { cpSync, readFileSync } from 'node:fs';
import { releaseSheets } from '../app/scripts/lib/home-field-release.js';
import registry from '../app/shared/home-field/home-field-assets.json' with { type: 'json' };
import { defineConfig } from 'vite';
import path from 'path';
import { repoRoot } from '../app/shared/repo-root.js';

const devPort = Number(process.env.VITE_DEV_PORT || '4174');
const backendOrigin = process.env.VITE_BACKEND_ORIGIN || 'http://127.0.0.1:3021';

const proxy = {
  '/api': backendOrigin,
  '/data': backendOrigin,
  '/gacha-plan': backendOrigin
};

const pilotMode = mode => ['home-field-test', 'closed-pilot'].includes(mode);
const woodlandType = {
  name: 'woodland-type',
  transformIndexHtml: {
    order: 'pre',
    handler: () => [{ tag: 'link', attrs: { rel: 'stylesheet', href: '/src/home-field/woodland-type.css' } }]
  }
};

function fieldAssets(pilot) {
  const publicDir = path.join(repoRoot, 'web/public');
  const sheets = pilot ? [] : releaseSheets(registry.characters,
    JSON.parse(readFileSync(path.join(repoRoot, 'docs/home-field-asset-review.json'), 'utf8')).assets, repoRoot);
  return {
    name: 'field-assets',
    config: () => ({ define: {
      'import.meta.env.FIELD_SHEETS': JSON.stringify(sheets.map(({ source, ...entry }) => entry))
    } }),
    buildStart() {
      for (const { url, source } of sheets) this.emitFile({ type: 'asset', fileName: url.slice(1), source });
      for (const family of ['alegreya', 'nunito']) {
        const fileName = 'fonts/' + family + '-LICENSE.txt';
        this.emitFile({ type: 'asset', fileName, source: readFileSync(path.join(repoRoot, 'web/src/home-field', fileName)) });
      }
    },
    // Never let an authored placeholder or rejected PNG overwrite emitted bytes.
    writeBundle: {
      order: 'pre', sequential: true,
      handler({ dir }) {
        cpSync(publicDir, dir, { recursive: true,
          filter: file => file !== path.join(publicDir, 'home-field/characters') });
      }
    }
  };
}

export default defineConfig(({ mode, command }) => ({
  plugins: [woodlandType,
    command === 'build' && fieldAssets(pilotMode(mode)),
    command === 'build' && pilotMode(mode) && pilotAtlas(mode === 'closed-pilot')],
  root: path.resolve(repoRoot, 'web'),
  server: {
    host: '127.0.0.1',
    port: devPort,
    proxy
  },
  preview: {
    host: '127.0.0.1',
    port: devPort,
    proxy
  },
  build: {
    outDir: path.resolve(repoRoot, pilotMode(mode) ? 'tmp/' + mode + '/dist' : 'web/dist'),
    copyPublicDir: false,
    emptyOutDir: true
  }
}));
