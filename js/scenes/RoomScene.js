// Scène de pièce : affichage d'un lieu, joueur, PNJ, déplacement façon Habbo, sièges, portes,
// édition du mobilier dans ses propres logements et armes.
import { toWorld, toScreen, depthOf, facingFromDelta } from '../core/iso.js';
import { state, save, addXP, uid } from '../core/state.js';
import { buildRoom, spawnFurniture, removeFurniture, rebuildNav, canPlace, getRoom } from '../world/rooms.js';
import { FURNITURE, footprint } from '../world/furniture.js';
import { Avatar, registerAvatarDefs } from '../world/avatar.js';
import { ensureWeaponTexture, WEAPONS } from '../world/weapons.js';
import { bake } from '../world/paint.js';
import { Vehicle, VEHICLES } from '../world/vehicles.js';
import { isRoad } from '../world/city.js';
import { NavGrid } from '../core/pathfinding.js';

export class RoomScene extends Phaser.Scene {
  constructor() { super('Room'); }

  init(data) {
    this.ui = data.ui;
    this.roomId = data.room && getRoom(data.room) ? data.room : 'lobby';
    this.from = data.from || null; this.driving = null; this.vehicles = [];
    this.placing = null; this.marker = null; this.hover = null; this.ghost = null; this.ghostTiles = null; this.changing = false;
  }

  create() {
    const manifest = this.cache.json.get('manifest');
    this.manifest = manifest;
    registerAvatarDefs(this, manifest);
    window.civoraScene = this;
    this.cameras.main.setBackgroundColor('#0c0a12');
    for (const k of Object.keys(WEAPONS)) ensureWeaponTexture(this, k);

    this.rc = buildRoom(this, this.roomId, manifest);
    this.room = this.rc.room; this.nav = this.rc.nav; this.objects = this.rc.objects;
    state.room = this.roomId; save();

    // Joueur
    const outfit = (manifest.outfits || []).find(o => o.id === state.outfit) || { avatar: 'sofian' };
    const fromKey = this.from && this.from.startsWith('prop:') ? 'prop' : this.from;
    const entry = (this.room.entries && this.room.entries[fromKey]) || this.room.spawn;
    const sp = this.freeTileNear(entry.x, entry.y);
    this.player = new Avatar(this, { id: 'player', name: state.nickname, isPlayer: true, x: sp.x, y: sp.y, facing: 'east', layers: [outfit.avatar] });
    this.player.beforeStep = t => this.checkStep(this.player, t);
    this.applyWeapon(!!state.equipped);

    // PNJ
    this.npcs = (this.room.npcs || []).map(n => {
      const a = new Avatar(this, { id: n.id, name: n.name, x: n.x, y: n.y, facing: n.facing, layers: [n.avatar] });
      a.role = n.role; a.home = { x: n.x, y: n.y };
      a.makeInteractive(npc => this.goInteract(npc));
      a.beforeStep = t => this.checkStep(a, t);
      if (n.role === 'wander') this.scheduleWander(a);
      return a;
    });
    // Véhicules (quartiers extérieurs) : grille de route pour la conduite
    if (this.room.outdoor) {
      this.roadNav = new NavGrid(this.room.w, this.room.h);
      for (let j = 0; j < this.room.h; j++) for (let i = 0; i < this.room.w; i++) if (!isRoad(i, j) || this.nav.isStaticBlocked(i, j)) this.roadNav.block(i, j);
      for (const rec of state.cars) if (rec.x != null && rec.room === this.roomId) this.addVehicle(rec);
    }
    this.bigs = this.objects.filter(o => o.def.big).map(o => (o.baseDepth = o.img.depth, o));
    this.syncOccupants();

    // Mobilier cliquable (clic précis sur le dessin)
    for (const o of this.objects) this.bindFurniture(o);

    // Ascenseur du lobby → menu des lieux
    if (this.room.lift) {
      const e0 = toScreen(this.room.lift.u0, 0), e1 = toScreen(this.room.lift.u1, 0);
      const lift = this.add.zone((e0.x + e1.x) / 2, (e0.y + e1.y) / 2 - 75, e1.x - e0.x, 150).setInteractive({ useHandCursor: true });
      lift.on('pointerdown', (p, lx, ly, ev) => { ev.stopPropagation(); this.ui.openPanel('places'); });
    }

    // Sol : clic / toucher
    this.input.on('pointerdown', (p, over) => {
      if (p.rightButtonDown()) { if (this.placing) this.cancelPlacing(); return; }
      const t = this.pointerTile(p);
      if (this.placing) { this.tryPlace(t); return; }
      if (this.driving) { this.driveTo(t); return; }
      if (over && over.length) return;
      if (!this.nav.inside(t.x, t.y)) return;
      this.walkTo(t.x, t.y);
    });
    // Survol : case surlignée (souris) et fantôme de placement
    this.input.on('pointermove', p => {
      const t = this.pointerTile(p);
      if (this.placing) this.moveGhost(t);
      else if (!p.wasTouch) this.showHover(t);
    });

    // Clavier : pas à pas sur la grille (flèches, ZQSD, WASD)
    this.keys = this.input.keyboard.addKeys('W,A,S,D,Z,Q,UP,DOWN,LEFT,RIGHT', false);
    this.input.keyboard.on('keydown-SPACE', () => { if (!this.typing()) this.interactNearest(); });
    this.input.keyboard.on('keydown-R', () => { if (!this.typing() && this.placing) this.rotateGhost(); });
    this.input.keyboard.on('keydown-ESC', () => { if (this.placing) this.cancelPlacing(); });
    if (this.input.mouse) this.input.mouse.disableContextMenu();

    // Caméra
    this.cameras.main.fadeIn(250, 12, 10, 18);
    this.fitZoom();
    this.scale.on('resize', this.fitZoom, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.fitZoom, this));

    this.ui.onSceneReady(this);
  }

  typing() { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT'); }
  pointerTile(p) { const w = this.cameras.main.getWorldPoint(p.x, p.y), g = toWorld(w.x, w.y); return { x: Math.floor(g.x), y: Math.floor(g.y) }; }

  fitZoom() {
    const w = this.scale.width, h = this.scale.height;
    const size = Math.max(this.room.w, this.room.h, 12);
    const z = Phaser.Math.Clamp(Math.min(w / (size * 90), h / (size * 56 + 120)), 0.42, 1.1);
    const cam = this.cameras.main; cam.setZoom(z);
    if (this.driving) return;
    // Pièce entière visible → caméra fixe centrée (comme Habbo) ; sinon la caméra suit le joueur.
    const rw = (this.room.w + this.room.h) * 48, rh = (this.room.w + this.room.h) * 24 + this.room.wallH;
    const c = toScreen(this.room.w / 2, this.room.h / 2);
    if (rw * z <= w - 16 && rh * z <= h - 150) { cam.stopFollow(); cam.centerOn(c.x, c.y - this.room.wallH / 2 + 20); }
    else { cam.centerOn(this.player.container.x, this.player.container.y - 60); cam.startFollow(this.player.container, true, 0.08, 0.08, 0, 60); }
  }

  freeTileNear(x, y) {
    for (let r = 0; r < 6; r++) for (let j = y - r; j <= y + r; j++) for (let i = x - r; i <= x + r; i++) if (!this.nav.isBlocked(i, j)) return { x: i, y: j };
    return { x, y };
  }

  syncOccupants() {
    for (const n of this.npcs || []) this.nav.setOccupant(n.id, n.tileX, n.tileY);
    if (this.player && !this.driving) this.nav.setOccupant('player', this.player.tileX, this.player.tileY);
    for (const v of this.vehicles) { this.nav.setOccupant('car:' + v.id, v.tileX, v.tileY); this.roadNav && this.roadNav.setOccupant('car:' + v.id, v.tileX, v.tileY); }
  }

  fixBigDepth(x, y, obj) {
    if (obj.depth > 800000) return;
    const sx = (x - y) * 48;
    for (const o of this.bigs) {
      if (x < o.x + o.w && y < o.y + o.d) continue; // derrière : déjà correct
      const left = (o.x - o.y - o.d) * 48 - 40, right = (o.x + o.w - o.y) * 48 + 40;
      if (sx > left && sx < right && obj.depth <= o.baseDepth) obj.setDepth(o.baseDepth + 1);
    }
  }

  // ---------- Véhicules ----------
  addVehicle(rec) {
    const v = new Vehicle(this, rec);
    v.img.setInteractive({ pixelPerfect: true, useHandCursor: true });
    v.img.on('pointerdown', (p, lx, ly, ev) => { if (this.driving) return; ev.stopPropagation(); this.goEnterCar(v); });
    this.vehicles.push(v);
    return v;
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
    this.cameras.main.startFollow(v.img, true, 0.08, 0.08, 0, 40);
    this.ui.driveBar(v, VEHICLES[v.model]);
    this.ui.toast('Au volant : touche une rue pour rouler');
  }
  leaveCar() {
    const v = this.driving; if (!v) return;
    this.syncOccupants();
    let spot = null;
    for (const r of [1, 2]) { for (let j = v.tileY - r; j <= v.tileY + r && !spot; j++) for (let i = v.tileX - r; i <= v.tileX + r && !spot; i++) if (!this.nav.isBlocked(i, j, 'player') && !isRoad(i, j)) spot = { x: i, y: j }; if (spot) break; }
    if (!spot) for (let j = v.tileY - 1; j <= v.tileY + 1 && !spot; j++) for (let i = v.tileX - 1; i <= v.tileX + 1 && !spot; i++) if (!this.nav.isBlocked(i, j, 'player')) spot = { x: i, y: j };
    if (!spot) return this.ui.toast('Pas de place pour descendre ici.');
    v.path = []; v.save(); save();
    const p = this.player; p.x = spot.x + .5; p.y = spot.y + .5; p.place(); p.container.setVisible(true);
    this.driving = null; this.syncOccupants();
    this.fitZoom();
    this.ui.driveBar(null);
  }
  driveTo(t) {
    const v = this.driving; this.syncOccupants();
    // case de route la plus proche du point touché
    let best = null, bd = 1e9;
    for (let j = t.y - 5; j <= t.y + 5; j++) for (let i = t.x - 5; i <= t.x + 5; i++) {
      if (this.roadNav.isBlocked(i, j, 'car:' + v.id)) continue;
      const d = Math.hypot(i - t.x, j - t.y); if (d < bd) { bd = d; best = { x: i, y: j }; }
    }
    if (!best) return this.ui.toast('Il faut viser une route.');
    const path = this.roadNav.findPath(v.tileX, v.tileY, best.x, best.y, 'car:' + v.id, true);
    if (!path) return this.ui.toast('Route bloquée.');
    this.showMarker(best.x, best.y);
    v.setPath(path, () => { v.save(); save(); });
  }
  driveStep() {
    const k = this.keys, v = this.driving; if (!k || this.typing() || v.path.length) return;
    let dx = 0, dy = 0;
    if (k.RIGHT.isDown || k.D.isDown) dx = 1; else if (k.LEFT.isDown || k.A.isDown || k.Q.isDown) dx = -1;
    else if (k.DOWN.isDown || k.S.isDown) dy = 1; else if (k.UP.isDown || k.W.isDown || k.Z.isDown) dy = -1;
    if (!dx && !dy) return;
    this.syncOccupants();
    const nx = v.tileX + dx, ny = v.tileY + dy;
    if (this.roadNav.isBlocked(nx, ny, 'car:' + v.id)) { v.setDir(dx > 0 ? 'xp' : dx < 0 ? 'xn' : dy > 0 ? 'yp' : 'yn'); return; }
    v.setPath([{ x: nx, y: ny }], () => { v.save(); save(); });
  }
  // Fait venir un de ses véhicules sur la route la plus proche du joueur (garage).
  summonCar(rec) {
    if (!this.room.outdoor) return this.ui.toast('Ton véhicule t’attend dehors : sors dans la rue.');
    const p = this.player; this.syncOccupants();
    let best = null, bd = 1e9;
    for (let j = 0; j < this.room.h; j++) for (let i = 0; i < this.room.w; i++) {
      if (this.roadNav.isBlocked(i, j, 'car:' + rec.id)) continue;
      const d = Math.hypot(i - p.tileX, j - p.tileY); if (d < bd) { bd = d; best = { x: i, y: j }; }
    }
    if (!best) return;
    rec.x = best.x; rec.y = best.y; rec.room = this.roomId; rec.dir = rec.dir || 'xp';
    const old = this.vehicles.find(v => v.id === rec.id); if (old) { old.destroy(); this.vehicles.splice(this.vehicles.indexOf(old), 1); }
    this.addVehicle(rec); save();
    this.ui.toast(VEHICLES[rec.model].name + ' garé tout près');
  }

  // ---------- Déplacement façon Habbo : case par case, recalcul si un personnage bloque ----------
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
    const exit = this.nav.exits.get(key);
    if (exit && a === this.player) {
      if (exit.startsWith('panel:')) { this.ui.openPanel(exit.slice(6)); a.face('south'); }
      else { this.changeRoom(exit); return; }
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
    const nx = p.tileX + dx, ny = p.tileY + dy;
    this.syncOccupants();
    const blocked = (x, y) => this.nav.isBlocked(x, y, 'player');
    const seatOk = this.nav.seatAt(nx, ny) && !this.nav.occupiedBy(nx, ny, 'player');
    if ((blocked(nx, ny) && !seatOk) || (dx && dy && (blocked(p.tileX + dx, p.tileY) || blocked(p.tileX, p.tileY + dy)))) {
      if (!p.seated) p.face(facingFromDelta(dx, dy));
      return;
    }
    p.goal = { x: nx, y: ny };
    p.setPath([{ x: nx, y: ny }], () => this.arrived(p));
  }

  tileGraphic(x, y, color, la, fa) {
    const a = toScreen(x, y), b = toScreen(x + 1, y), c = toScreen(x + 1, y + 1), d = toScreen(x, y + 1);
    const g = this.add.graphics().setDepth(-40000);
    g.lineStyle(2.5, color, la); g.strokePoints([a, b, c, d], true);
    g.fillStyle(color, fa); g.fillPoints([a, b, c, d], true);
    return g;
  }
  showMarker(x, y) {
    if (this.marker) this.marker.destroy();
    const g = this.tileGraphic(x, y, 0xffd36b, .95, .18);
    this.marker = g;
    this.tweens.add({ targets: g, alpha: 0, duration: 900, delay: 300, onComplete: () => g.destroy() });
  }
  showHover(t) {
    if (this.hover) { this.hover.destroy(); this.hover = null; }
    if (!this.nav.inside(t.x, t.y)) return;
    this.hover = this.tileGraphic(t.x, t.y, 0xffffff, .55, .08);
  }

  // ---------- Changement de lieu ----------
  changeRoom(to) {
    if (this.changing) return; this.changing = true;
    if (this.placing) this.cancelPlacing(true);
    this.ui.closePanel();
    this.cameras.main.fadeOut(220, 12, 10, 18);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.restart({ room: to, from: this.roomId, ui: this.ui }));
  }

  // ---------- PNJ ----------
  scheduleWander(a) {
    this.time.delayedCall(3500 + Math.random() * 4000, () => {
      if (!a.container.active) return;
      if (!a.path.length && !a.talking) {
        this.syncOccupants();
        for (let tries = 0; tries < 12; tries++) {
          const tx = a.home.x + Phaser.Math.Between(-4, 4), ty = a.home.y + Phaser.Math.Between(-3, 3);
          if (this.nav.seatAt(tx, ty) || this.nav.exits.has(tx + ',' + ty)) continue;
          const path = this.nav.findPath(a.tileX, a.tileY, tx, ty, a.id);
          if (path && path.length) { a.setPath(path); break; }
        }
      }
      this.scheduleWander(a);
    });
  }

  // ---------- Mobilier ----------
  bindFurniture(o) {
    o.img.setInteractive({ pixelPerfect: true, useHandCursor: true });
    o.img.on('pointerdown', (p, lx, ly, ev) => {
      if (this.placing) return; // le clic est traité par le sol (poser)
      ev.stopPropagation();
      if (this.room.editable) { this.ui.furniMenu(o); return; }
      this.useFurniture(o);
    });
  }

  useFurniture(o) {
    if (o.def.seat) return this.sitOn(o);
    if (o.def.walkable) { const t = this.pointerTile(this.input.activePointer); return this.walkTo(t.x, t.y); }
    if (o.def.interact) return this.goUseObject(o);
    this.ui.toast(o.def.label);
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
    const near = Math.abs(p.x - cx) <= o.w / 2 + 1.2 && Math.abs(p.y - cy) <= o.d / 2 + 1.2;
    if (near) { this.useObject(o); return; }
    this.syncOccupants();
    const res = this.nav.approach(p.tileX, p.tileY, Math.floor(cx), Math.floor(cy), Math.max(o.w, o.d) / 2 + 1.1, 'player');
    if (!res) return;
    p.goal = res.tile;
    p.setPath(res.path, () => this.useObject(o));
  }

  useObject(o) {
    const p = this.player; p.faceTowards(o.x + o.w / 2, o.y + o.d / 2);
    if (o.def.interact === 'wish') {
      if (!state.wish) { state.wish = true; state.money += 10; addXP(20, this.ui.toast); this.ui.toast('Tu lances une pièce… Vœu exaucé ! +10 C$ · +20 XP'); }
      else this.ui.toast('L’eau scintille.');
      p.playEmote('jump', .7); save(); this.ui.refresh();
    }
  }

  // ---------- Édition (uniquement dans ses propres logements) ----------
  get prop() { return this.room.prop; }

  startPlacing(spec) {
    if (!this.room.editable) { this.ui.toast('Tu peux décorer uniquement tes logements.'); return false; }
    this.cancelPlacing(true);
    this.placing = { type: spec.type, rot: spec.rot || 0, fromInv: spec.fromInv || null, moving: spec.moving || null, x: -99, y: -99 };
    if (spec.moving) {
      const o = spec.moving;
      o.img.setVisible(false); o.img.disableInteractive();
      this.placing.ignore = o;
      rebuildNav({ nav: this.nav, objects: this.objects.filter(x => x !== o) });
    }
    this.ui.placingBar(this.placing, FURNITURE[spec.type]);
    const pt = this.player;
    this.moveGhost(spec.moving ? { x: spec.moving.x, y: spec.moving.y } : this.freeSpotNear(spec, pt.tileX, pt.tileY));
    return true;
  }

  freeSpotNear(spec, x, y) {
    for (let r = 1; r < 8; r++) for (let j = y - r; j <= y + r; j++) for (let i = x - r; i <= x + r; i++) {
      if (canPlace(this.rc, { ...spec, x: i, y: j }, null, [this.player, ...this.npcs])) return { x: i, y: j };
    }
    return { x, y };
  }

  ghostKey(spec) {
    const def = FURNITURE[spec.type], fp = footprint(spec);
    const key = 'ghost:' + spec.type + ':' + fp.w + 'x' + fp.d + ':' + fp.back;
    if (!this.textures.exists(key)) {
      const o = { type: spec.type, x: 0, y: 0, w: fp.w, d: fp.d, back: fp.back };
      const b0 = { x: toScreen(0, fp.d).x - 40, y: toScreen(0, 0).y - def.height - 40 };
      const ex = toScreen(fp.w, 0).x + 40, ey = toScreen(fp.w, fp.d).y + 16;
      bake(this, key, { x: b0.x, y: b0.y, w: ex - b0.x, h: ey - b0.y }, c => def.draw(c, o));
    }
    return key;
  }

  moveGhost(t) {
    const pl = this.placing; if (!pl) return;
    pl.x = t.x; pl.y = t.y;
    const fp = footprint(pl), def = FURNITURE[pl.type];
    const key = this.ghostKey(pl);
    const bx = toScreen(t.x, t.y + fp.d).x - 40, by = toScreen(t.x, t.y).y - def.height - 40;
    if (!this.ghost) this.ghost = this.add.image(bx, by, key).setOrigin(0).setAlpha(.75);
    this.ghost.setTexture(key).setPosition(bx, by).setDepth(depthOf(t.x + fp.w - .5, t.y + fp.d - .5, 6));
    pl.valid = canPlace(this.rc, pl, pl.ignore, [this.player, ...this.npcs]);
    this.ghost.setTint(pl.valid ? 0xc8ffd2 : 0xff8080);
    if (this.ghostTiles) this.ghostTiles.destroy();
    this.ghostTiles = this.add.graphics().setDepth(-40000);
    for (let j = t.y; j < t.y + fp.d; j++) for (let i = t.x; i < t.x + fp.w; i++) {
      const pts = [toScreen(i, j), toScreen(i + 1, j), toScreen(i + 1, j + 1), toScreen(i, j + 1)];
      this.ghostTiles.fillStyle(pl.valid ? 0x4ccb7a : 0xe2384d, .38).fillPoints(pts, true);
    }
    this.ui.placingBar(pl, def);
  }

  rotateGhost() { if (!this.placing) return; this.placing.rot = (this.placing.rot + 1) % 4; this.moveGhost({ x: this.placing.x, y: this.placing.y }); }

  // Sur ordinateur, un clic pose directement. Sur mobile : 1er toucher = déplacer le fantôme, 2e toucher au même endroit = poser
  // (ou bouton « Poser » de la barre).
  tryPlace(t, force) {
    const pl = this.placing; if (!pl) return;
    const touch = this.input.activePointer.wasTouch;
    if (!force && (pl.x !== t.x || pl.y !== t.y)) { this.moveGhost(t); if (touch) return; }
    if (!pl.valid) { this.ui.toast('Emplacement occupé.'); return; }
    if (pl.moving) {
      const rec = pl.moving.src; rec.x = pl.x; rec.y = pl.y; rec.rot = pl.rot;
      removeFurniture(this.rc, pl.moving);
      this.bindFurniture(spawnFurniture(this.rc, rec));
    } else {
      const rec = { uid: pl.fromInv || uid(), type: pl.type, x: pl.x, y: pl.y, rot: pl.rot };
      this.prop.furni.push(rec);
      if (pl.fromInv) state.furniInv = state.furniInv.filter(f => f.uid !== pl.fromInv);
      this.bindFurniture(spawnFurniture(this.rc, rec));
    }
    save();
    this.endPlacing();
    rebuildNav(this.rc);
    this.ui.toast('Meuble posé');
    this.ui.refresh();
  }

  cancelPlacing(silent) {
    const pl = this.placing; if (!pl) return;
    if (pl.moving) { pl.moving.img.setVisible(true); pl.moving.img.setInteractive({ pixelPerfect: true, useHandCursor: true }); }
    this.endPlacing();
    rebuildNav(this.rc);
    if (!silent) this.ui.toast('Placement annulé');
  }
  endPlacing() {
    this.placing = null;
    if (this.ghost) { this.ghost.destroy(); this.ghost = null; }
    if (this.ghostTiles) { this.ghostTiles.destroy(); this.ghostTiles = null; }
    this.ui.placingBar(null);
  }

  rotateFurniture(o) {
    const rec = o.src, old = rec.rot || 0;
    for (let k = 1; k <= 4; k++) {
      const test = { ...rec, rot: (old + k) % 4 };
      if (canPlace(this.rc, test, o, [this.player, ...this.npcs])) {
        rec.rot = test.rot; removeFurniture(this.rc, o);
        const n = spawnFurniture(this.rc, rec); this.bindFurniture(n); rebuildNav(this.rc); save(); return n;
      }
    }
    this.ui.toast('Pas la place de le pivoter.');
    return o;
  }

  pickupFurniture(o) {
    this.prop.furni = this.prop.furni.filter(f => f !== o.src);
    state.furniInv.push({ uid: o.src.uid || uid(), type: o.src.type });
    removeFurniture(this.rc, o); rebuildNav(this.rc); save(); this.ui.refresh();
    this.ui.toast(o.def.label + ' rangé dans l’inventaire');
  }

  setRoomStyle(kind, key) {
    if (!this.room.editable) return;
    this.prop[kind] = key; save(); this.changeRoom(this.roomId);
  }

  // ---------- Armes ----------
  applyWeapon(announce = true) {
    const k = state.equipped;
    if (k && this.room.safe) { this.player.setWeapon(null); if (announce) this.ui.toast('Zone sécurisée : ton arme reste rangée.'); return; }
    this.player.setWeapon(k);
  }

  // ---------- PNJ : interactions ----------
  goInteract(npc) {
    if (this.placing) return;
    const p = this.player;
    if (Math.hypot(npc.x - p.x, npc.y - p.y) <= 2.3) { this.talkTo(npc); return; }
    this.syncOccupants();
    const res = this.nav.approach(p.tileX, p.tileY, npc.tileX, npc.tileY, 2.1, 'player');
    if (!res) { this.ui.toast('Je ne peux pas atteindre ' + npc.name + '.'); return; }
    this.showMarker(res.tile.x, res.tile.y);
    p.goal = res.tile;
    p.setPath(res.path, () => this.talkTo(npc));
  }

  nearestNpc() {
    const p = this.player; let best = null, bd = 1e9;
    for (const n of this.npcs) { const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < bd) { bd = d; best = n; } }
    return bd <= 2.3 ? best : null;
  }
  interactNearest() { const n = this.nearestNpc(); if (n) this.talkTo(n); else this.ui.toast('Approche-toi d’un personnage.'); }

  talkTo(npc) {
    const p = this.player;
    if (!p.seated) p.faceTowards(npc.x, npc.y);
    npc.faceTowards(p.x, p.y);
    npc.talking = true; npc.stop();
    this.time.delayedCall(4000, () => { npc.talking = false; });
    const say = msg => this.say(npc, msg);
    const t = this.ui.toast;
    if (npc.role === 'meet') {
      if (!state.met) { state.met = true; state.money += 50; addXP(40, t); say('Bienvenue au Civora Hotel, ' + state.nickname + ' ! Ton studio t’attend : prends l’ascenseur.'); t('Quête terminée · +50 C$ · +40 XP'); }
      else say('L’armurerie Le Calibre et l’agence immobilière sont accessibles depuis l’ascenseur.');
    } else if (npc.role === 'cafe') {
      if (!state.cafe) { state.cafe = true; state.money += 60; addXP(50, t); say('Un café pour toi, offert par la maison ☕'); t('Pause café · +60 C$ · +50 XP'); }
      else say('Reviens quand tu veux !');
    } else if (npc.role === 'parcel') {
      if (state.parcels < 3) {
        state.parcels++; state.money += 30; addXP(15, t);
        say('Colis ' + state.parcels + '/3 récupéré, merci !');
        if (state.parcels === 3) { state.money += 90; addXP(70, t); t('Mission « Le coursier » terminée · +90 C$'); }
        else t('Colis récupéré · +30 C$');
      } else say('Plus de colis pour aujourd’hui. Bonne soirée !');
    } else if (npc.role === 'police') {
      say(state.equipped && WEAPONS[state.equipped].permit && !state.permit ? 'Contrôle ! Tu as un permis pour cette arme ?' : state.equipped ? 'Range ton arme en ville, on est pas au far west.' : 'Bonne soirée. Le quartier est calme ce soir.');
    } else if (npc.role === 'gunshop') {
      say(state.permit ? 'Qu’est-ce qu’il te faut aujourd’hui ?' : 'Pour les armes à feu, il faut le permis. Le reste, je peux te le vendre.');
      this.ui.openPanel('gunshop');
    } else {
      say(['Salut ! 👋', 'Belle soirée au lobby.', 'Tu as vu la fontaine ?'][Math.floor(Math.random() * 3)]);
    }
    save(); this.ui.refresh();
  }

  // Bulle au-dessus de la tête + journal de chat
  say(actor, text, kind = 'say') {
    if (actor.bubble) actor.bubble.destroy();
    const style = { fontFamily: 'Nunito, Inter, system-ui, sans-serif', fontSize: '13px', color: '#1b1620', backgroundColor: '#fffdf7', padding: { x: 9, y: 6 }, wordWrap: { width: 190 }, align: 'center' };
    if (kind === 'me' || kind === 'do') { style.fontStyle = 'italic'; style.backgroundColor = '#f2e6ff'; }
    if (kind === 'ooc') { style.backgroundColor = '#e7eef6'; style.color = '#4a5663'; }
    const b = this.add.text(0, 0, text, style).setOrigin(.5, 1).setResolution(2);
    const h = actor.frameH * actor.scale;
    b.setPosition(0, -h - 28 + (actor.seated ? 22 : 0));
    actor.container.add(b); actor.bubble = b;
    this.tweens.add({ targets: b, alpha: 0, delay: 4200, duration: 500, onComplete: () => { b.destroy(); if (actor.bubble === b) actor.bubble = null; } });
    this.ui.logChat(actor.name.replace(/ ·.*/, ''), text, kind, actor === this.player);
  }

  setOutfit(avatarId) { const s = this.player.seated, f = this.player.facing; this.player.setLayers([avatarId]); if (s) { const d = this.player.seatDepth; this.player.seated = false; this.player.sit(f, d); } this.applyWeapon(false); }
  setNickname(n) { this.player.name = n; this.player.label.setText('♛ ' + n); }

  update(time, delta) {
    const dt = Math.min(delta, 100) / 1000;
    if (this.driving) this.driveStep(); else this.keyboardStep();
    this.player.update(dt);
    for (const n of this.npcs) n.update(dt);
    for (const v of this.vehicles) v.update(dt);
    if (this.driving) { this.player.x = this.driving.x; this.player.y = this.driving.y; }
    // Grands bâtiments : un personnage ou véhicule à côté d'une façade visible doit passer devant (tri isométrique)
    if (this.bigs.length) {
      for (const a of this.npcs) this.fixBigDepth(a.x, a.y, a.container);
      if (!this.driving) this.fixBigDepth(this.player.x, this.player.y, this.player.container);
      for (const v of this.vehicles) this.fixBigDepth(v.x, v.y, v.img);
    }
    this.ui.setNearby(this.placing || this.driving ? null : this.nearestNpc());
  }
}
