// Coordinates in the stage are CSS pixels. The host excludes the header,
// safe insets and classic switch. Leave decorative margins outside the fit.
export function fieldCamera(width, height, center) {
  const zoom = Math.min(width / 1024, height / 840);
  // Phaser Camera.preRender rounds the matrix origin, even with roundPixels off.
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  const project = ({ x, y }) => ({
    x: cx + (x - center.x) * zoom,
    y: cy + (y - center.y) * zoom
  });
  const invert = ({ x, y }) => ({
    x: center.x + (x - cx) / zoom,
    y: center.y + (y - cy) / zoom
  });
  return {
    zoom, project, invert,
    bounds: ({ x, y, width, height }) => ({
      ...project({ x, y }), width: width * zoom, height: height * zoom
    }),
    fromClient({ clientX, clientY }, rect) {
      return invert({
        x: (clientX - rect.left) * width / rect.width,
        y: (clientY - rect.top) * height / rect.height
      });
    }
  };
}
