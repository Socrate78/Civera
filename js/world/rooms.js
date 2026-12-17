// Pièces du jeu : données + construction dans une scène Phaser.
// - ROOMS : lieux publics fixes (lobby, armurerie...).
// - Biens immobiliers : générés à partir de state.properties (taille, sol, murs, meubles placés).
// Ajouter un lieu = ajouter une entrée de données ; aucune logique à réécrire.
import { P, poly, shade, wallRect, wallPt, onWall, resetWall, rng, bake } from './paint.js';
import { FURNITURE, footprint, setWeaponPainter } from './furniture.js';
import { drawWeapon } from './weapons.js';
import { depthOf, toScreen } from '../core/iso.js';
import { NavGrid } from '../core/pathfinding.js';
import { state, PROPERTY_TYPES } from '../core/state.js';
import { CITY } from './city.js';

setWeaponPainter(drawWeapon);

export const FLOORS = {
  marbre: { name: 'Marbre', a: '#d6d1ce', b: '#c3bdbb', grout: '#a88d55', style: 'marble' },
  bois: { name: 'Parquet chêne', a: '#a8774a', b: '#966640', grout: '#6e4628', style: 'wood' },
  noyer: { name: 'Parquet noyer', a: '#6b4429', b: '#5e3b23', grout: '#3e2616', style: 'wood' },
  moquette: { name: 'Moquette grise', a: '#7d7f88', b: '#777983', grout: '#6c6e77', style: 'carpet' },
  carrelage: { name: 'Damier', a: '#efeae4', b: '#2a2a30', grout: '#888', style: 'tiles' },
  beton: { name: 'Béton ciré', a: '#5d5f66', b: '#575960', grout: '#45474d', style: 'concrete' },
  trottoir: { name: 'Pavés', a: '#8f9198', b: '#868890', grout: '#6a6c73', style: 'tiles', hidden: true }
};
export const WALLS = {
  creme: { name: 'Crème', R: '#e6dac6', L: '#d6c9b3', base: '#b9a68a', trim: '#ffffff' },
  nuit: { name: 'Prune nuit', R: '#2a1f2b', L: '#231a25', base: '#1b1419', trim: '#b8892f' },
  bleu: { name: 'Bleu canard', R: '#2c4a5b', L: '#253f4e', base: '#1c303c', trim: '#d9c08a' },
  vert: { name: 'Vert sauge', R: '#9fb39a', L: '#8fa38a', base: '#6f8269', trim: '#ffffff' },
  brique: { name: 'Brique', R: '#7a3b2e', L: '#6a3227', base: '#3a2420', trim: '#2a2a2a', brick: true },
  beton: { name: 'Béton', R: '#6a6c72', L: '#5d5f65', base: '#45474d', trim: '#2f3035' }
};

export const ROOMS = {
  lobby: {
    name: 'Civora Hotel — Lobby', safe: true,
    w: 16, h: 14, wallH: 220,
    spawn: { x: 7, y: 11 },
    floorKey: 'marbre', wallKey: 'nuit',
    carpet: { x0: 6.12, x1: 7.88, color: '#8e1525' },
    decor: paintLobbyDecor,
    furniture: [
      { type: 'cafe_counter', x: 1, y: 1 },
      { type: 'shelf', x: 0, y: 4 },
      { type: 'cafe_table', x: 3, y: 4 }, { type: 'cafe_table', x: 2, y: 6 },
      { type: 'sofa', x: 2, y: 0, back: 'north' },
      { type: 'plant', x: 4, y: 0 }, { type: 'plant', x: 0, y: 0 },
      { type: 'stanchions', x: 5, y: 0 }, { type: 'stanchions', x: 8, y: 0 },
      { type: 'plant', x: 10, y: 0, size: 1.15 },
      { type: 'reception', x: 12, y: 2 },
      { type: 'plant', x: 15, y: 1 },
      { type: 'fountain', x: 9, y: 5 },
      { type: 'lamp', x: 5, y: 5 }, { type: 'lamp', x: 9, y: 9 }, { type: 'lamp', x: 3, y: 8 },
      { type: 'sofa', x: 1, y: 9, back: 'west', w: 1, d: 2 },
      { type: 'coffee_table', x: 2, y: 9, w: 1, d: 2 },
      { type: 'sofa', x: 3, y: 9, back: 'east', w: 1, d: 2 },
      { type: 'sofa3', x: 12, y: 9, back: 'north' },
      { type: 'coffee_table', x: 12, y: 10, w: 3, d: 1 },
      { type: 'sofa3', x: 12, y: 11, back: 'south' },
      { type: 'plant', x: 15, y: 8 }, { type: 'plant', x: 0, y: 10 }, { type: 'plant', x: 15, y: 13, size: .9 }
    ],
    npcs: [
      { id: 'yanis', name: 'Yanis', avatar: 'npc-gris-jean', x: 4, y: 2, facing: 'south', role: 'meet' },
      { id: 'lyes', name: 'Lyes', avatar: 'npc-beige', x: 0, y: 2, facing: 'east', role: 'cafe' },
      { id: 'marco', name: 'Marco · Réception', avatar: 'npc-groom', x: 13, y: 1, facing: 'south', role: 'parcel' },
      { id: 'ryan', name: 'Ryan', avatar: 'npc-blanc', x: 9, y: 10, facing: 'west', role: 'wander' }
    ],
    lights: [
      [5.5, 5.5, 125, 1.2, 0xffd889], [9.5, 9.5, 125, 1.2, 0xffd889], [3.5, 8.5, 125, 1.2, 0xffd889],
      [10, 6, 30, 2.2, 0x58d6ff], [13.5, 0, 150, 2.6, 0xffc861], [1.6, 0, 160, 1.6, 0xff9a3c]
    ],
    lift: { u0: 6.15, u1: 7.85 },
    exits: [{ x: 0, y: 12, wall: 'L', to: 'city', label: 'RUE' }],
    entries: { city: { x: 1, y: 12 } }
  },
  gunshop: {
    name: 'Armurerie — Le Calibre', safe: false,
    w: 10, h: 8, wallH: 200,
    spawn: { x: 1, y: 6 },
    floorKey: 'beton', wallKey: 'brique',
    decor: paintGunshopDecor,
    exits: [{ x: 0, y: 6, wall: 'L', to: 'city', label: 'RUE' }],
    furniture: [
      { type: 'glass_case', x: 3, y: 2 },
      { type: 'glass_case', x: 8, y: 3, rot: 1, w: 1, d: 3, back: 'east' },
      { type: 'weapon_rack', x: 6, y: 0, back: 'north' },
      { type: 'plant', x: 9, y: 7 }, { type: 'lamp', x: 1, y: 1 }
    ],
    npcs: [{ id: 'victor', name: 'Victor · Armurier', avatar: 'npc-gris-jean', x: 4, y: 1, facing: 'south', role: 'gunshop' }],
    lights: [[4.5, 0, 150, 2.4, 0xff3344], [1.5, 1.5, 125, 1.2, 0xffd889], [4.5, 2.5, 60, 1.6, 0x9ad8ff]]
  }
};

// Définition d'un bien immobilier à partir de la sauvegarde du joueur.
export function propertyRoom(propId) {
  const prop = state.properties.find(p => p.id === propId);
  if (!prop) return null;
  const t = PROPERTY_TYPES[prop.type];
  const exitY = t.h - 2;
  return {
    name: t.name, safe: false, editable: true, prop,
    w: t.w, h: t.h, wallH: 200,
    spawn: { x: 1, y: exitY },
    floorKey: prop.floor, wallKey: prop.wall,
    decor: paintHomeDecor,
    exits: [{ x: 0, y: exitY, wall: 'L', to: 'city', label: 'RUE' }],
    furniture: prop.furni,
    npcs: [],
    lights: [[t.w * .3, 0, 150, 2.2, 0xffd9a0], [t.w * .7, 0, 150, 2.2, 0xffd9a0]]
  };
}

export function getRoom(id) { if (id === 'city') return CITY; return id.startsWith('prop:') ? propertyRoom(id.slice(5)) : ROOMS[id]; }

// ---------- Sol et murs génériques ----------
function paintFloor(ctx, room) {
  const { w, h } = room, F = FLOORS[room.floorKey] || FLOORS.bois, R = rng(42 + w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (F.style === 'wood') {
      // lames de parquet le long de x
      for (let k = 0; k < 3; k++) {
        const c = shade(R() > .5 ? F.a : F.b, .92 + R() * .16);
        poly(ctx, [P(i, j + k / 3), P(i + 1, j + k / 3), P(i + 1, j + (k + 1) / 3), P(i, j + (k + 1) / 3)], c, F.grout, .8);
      }
      if (R() > .5) { const a = P(i + R(), j), b = P(i + R(), j + 1); ctx.strokeStyle = F.grout; ctx.lineWidth = .8; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.stroke(); }
    } else if (F.style === 'tiles') {
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) poly(ctx, [P(i + a / 2, j + b / 2), P(i + (a + 1) / 2, j + b / 2), P(i + (a + 1) / 2, j + (b + 1) / 2), P(i + a / 2, j + (b + 1) / 2)], (a + b) % 2 ? F.a : F.b, F.grout, .6);
    } else {
      const c = F.style === 'marble' ? ((i + j) % 2 ? F.a : F.b) : shade(F.a, .96 + R() * .08);
      poly(ctx, [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], c, F.grout, F.style === 'carpet' ? .3 : 1);
      if (F.style === 'marble' || F.style === 'concrete') {
        ctx.strokeStyle = F.style === 'marble' ? 'rgba(120,110,115,.22)' : 'rgba(0,0,0,.12)'; ctx.lineWidth = 1;
        for (let k = 0; k < 2; k++) { const a = P(i + R(), j + R()), b = P(i + R(), j + R()); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo((a.x + b.x) / 2 + (R() - .5) * 20, (a.y + b.y) / 2, b.x, b.y); ctx.stroke(); }
      }
    }
  }
  const c0 = P(0, 0), c1 = P(w, h);
  const gl = ctx.createLinearGradient(c0.x, c0.y, c1.x, c1.y);
  gl.addColorStop(0, 'rgba(255,240,220,.16)'); gl.addColorStop(.5, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(10,8,20,.22)');
  poly(ctx, [P(0, 0), P(w, 0), P(w, h), P(0, h)], gl);
}

function paintWalls(ctx, room) {
  const W = WALLS[room.wallKey] || WALLS.creme, { w, h, wallH } = room;
  for (const wall of ['R', 'L']) {
    const len = wall === 'R' ? w : h;
    wallRect(ctx, wall, 0, len, 0, wallH, W[wall]);
    if (W.brick) {
      for (let row = 0; row * 12 < wallH; row++) {
        const v = row * 12; wallRect(ctx, wall, 0, len, v, v + 1, 'rgba(0,0,0,.25)');
        for (let u = (row % 2) * .2; u < len; u += .4) wallRect(ctx, wall, u, u + .015, v, v + 12, 'rgba(0,0,0,.22)');
      }
    }
    wallRect(ctx, wall, 0, len, 0, 40, W.base);
    wallRect(ctx, wall, 0, len, 38, 42, W.trim);
    wallRect(ctx, wall, 0, len, wallH - 10, wallH, shade(W[wall], .8));
  }
}

function paintFloorEdge(ctx, room) {
  const { w, h } = room;
  poly(ctx, [P(0, h), P(w, h), P(w, h, -14), P(0, h, -14)], '#6e6460');
  poly(ctx, [P(w, 0), P(w, h), P(w, h, -14), P(w, 0, -14)], '#4f4744');
}

function paintDoor(ctx, wall, u, label) {
  wallRect(ctx, wall, u - .08, u + 1.08, 0, 138, '#2a1d14');
  wallRect(ctx, wall, u, u + 1, 0, 130, '#5a3b26');
  wallRect(ctx, wall, u + .08, u + .92, 8, 122, '#6b472e');
  wallRect(ctx, wall, u + .78, u + .86, 58, 66, '#d9a944');
  wallRect(ctx, wall, u + .15, u + .85, 146, 160, '#0f3b22');
  onWall(ctx, wall, u + .2, 157); ctx.fillStyle = '#5dff9a'; ctx.font = '800 10px Inter, sans-serif'; ctx.fillText(label || 'SORTIE', 0, 0); resetWall(ctx);
}

function paintShell(ctx, room) {
  if (room.outdoor) { room.decor(ctx, room, 'walls'); paintFloor(ctx, room); room.decor(ctx, room, 'floor'); paintFloorEdge(ctx, room); return; }
  paintWalls(ctx, room);
  if (room.decor) room.decor(ctx, room, 'walls');
  for (const e of room.exits || []) if (e.wall) paintDoor(ctx, e.wall, e.wall === 'L' ? e.y : e.x, e.label || 'SORTIE');
  paintFloor(ctx, room);
  if (room.decor) room.decor(ctx, room, 'floor');
  paintFloorEdge(ctx, room);
}

// ---------- Décors spécifiques ----------
function paintLobbyDecor(ctx, room, pass) {
  const { w, h, wallH } = room;
  if (pass === 'walls') {
    for (const wall of ['R', 'L']) { const len = wall === 'R' ? w : h; wallRect(ctx, wall, 0, len, wallH - 12, wallH - 9, '#b8892f'); }
    for (const [wall, u0, u1] of [['R', .5, 5.4], ['R', 8.6, 11.6], ['L', 6.2, 11.6]]) paintCityWindow(ctx, wall, u0, u1, 60, wallH - 22, room);
    wallRect(ctx, 'L', .2, 5.9, 48, wallH - 14, '#3a2318');
    for (let u = .6; u < 5.9; u += .9) wallRect(ctx, 'L', u, u + .05, 48, wallH - 14, '#2a180f');
    paintElevator(ctx, room.lift.u0, room.lift.u1, wallH);
    paintHotelSign(ctx, 12.1, wallH);
    onWall(ctx, 'L', 4.9, 150);
    ctx.font = 'italic 700 40px Georgia, serif'; ctx.shadowColor = '#ff8a2a'; ctx.shadowBlur = 18; ctx.fillStyle = '#ffd59a'; ctx.fillText('Café', 0, 0);
    ctx.shadowBlur = 0; resetWall(ctx);
    sconces(ctx, [['R', 5.9], ['R', 8.1], ['R', 11.9], ['L', 6], ['L', 13.8]]);
  } else {
    const { x0, x1, color } = room.carpet;
    poly(ctx, [P(x0, 0), P(x1, 0), P(x1, h), P(x0, h)], color);
    poly(ctx, [P(x0 + .12, 0), P(x1 - .12, 0), P(x1 - .12, h), P(x0 + .12, h)], null, '#d9a944', 2);
    ctx.save(); ctx.globalAlpha = .18;
    for (let j = .5; j < h; j += 1) { const a = P((x0 + x1) / 2, j); ctx.fillStyle = '#ffcf6e'; ctx.beginPath(); ctx.ellipse(a.x, a.y, 10, 5, 0, 0, 7); ctx.fill(); }
    ctx.restore();
    poly(ctx, [P(.8, 8.7), P(4.2, 8.7), P(4.2, 11.3), P(.8, 11.3)], '#5d1420', '#d9a944', 2);
    poly(ctx, [P(11.7, 8.7), P(15.3, 8.7), P(15.3, 12.3), P(11.7, 12.3)], '#5d1420', '#d9a944', 2);
  }
}

function paintGunshopDecor(ctx, room, pass) {
  if (pass !== 'walls') return;
  // Enseigne néon
  onWall(ctx, 'R', 2.2, 150);
  ctx.font = '900 34px Impact, "Arial Black", sans-serif'; ctx.shadowColor = '#ff2a3a'; ctx.shadowBlur = 20; ctx.fillStyle = '#ff8a94';
  ctx.fillText('LE CALIBRE', 0, 0); ctx.font = '700 11px Inter, sans-serif'; ctx.fillText('ARMES · MUNITIONS · PERMIS', 18, 18);
  ctx.shadowBlur = 0; resetWall(ctx);
  // Panneau perforé avec armes de poing sur le mur gauche
  wallRect(ctx, 'L', 1.4, 5.4, 60, 150, '#3a3b40', '#1a1a1e', 2);
  const kinds = ['pistol', 'revolver', 'taser', 'knife', 'pistol', 'smg'];
  for (let i = 0; i < 6; i++) {
    const u = 1.9 + (i % 3) * 1.2, v = i < 3 ? 128 : 88;
    onWall(ctx, 'L', u + .8, v); ctx.scale(-1, 1); drawWeapon(ctx, kinds[i], .7); resetWall(ctx);
  }
  // Affiche permis
  wallRect(ctx, 'R', 7.6, 9.4, 70, 150, '#efe6d2', '#1a1a1e', 2);
  onWall(ctx, 'R', 7.75, 98); ctx.fillStyle = '#b3261e'; ctx.font = '900 13px Inter, sans-serif'; ctx.fillText('PERMIS', 0, 0); ctx.fillText('OBLIGATOIRE', 0, 16);
  ctx.fillStyle = '#333'; ctx.font = '600 9px Inter, sans-serif'; ctx.fillText('armes à feu & taser', 0, 34); resetWall(ctx);
  sconces(ctx, [['R', 1.2], ['R', 6.2], ['L', 6.5]]);
}

function paintHomeDecor(ctx, room, pass) {
  if (pass !== 'walls') return;
  const { w, h, wallH } = room;
  // baies sur la ville (une par tranche de 5 cases sur le mur du fond)
  for (let u = 1; u + 3 <= w - .5; u += 5) paintCityWindow(ctx, 'R', u, u + 3, 64, wallH - 30, room);
  if (h > 10) paintCityWindow(ctx, 'L', 2, 5, 64, wallH - 30, room);
  sconces(ctx, [['R', .6], ['R', w - .6]]);
}

export function sconces(ctx, list) {
  for (const [wall, u] of list) {
    const p = wallPt(wall, u, 132);
    const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 46); g.addColorStop(0, 'rgba(255,214,140,.55)'); g.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, 46, 0, 7); ctx.fill();
    ctx.fillStyle = '#d9a944'; ctx.fillRect(p.x - 3, p.y - 4, 6, 18); ctx.fillStyle = '#fff1c9'; ctx.fillRect(p.x - 5, p.y - 12, 10, 9);
  }
}

export function paintCityWindow(ctx, wall, u0, u1, v0, v1, room) {
  // dégradé de ciel crépusculaire, plaqué sur le mur
  const steps = 14;
  const sky = ['#1a1033', '#2a1645', '#42205a', '#62296a', '#8a3570', '#b44a6e', '#d9696a', '#f08f66', '#f6ae6b'];
  for (let s = 0; s < steps; s++) {
    const t = s / steps, c = sky[Math.min(sky.length - 1, Math.floor((1 - t) * sky.length))];
    wallRect(ctx, wall, u0, u1, v0 + (v1 - v0) * t, v0 + (v1 - v0) * (t + 1 / steps) + .5, c);
  }
  // silhouettes d'immeubles avec fenêtres allumées
  const R = rng(Math.round(u0 * 100) + (wall === 'R' ? 1 : 2));
  let u = u0;
  while (u < u1) {
    const bw = .25 + R() * .45, bh = 30 + R() * (v1 - v0 - 40) * .85, ue = Math.min(u1, u + bw);
    wallRect(ctx, wall, u, ue, v0, v0 + bh, R() > .5 ? '#140c22' : '#1c1230');
    for (let k = 0; k < bh / 9; k++) for (let m = 0; m < 3; m++) {
      if (R() > .38) continue;
      const wu = u + (m + .5) * (ue - u) / 3, wv = v0 + 6 + k * 9;
      wallRect(ctx, wall, wu - .03, wu + .03, wv, wv + 4, R() > .3 ? '#ffd27a' : '#ff9ad0');
    }
    u = ue + .02;
  }
  // montants de la baie
  for (let m = u0; m <= u1 + .01; m += (u1 - u0) / Math.max(1, Math.round(u1 - u0))) wallRect(ctx, wall, m - .04, m + .04, v0, v1, '#120d14');
  wallRect(ctx, wall, u0 - .06, u1 + .06, v0 - 4, v0, '#b8892f');
  wallRect(ctx, wall, u0, u1, (v0 + v1) / 2 - 2, (v0 + v1) / 2 + 2, '#120d14');
}

export function paintElevator(ctx, u0, u1, wallH) {
  wallRect(ctx, 'R', u0 - .14, u1 + .14, 0, 156, '#b8892f');
  wallRect(ctx, 'R', u0, u1, 0, 146, '#2b2124');
  const mid = (u0 + u1) / 2;
  for (const [a, b] of [[u0 + .04, mid - .02], [mid + .02, u1 - .04]]) {
    for (let s = 0; s < 10; s++) {
      const t = s / 10, c = shade('#d8b46a', .75 + .45 * Math.sin(t * Math.PI));
      wallRect(ctx, 'R', a + (b - a) * t, a + (b - a) * (t + .1) + .005, 2, 140, c);
    }
  }
  wallRect(ctx, 'R', mid - .02, mid + .02, 2, 140, '#6b4a14');
  // signalétique
  wallRect(ctx, 'R', mid - .25, mid + .25, 164, 176, '#0f3b22');
  onWall(ctx, 'R', mid - .2, 174); ctx.fillStyle = '#5dff9a'; ctx.font = '700 9px Inter, sans-serif'; ctx.fillText('▲ ASCENSEUR', 0, 0); resetWall(ctx);
}

export function paintHotelSign(ctx, u, wallH) {
  onWall(ctx, 'R', u, 112);
  ctx.shadowColor = '#ffbf47'; ctx.shadowBlur = 20;
  // couronne
  ctx.fillStyle = '#ffd36b';
  ctx.beginPath(); ctx.moveTo(52, -62); ctx.lineTo(60, -86); ctx.lineTo(70, -70); ctx.lineTo(80, -92); ctx.lineTo(90, -70); ctx.lineTo(100, -86); ctx.lineTo(108, -62); ctx.closePath(); ctx.fill();
  ctx.fillRect(52, -60, 56, 6);
  ctx.font = '800 38px Georgia, serif'; ctx.fillText('CIVORA', 8, -12);
  ctx.font = '700 14px Georgia, serif'; ctx.fillText('— H O T E L —', 34, 10);
  ctx.shadowBlur = 0; resetWall(ctx);
}

// ---------- Construction ----------
export function buildRoom(scene, roomId, manifest) {
  const room = getRoom(roomId) || ROOMS.lobby;
  const nav = new NavGrid(room.w, room.h);
  const objects = [];
  const tag = 'room:' + roomId.replace(/[^a-z0-9-]/gi, '_');

  const minX = toScreen(0, room.h).x - 10, maxX = toScreen(room.w, 0).x + 10;
  const minY = toScreen(0, 0).y - room.wallH - 10, maxY = toScreen(room.w, room.h).y + 24;
  const shell = bake(scene, tag + ':shell', { x: minX, y: minY, w: maxX - minX, h: maxY - minY }, ctx => paintShell(ctx, room));
  scene.add.image(shell.x, shell.y, shell.key).setOrigin(0).setDepth(-100000);

  const ctx = { scene, room, nav, objects, manifest, tag, n: 0 };
  for (const f of room.furniture) spawnFurniture(ctx, f);
  for (const e of room.exits || []) nav.exits.set(e.x + ',' + e.y, e.to);
  rebuildNav(ctx);

  if (!scene.textures.exists('fx:glow')) {
    const t = scene.textures.createCanvas('fx:glow', 128, 128), c = t.getContext();
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(.35, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128); t.refresh();
  }
  for (const [x, y, z, s, col] of room.lights || []) {
    const p = toScreen(x, y);
    const glow = scene.add.image(p.x, p.y - z, 'fx:glow').setScale(s).setTint(col).setAlpha(.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(900000);
    scene.tweens.add({ targets: glow, alpha: .34, duration: 1800 + Math.random() * 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }
  return ctx;
}

// Pose un meuble (cuisson de son dessin ou image du manifeste) et renvoie l'objet.
export function spawnFurniture(ctx, f) {
  const { scene, manifest } = ctx;
  const def = FURNITURE[f.type]; if (!def) return null;
  const fp = footprint(f), item = { ...f, w: fp.w, d: fp.d, back: fp.back };
  const art = manifest.furniture && manifest.furniture[f.type];
  let img;
  if (art && scene.textures.exists('furni:' + f.type)) {
    const a = toScreen(f.x + fp.w, f.y + fp.d);
    img = scene.add.image(a.x, a.y, 'furni:' + f.type).setOrigin(art.originX ?? .5, art.originY ?? 1);
  } else {
    const key = 'furni-bake:' + f.type + ':' + fp.w + 'x' + fp.d + ':' + fp.back + ':' + (f.size || 1);
    const bx = toScreen(f.x, f.y + fp.d).x - 40, ex = toScreen(f.x + fp.w, f.y).x + 40;
    const by = toScreen(f.x, f.y).y - def.height - 40, ey = toScreen(f.x + fp.w, f.y + fp.d).y + 16;
    // Le dessin est cuit à l'origine (0,0) puis réutilisé partout où ce meuble apparaît avec la même orientation.
    if (!scene.textures.exists(key)) {
      const o = { ...item, x: 0, y: 0 };
      const b0 = { x: toScreen(0, fp.d).x - 40, y: toScreen(0, 0).y - def.height - 40 };
      bake(scene, key, { x: b0.x, y: b0.y, w: ex - bx, h: ey - by }, c => def.draw(c, o));
    }
    img = scene.add.image(bx, by, key).setOrigin(0);
  }
  img.setDepth(def.walkable ? -50000 + (f.x + f.y) : depthOf(f.x + fp.w - .5, f.y + fp.d - .5, 5));
  const obj = { ...item, def, img, src: f };
  ctx.objects.push(obj);
  return obj;
}

export function removeFurniture(ctx, obj) {
  obj.img.destroy();
  ctx.objects.splice(ctx.objects.indexOf(obj), 1);
}

// Recalcule collisions et sièges à partir des meubles présents.
export function rebuildNav(ctx) {
  const { nav, objects } = ctx;
  nav.clear();
  for (const o of objects) {
    if (o.def.walkable) continue;
    nav.block(o.x, o.y, o.w, o.d);
    if (o.def.seat) {
      const facing = { north: 'south', south: 'north', west: 'east', east: 'west' }[o.back];
      for (let j = o.y; j < o.y + o.d; j++) for (let i = o.x; i < o.x + o.w; i++) nav.seats.set(i + ',' + j, { facing, obj: o });
    }
  }
}

// Vérifie si un meuble peut être posé à cet endroit (mode placement).
export function canPlace(ctx, f, ignoreObj, actors) {
  const fp = footprint(f), { nav, objects, room } = ctx;
  for (let j = f.y; j < f.y + fp.d; j++) for (let i = f.x; i < f.x + fp.w; i++) {
    if (!nav.inside(i, j)) return false;
    if (nav.exits.has(i + ',' + j)) return false;
    if (FURNITURE[f.type].walkable) continue;
    for (const o of objects) if (o !== ignoreObj && !o.def.walkable && i >= o.x && i < o.x + o.w && j >= o.y && j < o.y + o.d) return false;
    for (const a of actors) if (a.tileX === i && a.tileY === j) return false;
  }
  return true;
}
