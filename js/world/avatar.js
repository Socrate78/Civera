// Avatar : personnage recoloré (looks.js), marche animée image par image, orientation automatique,
// position assise, arme en main, émotes. Les pieds sont ancrés au sol par une ombre de contact.
import { toScreen, depthOf, facingFromDelta } from '../core/iso.js';
import { makeLook } from './looks.js';

const SPEED = 1.9;      // cases par seconde (rythme proche de Habbo)
// Longueur d'un cycle complet de marche (2 pas) en cases : calée sur l'amplitude des jambes de la planche,
// pour que le pied d'appui reste planté au sol pendant que le corps avance (pas de glissade).
const STRIDE = 1.0;

export class Avatar {
  constructor(scene, opts) {
    this.scene = scene;
    this.id = opts.id;
    this.name = opts.name;
    this.isPlayer = !!opts.isPlayer;
    this.x = opts.x + 0.5; this.y = opts.y + 0.5;
    this.facing = opts.facing || 'south';
    this.path = [];
    this.emote = null;
    this.onArrive = null;
    // PNJ en demi-définition : même taille à l'écran, quatre fois moins de mémoire
    this.res = opts.isPlayer ? 1 : 0.5;
    const d0 = scene.humanDef;
    this.def = this.res === 1 ? d0 : { ...d0, frameWidth: d0.frameWidth * this.res, frameHeight: d0.frameHeight * this.res, footY: d0.footY * this.res, scale: d0.scale / this.res };

    this.container = scene.add.container(0, 0);
    // ombre de contact : un halo doux + un cœur plus sombre sous les pieds
    this.shadow = scene.add.ellipse(0, 1, 64, 20, 0x000000, 0.22);
    this.shadowCore = scene.add.ellipse(0, 1, 40, 11, 0x000000, 0.34);
    this.body = scene.add.container(0, 0);
    this.sprite = scene.add.sprite(0, 0, '__DEFAULT');
    this.body.add(this.sprite);
    this.container.add([this.shadow, this.shadowCore, this.body]);

    this.label = scene.add.text(0, 0, (this.isPlayer ? '♛ ' : '') + this.name, {
      fontFamily: 'Nunito, Inter, system-ui, sans-serif', fontSize: '13px', fontStyle: 'bold',
      color: this.isPlayer ? '#ffffff' : '#f2ead8', backgroundColor: this.isPlayer ? '#121820ee' : '#12182099', padding: { x: 7, y: 3 }
    }).setOrigin(0.5, 1).setResolution(3).setVisible(false); // comme Habbo : le nom n'apparaît que quand on touche le personnage
    this.container.add(this.label);
    this.setLook(opts.look);
    this.place();
  }

  get tileX() { return Math.floor(this.x); }
  get tileY() { return Math.floor(this.y); }
  get height() { return this.def.frameHeight * this.def.scale; }

  setLook(look) {
    const d = this.def;
    this.look = look;
    const d0 = this.scene.humanDef;
    this.texKey = makeLook(this.scene, look, d0.frameWidth, d0.frameHeight, this.res);
    for (const [name, a] of Object.entries(d.animations || {})) {
      const k = this.texKey + ':' + name;
      if (!this.scene.anims.exists(k)) this.scene.anims.create({ key: k, frames: a.frames.map(f => ({ key: this.texKey, frame: f })), frameRate: a.fps || 10, repeat: -1 });
    }
    this.sprite.setTexture(this.texKey, d.directions[this.facing]);
    this.sprite.setOrigin(0.5, d.footY / d.frameHeight).setScale(d.scale);
    this.curAnim = null;
    if (this.seated) this.applyCrop();
    this.layout(); this.applyFrame();
  }

  layout() {
    const h = this.height, dy = this.seated ? 22 : 0;
    this.label.setPosition(0, -h * 0.97 + dy);
    if (this.hit) this.hit.setPosition(0, -h / 2);
  }

  showLabel(ms = 4000) {
    this.label.setVisible(true).setAlpha(1);
    if (this.labelTween) this.labelTween.stop();
    this.labelTween = this.scene.tweens.add({ targets: this.label, alpha: 0, delay: ms, duration: 400, onComplete: () => this.label.setVisible(false) });
  }

  makeInteractive(onTap) {
    const h = this.height;
    this.hit = this.scene.add.zone(0, -h / 2, 60, h).setInteractive({ useHandCursor: true });
    this.hit.on('pointerdown', (p, lx, ly, ev) => { ev.stopPropagation(); onTap(this); });
    this.container.add(this.hit);
  }

  face(dir) { if (dir && dir !== this.facing) { this.facing = dir; this.applyFrame(); this.placeWeapon(); } }
  faceTowards(x, y) { this.face(facingFromDelta(x - this.x, y - this.y)); }

  applyFrame() {
    const walking = this.path.length > 0 && !this.seated;
    const a = walking && this.def.animations['walk_' + this.facing];
    if (a) {
      // image du cycle choisie selon la distance parcourue (pieds verrouillés au sol)
      const k = Math.floor(((this.dist || 0) % STRIDE) / STRIDE * a.frames.length) % a.frames.length;
      this.sprite.setFrame(a.frames[k]);
    } else this.sprite.setFrame(this.def.directions[this.facing]);
  }

  // ---------- Assis ----------
  applyCrop() { this.sprite.setCrop(0, 0, this.def.frameWidth, Math.round(this.def.footY * 0.63)); }
  sit(facing, depth) {
    this.seated = true; this.seatDepth = depth; this.path = [];
    this.face(facing); this.applyFrame(); this.applyCrop(); this.layout();
    this.shadow.setVisible(false); this.shadowCore.setVisible(false);
  }
  stand() {
    if (!this.seated) return;
    this.seated = false; this.seatDepth = null; this.sprite.setCrop(); this.layout();
    this.shadow.setVisible(true); this.shadowCore.setVisible(true);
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
    const hy = -this.height * 0.36;
    w.setVisible(f !== 'north');
    if (f === 'east') w.setTexture('weapon:' + k).setPosition(7, hy).setRotation(long ? .35 : .15);
    else if (f === 'west') w.setTexture('weapon:' + k + ':l').setPosition(-7, hy).setRotation(long ? -.35 : -.15);
    else w.setTexture('weapon:' + k + ':l').setPosition(-19, hy + 2).setRotation(long ? -1.1 : -.6);
    this.body.bringToTop(w);
  }

  // ---------- Déplacement ----------
  setPath(path, onArrive) {
    if (path && path.length) this.stand();
    this.path = path ? path.slice() : [];
    this.onArrive = onArrive || null;
    this.applyFrame();
    if (!this.path.length && onArrive) { this.onArrive = null; onArrive(); }
  }
  stop() { this.path = []; this.applyFrame(); }

  update(dt) {
    if (this.path.length) {
      const t = this.path[0], tx = t.x + 0.5, ty = t.y + 0.5;
      if (!t.entered) { t.entered = true; if (this.beforeStep && this.beforeStep(t) === false) { this.applyFrame(); this.place(); return; } }
      const vx = tx - this.x, vy = ty - this.y, d = Math.hypot(vx, vy), step = SPEED * dt;
      this.face(facingFromDelta(vx, vy));
      if (d <= step) {
        this.x = tx; this.y = ty; this.path.shift();
        if (!this.path.length) { this.applyFrame(); const cb = this.onArrive; this.onArrive = null; cb && cb(); }
      } else { this.x += vx / d * step; this.y += vy / d * step; }
      this.dist = (this.dist || 0) + Math.min(step, d);
      this.applyFrame();
      this.idleT = 0;
    } else if (this.dist && (this.idleT = (this.idleT || 0) + dt) > .25) this.dist = 0; // cycle repris d'une case à l'autre
    this.animate(dt);
    this.place();
  }

  animate(dt) {
    let bob = 0, rot = 0, sy = 1;
    const moving = this.path.length > 0;
    if (moving && !this.seated) {
      // balancement du buste synchronisé avec les pas, et poids du corps à chaque appui
      const ph = (this.dist || 0) / STRIDE * Math.PI * 2;
      rot = Math.sin(ph) * (this.facing === 'east' || this.facing === 'west' ? 0.012 : 0.022);
      this.contact = Math.abs(Math.cos(ph));
    } else this.contact = 0;
    if (!moving && !this.seated) { // respiration discrète à l'arrêt
      const t = this.scene.time.now / 1000 + this.id.length;
      sy = 1 + Math.sin(t * 2.1) * 0.006;
    }
    if (this.emote) {
      const e = this.emote; e.t += dt;
      if (e.kind === 'dance') { bob = -Math.abs(Math.sin(e.t * 9)) * 8; rot = Math.sin(e.t * 4.5) * 0.08; }
      if (e.kind === 'wave' || e.kind === 'hello') bob = -Math.abs(Math.sin(e.t * 12)) * 4 * Math.max(0, 1 - e.t / 1.2);
      if (e.kind === 'jump') bob = -Math.max(0, Math.sin(Math.min(e.t, 0.6) / 0.6 * Math.PI)) * 26;
      if (e.t > e.duration) this.emote = null;
    }
    if (this.seated) { bob = 22; rot = 0; sy = 1; }
    this.body.y = bob; this.body.rotation = rot; this.body.scaleY = sy;
    // l'ombre se resserre quand le personnage décolle du sol (saut, danse)
    const lift = Math.min(1, -Math.min(0, bob) / 26);
    this.shadow.setScale(1 - lift * .35); this.shadowCore.setScale((1 - lift * .4) * (1 + (this.contact || 0) * .1), 1 - lift * .4).setAlpha(.34 * (1 - lift * .5));
  }

  playEmote(kind, duration = 1.4) { if (!this.seated) this.emote = { kind, t: 0, duration }; }

  place() {
    const p = toScreen(this.x, this.y);
    this.container.setPosition(p.x, p.y);
    this.container.setDepth(this.seated && this.seatDepth != null ? this.seatDepth + 1 : depthOf(this.x, this.y, 10));
  }

  destroy() { this.container.destroy(); }
}
