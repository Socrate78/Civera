// Chargement : lit le manifeste, puis charge toutes les ressources qu'il déclare (PNG / atlas).
import { registerAvatarDefs } from '../world/avatar.js';
import { state } from '../core/state.js';

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  init(data) { this.ui = data.ui; }
  preload() {
    this.load.json('manifest', 'assets/manifest.json?v=3');
    this.load.on('loaderror', f => console.warn('[Civora] ressource introuvable :', f.src));
  }
  create() {
    const m = this.cache.json.get('manifest');
    for (const [id, a] of Object.entries(m.avatars || {})) {
      if (a.atlas) this.load.atlas('avatar:' + id, a.image, a.atlas);
      else this.load.spritesheet('avatar:' + id, a.image, { frameWidth: a.frameWidth, frameHeight: a.frameHeight });
    }
    for (const [id, f] of Object.entries(m.furniture || {})) if (f.image) this.load.image('furni:' + id, f.image);
    this.load.on('progress', v => this.ui.loading(v));
    this.load.once('complete', () => {
      registerAvatarDefs(this, m);
      this.ui.loading(1);
      this.scene.start('Room', { room: state.room || 'lobby', ui: this.ui });
    });
    this.load.start();
  }
}
