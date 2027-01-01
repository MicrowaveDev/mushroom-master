import { portraitAssets } from './portrait-build.js';
import { entrySplash } from '../app/shared/entry-splash.js';
import { pilotAtlas } from './home-field-pilot.js';
import { createHash } from 'node:crypto';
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
  '/portraits': backendOrigin,
  '/data': backendOrigin,
  '/gacha-plan': backendOrigin
};

const pilotMode = mode => ['home-field-test', 'closed-pilot'].includes(mode);
// The core pages barrel also exports a home page with a top-level async
// component registration. Let the bundler drop that unused page and its imports.
const mushroomPages = {
  name: 'mushroom-pages',
  enforce: 'pre',
  resolveId: {
    filter: { id: /^\.\.\/components\/ReplayScreen\.js$/ },
    handler(source, importer) {
      if (importer?.endsWith('/backpack-game-core/src/vue/pages/ReplayDetailScreen.js')) {
        return path.join(repoRoot, 'web/src/home-field/replay-layout.js');
      }
    }
  },
  transform: {
    filter: { id: /\/backpack-game-core\/src\/vue\/pages\/HomeScreen\.js$/ },
    handler(code) {
      return { code, map: null, moduleSideEffects: false };
    }
  }
};

// Keep the shared classes used by public pages, the preview, Journal, wallet,
// activity feed and duel. Drop only selectors tied to retired layout elements.
const retiredSelectors = [
  /\.onboarding-/,
  /\.home(?![\w-])/,
  /\.home-(?:action-|bottom-actions|character-|columns|inventory|layout|main-columns|menu-actions|picker-|player-row|portrait-|preset-|roster-|run-|sidebar-|social-|start-btn|swatch-)/,
  /\.home-(?:add-friend|challenge-|friend-|friends-(?!empty)|leaderboard|pack-|season-(?!progress|kicker)|share-friend|wallet-(?!bundle\b|links))/,
  /\.character-(?:grid|card\b)/,
  /\.replay-(?:layout--result-|result-(?:overlay|sheet|hero|kicker|summary)|sheet-)/
];
const retired = selector => retiredSelectors.some(pattern => pattern.test(selector));
const mushroomStyles = {
  postcssPlugin: 'mushroom-styles',
  Rule(rule) {
    if (!retired(rule.selector)) return;
    const keep = rule.selectors.filter(selector => !retired(selector));
    if (keep.length) rule.selectors = keep;
    else rule.remove();
  }
};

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
  const roads = sheets.map(({ id }) => {
    const source = readFileSync(path.join(repoRoot, 'web/src/home-field/road', id + '.png'));
    const hash = createHash('sha256').update(source).digest('hex').slice(0, 16);
    return { id, url: '/home-field/road/' + id + '-' + hash + '.png', source };
  });
  return {
    name: 'field-assets',
    // Expose the hashed entry name for a user-initiated retry without
    // requesting the engine before the first visit to Home.
    transformIndexHtml(_, { bundle }) {
      const field = Object.values(bundle).find(chunk =>
        chunk.type === 'chunk' && chunk.facadeModuleId?.endsWith('/home-field/mountField.js'));
      if (!field) throw new Error('Missing Home field entry');
      return [{ tag: 'meta', attrs: { name: 'home-field-entry', content: field.fileName } }];
    },
    config: () => ({ define: {
      'import.meta.env.ROAD_POSES': JSON.stringify(Object.fromEntries(roads.map(({ id, url }) => [id, url]))),
      'import.meta.env.FIELD_SHEETS': JSON.stringify(sheets.map(({ source, ...entry }) => entry))
    } }),
    async buildStart() {
      for await (const asset of portraitAssets()) this.emitFile(asset);
      for (const { url, source } of [...sheets, ...roads]) this.emitFile({ type: 'asset', fileName: url.slice(1), source });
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
  css: { postcss: { plugins: [mushroomStyles] } },
  plugins: [mushroomPages, woodlandType, {
    name: 'entry-splash',
    transformIndexHtml: { order: 'post', handler: html => html.replace('<body>', () => '<body>' + entrySplash()) }
  },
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
