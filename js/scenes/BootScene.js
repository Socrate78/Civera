// Chargement : lit le manifeste, puis charge toutes les ressources qu'il déclare (PNG / atlas).
import { state } from '../core/state.js';

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  init(data) { this.ui = data.ui; }
  preload() {
    this.load.json('manifest', 'assets/manifest.json?v=9');
    this.load.on('loaderror', f => console.warn('[Civora] ressource introuvable :', f.src));
  }
  create() {
    const m = this.cache.json.get('manifest');
    for (const [id, f] of Object.entries(m.furniture || {})) if (f.image) this.load.image('furni:' + id, f.image);
    for (const [id, b] of Object.entries(m.bodies || {})) { this.load.image('body:' + id, b.image); this.load.image('mask:' + id, b.mask); }
    this.load.on('progress', v => this.ui.loading(v));
    this.load.once('complete', () => {
      this.ui.loading(1);
      this.scene.start('World', { ui: this.ui });
    });
    this.load.start();
  }
}
