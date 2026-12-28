import fs from 'node:fs';
import { parseArgs } from 'node:util';
import path from 'node:path';
import { artifacts } from '../../server/game-data.js';
import { artifactVisualClassification } from '../../shared/artifact-visual-classification.js';
import { runChildProcessSync } from '@microwavedev/backpack-game-core/tooling/runners';
import { bufferSha256, fileSha256 } from '../lib/bitmap-image-toolkit.js';
import { artifactCanvas, checkArtifactAlpha, fitArtifact } from '../lib/artifact-native-alpha.js';
import { artifactImagePath, repoRoot } from '../lib/artifact-sheet-helpers.js';
import {
  approvedImageMetadataEntry,
  writeImageMetadataBundle
} from '../lib/image-domain-metadata.js';

const defaultOutPath = path.join(repoRoot, 'app', 'shared', 'artifact-image-metadata.json');

function stableArtifactSnapshot(artifact) {
  return {
    id: artifact.id,
    name: artifact.name,
    description: artifact.description || null,
    family: artifact.family,
    price: artifact.price ?? null,
    width: artifact.width,
    height: artifact.height,
    shape: artifact.shape || null,
    bonus: artifact.bonus || {},
    starterOnly: Boolean(artifact.starterOnly),
    fusionOnly: Boolean(artifact.fusionOnly),
    characterItem: artifact.characterItem || null,
    slotCount: artifact.slotCount ?? null
  };
}

function stableVisualSnapshot(visual) {
  return {
    role: {
      id: visual.role.id,
      label: visual.role.label,
      hue: visual.role.hue,
      color: visual.role.color
    },
    shine: {
      id: visual.shine.id,
      label: visual.shine.label,
      rank: visual.shine.rank,
      cssClass: visual.shine.cssClass
    },
    primaryStatKey: visual.primaryStatKey,
    secondaryStats: visual.secondaryStats,
    tradeoffs: visual.tradeoffs,
    owner: visual.owner,
    footprintType: visual.footprintType,
    cssClasses: visual.cssClasses,
    prompt: visual.prompt
  };
}

function verifyReview(artifact, sha256, record) {
  const { id } = artifact;
  const { reviewer, decidedAt, decision, note, gitSha, raw, prompt } = record ?? {};
  const filled = value => typeof value === 'string' && value.trim().length > 0;
  if (decision !== 'approved' || !filled(reviewer) || !filled(note) || record.sha256 !== sha256) {
    throw new Error(`${id}: require approved review with reviewer, note and sha256=${sha256}`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(decidedAt) || !Number.isFinite(Date.parse(decidedAt))
      || new Date(decidedAt).toISOString().slice(0, 10) !== decidedAt || Date.parse(decidedAt) > Date.now()) {
    throw new Error(`${id}: require actual review date decidedAt (YYYY-MM-DD)`);
  }
  const review = { reviewer, decidedAt, decision, note, sha256 };
  if (gitSha !== undefined) {
    if (!/^[a-f0-9]{40}$/.test(gitSha) || raw !== undefined || prompt !== undefined) {
      throw new Error(`${id}: restore requires only a full Git commit SHA as source`);
    }
    const git = args => runChildProcessSync('git', args, { cwd: repoRoot, stdio: 'pipe', encoding: 'utf8' }).stdout.trim();
    const sourceId = record.sourceId ?? id;
    if (!artifacts.some(a => !a.isCharacter && a.id === sourceId)) throw new Error(id + ': unknown source ID');
    const file = `web/public/artifacts/${id}.png`;
    if (git(['rev-parse', `${gitSha}^{commit}:web/public/artifacts/${sourceId}.png`]) !== git(['hash-object', '--no-filters', file])) {
      throw new Error(`${id}: Git PNG mismatch`);
    }
    return { review, source: sourceId === id ? { gitSha } : { gitSha, sourceId }, prompt: null };
  }
  if (!filled(raw) || !filled(prompt)) throw new Error(`${id}: require raw PNG path and actual prompt`);
  const rawPath = fs.realpathSync(raw);
  if (!rawPath.startsWith(path.join(repoRoot, '.agent/artifact-image-workspace/raw/'))) {
    throw new Error(`${id}: expected workspace raw PNG`);
  }
  const bytes = fs.readFileSync(rawPath);
  const rawSha256 = bufferSha256(bytes);
  const fit = rawSha256 !== sha256;
  if (rawSha256 !== record.rawSha256) throw new Error(`${id}: raw SHA mismatch`);
  const image = checkArtifactAlpha(bytes, id, fit);
  const canvas = artifactCanvas(artifact);
  if (!fit && (image.width !== canvas.width || image.height !== canvas.height)) {
    throw new Error(id + ': native PNG must use 160px per displayed cell');
  }
  if (fit && bufferSha256(fitArtifact(image, artifact)) !== sha256) {
    throw new Error(`${id}: PNG matches neither raw nor --fit`);
  }
  return { review, source: { raw: path.relative(repoRoot, rawPath), rawSha256, fit }, prompt };
}

function main() {
  const { values } = parseArgs({ options: {
    reviews: { type: 'string' }, out: { type: 'string' }, help: { type: 'boolean' }
  } });
  if (values.help) return console.log('npm run game:artifacts:provenance:generate -- [--reviews=reviews.json] [--out=metadata.json]');
  const outPath = path.resolve(values.out ?? defaultOutPath);
  if (path.extname(outPath) !== '.json') throw new Error('Expected a .json output');
  const baseline = JSON.parse(fs.readFileSync(defaultOutPath, 'utf8'));
  const previous = new Map(baseline.artifacts.map(entry => [entry.id, entry]));
  const reviews = new Map();
  if (values.reviews) {
    for (const record of JSON.parse(fs.readFileSync(values.reviews, 'utf8'))) {
      if (reviews.has(record.id)) throw new Error(`Duplicate review: ${record.id}`);
      reviews.set(record.id, record);
    }
  }

  const changed = [];
  const checkedAt = new Date().toISOString();
  const entries = artifacts.filter(item => !item.isCharacter).map(artifact => {
    const { id } = artifact;
    const file = artifactImagePath(artifact);
    const sha256 = fileSha256(file);
    const old = previous.get(id);
    if (old?.png.sha256 === sha256) return old;
    const { review, source, prompt } = verifyReview(artifact, sha256, reviews.get(id));
    reviews.delete(id);
    changed.push(id);
    const entry = approvedImageMetadataEntry({
      id, absoluteOutputPath: file, repoRoot,
      snapshotKey: 'artifact',
      snapshot: stableArtifactSnapshot(artifact),
      extra: { source, visualClassification: stableVisualSnapshot(artifactVisualClassification(artifact)) },
      prompt, review,
      validation: () => ({ status: 'passed', checkedAt, command: `npm run game:artifacts:validate -- --no-fresh-from-imagegen-raw ${id}` })
    });
    if (entry.png.sha256 !== sha256) throw new Error(`${id}: PNG changed during review`);
    return entry;
  });
  if (reviews.size) throw new Error(`Unknown or unchanged review IDs: ${[...reviews.keys()].join(', ')}`);
  if (!changed.length) {
    if (outPath !== defaultOutPath) {
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.copyFileSync(defaultOutPath, outPath);
    }
    return console.log('No changed artifact PNGs. Preserved baseline.');
  }
  runChildProcessSync('npm', ['run', 'game:artifacts:validate', '--', '--no-fresh-from-imagegen-raw', ...changed], { cwd: repoRoot });
  writeImageMetadataBundle({
    outPath, repoRoot, generatedAt: checkedAt, policy: baseline.policy, entries,
    entriesKey: 'artifacts', countKey: 'artifactCount', label: 'artifacts'
  });
}

main();
