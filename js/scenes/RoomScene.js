// Scène de pièce : affiche une pièce, gère le joueur, les PNJ, le déplacement et les interactions.
import { toWorld, toScreen, depthOf, facingFromDelta } from '../core/iso.js';
import { state, save, addXP } from '../core/state.js';
import { buildRoom } from '../world/rooms.js';
import { Avatar, registerAvatarDefs } from '../world/avatar.js';

const KEY_SPEED = 3.1;

export class RoomScene extends Phaser.Scene {
  constructor() { super('Room'); }

  init(data) { this.roomId = data.room || 'lobby'; this.ui = data.ui; }

  create() {
    const manifest = this.cache.json.get('manifest');
    this.manifest = manifest;
    registerAvatarDefs(this, manifest);
    window.civoraScene = this;
    this.cameras.main.setBackgroundColor('#0c0a12');

    const built = buildRoom(this, this.roomId, manifest);
    this.room = built.room; this.nav = built.nav; this.objects = built.objects;

    // Joueur
    const outfit = (manifest.outfits || []).find(o => o.id === state.outfit) || { avatar: 'sofian' };
    const sp = this.room.spawn;
    this.player = new Avatar(this, { id: 'player', name: state.nickname, isPlayer: true, x: sp.x, y: sp.y, facing: 'north', layers: [outfit.avatar] });

    // PNJ
    this.npcs = this.room.npcs.map(n => {
      const a = new Avatar(this, { id: n.id, name: n.name, x: n.x, y: n.y, facing: n.facing, layers: [n.avatar] });
      a.role = n.role; a.home = { x: n.x, y: n.y };
      a.makeInteractive(npc => this.goInteract(npc));
      this.nav.setOccupant(n.id, n.x, n.y);
      if (n.role === 'wander') this.scheduleWander(a);
      return a;
    });

    // Mobilier interactif (tap précis sur le dessin)
    for (const o of this.objects) {
      if (!o.def.interact) continue;
      o.img.setInteractive({ pixelPerfect: true, useHandCursor: true });
      o.img.on('pointerdown', (p, lx, ly, ev) => { ev.stopPropagation(); this.goUseObject(o); });
    }
    // Ascenseur → menu des lieux
    const e0 = toScreen(6.15, 0), e1 = toScreen(7.85, 0);
    const lift = this.add.zone((e0.x + e1.x) / 2, (e0.y + e1.y) / 2 - 75, e1.x - e0.x, 150).setInteractive({ useHandCursor: true });
    lift.on('pointerdown', (p, lx, ly, ev) => { ev.stopPropagation(); this.ui.openPanel('places'); });

    // Tap / clic sur le sol
    this.input.on('pointerdown', (p, over) => {
      if (over && over.length) return;
      const w = this.cameras.main.getWorldPoint(p.x, p.y);
      const g = toWorld(w.x, w.y);
      const tx = Math.floor(g.x), ty = Math.floor(g.y);
      if (!this.nav.inside(tx, ty)) return;
      this.walkTo(tx, ty);
    });

    // Clavier (sans capturer les touches : le champ de chat doit rester utilisable)
    this.keys = this.input.keyboard.addKeys('W,A,S,D,Z,Q,UP,DOWN,LEFT,RIGHT', false);
    this.input.keyboard.on('keydown-SPACE', () => { if (!this.typing()) this.interactNearest(); });

    // Caméra
    const c = toScreen(this.room.w / 2, this.room.h / 2);
    this.cameras.main.centerOn(c.x, c.y - 60);
    this.cameras.main.startFollow(this.player.container, true, 0.08, 0.08, 0, 60);
    this.fitZoom();
    this.scale.on('resize', () => this.fitZoom());

    this.ui.onSceneReady(this);
  }

  typing() { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT'); }

  fitZoom() {
    const w = this.scale.width, h = this.scale.height;
    const z = Math.min(w / 1450, h / 900);
    this.cameras.main.setZoom(Phaser.Math.Clamp(z, 0.5, 1.1));
  }

  // ---------- Déplacement ----------
  walkTo(tx, ty, onArrive) {
    const p = this.player;
    this.syncOccupants();
    const path = this.nav.findPath(p.tileX, p.tileY, tx, ty, 'player');
    if (!path) { this.ui.toast('Impossible d’aller ici.'); return false; }
    this.showMarker(tx, ty);
    p.setPath(path, onArrive);
    return true;
  }

  showMarker(x, y) {
    if (this.marker) this.marker.destroy();
    const a = toScreen(x, y), b = toScreen(x + 1, y), c = toScreen(x + 1, y + 1), d = toScreen(x, y + 1);
    const g = this.add.graphics().setDepth(depthOf(x, y, 1));
    g.lineStyle(3, 0xffd36b, .95); g.strokePoints([a, b, c, d], true);
    g.fillStyle(0xffd36b, .18); g.fillPoints([a, b, c, d], true);
    this.marker = g;
    this.tweens.add({ targets: g, alpha: 0, duration: 900, delay: 300, onComplete: () => g.destroy() });
  }

  syncOccupants() { for (const n of this.npcs) this.nav.setOccupant(n.id, n.tileX, n.tileY); }

  keyboardMove(dt) {
    const k = this.keys; if (!k || this.typing()) { this.player.keyboardMoving = false; return; }
    let sx = 0, sy = 0; // direction à l'écran
    if (k.LEFT.isDown || k.A.isDown || k.Q.isDown) sx--;
    if (k.RIGHT.isDown || k.D.isDown) sx++;
    if (k.UP.isDown || k.W.isDown || k.Z.isDown) sy--;
    if (k.DOWN.isDown || k.S.isDown) sy++;
    const p = this.player;
    if (!sx && !sy) { p.keyboardMoving = false; return; }
    p.path = []; p.onArrive = null;
    // conversion écran → monde : haut = (-1,-1), droite = (+1,-1)
    let dx = sx + sy, dy = sy - sx; const l = Math.hypot(dx, dy); dx /= l; dy /= l;
    const step = KEY_SPEED * dt;
    const free = (x, y) => {
      const r = .26;
      for (const [ox, oy] of [[-r, -r], [r, -r], [-r, r], [r, r]]) if (this.nav.isBlocked(Math.floor(x + ox), Math.floor(y + oy), 'player')) return false;
      return true;
    };
    let mx = 0, my = 0;
    if (free(p.x + dx * step, p.y)) mx = dx * step;
    if (free(p.x + mx, p.y + dy * step)) my = dy * step;
    p.keyboardMoving = !!(mx || my);
    if (mx || my) p.nudge(mx, my); else p.face(facingFromDelta(dx, dy));
  }

  // ---------- PNJ ----------
  scheduleWander(a) {
    this.time.delayedCall(3500 + Math.random() * 4000, () => {
      if (!a.path.length && !a.talking) {
        this.syncOccupants();
        this.nav.setOccupant('player', this.player.tileX, this.player.tileY);
        for (let tries = 0; tries < 12; tries++) {
          const tx = a.home.x + Phaser.Math.Between(-4, 4), ty = a.home.y + Phaser.Math.Between(-3, 3);
          const path = this.nav.findPath(a.tileX, a.tileY, tx, ty, a.id);
          if (path && path.length) { a.setPath(path); break; }
        }
        this.nav.dynamic.delete('player');
      }
      this.scheduleWander(a);
    });
  }

  // ---------- Interactions ----------
  goInteract(npc) {
    const p = this.player;
    if (Math.hypot(npc.x - p.x, npc.y - p.y) <= 2.3) { this.talkTo(npc); return; }
    this.syncOccupants();
    const res = this.nav.approach(p.tileX, p.tileY, npc.tileX, npc.tileY, 2.1, 'player');
    if (!res) { this.ui.toast('Je ne peux pas atteindre ' + npc.name + '.'); return; }
    this.showMarker(res.tile.x, res.tile.y);
    p.setPath(res.path, () => this.talkTo(npc));
  }

  goUseObject(o) {
    const p = this.player, cx = o.x + o.w / 2, cy = o.y + o.d / 2;
    const near = Math.abs(p.x - cx) <= o.w / 2 + 1.2 && Math.abs(p.y - cy) <= o.d / 2 + 1.2;
    if (near) { this.useObject(o); return; }
    this.syncOccupants();
    const res = this.nav.approach(p.tileX, p.tileY, Math.floor(cx), Math.floor(cy), Math.max(o.w, o.d) / 2 + 1.1, 'player');
    if (!res) return;
    p.setPath(res.path, () => this.useObject(o));
  }

  useObject(o) {
    const p = this.player; p.faceTowards(o.x + o.w / 2, o.y + o.d / 2);
    if (o.def.interact === 'wish') {
      if (!state.wish) {
        state.wish = true; state.money += 10; addXP(20, this.ui.toast);
        this.ui.toast('Tu lances une pièce… Vœu exaucé ! +10 C$ · +20 XP');
      } else this.ui.toast('L’eau scintille. Ton vœu est déjà fait.');
      p.playEmote('jump', .7);
      this.ui.refresh();
    }
  }

  interactNearest() {
    const p = this.player; let best = null, bd = 1e9;
    for (const n of this.npcs) { const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < bd) { bd = d; best = n; } }
    if (best && bd <= 2.3) this.talkTo(best); else this.ui.toast('Approche-toi d’un personnage.');
  }

  nearestNpc() {
    const p = this.player; let best = null, bd = 1e9;
    for (const n of this.npcs) { const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < bd) { bd = d; best = n; } }
    return bd <= 2.3 ? best : null;
  }

  talkTo(npc) {
    const p = this.player;
    p.faceTowards(npc.x, npc.y); npc.faceTowards(p.x, p.y);
    npc.talking = true; npc.stop();
    this.time.delayedCall(4000, () => { npc.talking = false; });
    const say = msg => this.say(npc, msg);
    const t = this.ui.toast;
    if (npc.role === 'meet') {
      if (!state.met) { state.met = true; state.money += 50; addXP(40, t); say('Bienvenue au Civora Hotel, ' + state.nickname + ' ! Passe voir Lyes au café.'); t('Quête terminée · +50 C$ · +40 XP'); }
      else say('Le lobby est animé ce soir. Marco cherche un coursier.');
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
    b.setPosition(0, -h - 28);
    actor.container.add(b); actor.bubble = b;
    this.tweens.add({ targets: b, alpha: 0, delay: 4200, duration: 500, onComplete: () => { b.destroy(); if (actor.bubble === b) actor.bubble = null; } });
    this.ui.logChat(actor.name.replace(/ ·.*/, ''), text, kind, actor === this.player);
  }

  setOutfit(avatarId) { this.player.setLayers([avatarId]); }
  setNickname(n) { this.player.name = n; this.player.label.setText('♛ ' + n); }

  update(time, delta) {
    const dt = Math.min(delta, 100) / 1000;
    this.keyboardMove(dt);
    this.player.update(dt);
    for (const n of this.npcs) n.update(dt);
    this.ui.setNearby(this.nearestNpc());
  }
}

