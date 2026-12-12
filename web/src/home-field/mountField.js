import Phaser from 'phaser';

// A1 uses only approved environment art. The camera and placement contract
// replaces this small lifecycle fixture in A2.
class Meadow extends Phaser.Scene {
  preload() {
    this.load.image('grass', '/home-field/terrain/grass_base_01.png');
    this.load.image('cap', '/home-field/props/mushroom_cap_red_spotted.png');
  }

  create() {
    const grass = this.add.tileSprite(0, 0, 1, 1, 'grass').setOrigin(0);
    const cap = this.add.image(0, 0, 'cap').setDisplaySize(96, 96);
    const layout = ({ width, height }) => {
      grass.setSize(width, height);
      cap.setPosition(width / 2, height / 2);
    };
    layout(this.scale.gameSize);
    this.scale.on('resize', layout);
    this.events.once('shutdown', () => this.scale.off('resize', layout));
    this.game.events.emit('field-ready');
  }
}

export function mountField(host, ready) {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: host,
    width: host.clientWidth,
    height: host.clientHeight,
    backgroundColor: '#455f43',
    audio: { noAudio: true },
    autoFocus: false,
    banner: false,
    scene: Meadow
  });
  // Playwright observes the real Phaser loop, including after DOM removal.
  if (import.meta.env.MODE === 'home-field-test') host.fieldGame = game;
  game.events.once('field-ready', ready);

  const resize = new ResizeObserver(() => {
    if (game.isRunning && host.clientWidth && host.clientHeight) {
      game.scale.resize(host.clientWidth, host.clientHeight);
    }
  });
  resize.observe(host);
  const syncVisibility = () => document.hidden ? game.pause() : game.resume();
  document.addEventListener('visibilitychange', syncVisibility);
  syncVisibility();

  return () => {
    resize.disconnect();
    document.removeEventListener('visibilitychange', syncVisibility);
    game.events.off('field-ready', ready);
    game.destroy(true);
  };
}
