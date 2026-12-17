// Point d'entrée CIVORA.
import { createHUD } from './ui/hud.js';
import { BootScene } from './scenes/BootScene.js';
import { RoomScene } from './scenes/RoomScene.js';

const ui = createHUD();
ui.refresh();

if (!window.Phaser) {
  document.getElementById('loadertext').textContent = 'Le moteur de jeu n’a pas pu être chargé. Vérifie ta connexion puis actualise.';
} else {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    backgroundColor: '#0c0a12',
    scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
    render: { antialias: true, roundPixels: false, powerPreference: 'high-performance' },
    input: { activePointers: 2 },
    scene: []
  });
  game.scene.add('Boot', BootScene, true, { ui });
  game.scene.add('Room', RoomScene, false);
  window.civoraGame = game;
}
