import { alphaBounds } from '@microwavedev/backpack-game-core/tooling/image-analysis';
import { fitRasterAlphaToCanvas } from '@microwavedev/backpack-game-core/tooling/raster';
import { getBagShape } from '../../shared/bag-shape.js';
import { encodeDeterministicPng, readPngRgba } from './bitmap-image-toolkit.js';

// Native exports sometimes contain alpha 1–3 noise along otherwise empty margins.
const fitThreshold = 3;
export function checkArtifactAlpha(bytes, label, fit = false) {
  const image = readPngRgba(bytes);
  const bounds = alphaBounds(image, { threshold: fit ? fitThreshold : 0 });
  if (!bounds || !alphaBounds(image, { threshold: 23 })) {
    throw new Error(`${label}: no visible object`);
  }
  if (!bounds.x || !bounds.y || bounds.x + bounds.width === image.width || bounds.y + bounds.height === image.height) {
    throw new Error(`${label}: expected native RGBA transparency with clear margins on all sides`);
  }
  return image;
}

export function artifactCanvas(artifact) {
  const shape = artifact.family === 'bag' ? getBagShape(artifact, 0) : null;
  const width = 160 * (shape?.[0].length ?? artifact.width);
  const height = 160 * (shape?.length ?? artifact.height);
  return { width, height };
}

// Average premultiplied channels so invisible RGB cannot tint antialiased edges.
export function fitArtifact(image, artifact) {
  const { width, height } = artifactCanvas(artifact);
  const rgba = Buffer.from(image.rgba);
  for (let i = 0; i < rgba.length; i += 4) {
    for (let c = i; c < i + 3; c++) rgba[c] = Math.round(rgba[c] * rgba[i + 3] / 255);
  }
  const { image: fitted, scale } = fitRasterAlphaToCanvas({ ...image, rgba }, {
    width, height, margin: Math.round(Math.min(width, height) * 0.06),
    threshold: fitThreshold, resize: 'box', mode: 'copy'
  });
  if (!scale || scale > 1) throw new Error(artifact.id + ': need larger original, refusing upscale');
  const pixels = fitted.rgba;
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) continue;
    for (let c = i; c < i + 3; c++) pixels[c] = Math.min(255, Math.round(pixels[c] * 255 / pixels[i + 3]));
  }
  return encodeDeterministicPng(fitted);
}
