// Point d'entrée CIVORA.
// Rendu en pleine définition sur les écrans Retina (iPhone, Mac) : le canvas est dessiné à la taille réelle
// des pixels de l'écran (jusqu'à ×2), ce qui garde les visages et les détails nets.
import { createHUD } from './ui/hud.js';
import { BootScene } from './scenes/BootScene.js?v=13';
import { WorldScene } from './scenes/WorldScene.js?v=13';

const ui = createHUD();
ui.refresh();

const DPR = Math.min(2, window.devicePixelRatio || 1);

if (!window.Phaser) {
  document.getElementById('loadertext').textContent = 'Le moteur de jeu n’a pas pu être chargé. Vérifie ta connexion puis actualise.';
} else {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    backgroundColor: '#1b7fa3',
    scale: { mode: Phaser.Scale.NONE, width: innerWidth * DPR, height: innerHeight * DPR, zoom: 1 / DPR },
    render: { antialias: true, roundPixels: false, powerPreference: 'high-performance' },
    input: { activePointers: 2 },
    scene: []
  });
  game.registry.set('dpr', DPR);
  const resize = () => { game.scale.resize(innerWidth * DPR, innerHeight * DPR); game.scale.setZoom(1 / DPR); };
  addEventListener('resize', resize);
  addEventListener('orientationchange', () => setTimeout(resize, 250));
  game.scene.add('Boot', BootScene, true, { ui });
  game.scene.add('World', WorldScene, false);
  window.civoraGame = game;
}
