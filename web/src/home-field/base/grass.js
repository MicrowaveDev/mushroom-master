// The selected 390×844 study covers the full camera travel plus 2 CSS px.
// Freeze that footprint in projected world units. The gate-to-spawn band
// changes with aspect ratio, so register at the fork, like the yard below it.
const left = 335.779;
const aboveSpawn = 1354.643;
const width = 2229.967;
const height = 3454.497;

export const grass = {
  key: 'grass-c1', wash: 0.28,
  sand: '#c79d6041', shoulder: '#be915b26', fleck: '#f3d7955e', earth: '#75452350',
  paint(ctx, image, { origin, zoom, worldY }, spawn, w, h) {
    ctx.save();
    // Landscape can see past the painted meadow. Feather only the outer
    // forest margin into the same moss colour, beyond the walking bounds.
    const moss = '#304a32';
    ctx.fillStyle = moss;
    ctx.fillRect(0, 0, w, h);
    ctx.translate(origin.x, origin.y);
    ctx.scale(zoom, zoom);
    const top = worldY(spawn.y) - aboveSpawn;
    ctx.drawImage(image, left, top, width, height);
    for (const [dx, dy] of [[width, 0], [0, height]]) {
      const fade = ctx.createLinearGradient(left, top, left + dx, top + dy);
      const edge = 96 / (dx || dy);
      fade.addColorStop(0, moss);
      fade.addColorStop(edge, moss + '00');
      fade.addColorStop(1 - edge, moss + '00');
      fade.addColorStop(1, moss);
      ctx.fillStyle = fade;
      ctx.fillRect(left - 8, top - 8, width + 16, height + 16);
    }
    ctx.translate(1330, worldY(1190));
    ctx.scale(1470, (worldY(2420) - worldY(50)) / 2);
    const veil = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    veil.addColorStop(0.61, '#102f3400');
    veil.addColorStop(1, '#102f34bf');
    ctx.fillStyle = veil;
    ctx.fillRect(-6, -6, 12, 12);
    ctx.restore();
  }
};
