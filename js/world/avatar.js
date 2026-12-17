// Avatar : sprite multi-couches piloté par le manifeste.
// - Une "définition" d'avatar (manifest.avatars[id]) fournit la planche, la taille des frames,
//   l'index de frame par direction et, optionnellement, des animations (walk_south, idle_east, ...).
// - Plusieurs couches (corps, cheveux, haut, bas, chaussures...) peuvent être empilées :
//   elles partagent la même frame, ce qui permet la personnalisation sans redessiner le personnage.
// - Si aucune animation de marche n'est fournie, une marche procédurale (rebond + balancement) est utilisée.
import { toScreen, depthOf, facingFromDelta } from '../core/iso.js';

const SPEED = 2.3; // cases par seconde (rythme proche de Habbo)

export class Avatar {
  constructor(scene, opts) {
    this.scene = scene;
    this.id = opts.id;
    this.name = opts.name;
    this.isPlayer = !!opts.isPlayer;
    this.x = opts.x + 0.5; this.y = opts.y + 0.5;
    this.facing = opts.facing || 'south';
    this.path = [];
    this.walkClock = 0;
    this.emote = null;
    this.onArrive = null;

    this.container = scene.add.container(0, 0);
    this.shadow = scene.add.ellipse(0, 0, 46, 15, 0x000000, 0.32);
    this.body = scene.add.container(0, 0);
    this.layers = [];
    this.container.add([this.shadow, this.body]);
    this.setLayers(opts.layers);

    const crown = this.isPlayer ? '♛ ' : '';
    this.label = scene.add.text(0, 0, crown + this.name, {
      fontFamily: 'Nunito, Inter, system-ui, sans-serif', fontSize: '13px', fontStyle: 'bold',
      color: this.isPlayer ? '#ffffff' : '#f2ead8',
      backgroundColor: this.isPlayer ? '#121820ee' : '#12182099',
      padding: { x: 8, y: 4 }
    }).setOrigin(0.5, 1).setResolution(2);
    this.container.add(this.label);
    this.layout();
    this.place();
  }

  get tileX() { return Math.floor(this.x); }
  get tileY() { return Math.floor(this.y); }

  setLayers(layerIds) {
    this.layers.forEach(l => l.destroy());
    this.layers = [];
    this.defs = layerIds.map(id => this.scene.avatarDefs[id]).filter(Boolean);
    const base = this.defs[0];
    this.scale = base ? base.scale : 0.34;
    this.footY = base ? base.footY : 380;
    this.frameH = base ? base.frameHeight : 384;
    for (const id of layerIds) {
      const def = this.scene.avatarDefs[id];
      if (!def) continue;
      const s = this.scene.add.sprite(0, 0, 'avatar:' + id, def.directions[this.facing] ?? 0);
      s.setOrigin(0.5, def.footY / def.frameHeight).setScale(def.scale);
      this.layers.push(s);
      this.body.add(s);
    }
    this.layout();
    this.applyFrame();
  }

  layout() {
    const h = this.frameH * this.scale;
    if (this.label) this.label.setPosition(0, -h * 0.98 - 4 + (this.seated ? 22 : 0));
    if (this.hit) this.hit.setPosition(0, -h / 2);
  }

  makeInteractive(onTap) {
    const h = this.frameH * this.scale;
    this.hit = this.scene.add.zone(0, -h / 2, 64, h).setInteractive({ useHandCursor: true });
    this.hit.on('pointerdown', (p, lx, ly, ev) => { ev.stopPropagation(); onTap(this); });
    this.container.add(this.hit);
  }

  face(dir) { if (dir && dir !== this.facing) { this.facing = dir; this.applyFrame(); this.placeWeapon(); } }
  faceTowards(x, y) { this.face(facingFromDelta(x - this.x, y - this.y)); }

  applyFrame() {
    this.layers.forEach((s, i) => {
      const def = this.defs[i];
      const walking = this.path.length > 0;
      const animKey = (walking ? 'walk_' : 'idle_') + this.facing;
      if (def.animations && def.animations[animKey]) {
        const k = 'avatar:' + def.__id + ':' + animKey;
        if (s.anims.currentAnim?.key !== k) s.play(k);
      } else {
        s.anims.stop();
        s.setFrame(def.directions[this.facing] ?? 0);
      }
    });
  }

  // ---------- Assis (comme sur les canapés/chaises de Habbo) ----------
  sit(facing, depth) {
    this.seated = true; this.seatDepth = depth; this.face(facing);
    for (let i = 0; i < this.layers.length; i++) {
      const s = this.layers[i], d = this.defs[i];
      s.setCrop(0, 0, d.frameWidth, Math.round(d.footY * 0.63));
    }
    this.layout();
  }
  stand() {
    if (!this.seated) return;
    this.seated = false; this.seatDepth = null; this.layers.forEach(s => s.setCrop()); this.layout();
  }

  // ---------- Arme en main ----------
  setWeapon(kind) {
    if (this.weapon) { this.weapon.destroy(); this.weapon = null; }
    this.weaponKind = kind || null;
    if (!kind) return;
    this.weapon = this.scene.add.image(0, 0, 'weapon:' + kind).setScale(.62);
    this.body.add(this.weapon);
    this.placeWeapon();
  }
  placeWeapon() {
    const w = this.weapon; if (!w) return;
    const k = this.weaponKind, f = this.facing, long = k === 'shotgun' || k === 'bat';
    w.setVisible(f !== 'north');
    if (f === 'east') { w.setTexture('weapon:' + k).setPosition(6, -50).setRotation(long ? .35 : .15); }
    else if (f === 'west') { w.setTexture('weapon:' + k + ':l').setPosition(-6, -50).setRotation(long ? -.35 : -.15); }
    else { w.setTexture('weapon:' + k + ':l').setPosition(-17, -48).setRotation(long ? -1.1 : -.6); }
    this.body.bringToTop(w);
  }

  setPath(path, onArrive) {
    if (path && path.length) this.stand();
    this.path = path ? path.slice() : [];
    this.onArrive = onArrive || null;
    this.applyFrame();
    if (!this.path.length && onArrive) { this.onArrive = null; onArrive(); }
  }

  stop() { this.path = []; this.applyFrame(); }

  // Déplacement libre (clavier) : la scène vérifie les collisions avant d'appeler.
  nudge(dx, dy) { this.x += dx; this.y += dy; this.face(facingFromDelta(dx, dy)); }

  update(dt) {
    let moving = false;
    if (this.path.length) {
      const t = this.path[0], tx = t.x + 0.5, ty = t.y + 0.5;
      // Avant d'entrer dans une case, la scène peut refuser (case occupée) et recalculer le chemin.
      if (!t.entered) { t.entered = true; if (this.beforeStep && this.beforeStep(t) === false) { this.place(); return; } }
      const vx = tx - this.x, vy = ty - this.y, d = Math.hypot(vx, vy), step = SPEED * dt;
      this.face(facingFromDelta(vx, vy));
      if (d <= step) {
        this.x = tx; this.y = ty; this.path.shift();
        if (!this.path.length) { this.applyFrame(); const cb = this.onArrive; this.onArrive = null; cb && cb(); }
      } else { this.x += vx / d * step; this.y += vy / d * step; }
      moving = true;
    }
    if (this.keyboardMoving) moving = true;
    this.animate(dt, moving);
    this.place();
  }

  animate(dt, moving) {
    const hasWalkAnim = this.defs[0]?.animations?.['walk_' + this.facing];
    if (moving) this.walkClock += dt * 9.5; else this.walkClock = 0;
    let bob = 0, rot = 0, sy = 1, sx = 1;
    if (moving && !hasWalkAnim) {
      const s = Math.sin(this.walkClock);
      bob = -Math.abs(s) * 5;
      rot = s * 0.035;
      sy = 1 + Math.abs(s) * 0.018; sx = 1 - Math.abs(s) * 0.012;
    } else if (!moving) {
      const t = this.scene.time.now / 1000 + this.id.length;
      sy = 1 + Math.sin(t * 2.1) * 0.008;
    }
    if (this.emote) {
      const e = this.emote; e.t += dt;
      if (e.kind === 'dance') { bob += -Math.abs(Math.sin(e.t * 9)) * 9; rot += Math.sin(e.t * 4.5) * 0.09; }
      if (e.kind === 'wave' || e.kind === 'hello') { bob += -Math.abs(Math.sin(e.t * 12)) * 4 * Math.max(0, 1 - e.t / 1.2); }
      if (e.kind === 'jump') { bob += -Math.max(0, Math.sin(Math.min(e.t, 0.6) / 0.6 * Math.PI)) * 26; }
      if (e.t > e.duration) this.emote = null;
    }
    if (this.seated) { bob = 22; rot = 0; sx = 1; sy = 1; }
    this.body.y = bob; this.body.rotation = rot; this.body.scaleY = sy; this.body.scaleX = sx;
  }

  playEmote(kind, duration = 1.4) { this.emote = { kind, t: 0, duration }; }

  place() {
    const p = toScreen(this.x, this.y);
    this.container.setPosition(p.x, p.y);
    this.container.setDepth(this.seated && this.seatDepth != null ? this.seatDepth + 1 : depthOf(this.x, this.y, 10));
  }

  destroy() { this.container.destroy(); }
}

// Enregistre les définitions et crée les animations déclarées dans le manifeste.
export function registerAvatarDefs(scene, manifest) {
  scene.avatarDefs = {};
  for (const [id, def] of Object.entries(manifest.avatars || {})) {
    def.__id = id;
    scene.avatarDefs[id] = def;
    for (const [name, a] of Object.entries(def.animations || {})) {
      const key = 'avatar:' + id + ':' + name;
      if (scene.anims.exists(key)) continue;
      scene.anims.create({ key, frames: scene.anims.generateFrameNumbers('avatar:' + id, { frames: a.frames }), frameRate: a.fps || 10, repeat: a.loop === false ? 0 : -1 });
    }
  }
}
