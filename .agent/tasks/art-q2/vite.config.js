import config from '../../../web/vite.config.js';

// Only in the isolated Playwright build. Verify the pilot atlas normally,
// then expand its parsed rectangles in memory before Phaser's multiatlas.
export default env => {
  if (env.mode !== 'home-field-test' || process.env.VITE_DEV_PORT !== '23902') throw Error('test only');
  const vite = config(env);
  vite.plugins.push({
    name: 'art-q2', enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/home-field/mountField.js') && !id.endsWith('/home-field/effects.js')) return;
      const change = (a,b) => {
        if (code.split(a).length !== 2) throw Error(a);
        code = code.replace(a,b);
      };
      if (id.endsWith('mountField.js')) {
        change('atlas.textures[0].image += suffix;', `
          atlas.textures[0].image += suffix;
          if (window.q2 && !window.q2.pilot) atlas.textures[0].frames.forEach(({frame}, i) => {
            const n = window.q2.cell;
            Object.assign(frame, {x:i%8*n, y:Math.floor(i/8)*n, w:n, h:n});
          });`);
        change('setScale(draftScale);', 'setScale(draftScale * 64 / (window.q2?.cell || 64));');
        change('paint();\n      effects.update(0,', 'if (window.q2?.height) draftScale = window.q2.height / 56 / view.zoom;\n      paint();\n      effects.update(0,');
        change('this.drawMeadow();', `
          this.drawMeadow();
          if (window.q2) this.game.events.on('postrender', () => {
            const p = this.children.getByName('player');
            if (p?.visible && p.alpha > 0) window.q2.first ??= performance.now();
            if (p?.alpha === 1) window.q2.full ??= performance.now();
          });`);
      } else {
        change('setScale(player.scaleX, player.scaleY)', 'setScale(player.scaleX * (window.q2?.cell || 64)/64, player.scaleY * (window.q2?.cell || 64)/64)');
        change('[[-6, -36], [5, -38]]', "(window.q2?.variant === 'C' ? [[-9.5,-36.5],[1,-38]] : [[-6,-36],[5,-38]])");
      }
      return code;
    }
  });
  return vite;
};
