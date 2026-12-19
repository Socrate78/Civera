// Chargement : lit le manifeste, puis charge toutes les ressources qu'il déclare (PNG / atlas).
function stopLoading(message) {
  document.getElementById('loadertext').textContent = message;
  console.error(message);
}

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  init(data) { this.ui = data.ui; }
  preload() {
    this.load.json('manifest', 'assets/manifest.json?v=10');
    this.load.on('loaderror', f => console.warn('[Civora] ressource introuvable :', f.src));
  }
  create() {
    const m = this.cache.json.get('manifest');
    if (!m?.avatars?.human || !m.bodies?.['m-curly']) return stopLoading('Manifeste CIVORA incomplet.');
    for (const [key, a] of Object.entries(m.atlases || {})) {
      if (a.image && a.json) this.load.atlas(key, a.image, a.json);
    }
    for (const [id, f] of Object.entries(m.furniture || {})) if (f.image) this.load.image('furni:' + id, f.image);
    for (const [id, b] of Object.entries(m.bodies || {})) { this.load.image('body:' + id, b.image); this.load.image('mask:' + id, b.mask); }
    this.load.on('progress', v => this.ui.loading(v));
    this.load.once('complete', () => {
      const {frameWidth:w,frameHeight:h,animations,directions}=m.avatars.human;
      const frames=[...Object.values(directions),...Object.values(animations).flatMap(a=>a.frames)];
      for (const id of Object.keys(m.bodies)) {
        const [body,mask]=['body:','mask:'].map(k=>this.textures.exists(k+id) && this.textures.get(k+id).getSourceImage());
        if (!body || !mask || body.width!==mask.width || body.height!==mask.height ||
            body.width%w || body.height%h || frames.some(i=>!Number.isInteger(i)||i<0||i>=body.width/w*(body.height/h)))
          return stopLoading('Planche ou masque incompatible pour '+id);
      }
      this.ui.loading(1);
      this.scene.start('World', { ui: this.ui });
    });
    this.load.start();
  }
}
