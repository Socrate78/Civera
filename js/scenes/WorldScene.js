// Monde ouvert : une seule scène pour toute la ville. On marche, on conduit, on entre dans les bâtiments
// sans chargement : la façade s'efface et l'intérieur apparaît, comme une maquette (façon Habbo / Sims).
import { toWorld, toScreen, depthOf, facingFromDelta } from '../core/iso.js';
import { state, save, addXP, uid, PROPERTY_TYPES } from '../core/state.js';
import { buildWorld, spawnWorldFurniture, removeWorldFurniture, rebuildWorldNav, buildingAt, isRoadTile, districtAt, BUILDINGS, INTERIORS, STREET_NPCS, W, H, OX, G, FLOOR_TO_G, frameOf } from '../world/world.js?v=13';
import { FURNITURE, footprint } from '../world/furniture.js';
import { Avatar } from '../world/avatar.js';
import { ensureWeaponTexture, WEAPONS } from '../world/weapons.js';
import { Vehicle, VEHICLES, CAR_COLORS } from '../world/vehicles.js';
import { DEFAULT_LOOK } from '../world/looks.js';
import { bake } from '../world/paint.js';

const TRAFFIC = 22;

export class WorldScene extends Phaser.Scene {
  constructor() { super('World'); }

  init(data) {
    this.ui = data.ui;
    this.placing = null; this.ghost = null; this.ghostTiles = null; this.hover = null; this.marker = null;
    this.driving = null; this.vehicles = []; this.traffic = []; this.inside = null; this.waypoint = null;
  }

  create() {
    const manifest = this.cache.json.get('manifest');
    this.manifest = manifest;
    this.humanDef = manifest.avatars.human;
    window.civoraScene = this;
    this.cameras.main.setBackgroundColor('#1b7fa3');
    for (const k of Object.keys(WEAPONS)) ensureWeaponTexture(this, k);

    this.world = buildWorld(this, manifest);
    this.nav = this.world.nav; this.roadNav = this.world.roadNav; this.objects = this.world.objects;
    this.bigs = this.world.buildings;

    // Agrandissement de la carte : les positions des anciennes sauvegardes sont décalées vers le nouveau Centre
    if (state.worldV !== 2) {
      if (state.pos) state.pos.x += OX;
      for (const c of state.cars) if (c.x != null) c.x += OX;
      state.worldV = 2; save();
    }
    // Joueur (position sauvegardée, sinon dans le hall de l'hôtel)
    const start = state.pos && this.nav.inside(state.pos.x, state.pos.y) ? state.pos : { x: 24 + OX, y: 19 };
    const sp = this.freeTileNear(start.x, start.y);
    this.player = new Avatar(this, { id: 'player', name: state.nickname, isPlayer: true, x: sp.x, y: sp.y, facing: 'south', look: state.look || DEFAULT_LOOK });
    this.player.beforeStep = t => this.checkStep(this.player, t);
    this.player.makeInteractive(p => this.selectActor(p));

    // PNJ : intérieurs (coordonnées relatives au bâtiment) + rue
    this.npcs = [];
    for (const b of BUILDINGS) if (b.enter && !b.plot) for (const n of INTERIORS[b.enter].npcs || []) this.addNpc({ ...n, x: b.x + n.x, y: b.y + n.y });
    for (const n of STREET_NPCS) this.addNpc(n);

    // Véhicules du joueur + trafic
    for (const rec of state.cars) {
      if (rec.world !== 1 || rec.x == null || !isRoadTile(rec.x, rec.y)) { rec.x = null; continue; }
      this.addVehicle(rec);
    }
    this.spawnTraffic();
    this.syncOccupants();

    // Mobilier cliquable
    for (const o of this.objects) this.bindFurniture(o);
    // Ascenseur du hall
    const hotel = BUILDINGS.find(b => b.id === 'hotel');
    this.cameras.main.roundPixels = false;
    const e0 = toScreen(hotel.x + 6.15, hotel.y), e1 = toScreen(hotel.x + 7.85, hotel.y);
    this.lift = this.add.zone((e0.x + e1.x) / 2, (e0.y + e1.y) / 2 - 60, e1.x - e0.x, 120).setInteractive({ useHandCursor: true }).setDepth(depthOf(hotel.x, hotel.y, -50));
    this.lift.on('pointerdown', (p, lx, ly, ev) => { if (this.inside?.id !== 'hotel') return; ev.stopPropagation(); this.ui.toast('Les suites et le rooftop de l’hôtel ouvrent bientôt.'); });

    // Entrées
    this.input.on('pointerdown', (p, over) => {
      if (p.rightButtonDown()) { if (this.placing) this.cancelPlacing(); return; }
      if (this.input.pointer2.isDown || this.pinching) return;
      const t = this.pointerTile(p);
      if (this.placing) { this.tryPlace(t); return; }
      if (this.driving) { this.driveTo(t); return; }
      if (over && over.length) return;
      if (!this.nav.inside(t.x, t.y)) return;
      this.walkTo(t.x, t.y);
    });
    this.input.on('pointermove', p => { const t = this.pointerTile(p); if (this.placing) this.moveGhost(t); else if (!p.wasTouch) this.showHover(t); });
    this.keys = this.input.keyboard.addKeys('W,A,S,D,Z,Q,UP,DOWN,LEFT,RIGHT', false);
    this.input.keyboard.on('keydown-SPACE', () => { if (!this.typing()) this.interactNearest(); });
    this.input.keyboard.on('keydown-R', () => { if (!this.typing() && this.placing) this.rotateGhost(); });
    this.input.keyboard.on('keydown-ESC', () => { if (this.placing) this.cancelPlacing(); });
    if (this.input.mouse) this.input.mouse.disableContextMenu();

    // Caméra proche, qui suit le joueur
    const tl = toScreen(0, 0), tr = toScreen(W, 0), bl = toScreen(0, H), br = toScreen(W, H);
    this.worldBounds = [bl.x - 200, tl.y - 500, tr.x - bl.x + 400, br.y - tl.y + 700];
    this.cameras.main.setBounds(...this.worldBounds);
    this.setupZoom();
    this.fitZoom();
    const onResize = () => this.fitZoom();
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));

    // Eau animée
    this.waterT = 0;
    this.time.addEvent({ delay: 650, loop: true, callback: () => { this.waterT++; for (const [x, y, t, bob] of this.world.water) bob.setFrame(frameOf(t, x, y, this.waterT)); } });
    // Sauvegarde régulière de la position
    this.time.addEvent({ delay: 3000, loop: true, callback: () => { state.pos = { x: this.player.tileX, y: this.player.tileY }; save(); } });

    this.applyWeapon(false);
    this.updateInside(true);
    this.ui.onSceneReady(this);
  }

  // ---------- Utilitaires ----------
  typing() { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT'); }
  pointerTile(p) { const w = this.cameras.main.getWorldPoint(p.x, p.y), g = toWorld(w.x, w.y); return { x: Math.floor(g.x), y: Math.floor(g.y) }; }
  get dpr() { return this.game.registry.get('dpr') || 1; }
  // Cadrage façon Habbo : un personnage occupe environ 15 % de la hauteur de l'écran.
  fitZoom(smooth) {
    const cssW = this.scale.width / this.dpr, cssH = this.scale.height / this.dpr;
    const avatarH = this.humanDef.frameHeight * this.humanDef.scale;
    // dans une pièce, caméra plus proche (comme une pièce Habbo) ; dehors, un peu plus large pour voir la ville
    let z = (Math.min(cssH, cssW * 1.6) * (this.inside ? 0.21 : 0.155)) / avatarH;
    z = Phaser.Math.Clamp(z, 0.5, 1.5) * this.userZoom * this.dpr;
    const cam = this.cameras.main;
    if (smooth) cam.zoomTo(z, 380, 'Sine.easeInOut', true); else cam.setZoom(z);
    this.frameCamera();
  }
  // La caméra suit le joueur ; dans un bâtiment, elle reste dans les limites de la pièce (rien d'autre à l'écran).
  frameCamera() {
    const cam = this.cameras.main, b = this.inside;
    if (this.driving) return;
    if (b) {
      const wh = (b.plot ? 130 : INTERIORS[b.enter].wallH || 130) + 60;
      const l = toScreen(b.x, b.y + b.d).x - 30, r = toScreen(b.x + b.w, b.y).x + 30, top = toScreen(b.x, b.y).y - wh, bot = toScreen(b.x + b.w, b.y + b.d).y + 70;
      cam.setBounds(l, top, r - l, bot - top);
    } else cam.setBounds(...this.worldBounds);
    cam.startFollow(this.player.container, true, 0.12, 0.12, 0, b ? 30 : 60);
  }
  // Zoom joueur : molette, pincement à deux doigts, boutons + / −
  zoomBy(f) {
    this.userZoom = Phaser.Math.Clamp(this.userZoom * f, 0.45, 1.8);
    state.zoom = this.userZoom; this.fitZoom();
  }
  setupZoom() {
    this.userZoom = state.zoom || 1;
    this.input.on('wheel', (p, over, dx, dy) => this.zoomBy(dy > 0 ? 0.9 : 1.11));
    let pinch = null;
    this.input.on('pointermove', () => {
      const a = this.input.pointer1, b = this.input.pointer2;
      if (a.isDown && b.isDown) {
        const d = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
        if (pinch) this.zoomBy(d / pinch);
        pinch = d; this.pinching = true;
      } else pinch = null;
    });
    this.input.on('pointerup', () => { if (!this.input.pointer1.isDown || !this.input.pointer2.isDown) { pinch = null; setTimeout(() => this.pinching = false, 80); } });
  }
  freeTileNear(x, y) {
    for (let r = 0; r < 8; r++) for (let j = y - r; j <= y + r; j++) for (let i = x - r; i <= x + r; i++) if (this.nav.inside(i, j) && !this.nav.isBlocked(i, j)) return { x: i, y: j };
    return { x, y };
  }
  worldToCss(x, y) { // position écran (pixels CSS) d'un point du monde
    const s = toScreen(x, y), cam = this.cameras.main;
    return { x: (s.x - cam.worldView.x) * cam.zoom / this.dpr, y: (s.y - cam.worldView.y) * cam.zoom / this.dpr };
  }

  addNpc(n) {
    const a = new Avatar(this, { id: n.id, name: n.name, x: n.x, y: n.y, facing: n.facing, look: { ...DEFAULT_LOOK, ...n.look } });
    a.role = n.role; a.home = { x: n.x, y: n.y };
    a.makeInteractive(npc => this.selectActor(npc));
    a.beforeStep = t => this.checkStep(a, t);
    if (n.role === 'wander') this.scheduleWander(a);
    this.npcs.push(a);
  }

  syncOccupants() {
    for (const n of this.npcs) this.nav.setOccupant(n.id, n.tileX, n.tileY);
    if (this.driving) this.nav.dynamic.delete('player'); else this.nav.setOccupant('player', this.player.tileX, this.player.tileY);
    for (const v of [...this.vehicles, ...this.traffic]) { this.nav.setOccupant('car:' + v.id, v.tileX, v.tileY); this.roadNav.setOccupant('car:' + v.id, v.tileX, v.tileY); }
  }

  // ---------- Déplacement à pied ----------
  walkTo(tx, ty, onArrive) {
    const p = this.player;
    this.syncOccupants();
    if (tx === p.tileX && ty === p.tileY) { this.arrived(p, onArrive); return true; }
    const path = this.nav.findPath(p.tileX, p.tileY, tx, ty, 'player');
    if (!path) { this.ui.toast('Impossible d’aller ici.'); return false; }
    this.showMarker(tx, ty);
    p.goal = { x: tx, y: ty };
    p.setPath(path, () => this.arrived(p, onArrive));
    return true;
  }

  checkStep(a, t) {
    this.syncOccupants();
    const occ = this.nav.occupiedBy(t.x, t.y, a.id);
    if (!occ) { this.nav.setOccupant(a.id, t.x, t.y); return true; }
    const cb = a.onArrive;
    a.path = []; a.onArrive = null;
    if (a === this.player && a.goal) {
      const path = this.nav.findPath(a.tileX, a.tileY, a.goal.x, a.goal.y, 'player');
      if (path && path.length) { a.path = path; a.onArrive = cb; }
    }
    a.applyFrame();
    return false;
  }

  arrived(a, cb) {
    const key = a.tileX + ',' + a.tileY;
    const seat = this.nav.seats.get(key);
    if (seat) a.sit(seat.facing, seat.obj.img.depth);
    const trig = this.nav.triggers.get(key);
    if (trig && a === this.player) {
      if (trig.startsWith('panel:')) this.ui.openPanel(trig.slice(6));
      if (trig.startsWith('plot:')) this.ui.openPanel('plot', trig.slice(5));
    }
    cb && cb();
  }

  keyboardStep() {
    const k = this.keys, p = this.player;
    if (!k || this.typing() || p.path.length || this.placing) return;
    let sx = 0, sy = 0;
    if (k.LEFT.isDown || k.A.isDown || k.Q.isDown) sx--;
    if (k.RIGHT.isDown || k.D.isDown) sx++;
    if (k.UP.isDown || k.W.isDown || k.Z.isDown) sy--;
    if (k.DOWN.isDown || k.S.isDown) sy++;
    if (!sx && !sy) return;
    const dx = Math.sign(sx + sy), dy = Math.sign(sy - sx);
    this.syncOccupants();
    const seatOk = this.nav.seatAt(p.tileX + dx, p.tileY + dy) && !this.nav.occupiedBy(p.tileX + dx, p.tileY + dy, 'player');
    if (!this.nav.canStep(p.tileX, p.tileY, dx, dy, 'player', seatOk)) { if (!p.seated) p.face(facingFromDelta(dx, dy)); return; }
    p.goal = { x: p.tileX + dx, y: p.tileY + dy };
    p.setPath([{ x: p.tileX + dx, y: p.tileY + dy }], () => this.arrived(p));
  }

  tileGraphic(x, y, color, la, fa) {
    const a = toScreen(x, y), b = toScreen(x + 1, y), c = toScreen(x + 1, y + 1), d = toScreen(x, y + 1);
    const g = this.add.graphics().setDepth(-800000);
    g.lineStyle(2.5, color, la); g.strokePoints([a, b, c, d], true);
    g.fillStyle(color, fa); g.fillPoints([a, b, c, d], true);
    return g;
  }
  showMarker(x, y) {
    if (this.marker) this.marker.destroy();
    const g = this.tileGraphic(x, y, 0xffd36b, .95, .2); this.marker = g;
    this.tweens.add({ targets: g, alpha: 0, duration: 900, delay: 300, onComplete: () => g.destroy() });
  }
  showHover(t) {
    if (this.hover) { this.hover.destroy(); this.hover = null; }
    if (!this.nav.inside(t.x, t.y)) return;
    this.hover = this.tileGraphic(t.x, t.y, 0xffffff, .5, .07);
  }

  // ---------- Bâtiments : entrer sans chargement ----------
  updateInside(force) {
    const b = this.driving ? null : buildingAt(this.world, this.player.tileX, this.player.tileY);
    const dist = districtAt(this.player.tileX, this.player.tileY);
    if (b === this.inside && !force) { if (!b && dist !== this.lastDistrict) { this.lastDistrict = dist; this.ui.locationChanged(this.locationInfo()); } return; }
    this.lastDistrict = dist;
    const prev = this.inside; this.inside = b;
    if (prev && prev !== b) {
      this.tweens.add({ targets: prev.ext, alpha: 1, duration: 260 });
      prev.close();
      for (const o of this.hiddenStatic || []) o.setVisible(true);
      for (const c of this.fadedStatic || []) this.tweens.add({ targets: c, alpha: 1, duration: 260 });
      this.hiddenStatic = []; this.fadedStatic = [];
    }
    if (b) {
      this.tweens.add({ targets: b.ext, alpha: 0, duration: 260 });
      b.open();
      // ce qui est derrière les murs du fond est masqué, ce qui est devant et chevauche la pièce est estompé
      this.hiddenStatic = []; this.fadedStatic = [];
      for (const c of this.bigs) {
        if (c === b) continue;
        if (this.isBehind(b, c.x + c.w - .5, c.y + c.d - .5) || this.isBehind(b, c.x, c.y)) { c.ext.setVisible(false); this.hiddenStatic.push(c.ext); }
        else if (c.sx1 > b.sx0 && c.sx0 < b.sx1 && c.sy1 > b.sy0 && c.sy0 < b.sy1 && (c.x >= b.x + b.w || c.y >= b.y + b.d)) { this.tweens.add({ targets: c.ext, alpha: .22, duration: 260 }); this.fadedStatic.push(c.ext); }
      }
      // dans une pièce on ne voit que la pièce : tout le décor extérieur est masqué
      for (const o of this.objects) if (o.bld !== b.id) { o.img.setVisible(false); this.hiddenStatic.push(o.img); }
    }
    this.applyWeapon(true);
    this.ui.locationChanged(this.locationInfo());
    if (this.humanDef) this.fitZoom(!force);
  }
  locationInfo() {
    const b = this.inside;
    if (!b) {
      return { name: districtAt(this.player.tileX, this.player.tileY), safe: false, editable: false };
    }
    if (b.plot) return { name: PROPERTY_TYPES[b.plot].name, safe: false, editable: !!b.plotRec, plot: b.plot };
    const def = INTERIORS[b.enter];
    return { name: def.name, safe: !!def.safe, editable: false };
  }
  // Un point est-il caché par les murs du fond du bâtiment b ?
  isBehind(b, x, y) {
    if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.d) return false;
    return (y < b.y && x < b.x + b.w + 1.5) || (x < b.x && y < b.y + b.d + 1.5);
  }
  get safeZone() { return this.inside && !this.inside.plot && INTERIORS[this.inside.enter].safe; }

  // ---------- PNJ ----------
  scheduleWander(a) {
    this.time.delayedCall(3000 + Math.random() * 4500, () => {
      if (!a.container.active) return;
      if (!a.path.length && !a.talking) {
        this.syncOccupants();
        for (let tries = 0; tries < 14; tries++) {
          const tx = a.home.x + Phaser.Math.Between(-5, 5), ty = a.home.y + Phaser.Math.Between(-5, 5);
          if (this.nav.seatAt(tx, ty) || this.nav.triggers.has(tx + ',' + ty) || isRoadTile(tx, ty)) continue;
          if (buildingAt(this.world, tx, ty) !== buildingAt(this.world, a.tileX, a.tileY)) continue;
          const path = this.nav.findPath(a.tileX, a.tileY, tx, ty, a.id);
          if (path && path.length && path.length < 14) { a.setPath(path); break; }
        }
      }
      this.scheduleWander(a);
    });
  }

  // ---------- Véhicules ----------
  addVehicle(rec, traffic = false) {
    const v = new Vehicle(this, rec);
    v.traffic = traffic;
    v.beforeStep = t => this.carStep(v, t);
    if (!traffic) {
      v.img.setInteractive({ pixelPerfect: true, useHandCursor: true });
      v.img.on('pointerdown', (p, lx, ly, ev) => { if (this.driving || this.placing) return; ev.stopPropagation(); this.goEnterCar(v); });
      this.vehicles.push(v);
    } else this.traffic.push(v);
    return v;
  }
  carStep(v, t) {
    this.syncOccupants();
    if (this.nav.occupiedBy(t.x, t.y, 'car:' + v.id)) {
      if (v.traffic && v.wait > 2.5) { v.path = []; v.wait = 0; } // bloqué : on change d'itinéraire
      return false;
    }
    this.nav.setOccupant('car:' + v.id, t.x, t.y); this.roadNav.setOccupant('car:' + v.id, t.x, t.y);
    return true;
  }
  spawnTraffic() {
    const models = ['citadine', 'berline', 'suv', 'taxi', 'coupe', 'scooter'], colors = Object.keys(CAR_COLORS);
    let n = 0, guard = 0;
    while (n < TRAFFIC && guard++ < 500) {
      const x = Phaser.Math.Between(0, 99), y = Phaser.Math.Between(0, H - 1);
      if (!isRoadTile(x, y) || this.roadNav.isBlocked(x, y) || Math.hypot(x - this.player.tileX, y - this.player.tileY) < 4) continue;
      this.syncOccupants();
      if (this.nav.occupiedBy(x, y)) continue;
      this.addVehicle({ id: 'traffic' + n, model: models[n % models.length], color: colors[(n * 3) % colors.length], x, y, dir: 'xp' }, true);
      n++;
    }
  }
  driveTraffic(v) {
    if (v.path.length) return;
    this.syncOccupants();
    for (let tries = 0; tries < 6; tries++) {
      const tx = v.tileX + Phaser.Math.Between(-16, 16), ty = v.tileY + Phaser.Math.Between(-16, 16);
      if (!isRoadTile(tx, ty) || this.roadNav.isBlocked(tx, ty, 'car:' + v.id)) continue;
      const path = this.roadNav.findPath(v.tileX, v.tileY, tx, ty, 'car:' + v.id, true);
      if (path && path.length > 3) { v.setPath(path); return; }
    }
  }
  goEnterCar(v) {
    const p = this.player;
    if (Math.hypot(v.x - p.x, v.y - p.y) <= 1.6) return this.enterCar(v);
    this.syncOccupants();
    const res = this.nav.approach(p.tileX, p.tileY, v.tileX, v.tileY, 1.5, 'player');
    if (!res) return this.ui.toast('Impossible d’atteindre le véhicule.');
    p.goal = res.tile; p.setPath(res.path, () => this.enterCar(v));
  }
  enterCar(v) {
    const p = this.player;
    p.stand(); p.path = [];
    this.driving = v; this.nav.dynamic.delete('player');
    p.container.setVisible(false);
    this.cameras.main.startFollow(v.img, true, 0.1, 0.1, 0, 30);
    this.updateInside();
    this.ui.driveBar(v, VEHICLES[v.model]);
  }
  leaveCar() {
    const v = this.driving; if (!v) return;
    this.syncOccupants();
    let spot = null;
    for (const r of [1, 2, 3]) {
      for (let j = v.tileY - r; j <= v.tileY + r && !spot; j++) for (let i = v.tileX - r; i <= v.tileX + r && !spot; i++)
        if (this.nav.inside(i, j) && !this.nav.isBlocked(i, j, 'player') && !isRoadTile(i, j)) spot = { x: i, y: j };
      if (spot) break;
    }
    if (!spot) for (let j = v.tileY - 1; j <= v.tileY + 1 && !spot; j++) for (let i = v.tileX - 1; i <= v.tileX + 1 && !spot; i++) if (!this.nav.isBlocked(i, j, 'player')) spot = { x: i, y: j };
    if (!spot) return this.ui.toast('Pas de place pour descendre ici.');
    v.path = []; v.save(); v.rec.world = 1; save();
    const p = this.player; p.x = spot.x + .5; p.y = spot.y + .5; p.place(); p.container.setVisible(true);
    this.driving = null; this.syncOccupants();
    this.frameCamera();
    this.ui.driveBar(null);
  }
  driveTo(t) {
    const v = this.driving; this.syncOccupants();
    let best = null, bd = 1e9;
    for (let j = t.y - 6; j <= t.y + 6; j++) for (let i = t.x - 6; i <= t.x + 6; i++) {
      if (!this.roadNav.inside(i, j) || this.roadNav.isBlocked(i, j, 'car:' + v.id)) continue;
      const d = Math.hypot(i - t.x, j - t.y); if (d < bd) { bd = d; best = { x: i, y: j }; }
    }
    if (!best) return this.ui.toast('Vise une route.');
    const path = this.roadNav.findPath(v.tileX, v.tileY, best.x, best.y, 'car:' + v.id, true);
    if (!path) return this.ui.toast('Route bloquée.');
    this.showMarker(best.x, best.y);
    v.setPath(path, () => { v.save(); v.rec.world = 1; save(); });
  }
  driveStep() {
    const k = this.keys, v = this.driving; if (!k || this.typing() || v.path.length) return;
    let dx = 0, dy = 0;
    if (k.RIGHT.isDown || k.D.isDown) dx = 1; else if (k.LEFT.isDown || k.A.isDown || k.Q.isDown) dx = -1;
    else if (k.DOWN.isDown || k.S.isDown) dy = 1; else if (k.UP.isDown || k.W.isDown || k.Z.isDown) dy = -1;
    if (!dx && !dy) return;
    this.syncOccupants();
    const nx = v.tileX + dx, ny = v.tileY + dy;
    if (!this.roadNav.inside(nx, ny) || this.roadNav.isBlocked(nx, ny, 'car:' + v.id)) { v.setDir(dx > 0 ? 'xp' : dx < 0 ? 'xn' : dy > 0 ? 'yp' : 'yn'); return; }
    v.setPath([{ x: nx, y: ny }], () => { v.save(); v.rec.world = 1; save(); });
  }
  summonCar(rec) {
    const p = this.player; this.syncOccupants();
    let best = null, bd = 1e9;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (!isRoadTile(i, j) || this.roadNav.isBlocked(i, j, 'car:' + rec.id)) continue;
      const d = Math.hypot(i - p.tileX, j - p.tileY); if (d < bd) { bd = d; best = { x: i, y: j }; }
    }
    if (!best) return;
    rec.x = best.x; rec.y = best.y; rec.world = 1; rec.dir = rec.dir || 'xp';
    const old = this.vehicles.find(v => v.id === rec.id); if (old) { old.destroy(); this.vehicles.splice(this.vehicles.indexOf(old), 1); }
    this.addVehicle(rec); save();
    this.ui.toast(VEHICLES[rec.model].name + ' garé tout près');
  }

  // ---------- Mobilier ----------
  bindFurniture(o) {
    o.img.setInteractive({ pixelPerfect: true, useHandCursor: true });
    o.img.on('pointerdown', (p, lx, ly, ev) => {
      if (this.placing || this.driving) return;
      ev.stopPropagation();
      const b = o.bld && this.world.buildings.find(x => x.id === o.bld);
      if (b && b.plot && b.plotRec && this.inside === b) { this.ui.furniMenu(o); return; }
      this.useFurniture(o);
    });
  }
  useFurniture(o) {
    if (o.def.seat) return this.sitOn(o);
    if (o.def.walkable) { const t = this.pointerTile(this.input.activePointer); return this.walkTo(t.x, t.y); }
    if (o.def.interact) return this.goUseObject(o);
    const t = this.pointerTile(this.input.activePointer);
    if (this.nav.inside(t.x, t.y) && !this.nav.isBlocked(t.x, t.y)) this.walkTo(t.x, t.y);
  }
  sitOn(o) {
    const p = this.player; let best = null, bd = 1e9;
    this.syncOccupants();
    for (let j = o.y; j < o.y + o.d; j++) for (let i = o.x; i < o.x + o.w; i++) {
      if (this.nav.occupiedBy(i, j, 'player')) continue;
      const d = Math.hypot(i - p.tileX, j - p.tileY); if (d < bd) { bd = d; best = { x: i, y: j }; }
    }
    if (!best) return this.ui.toast('Plus de place.');
    this.walkTo(best.x, best.y);
  }
  goUseObject(o) {
    const p = this.player, cx = o.x + o.w / 2, cy = o.y + o.d / 2;
    if (Math.abs(p.x - cx) <= o.w / 2 + 1.2 && Math.abs(p.y - cy) <= o.d / 2 + 1.2) { this.useObject(o); return; }
    this.syncOccupants();
    const res = this.nav.approach(p.tileX, p.tileY, Math.floor(cx), Math.floor(cy), Math.max(o.w, o.d) / 2 + 1.1, 'player');
    if (!res) return;
    p.goal = res.tile; p.setPath(res.path, () => this.useObject(o));
  }
  useObject(o) {
    const p = this.player; p.faceTowards(o.x + o.w / 2, o.y + o.d / 2);
    if (o.def.interact === 'wish') {
      if (!state.wish) { state.wish = true; state.money += 10; addXP(20, this.ui.toast); this.ui.toast('Tu lances une pièce… Vœu exaucé ! +10 C$ · +20 XP'); }
      else this.ui.toast('L’eau scintille.');
      p.playEmote('jump', .7); save(); this.ui.refresh();
    }
  }

  // ---------- Décoration de ses logements ----------
  get plotB() { return this.inside && this.inside.plot && this.inside.plotRec ? this.inside : null; }
  startPlacing(spec) {
    const b = this.plotB;
    if (!b) { this.ui.toast('Entre dans un de tes logements pour poser tes meubles.'); return false; }
    this.cancelPlacing(true);
    this.placing = { type: spec.type, rot: spec.rot || 0, fromInv: spec.fromInv || null, moving: spec.moving || null, x: -99, y: -99, b };
    if (spec.moving) { const o = spec.moving; o.img.setVisible(false); o.img.disableInteractive(); this.placing.ignore = o; }
    this.ui.placingBar(this.placing, FURNITURE[spec.type]);
    this.moveGhost(spec.moving ? { x: spec.moving.x, y: spec.moving.y } : this.freeSpotNear(spec, this.player.tileX, this.player.tileY));
    return true;
  }
  canPlaceHere(pl) {
    const fp = footprint(pl), b = pl.b;
    for (let j = pl.y; j < pl.y + fp.d; j++) for (let i = pl.x; i < pl.x + fp.w; i++) {
      if (i < b.x || j < b.y || i >= b.x + b.w || j >= b.y + b.d) return false;
      if (i === b.doorIn.x && j === b.doorIn.y) return false;
      if (FURNITURE[pl.type].walkable) continue;
      for (const o of this.objects) if (o !== pl.ignore && !o.def.walkable && i >= o.x && i < o.x + o.w && j >= o.y && j < o.y + o.d) return false;
      for (const a of [this.player, ...this.npcs]) if (a.tileX === i && a.tileY === j) return false;
    }
    return true;
  }
  freeSpotNear(spec, x, y) {
    for (let r = 1; r < 10; r++) for (let j = y - r; j <= y + r; j++) for (let i = x - r; i <= x + r; i++)
      if (this.canPlaceHere({ ...spec, x: i, y: j, b: this.plotB })) return { x: i, y: j };
    return { x, y };
  }
  ghostKey(spec) {
    const def = FURNITURE[spec.type], fp = footprint(spec);
    const key = 'ghost:' + spec.type + ':' + fp.w + 'x' + fp.d + ':' + fp.back;
    if (!this.textures.exists(key)) {
      const o = { type: spec.type, x: 0, y: 0, w: fp.w, d: fp.d, back: fp.back };
      const b0 = { x: toScreen(0, fp.d).x - 40, y: toScreen(0, 0).y - def.height - 40 };
      bake(this, key, { x: b0.x, y: b0.y, w: toScreen(fp.w, 0).x + 40 - b0.x, h: toScreen(fp.w, fp.d).y + 16 - b0.y }, c => def.draw(c, o));
    }
    return key;
  }
  moveGhost(t) {
    const pl = this.placing; if (!pl) return;
    pl.x = t.x; pl.y = t.y;
    const fp = footprint(pl), def = FURNITURE[pl.type];
    const bx = toScreen(t.x, t.y + fp.d).x - 40, by = toScreen(t.x, t.y).y - def.height - 40;
    const key = this.ghostKey(pl);
    if (!this.ghost) this.ghost = this.add.image(bx, by, key).setOrigin(0).setAlpha(.78);
    this.ghost.setTexture(key).setPosition(bx, by).setDepth(depthOf(t.x + fp.w - .5, t.y + fp.d - .5, 6));
    pl.valid = this.canPlaceHere(pl);
    this.ghost.setTint(pl.valid ? 0xc8ffd2 : 0xff8080);
    if (this.ghostTiles) this.ghostTiles.destroy();
    this.ghostTiles = this.add.graphics().setDepth(-800000);
    for (let j = t.y; j < t.y + fp.d; j++) for (let i = t.x; i < t.x + fp.w; i++) this.ghostTiles.fillStyle(pl.valid ? 0x4ccb7a : 0xe2384d, .4).fillPoints([toScreen(i, j), toScreen(i + 1, j), toScreen(i + 1, j + 1), toScreen(i, j + 1)], true);
    this.ui.placingBar(pl, def);
  }
  rotateGhost() { if (!this.placing) return; this.placing.rot = (this.placing.rot + 1) % 4; this.moveGhost({ x: this.placing.x, y: this.placing.y }); }
  tryPlace(t, force) {
    const pl = this.placing; if (!pl) return;
    const touch = this.input.activePointer.wasTouch;
    if (!force && (pl.x !== t.x || pl.y !== t.y)) { this.moveGhost(t); if (touch) return; }
    if (!pl.valid) { this.ui.toast('Emplacement occupé.'); return; }
    const b = pl.b, rec = b.plotRec;
    if (pl.moving) {
      const src = pl.moving.src; src.x = pl.x - b.x; src.y = pl.y - b.y; src.rot = pl.rot;
      removeWorldFurniture(this.world, pl.moving);
      this.bindFurniture(spawnWorldFurniture(this.world, { ...src, x: pl.x, y: pl.y, src, bld: b.id }));
    } else {
      const src = { uid: pl.fromInv || uid(), type: pl.type, x: pl.x - b.x, y: pl.y - b.y, rot: pl.rot };
      rec.furni.push(src);
      if (pl.fromInv) state.furniInv = state.furniInv.filter(f => f.uid !== pl.fromInv);
      this.bindFurniture(spawnWorldFurniture(this.world, { ...src, x: pl.x, y: pl.y, src, bld: b.id }));
    }
    save(); this.endPlacing(); rebuildWorldNav(this.world); this.ui.toast('Meuble posé'); this.ui.refresh();
  }
  cancelPlacing(silent) {
    const pl = this.placing; if (!pl) return;
    if (pl.moving) { pl.moving.img.setVisible(true); pl.moving.img.setInteractive({ pixelPerfect: true, useHandCursor: true }); }
    this.endPlacing(); if (!silent) this.ui.toast('Placement annulé');
  }
  endPlacing() {
    this.placing = null;
    if (this.ghost) { this.ghost.destroy(); this.ghost = null; }
    if (this.ghostTiles) { this.ghostTiles.destroy(); this.ghostTiles = null; }
    this.ui.placingBar(null);
  }
  rotateFurniture(o) {
    const b = this.plotB; if (!b) return o;
    const src = o.src, old = src.rot || 0;
    for (let k = 1; k <= 4; k++) {
      const test = { type: o.type, x: o.x, y: o.y, rot: (old + k) % 4, ignore: o, b };
      if (this.canPlaceHere(test)) {
        src.rot = test.rot; removeWorldFurniture(this.world, o);
        const n = spawnWorldFurniture(this.world, { ...src, x: o.x, y: o.y, src, bld: b.id }); this.bindFurniture(n); rebuildWorldNav(this.world); save(); return n;
      }
    }
    this.ui.toast('Pas la place de le pivoter.'); return o;
  }
  pickupFurniture(o) {
    const b = this.plotB; if (!b) return;
    b.plotRec.furni = b.plotRec.furni.filter(f => f !== o.src);
    state.furniInv.push({ uid: o.src.uid || uid(), type: o.src.type });
    removeWorldFurniture(this.world, o); rebuildWorldNav(this.world); save(); this.ui.refresh();
    this.ui.toast(o.def.label + ' rangé dans l’inventaire');
  }
  // Sol et murs d'un logement : mise à jour sur place, sans recharger
  setRoomStyle(kind, key) {
    const b = this.plotB; if (!b) return;
    b.plotRec[kind] = key; save();
    if (kind === 'floor') {
      const t = FLOOR_TO_G[key] ?? G.WOOD;
      for (let j = b.y; j < b.y + b.d; j++) for (let i = b.x; i < b.x + b.w; i++) { this.world.ground[j * W + i] = t; this.world.bobs[j * W + i].setFrame(frameOf(t, i, j)); }
      this.ui.toast('Sol appliqué');
    } else this.refreshWorld();
  }
  // Achat d'un bien ou nouveau papier peint : on reconstruit le monde sur place (le joueur ne bouge pas,
  // seules les textures modifiées sont redessinées).
  refreshWorld() {
    state.pos = { x: this.player.tileX, y: this.player.tileY }; save();
    this.scene.restart({ ui: this.ui });
  }

  // ---------- Armes ----------
  applyWeapon(announce = true) {
    const k = state.equipped;
    if (k && this.safeZone) { if (this.player.weaponKind && announce) this.ui.toast('Zone sécurisée : ton arme reste rangée.'); this.player.setWeapon(null); return; }
    if (this.player.weaponKind !== k) this.player.setWeapon(k);
  }

  // Toucher un personnage : son nom s'affiche et sa fiche s'ouvre (comme Habbo)
  selectActor(a) {
    if (this.placing || this.driving) return;
    a.showLabel(4500);
    this.ui.actorCard(a);
  }

  // ---------- Interactions PNJ ----------
  goInteract(npc) {
    if (this.placing || this.driving) return;
    const p = this.player;
    if (Math.hypot(npc.x - p.x, npc.y - p.y) <= 2.3) { this.talkTo(npc); return; }
    this.syncOccupants();
    const res = this.nav.approach(p.tileX, p.tileY, npc.tileX, npc.tileY, 2.1, 'player');
    if (!res) { this.ui.toast('Je ne peux pas atteindre ' + npc.name.replace(/ ·.*/, '') + '.'); return; }
    this.showMarker(res.tile.x, res.tile.y);
    p.goal = res.tile; p.setPath(res.path, () => this.talkTo(npc));
  }
  nearestNpc() {
    const p = this.player; let best = null, bd = 1e9;
    for (const n of this.npcs) { const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < bd) { bd = d; best = n; } }
    if (best && buildingAt(this.world, best.tileX, best.tileY) !== this.inside) return null;
    return bd <= 2.3 ? best : null;
  }
  interactNearest() { const n = this.nearestNpc(); if (n) this.talkTo(n); else this.ui.toast('Approche-toi d’un personnage.'); }
  talkTo(npc) {
    const p = this.player;
    if (!p.seated) p.faceTowards(npc.x, npc.y);
    npc.faceTowards(p.x, p.y); npc.talking = true; npc.stop();
    this.time.delayedCall(4000, () => { npc.talking = false; });
    const say = msg => this.say(npc, msg), t = this.ui.toast;
    if (npc.role === 'meet') {
      if (!state.met) { state.met = true; state.money += 50; addXP(40, t); say('Bienvenue à Civora Beach, ' + state.nickname + ' ! Ton studio est à la Résidence Les Lilas, à l’ouest.'); t('Quête terminée · +50 C$ · +40 XP'); }
      else say('Le Calibre et Civora Motors sont à l’est, vers Ocean Drive.');
    } else if (npc.role === 'cafe') {
      if (!state.cafe) { state.cafe = true; state.money += 60; addXP(50, t); say('Un café pour toi, offert par la maison ☕'); t('Pause café · +60 C$ · +50 XP'); }
      else say('Reviens quand tu veux !');
    } else if (npc.role === 'parcel') {
      if (state.parcels < 3) {
        state.parcels++; state.money += 30; addXP(15, t);
        say('Colis ' + state.parcels + '/3 récupéré, merci !');
        if (state.parcels === 3) { state.money += 90; addXP(70, t); t('Mission « Le coursier » terminée · +90 C$'); } else t('Colis récupéré · +30 C$');
      } else say('Plus de colis pour aujourd’hui.');
    } else if (npc.role === 'police') {
      say(state.equipped && WEAPONS[state.equipped].permit && !state.permit ? 'Contrôle ! Tu as un permis pour cette arme ?' : state.equipped && !this.safeZone ? 'Range ton arme, on est pas au far west.' : 'Belle journée sur Ocean Drive. Restez prudents.');
    } else if (npc.role === 'gunshop') {
      say(state.permit ? 'Qu’est-ce qu’il te faut aujourd’hui ?' : 'Pour les armes à feu, il faut le permis.'); this.ui.openPanel('gunshop');
    } else if (npc.role === 'dealer') {
      say('Bienvenue chez Civora Motors ! Jette un œil au catalogue.'); this.ui.openPanel('cars');
    } else say(['Salut ! 👋', 'Il fait beau aujourd’hui !', 'Tu viens à la plage ?', 'Le club ouvre ce soir.'][Math.floor(Math.random() * 4)]);
    save(); this.ui.refresh();
  }
  say(actor, text, kind = 'say') { this.ui.chatBubble(actor, text, kind); }

  setLook(look) { this.player.setLook(look); this.applyWeapon(false); }
  setNickname(n) { this.player.name = n; this.player.label.setText('♛ ' + n); }

  // Tri de profondeur avec les grands bâtiments (un personnage à côté d'une façade visible passe devant)
  fixBigDepth(x, y, obj) {
    const sx = (x - y) * 48;
    for (const o of this.bigs) {
      if (o === this.inside) continue;
      if (x < o.x + o.w && y < o.y + o.d) continue;
      const left = (o.x - o.y - o.d) * 48 - 40, right = (o.x + o.w - o.y) * 48 + 40;
      if (sx > left && sx < right && obj.depth <= o.base) obj.setDepth(o.base + 1);
    }
  }

  update(time, delta) {
    const dt = Math.min(delta, 100) / 1000;
    if (this.driving) this.driveStep(); else this.keyboardStep();
    this.player.update(dt);
    for (const n of this.npcs) n.update(dt);
    for (const v of this.vehicles) v.update(dt);
    for (const v of this.traffic) { if (!v.path.length) this.driveTraffic(v); v.update(dt); }
    if (this.driving) { this.player.x = this.driving.x; this.player.y = this.driving.y; }
    this.updateInside();
    if (this.inside) { // personnages et véhicules cachés derrière les murs de la pièce où l'on se trouve
      const b = this.inside;
      for (const a of this.npcs) a.container.setVisible(buildingAt(this.world, a.tileX, a.tileY) === b);
      for (const v of [...this.vehicles, ...this.traffic]) v.img.setVisible(false);
    } else if (this.hadInside !== this.inside) {
      for (const a of this.npcs) a.container.setVisible(true);
      for (const v of [...this.vehicles, ...this.traffic]) v.img.setVisible(true);
    }
    this.hadInside = this.inside;
    for (const a of this.npcs) this.fixBigDepth(a.x, a.y, a.container);
    if (!this.driving) this.fixBigDepth(this.player.x, this.player.y, this.player.container);
    for (const v of [...this.vehicles, ...this.traffic]) this.fixBigDepth(v.x, v.y, v.img);
    this.ui.setNearby(this.placing || this.driving ? null : this.nearestNpc());
    this.ui.tick(dt);
  }
}
