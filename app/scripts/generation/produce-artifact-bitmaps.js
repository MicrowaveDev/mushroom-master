import { parseArgs } from 'node:util';
import { evidence } from '../lib/evidence-run.js';
import fs from 'node:fs';
import path from 'node:path';
import { runChildProcessSync } from '@microwavedev/backpack-game-core/tooling/runners';
import { artifacts } from '../../server/game-data.js';
import { repoRoot } from '../../shared/repo-root.js';
import { bufferSha256 } from '../lib/bitmap-image-toolkit.js';
import { checkArtifactAlpha, fitArtifact } from '../lib/artifact-native-alpha.js';

const artifactById = new Map(artifacts.map((artifact) => [artifact.id, artifact]));
const workspace = process.env.ARTIFACT_IMAGE_WORKSPACE
  ? path.resolve(process.env.ARTIFACT_IMAGE_WORKSPACE)
  : path.join(repoRoot, '.agent', 'artifact-image-workspace');
const rawDir = path.join(workspace, 'raw');
const outDir = path.join(repoRoot, '.agent', 'artifact-image-workspace', 'processed');
const chromaKeyScript = path.join(
  process.env.CODEX_HOME || path.join(process.env.HOME || '', '.codex'),
  'skills',
  '.system',
  'imagegen',
  'scripts',
  'remove_chroma_key.py'
);
const bundledPython = path.join(
  process.env.HOME || '',
  '.cache',
  'codex-runtimes',
  'codex-primary-runtime',
  'dependencies',
  'python',
  'bin',
  'python3'
);
const pythonBin = process.env.PYTHON || (fs.existsSync(bundledPython) ? bundledPython : 'python3');

function sourceFor(id) {
  const candidates = [
    path.join(rawDir, `${id}.source.png`),
    path.join(rawDir, `${id}.png`)
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) || candidates[0];
}

const { values, positionals } = parseArgs({
  options: { fit: { type: 'boolean' }, 'archive-chroma': { type: 'boolean' }, key: { type: 'string' }, help: { type: 'boolean' } },
  allowPositionals: true
});
const archive = values['archive-chroma'];
const ids = positionals.map(id => id.replace(/\.png$/, ''));
if (values.help || !ids.length) {
  console.log('npm run game:artifacts:produce -- [--fit | --archive-chroma [--key=#ff00ff]] artifact_id...');
  console.log(`Read ${path.relative(repoRoot, rawDir)}/{artifact_id}.source.png and stage unapproved candidates in ${path.relative(repoRoot, outDir)}/`);
  process.exit(values.help ? 0 : 1);
}
if (new Set(ids).size !== ids.length) throw new Error('Duplicate artifact id');
if (values.fit && archive) throw new Error('--fit requires native alpha');
if (values.key !== undefined && !archive) throw new Error('--key requires --archive-chroma');
if (archive && !fs.existsSync(chromaKeyScript)) throw new Error(`Missing chroma-key helper: ${chromaKeyScript}`);
for (const id of ids) {
  if (!artifactById.has(id)) throw new Error(`Unknown artifact id: ${id}`);
  if (!fs.existsSync(sourceFor(id))) throw new Error(`Missing raw source: ${sourceFor(id)}`);
}

evidence('prepare');
// Never follow a redirected workspace into public assets. Each run keeps its own version.
for (const dir of [path.dirname(path.dirname(outDir)), path.dirname(outDir), outDir]) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir);
  if (fs.lstatSync(dir).isSymbolicLink()) throw new Error(`Refusing symlink: ${dir}`);
}
const batch = fs.mkdtempSync(path.join(outDir, archive ? 'archive-' : 'candidate-'));
try {
  for (const id of ids) {
    const source = sourceFor(id);
    const out = path.join(batch, `${id}.png`);
    if (archive) {
      runChildProcessSync(pythonBin, [
        chromaKeyScript, '--input', source, '--out', out,
        '--key-color', values.key ?? '#ff00ff', '--soft-matte'
      ]);
    }
    const bytes = fs.readFileSync(archive ? out : source);
    const image = checkArtifactAlpha(bytes, id, values.fit);
    const candidate = values.fit ? fitArtifact(image, artifactById.get(id)) : bytes;
    if (!archive) fs.writeFileSync(out, candidate, { flag: 'wx' });
    const rawSha256 = bufferSha256(archive ? fs.readFileSync(source) : bytes);
    console.log(`Unapproved candidate ${path.relative(repoRoot, out)} sha256=${bufferSha256(candidate)} rawSha256=${rawSha256}`);
  }
} catch (error) {
  fs.rmSync(batch, { recursive: true, force: true });
  throw error;
}
