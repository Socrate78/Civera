// Monde ouvert « Civora Beach » (inspiration Miami) d'un seul tenant.
// - Sol : grille de cases (asphalte, trottoir, sable, mer, pelouse, ponton, sols intérieurs), affichée en lot (Blitter).
// - Bâtiments pleins (décor) et bâtiments à visiter : leurs murs avant et leur toit s'effacent quand on entre.
// - Parcelles immobilières (logements du joueur) intégrées dans la ville, portes verrouillées si on n'en est pas propriétaire.
import { P, poly, shade, rng, bake, wallRect, onWall, resetWall, setWallOrigin } from './paint.js';
import { FURNITURE, footprint } from './furniture.js';
import { building } from './city.js';
import { paintCityWindow, paintElevator, paintHotelSign, sconces, FLOORS, WALLS } from './rooms.js';
import { drawWeapon } from './weapons.js';
import { toScreen, depthOf, TW, TH } from '../core/iso.js';
import { NavGrid } from '../core/pathfinding.js';
import { state, PROPERTY_TYPES } from '../core/state.js';

export const W = 72, H = 60;

// ---------- Types de sol ----------
export const G = { PLAZA: 0, ASPH: 1, SAND: 2, WATER: 3, GRASS: 4, BOARD: 5, PATH: 6, SURF: 7,
  DASHX: 20, DASHY: 21, CROSSX: 22, CROSSY: 23,
  MARBLE: 10, WOOD: 11, WALNUT: 12, CARPET: 13, CHECKER: 14, CONCRETE: 15, SHOWROOM: 16 };
export const FLOOR_TO_G = { marbre: G.MARBLE, bois: G.WOOD, noyer: G.WALNUT, moquette: G.CARPET, carrelage: G.CHECKER, beton: G.CONCRETE };
const ROAD_ROWS = [[8, 9], [24, 25], [40, 41], [54, 55]];   // rues le long de x
const ROAD_COLS = [[14, 15], [32, 33], [50, 51]];          // avenues le long de y (50-51 = Ocean Drive)
export function isRoadTile(x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return false;
  for (const [a, b] of ROAD_COLS) if (x === a || x === b) return true;
  if (x <= 51) for (const [a, b] of ROAD_ROWS) if (y === a || y === b) return true;
  return false;
}

// ---------- Bâtiments et parcelles ----------
// enter: bâtiment visitable (murs intérieurs + façade qui s'efface) ; door: {side, at} en coordonnées du monde.
export const BUILDINGS = [
  // Rangée nord (décor Art déco)
  { id: 'deco1', x: 1, y: 1, w: 11, d: 5, h: 150, style: 'rose', sign: 'FLAMANT ROSE', signColor: '#ffffff', glow: '#3fe0e8', noDoor: false, doorU: 5.5 },
  { id: 'deco2', x: 17, y: 1, w: 13, d: 5, h: 190, style: 'menthe', sign: 'HOTEL CORAIL', signColor: '#ffffff', glow: '#ff5fa8', doorU: 6.5 },
  { id: 'deco3', x: 35, y: 1, w: 14, d: 5, h: 170, style: 'lilas', sign: 'OCÉANE', signColor: '#ffffff', glow: '#3fe0e8', doorU: 7 },
  // Hôtel Civora (à visiter)
  { id: 'hotel', x: 17, y: 11, w: 14, d: 12, h: 230, style: 'hotel', sign: 'CIVORA HOTEL', signSize: 30, glow: '#ffbf47', signColor: '#ffe39a', enter: 'hotel', door: { side: 'south', at: 24 } },
  // Armurerie (à visiter), agence (menu), club (décor)
  { id: 'gunshop', x: 35, y: 11, w: 9, d: 7, h: 140, style: 'gun', sign: 'LE CALIBRE', glow: '#ff2a3a', signColor: '#ff9aa2', sub: 'ARMES · PERMIS', enter: 'gunshop', door: { side: 'south', at: 39 } },
  { id: 'realty', x: 45, y: 11, w: 4, d: 6, h: 170, style: 'ciel', sign: 'IMMO', signSize: 22, glow: '#ffd34a', signColor: '#2a3a5a', doorU: 2, panel: 'realty', trigger: { x: 46, y: 17 } },
  { id: 'club', x: 36, y: 19, w: 13, d: 3, h: 110, style: 'corail', sign: 'CLUB VELOURS', signSize: 24, glow: '#7af0ff', signColor: '#ffffff', doorU: 6.5 },
  // Concession (à visiter)
  { id: 'dealer', x: 36, y: 28, w: 12, d: 9, h: 120, style: 'dealer', sign: 'CIVORA MOTORS', signSize: 24, glow: '#4a8aff', signColor: '#cfe2ff', enter: 'dealer', door: { side: 'south', at: 42 } },
  // Décor rangée sud
  { id: 'deco4', x: 17, y: 57, w: 13, d: 3, h: 90, style: 'peche', sign: 'PALMERA', signColor: '#ffffff', glow: '#ff7a3c', doorU: 6.5 },
  { id: 'deco5', x: 35, y: 57, w: 14, d: 3, h: 100, style: 'blanc', sign: 'SOL Y MAR', signColor: '#2a3a5a', glow: '#ff5fa8', doorU: 7 },
  { id: 'deco6', x: 1, y: 57, w: 11, d: 3, h: 80, style: 'menthe', noDoor: true },
  // Postes de secours sur la plage
  { id: 'guard1', x: 58, y: 18, w: 2, d: 2, h: 70, style: 'ciel', noDoor: true },
  { id: 'guard2', x: 58, y: 44, w: 2, d: 2, h: 70, style: 'rose', noDoor: true }
];

// Parcelles : logements à acheter dans la ville (style de façade + porte)
export const PLOTS = {
  studio: { x: 1, y: 12, style: 'lilas', h: 160, door: { side: 'east', at: 16 }, sign: 'LES LILAS' },
  appart: { x: 1, y: 28, style: 'peche', h: 180, door: { side: 'east', at: 32 }, sign: 'VUE CENTRE' },
  loft: { x: 17, y: 43, style: 'blanc', h: 150, door: { side: 'south', at: 23 }, sign: 'PANORAMA' },
  maison: { x: 36, y: 43, style: 'corail', h: 110, door: { side: 'south', at: 42 }, sign: 'LES PINS' },
  villa: { x: 0, y: 43, style: 'blanc', h: 120, door: { side: 'east', at: 48 }, sign: 'OCEAN SIDE' }
};
for (const [type, p] of Object.entries(PLOTS)) {
  const t = PROPERTY_TYPES[type];
  BUILDINGS.push({ id: 'plot-' + type, plot: type, x: p.x, y: p.y, w: t.w, d: t.h, h: p.h, style: p.style, sign: p.sign, signSize: 18, signColor: '#ffffff', glow: '#3fe0e8', enter: 'plot', door: p.door });
}

// ---------- Intérieurs publics (coordonnées relatives au coin du bâtiment) ----------
export const INTERIORS = {
  hotel: {
    floor: G.MARBLE, wall: 'nuit', wallH: 150, safe: true, name: 'Civora Hotel',
    carpet: { x0: 6.12, x1: 7.88 },
    furniture: [
      { type: 'cafe_counter', x: 1, y: 1 }, { type: 'shelf', x: 0, y: 4 },
      { type: 'cafe_table', x: 3, y: 4 }, { type: 'cafe_table', x: 2, y: 6 },
      { type: 'sofa', x: 2, y: 0, back: 'north' }, { type: 'plant', x: 4, y: 0 }, { type: 'plant', x: 0, y: 0 },
      { type: 'stanchions', x: 5, y: 0 }, { type: 'stanchions', x: 8, y: 0 },
      { type: 'plant', x: 9, y: 0 }, { type: 'reception', x: 10, y: 2 }, { type: 'plant', x: 13, y: 1 },
      { type: 'fountain', x: 9, y: 5 },
      { type: 'lamp', x: 5, y: 5 }, { type: 'lamp', x: 9, y: 8 }, { type: 'lamp', x: 4, y: 7 },
      { type: 'sofa', x: 1, y: 8, back: 'west', w: 1, d: 2 }, { type: 'coffee_table', x: 2, y: 8, w: 1, d: 2 }, { type: 'sofa', x: 3, y: 8, back: 'east', w: 1, d: 2 },
      { type: 'sofa3', x: 10, y: 8, back: 'north' }, { type: 'coffee_table', x: 10, y: 9, w: 3, d: 1 }, { type: 'sofa3', x: 10, y: 10, back: 'south' },
      { type: 'plant', x: 13, y: 7 }, { type: 'plant', x: 0, y: 11 }
    ],
    npcs: [
      { id: 'yanis', name: 'Yanis', look: { skin: 'clair', hair: 'brun', top: 'gris', bottom: 'jean' }, x: 4, y: 2, facing: 'south', role: 'meet' },
      { id: 'lyes', name: 'Lyes', look: { skin: 'cuivre', hair: 'noir', top: 'beige', bottom: 'beige' }, x: 0, y: 2, facing: 'east', role: 'cafe' },
      { id: 'marco', name: 'Marco · Réception', look: { skin: 'mat', hair: 'chatain', top: 'rouge', bottom: 'noir' }, x: 11, y: 1, facing: 'south', role: 'parcel' },
      { id: 'ryan', name: 'Ryan', look: { skin: 'brun', hair: 'noir', top: 'blanc', bottom: 'blanc' }, x: 7, y: 9, facing: 'west', role: 'wander' }
    ],
    lift: { u0: 6.15, u1: 7.85 }
  },
  gunshop: {
    floor: G.CONCRETE, wall: 'brique', wallH: 140, safe: false, name: 'Armurerie Le Calibre',
    furniture: [
      { type: 'glass_case', x: 2, y: 2 }, { type: 'glass_case', x: 7, y: 3, w: 1, d: 3, back: 'east' },
      { type: 'weapon_rack', x: 5, y: 0, back: 'north' }, { type: 'plant', x: 8, y: 6 }, { type: 'lamp', x: 0, y: 0 }
    ],
    npcs: [{ id: 'victor', name: 'Victor · Armurier', look: { skin: 'porcelaine', hair: 'gris', top: 'kaki', bottom: 'noir' }, x: 3, y: 1, facing: 'south', role: 'gunshop' }]
  },
  dealer: {
    floor: G.SHOWROOM, wall: 'blanc', wallH: 120, safe: true, name: 'Civora Motors',
    furniture: [
      { type: 'parked_car', x: 2, y: 2, model: 'coupe', color: 'rouge', dir: 'xp' },
      { type: 'parked_car', x: 6, y: 2, model: 'suv', color: 'blanc', dir: 'xp' },
      { type: 'parked_car', x: 2, y: 5, model: 'citadine', color: 'bleu', dir: 'xp' },
      { type: 'parked_car', x: 6, y: 5, model: 'berline', color: 'noir', dir: 'xp' },
      { type: 'plant', x: 11, y: 0 }, { type: 'plant', x: 0, y: 8 }, { type: 'sofa', x: 9, y: 6, back: 'east', w: 1, d: 2 }
    ],
    npcs: [{ id: 'nadia', name: 'Sacha · Vendeur', look: { skin: 'clair', hair: 'blond', top: 'marine', bottom: 'noir' }, x: 9, y: 3, facing: 'south', role: 'dealer' }]
  }
};

// ---------- Décor extérieur ----------
function outdoorDecor() {
  const list = [];
  const r = rng(2026);
  // palmiers le long d'Ocean Drive et du ponton
  for (let y = 1; y < H - 1; y += 4) { if (!isRoadTile(53, y)) list.push({ type: 'palm', x: 53, y }); if (!isRoadTile(49, y + 2) && y + 2 < H - 1) list.push({ type: 'palm', x: 49, y: y + 2 }); }
  // plage : parasols et transats
  for (let y = 3; y < H - 3; y += 5) {
    if (y >= 17 && y <= 20 || y >= 43 && y <= 46) continue;
    list.push({ type: 'umbrella', x: 56 + (y % 3), y });
    list.push({ type: 'lounger', x: 57 + (y % 3), y: y + 1, back: 'west', w: 2, d: 1 });
  }
  // lampadaires le long des rues
  for (const [a] of ROAD_ROWS) for (let x = 2; x <= 48; x += 8) { if (!isRoadTile(x, a - 1)) list.push({ type: 'streetlamp', x, y: a - 1 }); }
  for (const [a, b] of ROAD_COLS) for (let y = 3; y < H; y += 9) { if (!isRoadTile(b + 1, y) && b + 1 < W) list.push({ type: 'streetlamp', x: b + 1, y }); }
  // parc central (bloc 17-30 × 27-38)
  list.push({ type: 'fountain', x: 23, y: 32 });
  for (const [x, y] of [[18, 28], [29, 28], [18, 37], [29, 37], [21, 30], [27, 35], [20, 34], [28, 31]]) list.push({ type: 'palm', x, y });
  list.push({ type: 'bench', x: 20, y: 31, back: 'west', w: 1, d: 2 }, { type: 'bench', x: 27, y: 31, back: 'east', w: 1, d: 2 });
  list.push({ type: 'bench', x: 22, y: 28, back: 'north' }, { type: 'bench', x: 24, y: 36, back: 'south' });
  // jardinières et palmiers sur les trottoirs
  for (const [x, y] of [[3, 7], [7, 7], [20, 7], [26, 7], [38, 7], [44, 7], [5, 26], [9, 39], [37, 26], [45, 26]]) list.push({ type: (x + y) % 3 ? 'palm' : 'planter', x, y });
  // voitures garées (décor)
  list.push({ type: 'parked_car', x: 4, y: 9, model: 'berline', color: 'blanc', dir: 'xp' });
  list.push({ type: 'parked_car', x: 44, y: 25, model: 'coupe', color: 'orange', dir: 'xn' });
  list.push({ type: 'parked_car', x: 33, y: 47, model: 'taxi', dir: 'yp' });
  return list;
}
export const POLICE = { id: 'agent', name: 'Agent Durand · Police', look: { skin: 'ebene', hair: 'noir', top: 'marine', bottom: 'marine' }, x: 31, y: 26, facing: 'west', role: 'police' };
export const STREET_NPCS = [
  POLICE,
  { id: 'ines', name: 'Inès', look: { skin: 'clair', hair: 'roux', top: 'rose', bottom: 'blanc' }, x: 24, y: 30, facing: 'south', role: 'wander' },
  { id: 'malik', name: 'Malik', look: { skin: 'brun', hair: 'noir', top: 'jaune', bottom: 'jean' }, x: 56, y: 30, facing: 'west', role: 'wander' },
  { id: 'jade', name: 'Jade', look: { skin: 'mat', hair: 'blond', top: 'menthe', bottom: 'blanc' }, x: 53, y: 14, facing: 'south', role: 'wander' }
];

// ---------- Génération du sol ----------
export function generateGround() {
  const g = new Uint8Array(W * H).fill(G.PLAZA);
  const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < W && y < H) g[y * W + x] = v; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x >= 64) set(x, y, G.WATER);
    else if (x === 63) set(x, y, G.SURF);
    else if (x >= 55) set(x, y, G.SAND);
    else if (x >= 53) set(x, y, G.BOARD);
  }
  // parc
  for (let y = 27; y <= 38; y++) for (let x = 17; x <= 30; x++) set(x, y, (x === 23 || x === 24 || y === 32 || y === 33) ? G.PATH : G.GRASS);
  // routes + marquages
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (isRoadTile(x, y)) set(x, y, G.ASPH);
  for (const [a, b] of ROAD_ROWS) for (let x = 0; x <= 51; x++) if (!ROAD_COLS.some(([c, d]) => x >= c - 1 && x <= d + 1)) { if (x % 2 === 0) set(x, b, G.DASHX); }
  for (const [a, b] of ROAD_COLS) for (let y = 0; y < H; y++) if (!ROAD_ROWS.some(([c, d]) => y >= c - 1 && y <= d + 1) && y % 2 === 0) set(b, y, G.DASHY);
  for (const [ra, rb] of ROAD_ROWS) for (const [ca, cb] of ROAD_COLS) {
    for (const y of [ra, rb]) { set(ca - 1, y, G.CROSSX); if (cb + 1 <= 51) set(cb + 1, y, G.CROSSX); }
    for (const x of [ca, cb]) { set(x, ra - 1, G.CROSSY); set(x, rb + 1, G.CROSSY); }
  }
  return g;
}

// ---------- Textures du sol (une case = losange 96×48, plusieurs variantes) ----------
const GCOL = {
  [G.PLAZA]: ['#e9e1d4', '#e3dacb', '#d5cab8'], [G.ASPH]: ['#3a3d45', '#363941', '#2c2f36'], [G.SAND]: ['#f3dfb0', '#efd8a4', '#e2c68b'],
  [G.WATER]: ['#2bb3d6', '#28a9cc', '#1f8fb0'], [G.GRASS]: ['#5cb85c', '#55ad55', '#3f8f40'], [G.BOARD]: ['#c9a272', '#bf9768', '#8f6c46'],
  [G.PATH]: ['#efe6d0', '#e8dfc8', '#d8ccb0'], [G.SURF]: ['#7fd8e8', '#6fd0e2', '#ffffff'],
  [G.MARBLE]: ['#d6d1ce', '#c3bdbb', '#a88d55'], [G.WOOD]: ['#a8774a', '#966640', '#6e4628'], [G.WALNUT]: ['#6b4429', '#5e3b23', '#3e2616'],
  [G.CARPET]: ['#7d7f88', '#777983', '#6c6e77'], [G.CHECKER]: ['#efeae4', '#2a2a30', '#888888'], [G.CONCRETE]: ['#5d5f66', '#575960', '#45474d'],
  [G.SHOWROOM]: ['#f4f5f7', '#eceef1', '#c9ccd2']
};
const GT = [G.PLAZA, G.ASPH, G.SAND, G.WATER, G.GRASS, G.BOARD, G.PATH, G.SURF, G.MARBLE, G.WOOD, G.WALNUT, G.CARPET, G.CHECKER, G.CONCRETE, G.SHOWROOM, G.DASHX, G.DASHY, G.CROSSX, G.CROSSY];
export function frameOf(type, x, y, t = 0) {
  const v = type === G.WATER || type === G.SURF ? (((x * 7 + y * 3) + t) % 3) : ((x * 73856093 ^ y * 19349663) >>> 0) % 3;
  return type * 3 + v;
}
export function makeGroundAtlas(scene) {
  if (scene.textures.exists('ground')) return;
  const FWd = TW + 2, FHt = TH + 2, cols = 12;
  const total = 25 * 3, rows = Math.ceil(total / cols);
  const tex = scene.textures.createCanvas('ground', cols * FWd, rows * FHt), c = tex.getContext();
  const diamond = (ox, oy) => { c.beginPath(); c.moveTo(ox + 1 + TW / 2, oy + 1); c.lineTo(ox + 1 + TW, oy + 1 + TH / 2); c.lineTo(ox + 1 + TW / 2, oy + 1 + TH); c.lineTo(ox + 1, oy + 1 + TH / 2); c.closePath(); };
  // point (u,v) dans la case (0..1) → pixel
  const Q = (ox, oy, u, v) => ({ x: ox + 1 + (u - v) * TW / 2 + TW / 2, y: oy + 1 + (u + v) * TH / 2 });
  for (const type of GT) for (let v = 0; v < 3; v++) {
    const idx = type * 3 + v, ox = (idx % cols) * FWd, oy = Math.floor(idx / cols) * FHt;
    const base = type >= 20 ? G.ASPH : type;
    const pal = GCOL[base];
    const R = rng(idx * 977 + 13);
    c.save(); diamond(ox, oy); c.clip();
    c.fillStyle = base === G.CHECKER ? pal[0] : (v === 1 ? pal[1] : pal[0]); c.fillRect(ox, oy, FWd, FHt);
    // grain / motifs
    if (base === G.PLAZA || base === G.PATH) { // dalles 2×2
      c.strokeStyle = 'rgba(120,100,80,.18)'; c.lineWidth = 1;
      for (const k of [.5]) { let a = Q(ox, oy, k, 0), b = Q(ox, oy, k, 1); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); a = Q(ox, oy, 0, k); b = Q(ox, oy, 1, k); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
      for (let i = 0; i < 10; i++) { c.fillStyle = `rgba(0,0,0,${.03 + R() * .04})`; const p = Q(ox, oy, R(), R()); c.fillRect(p.x, p.y, 2, 1); }
    } else if (base === G.ASPH) {
      for (let i = 0; i < 40; i++) { c.fillStyle = R() > .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.12)'; const p = Q(ox, oy, R(), R()); c.fillRect(p.x, p.y, 2, 1); }
    } else if (base === G.SAND) {
      for (let i = 0; i < 50; i++) { c.fillStyle = R() > .5 ? 'rgba(255,255,255,.25)' : 'rgba(150,110,50,.12)'; const p = Q(ox, oy, R(), R()); c.fillRect(p.x, p.y, 1.5, 1.5); }
    } else if (base === G.GRASS) {
      for (let i = 0; i < 60; i++) { c.fillStyle = ['#6cc46a', '#4a9e4a', '#7fd07a'][i % 3]; const p = Q(ox, oy, R(), R()); c.fillRect(p.x, p.y - 3, 1.5, 3); }
    } else if (base === G.WATER || base === G.SURF) {
      const g = c.createLinearGradient(ox, oy, ox + FWd, oy + FHt); g.addColorStop(0, pal[0]); g.addColorStop(1, pal[2]); c.fillStyle = g; c.fillRect(ox, oy, FWd, FHt);
      c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1.5;
      for (let i = 0; i < (base === G.SURF ? 5 : 3); i++) { const p = Q(ox, oy, (R() + v * .33) % 1, R()); c.beginPath(); c.moveTo(p.x - 7, p.y); c.quadraticCurveTo(p.x, p.y - 3, p.x + 7, p.y); c.stroke(); }
      if (base === G.SURF) { c.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i < 14; i++) { const p = Q(ox, oy, R() * .35, R()); c.fillRect(p.x, p.y, 2, 2); } }
    } else if (base === G.BOARD || base === G.WOOD || base === G.WALNUT) {
      for (let k = 0; k < 4; k++) { const a = Q(ox, oy, 0, k / 4), b = Q(ox, oy, 1, k / 4); c.strokeStyle = pal[2]; c.lineWidth = 1; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
      for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(0,0,0,.08)'; const p = Q(ox, oy, R(), R()); c.fillRect(p.x, p.y, 6, 1); }
    } else if (base === G.MARBLE) {
      c.fillStyle = v % 2 ? pal[0] : pal[1]; c.fillRect(ox, oy, FWd, FHt);
      c.strokeStyle = 'rgba(120,110,115,.25)'; for (let k = 0; k < 2; k++) { const a = Q(ox, oy, R(), R()), b = Q(ox, oy, R(), R()); c.beginPath(); c.moveTo(a.x, a.y); c.quadraticCurveTo((a.x + b.x) / 2 + 8, (a.y + b.y) / 2, b.x, b.y); c.stroke(); }
    } else if (base === G.CHECKER) {
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { c.fillStyle = (a + b) % 2 ? pal[0] : pal[1]; const p0 = Q(ox, oy, a / 2, b / 2), p1 = Q(ox, oy, (a + 1) / 2, b / 2), p2 = Q(ox, oy, (a + 1) / 2, (b + 1) / 2), p3 = Q(ox, oy, a / 2, (b + 1) / 2); c.beginPath(); c.moveTo(p0.x, p0.y); c.lineTo(p1.x, p1.y); c.lineTo(p2.x, p2.y); c.lineTo(p3.x, p3.y); c.closePath(); c.fill(); }
    } else if (base === G.SHOWROOM) {
      const g = c.createLinearGradient(ox, oy, ox + FWd, oy + FHt); g.addColorStop(0, '#ffffff'); g.addColorStop(1, pal[1]); c.fillStyle = g; c.fillRect(ox, oy, FWd, FHt);
    } else {
      for (let i = 0; i < 20; i++) { c.fillStyle = 'rgba(0,0,0,.06)'; const p = Q(ox, oy, R(), R()); c.fillRect(p.x, p.y, 2, 1); }
    }
    // marquages routiers
    c.fillStyle = '#f2f2f2'; c.strokeStyle = '#f2f2f2';
    if (type === G.DASHX) { const a = Q(ox, oy, .15, 0), b = Q(ox, oy, .85, 0); c.lineWidth = 3; c.beginPath(); c.moveTo(a.x, a.y + 1); c.lineTo(b.x, b.y + 1); c.stroke(); }
    if (type === G.DASHY) { const a = Q(ox, oy, 0, .15), b = Q(ox, oy, 0, .85); c.lineWidth = 3; c.beginPath(); c.moveTo(a.x + 1, a.y); c.lineTo(b.x + 1, b.y); c.stroke(); }
    if (type === G.CROSSX || type === G.CROSSY) for (let k = .1; k < 1; k += .22) {
      const pts = type === G.CROSSX ? [Q(ox, oy, .1, k), Q(ox, oy, .9, k), Q(ox, oy, .9, k + .11), Q(ox, oy, .1, k + .11)] : [Q(ox, oy, k, .1), Q(ox, oy, k + .11, .1), Q(ox, oy, k + .11, .9), Q(ox, oy, k, .9)];
      c.beginPath(); c.moveTo(pts[0].x, pts[0].y); for (const p of pts.slice(1)) c.lineTo(p.x, p.y); c.closePath(); c.fill();
    }
    c.restore();
  }
  for (let idx = 0; idx < total; idx++) tex.add(idx, 0, (idx % cols) * FWd, Math.floor(idx / cols) * FHt, FWd, FHt);
  tex.refresh();
}

// ---------- Murs intérieurs (mur du fond nord + mur ouest) ----------
function paintInterior(ctx, b, def, plotRec) {
  const wallKey = plotRec ? plotRec.wall : def.wall;
  const Wl = WALLS[wallKey] || { R: '#f4f1ea', L: '#e6e2da', base: '#cfc8c0', trim: '#2fb5c9' };
  const wh = def.wallH || 130;
  setWallOrigin(b.x, b.y);
  for (const wall of ['R', 'L']) {
    const len = wall === 'R' ? b.w : b.d;
    wallRect(ctx, wall, 0, len, 0, wh, Wl[wall]);
    if (Wl.brick) for (let row = 0; row * 12 < wh; row++) { const v = row * 12; wallRect(ctx, wall, 0, len, v, v + 1, 'rgba(0,0,0,.25)'); for (let u = (row % 2) * .2; u < len; u += .4) wallRect(ctx, wall, u, u + .015, v, v + 12, 'rgba(0,0,0,.22)'); }
    wallRect(ctx, wall, 0, len, 0, 34, Wl.base); wallRect(ctx, wall, 0, len, 32, 35, Wl.trim);
    wallRect(ctx, wall, 0, len, wh - 6, wh, shade(Wl[wall], .78));
  }
  // épaisseur des murs sur la tranche (effet « maquette » façon Habbo)
  poly(ctx, [P(b.x, b.y, wh), P(b.x + b.w, b.y, wh), P(b.x + b.w, b.y - .12, wh), P(b.x - .12, b.y - .12, wh), P(b.x - .12, b.y + b.d, wh), P(b.x, b.y + b.d, wh)], shade(Wl.R, .55));
  if (b.enter === 'hotel') {
    for (const [wall, u0, u1] of [['R', .5, 4.6], ['R', 9.4, 13.4], ['L', 6.6, 11.4]]) paintCityWindow(ctx, wall, u0, u1, 46, wh - 16, {});
    wallRect(ctx, 'L', .2, 5.9, 38, wh - 10, '#3a2318');
    paintElevator(ctx, 6.15, 7.85, wh);
    onWall(ctx, 'L', 4.6, 112); ctx.font = 'italic 700 34px Georgia, serif'; ctx.shadowColor = '#ff8a2a'; ctx.shadowBlur = 16; ctx.fillStyle = '#ffd59a'; ctx.fillText('Café', 0, 0); ctx.shadowBlur = 0; resetWall(ctx);
    sconces(ctx, [['R', 5.6], ['R', 8.4], ['L', 6.2]]);
  } else if (b.enter === 'gunshop') {
    onWall(ctx, 'R', 1.4, 112); ctx.font = '900 28px Impact, "Arial Black", sans-serif'; ctx.shadowColor = '#ff2a3a'; ctx.shadowBlur = 18; ctx.fillStyle = '#ff8a94'; ctx.fillText('LE CALIBRE', 0, 0); ctx.shadowBlur = 0; resetWall(ctx);
    wallRect(ctx, 'L', 1, 5, 46, 118, '#3a3b40', '#1a1a1e', 2);
    const kinds = ['pistol', 'revolver', 'taser', 'knife', 'pistol', 'smg'];
    for (let i = 0; i < 6; i++) { onWall(ctx, 'L', 1.5 + (i % 3) * 1.2 + .8, i < 3 ? 104 : 72); ctx.scale(-1, 1); drawWeapon(ctx, kinds[i], .6); resetWall(ctx); }
  } else if (b.enter === 'dealer') {
    for (const [wall, u0, u1] of [['R', .5, 11.5], ['L', .5, 8.5]]) { wallRect(ctx, wall, u0, u1, 40, wh - 12, '#bfe6ff'); for (let u = u0; u < u1; u += 1.5) wallRect(ctx, wall, u, u + .04, 40, wh - 12, '#e9ecef'); }
    onWall(ctx, 'R', 3.6, 30); ctx.font = '900 22px Impact, sans-serif'; ctx.fillStyle = '#1f4f9a'; ctx.fillText('CIVORA MOTORS', 0, 0); resetWall(ctx);
  } else {
    // logements : baies vitrées sur la ville
    for (let u = 1; u + 3 <= b.w - .5; u += 5) paintCityWindow(ctx, 'R', u, u + 3, 44, wh - 20, {});
    if (b.d >= 9) paintCityWindow(ctx, 'L', 2, 5, 44, wh - 20, {});
    sconces(ctx, [['R', .6], ['R', b.w - .6]]);
  }
  setWallOrigin(0, 0);
}

// Murs avant bas (visibles quand on est à l'intérieur), avec l'ouverture de la porte.
function paintStub(ctx, b) {
  const hgt = 16, col = '#e9e3da', top = '#f7f3ee';
  const seg = (pts) => poly(ctx, pts, col, 'rgba(0,0,0,.25)');
  const door = b.door;
  for (let i = 0; i < b.w; i++) {
    const x = b.x + i, y = b.y + b.d;
    if (door && door.side === 'south' && door.at === x) continue;
    seg([P(x, y), P(x + 1, y), P(x + 1, y, hgt), P(x, y, hgt)]); poly(ctx, [P(x, y, hgt), P(x + 1, y, hgt), P(x + 1, y - .12, hgt), P(x, y - .12, hgt)], top);
  }
  for (let j = 0; j < b.d; j++) {
    const x = b.x + b.w, y = b.y + j;
    if (door && door.side === 'east' && door.at === y) continue;
    seg([P(x, y), P(x, y + 1), P(x, y + 1, hgt), P(x, y, hgt)]); poly(ctx, [P(x, y, hgt), P(x, y + 1, hgt), P(x - .12, y + 1, hgt), P(x - .12, y, hgt)], top);
  }
}

// ---------- Construction du monde dans la scène ----------
export function buildWorld(scene, manifest) {
  makeGroundAtlas(scene);
  const ground = generateGround();
  const nav = new NavGrid(W, H);
  const world = { scene, manifest, ground, nav, objects: [], buildings: [], tag: 'world', W, H };

  // sols intérieurs
  for (const b of BUILDINGS) if (b.enter) {
    const plotRec = b.plot ? state.properties.find(p => p.type === b.plot) : null;
    const fl = b.plot ? (plotRec ? FLOOR_TO_G[plotRec.floor] ?? G.WOOD : G.WOOD) : INTERIORS[b.enter].floor;
    for (let j = b.y; j < b.y + b.d; j++) for (let i = b.x; i < b.x + b.w; i++) ground[j * W + i] = fl;
  }

  // sol affiché en lot (très peu coûteux, même sur iPhone)
  const blit = scene.add.blitter(0, 0, 'ground').setDepth(-1e6);
  world.bobs = new Array(W * H);
  world.water = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = ground[y * W + x], s = toScreen(x, y);
    const bob = blit.create(s.x - TW / 2 - 1, s.y - 1, frameOf(t, x, y));
    world.bobs[y * W + x] = bob;
    if (t === G.WATER || t === G.SURF) world.water.push([x, y, t, bob]);
  }
  world.blit = blit;
  // tapis rouge de l'hôtel (décor peint au sol)
  const hotel = BUILDINGS.find(b => b.id === 'hotel'), cp = INTERIORS.hotel.carpet;
  const carpetKey = bake(scene, 'hotel:carpet', { x: toScreen(hotel.x, hotel.y + hotel.d).x - 10, y: toScreen(hotel.x, hotel.y).y - 10, w: (hotel.w + hotel.d) * 48 + 20, h: (hotel.w + hotel.d) * 24 + 20 }, ctx => {
    const x0 = hotel.x + cp.x0, x1 = hotel.x + cp.x1, y0 = hotel.y, y1 = hotel.y + hotel.d;
    poly(ctx, [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], '#8e1525');
    poly(ctx, [P(x0 + .12, y0), P(x1 - .12, y0), P(x1 - .12, y1), P(x0 + .12, y1)], null, '#d9a944', 2);
  });
  world.carpet = scene.add.image(carpetKey.x, carpetKey.y, carpetKey.key).setOrigin(0).setDepth(-999000);

  // bâtiments
  for (const b of BUILDINGS) {
    const plotRec = b.plot ? state.properties.find(p => p.type === b.plot) : null;
    const pad = 60, sx0 = toScreen(b.x, b.y + b.d).x - pad, sx1 = toScreen(b.x + b.w, b.y).x + pad;
    const sy0 = toScreen(b.x, b.y).y - b.h - pad - 30, sy1 = toScreen(b.x + b.w, b.y + b.d).y + pad;
    const front = b.door ? b.door.side : 'south';
    const doorU = b.door ? (b.door.side === 'south' ? b.door.at - b.x + .5 : b.y + b.d - b.door.at - .5) : b.doorU;
    const ext = bake(scene, 'bld:' + b.id + ':ext:' + (b.plot ? (plotRec ? 1 : 0) : ''), { x: sx0, y: sy0, w: sx1 - sx0, h: sy1 - sy0 }, ctx => building(ctx, { ...b, front, doorU, sign: b.plot ? (plotRec ? b.sign : b.sign + ' · À VENDRE') : b.sign }));
    const base = depthOf(b.x + b.w - .5, b.y + b.d - .5, 5);
    const B = { ...b, front, plotRec, base, inside: false, sx0, sx1, sy0, sy1 };
    B.ext = scene.add.image(ext.x, ext.y, ext.key).setOrigin(0).setDepth(base);
    if (b.enter) {
      const def = b.plot ? { wallH: 130 } : INTERIORS[b.enter];
      const wh = (def.wallH || 130) + 20;
      const iw = bake(scene, 'bld:' + b.id + ':walls:' + (plotRec ? plotRec.wall : ''), { x: sx0, y: toScreen(b.x, b.y).y - wh - 20, w: sx1 - sx0, h: (b.w + b.d) * 24 + wh + 40 }, ctx => paintInterior(ctx, b, def, plotRec));
      B.walls = scene.add.image(iw.x, iw.y, iw.key).setOrigin(0).setDepth(depthOf(b.x, b.y, -60)).setVisible(false);
      const st = bake(scene, 'bld:' + b.id + ':stub', { x: sx0, y: toScreen(b.x + b.w, b.y).y - 30, w: sx1 - sx0, h: (b.w + b.d) * 24 + 60 }, ctx => paintStub(ctx, b));
      B.stub = scene.add.image(st.x, st.y, st.key).setOrigin(0).setDepth(base).setVisible(false);
      // fond sombre derrière les murs du fond quand on est à l'intérieur (pièce « en maquette » façon Habbo)
      const bk = bake(scene, 'bld:' + b.id + ':backdrop', { x: sx0 - 400, y: toScreen(b.x, b.y).y - wh - 900, w: sx1 - sx0 + 800, h: 900 + wh + (b.w + b.d) * 24 }, ctx => {
        const g = ctx.createLinearGradient(0, toScreen(b.x, b.y).y - wh - 900, 0, toScreen(b.x, b.y).y - wh);
        g.addColorStop(0, 'rgba(12,10,18,0)'); g.addColorStop(.35, 'rgba(12,10,18,.9)'); g.addColorStop(1, 'rgba(12,10,18,1)');
        ctx.fillStyle = g;
        const L = P(b.x, b.y + b.d, wh - 2), C = P(b.x, b.y, wh - 2), R = P(b.x + b.w, b.y, wh - 2);
        ctx.beginPath(); ctx.moveTo(L.x - 400, L.y + 60); ctx.lineTo(L.x, L.y); ctx.lineTo(C.x, C.y); ctx.lineTo(R.x, R.y); ctx.lineTo(R.x + 400, R.y + 60);
        ctx.lineTo(R.x + 400, C.y - 900); ctx.lineTo(L.x - 400, C.y - 900); ctx.closePath(); ctx.fill();
      });
      B.backdrop = scene.add.image(bk.x, bk.y, bk.key).setOrigin(0).setDepth(depthOf(b.x, b.y, -61)).setVisible(false);
      B.sx0 = sx0; B.sx1 = sx1; B.sy0 = sy0; B.sy1 = sy1;
      // murs : bords bloqués sauf la porte (verrouillée si parcelle non possédée)
      for (let i = b.x; i < b.x + b.w; i++) { nav.blockEdge(i, b.y - 1, i, b.y); if (!(b.door.side === 'south' && b.door.at === i && (!b.plot || plotRec))) nav.blockEdge(i, b.y + b.d - 1, i, b.y + b.d); }
      for (let j = b.y; j < b.y + b.d; j++) { nav.blockEdge(b.x - 1, j, b.x, j); if (!(b.door.side === 'east' && b.door.at === j && (!b.plot || plotRec))) nav.blockEdge(b.x + b.w - 1, j, b.x + b.w, j); }
      B.doorOut = b.door.side === 'south' ? { x: b.door.at, y: b.y + b.d } : { x: b.x + b.w, y: b.door.at };
      B.doorIn = b.door.side === 'south' ? { x: b.door.at, y: b.y + b.d - 1 } : { x: b.x + b.w - 1, y: b.door.at };
      if (b.plot && !plotRec) nav.triggers.set(B.doorOut.x + ',' + B.doorOut.y, 'plot:' + b.plot);
      // contenu intérieur
      const def2 = b.plot ? null : INTERIORS[b.enter];
      const list = b.plot ? (plotRec ? plotRec.furni : []) : def2.furniture;
      for (const f of list) spawnWorldFurniture(world, { ...f, x: b.x + f.x, y: b.y + f.y, src: f, bld: b.id });
    } else if (b.trigger) nav.triggers.set(b.trigger.x + ',' + b.trigger.y, 'panel:' + b.panel);
    world.buildings.push(B);
  }
  // décor extérieur
  for (const f of outdoorDecor()) spawnWorldFurniture(world, f);
  rebuildWorldNav(world);
  return world;
}

export function spawnWorldFurniture(world, f) {
  const { scene, manifest } = world;
  const def = FURNITURE[f.type]; if (!def) return null;
  const fp = footprint(f), item = { ...f, w: fp.w, d: fp.d, back: fp.back };
  const key = 'furni-bake:' + f.type + ':' + fp.w + 'x' + fp.d + ':' + fp.back + ':' + (f.size || 1) + ':' + (f.model || '') + (f.color || '') + (f.dir || '');
  const bx = toScreen(f.x, f.y + fp.d).x - 40, by = toScreen(f.x, f.y).y - def.height - 40;
  const ex = toScreen(f.x + fp.w, f.y).x + 40, ey = toScreen(f.x + fp.w, f.y + fp.d).y + 16;
  if (!scene.textures.exists(key)) {
    const o = { ...item, x: 0, y: 0 };
    const b0 = { x: toScreen(0, fp.d).x - 40, y: toScreen(0, 0).y - def.height - 40 };
    bake(scene, key, { x: b0.x, y: b0.y, w: ex - bx, h: ey - by }, c => def.draw(c, o));
  }
  const img = scene.add.image(bx, by, key).setOrigin(0);
  img.setDepth(def.walkable ? -900000 + (f.x + f.y) : depthOf(f.x + fp.w - .5, f.y + fp.d - .5, 5));
  const obj = { ...item, def, img, src: f.src || f, bld: f.bld || null };
  world.objects.push(obj);
  return obj;
}

export function removeWorldFurniture(world, obj) { obj.img.destroy(); world.objects.splice(world.objects.indexOf(obj), 1); }

export function rebuildWorldNav(world) {
  const { nav, ground, objects, buildings } = world;
  nav.clear();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (ground[y * W + x] === G.WATER) nav.block(x, y);
  for (const b of buildings) if (!b.enter) nav.block(b.x, b.y, b.w, b.d);
  for (const o of objects) {
    if (o.def.walkable) continue;
    nav.block(o.x, o.y, o.w, o.d);
    if (o.def.seat) {
      const facing = { north: 'south', south: 'north', west: 'east', east: 'west' }[o.back];
      for (let j = o.y; j < o.y + o.d; j++) for (let i = o.x; i < o.x + o.w; i++) nav.seats.set(i + ',' + j, { facing, obj: o });
    }
  }
  // grille de route pour les véhicules
  if (!world.roadNav) world.roadNav = new NavGrid(W, H);
  const rn = world.roadNav; rn.clear();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!isRoadTile(x, y) || nav.isStaticBlocked(x, y)) rn.block(x, y);
}

// Bâtiment contenant une case (ou null)
export function buildingAt(world, x, y) {
  for (const b of world.buildings) if (b.enter && x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.d) return b;
  return null;
}

// Couleurs de la minimap
export const MINI = {
  [G.PLAZA]: '#d9d2c4', [G.ASPH]: '#4a4e58', [G.SAND]: '#f0d9a0', [G.WATER]: '#2ba6cc', [G.GRASS]: '#5cb85c', [G.BOARD]: '#b9915f', [G.PATH]: '#e8dfc8', [G.SURF]: '#7fd8e8',
  [G.DASHX]: '#4a4e58', [G.DASHY]: '#4a4e58', [G.CROSSX]: '#6a6e78', [G.CROSSY]: '#6a6e78'
};
