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

export const W = 120, H = 130;
export const OX = 48; // le quartier Centre (première version de la ville) est décalé de 48 cases vers l'est

// ---------- Types de sol ----------
export const G = { PLAZA: 0, ASPH: 1, SAND: 2, WATER: 3, GRASS: 4, BOARD: 5, PATH: 6, SURF: 7,
  DASHX: 20, DASHY: 21, CROSSX: 22, CROSSY: 23,
  MARBLE: 10, WOOD: 11, WALNUT: 12, CARPET: 13, CHECKER: 14, CONCRETE: 15, SHOWROOM: 16 };
export const FLOOR_TO_G = { marbre: G.MARBLE, bois: G.WOOD, noyer: G.WALNUT, moquette: G.CARPET, carrelage: G.CHECKER, beton: G.CONCRETE };
const ROAD_ROWS = [[8, 9], [24, 25], [40, 41], [54, 55], [72, 73], [90, 91], [108, 109], [124, 125]]; // rues (le long de x)
const ROAD_COLS = [[10, 11], [27, 28], [44, 45], [62, 63], [80, 81], [98, 99]];                       // avenues (98-99 = Ocean Drive)
const HARBOR = (x, y) => x <= 7 && y >= 94;                                   // bassin du port
const LAKE = (x, y) => x >= 66 && x <= 75 && y >= 113 && y <= 120;            // lac du parc
export function isRoadTile(x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H || HARBOR(x, y)) return false;
  for (const [a, b] of ROAD_COLS) if (x === a || x === b) return true;
  if (x <= 99) for (const [a, b] of ROAD_ROWS) if (y === a || y === b) return true;
  return false;
}
export function districtAt(x, y) {
  if (x >= 101) return 'Plage de Civora Beach';
  if (x >= 98) return 'Ocean Drive';
  if (x >= 46 && y < 56) return 'Centre';
  if (x < 46 && y < 56) return 'Petite Havane';
  if (x < 46) return 'Port de Civora';
  if (x < 80 && y < 110) return 'Brickell';
  if (x >= 80) return 'Les Palmiers';
  return 'Parc du Lac';
}
export const DISTRICT_LABELS = [
  { name: 'CENTRE', x: 72, y: 30 }, { name: 'PETITE HAVANE', x: 22, y: 28 }, { name: 'PORT DE CIVORA', x: 22, y: 92 },
  { name: 'BRICKELL', x: 63, y: 82 }, { name: 'LES PALMIERS', x: 90, y: 92 }, { name: 'PARC DU LAC', x: 63, y: 118 }, { name: 'PLAGE', x: 107, y: 64 }
];

// ---------- Quartier Centre (coordonnées d'origine, décalées de OX) ----------
const CENTER = [
  { id: 'deco1', x: 1, y: 1, w: 11, d: 5, h: 150, style: 'rose', sign: 'FLAMANT ROSE', signColor: '#ffffff', glow: '#3fe0e8', doorU: 5.5 },
  { id: 'deco2', x: 17, y: 1, w: 13, d: 5, h: 190, style: 'menthe', sign: 'HOTEL CORAIL', signColor: '#ffffff', glow: '#ff5fa8', doorU: 6.5 },
  { id: 'deco3', x: 35, y: 1, w: 14, d: 5, h: 170, style: 'lilas', sign: 'OCÉANE', signColor: '#ffffff', glow: '#3fe0e8', doorU: 7 },
  { id: 'hotel', x: 17, y: 11, w: 14, d: 12, h: 230, style: 'hotel', sign: 'CIVORA HOTEL', signSize: 30, glow: '#ffbf47', signColor: '#ffe39a', enter: 'hotel', door: { side: 'south', at: 24 } },
  { id: 'gunshop', x: 35, y: 11, w: 9, d: 7, h: 140, style: 'gun', sign: 'LE CALIBRE', glow: '#ff2a3a', signColor: '#ff9aa2', sub: 'ARMES · PERMIS', enter: 'gunshop', door: { side: 'south', at: 39 } },
  { id: 'realty', x: 45, y: 11, w: 4, d: 6, h: 170, style: 'ciel', sign: 'IMMO', signSize: 22, glow: '#ffd34a', signColor: '#2a3a5a', doorU: 2, panel: 'realty', trigger: { x: 46, y: 17 } },
  { id: 'club', x: 36, y: 19, w: 13, d: 3, h: 110, style: 'corail', sign: 'CLUB VELOURS', signSize: 24, glow: '#7af0ff', signColor: '#ffffff', doorU: 6.5 },
  { id: 'dealer', x: 36, y: 28, w: 12, d: 9, h: 120, style: 'dealer', sign: 'CIVORA MOTORS', signSize: 24, glow: '#4a8aff', signColor: '#cfe2ff', enter: 'dealer', door: { side: 'south', at: 42 } }
];
const CENTER_PLOTS = {
  studio: { x: 1, y: 12, style: 'lilas', h: 160, door: { side: 'east', at: 16 }, sign: 'LES LILAS' },
  appart: { x: 1, y: 28, style: 'peche', h: 180, door: { side: 'east', at: 32 }, sign: 'VUE CENTRE' },
  loft: { x: 17, y: 43, style: 'blanc', h: 150, door: { side: 'south', at: 23 }, sign: 'PANORAMA' },
  maison: { x: 36, y: 43, style: 'corail', h: 110, door: { side: 'south', at: 42 }, sign: 'LES PINS' },
  villa: { x: 0, y: 43, style: 'blanc', h: 120, door: { side: 'east', at: 48 }, sign: 'OCEAN SIDE' }
};
const shiftB = b => {
  const o = { ...b, x: b.x + OX };
  if (o.door && o.door.side === 'south') o.door = { ...o.door, at: o.door.at + OX };
  if (o.trigger) o.trigger = { x: o.trigger.x + OX, y: o.trigger.y };
  return o;
};
export const BUILDINGS = CENTER.map(shiftB);
export const PLOTS = {};
for (const [type, p] of Object.entries(CENTER_PLOTS)) {
  const t = PROPERTY_TYPES[type];
  const b = shiftB({ id: 'plot-' + type, plot: type, x: p.x, y: p.y, w: t.w, d: t.h, h: p.h, style: p.style, sign: p.sign, signSize: 18, signColor: '#ffffff', glow: '#3fe0e8', enter: 'plot', door: p.door });
  PLOTS[type] = b; BUILDINGS.push(b);
}

// ---------- Nouveaux quartiers (générés, avec une graine fixe : la ville est identique pour tout le monde) ----------
const EXTRA_DECOR = [];
const EXTRA_NPCS = [];
(function generateDistricts() {
  const R = rng(1987);
  const pick = a => a[Math.floor(R() * a.length)];
  let n = 0;
  const add = (b) => BUILDINGS.push({ id: 'g' + (n++), decor: true, ...b });
  const xBlocks = { west: [[0, 8], [13, 25], [30, 42]], south: [[47, 60], [65, 78], [83, 96]] };
  const yBlocks = [[0, 6], [11, 22], [27, 38], [43, 52], [57, 70], [75, 88], [93, 106], [111, 122], [127, 129]];
  // Petite Havane : maisons colorées et commerces
  const shops = ['BODEGA', 'BARBIER', 'LAVERIE', 'PIZZA', 'TACOS', 'CAFÉ CUBANO', 'GARAGE', 'TATOO', 'SALSA'];
  const pastel = ['rose', 'menthe', 'peche', 'ciel', 'corail', 'lilas', 'jaune'];
  for (const [y0, y1] of yBlocks.slice(0, 4)) for (const [x0, x1] of xBlocks.west) {
    if (x0 === 13 && y0 === 27) { // place centrale du quartier
      EXTRA_DECOR.push({ type: 'fountain', x: 18, y: 31 });
      for (const [x, y] of [[14, 28], [24, 28], [14, 37], [24, 37], [16, 33], [22, 30]]) EXTRA_DECOR.push({ type: 'palm', x, y });
      EXTRA_DECOR.push({ type: 'bench', x: 15, y: 31, back: 'west', w: 1, d: 2 }, { type: 'bench', x: 22, y: 33, back: 'east', w: 1, d: 2 });
      continue;
    }
    const d = Math.min(5, y1 - y0 - 1);
    let x = x0;
    while (x + 4 <= x1 + 1) {
      const w = Math.min(x1 + 1 - x, pick([4, 5]));
      if (w < 4) break;
      const shop = R() > .55;
      add({ x, y: y1 - d + 1, w, d, h: pick([70, 85, 100]), style: pick(pastel), sign: shop ? pick(shops) : undefined, signSize: 16, signColor: '#ffffff', glow: '#ff5fa8', doorU: w / 2, scale: .65 });
      if (y1 - d - y0 >= 3) EXTRA_DECOR.push({ type: R() > .5 ? 'palm' : 'planter', x: x + 1, y: y1 - d - 1 });
      x += w + 1;
    }
  }
  // Port de Civora : entrepôts, conteneurs, bassin
  const cols = ['#c0392b', '#2f6fd0', '#2f9a5a', '#e0762a', '#8a929c', '#f2c230'];
  for (const [y0, y1] of yBlocks.slice(4)) for (const [x0, x1] of xBlocks.west) {
    if (x0 === 0 && y0 >= 93) continue;      // bassin
    if (R() > .35 && x1 - x0 >= 10) add({ x: x0 + 1, y: y0 + 1, w: Math.min(11, x1 - x0 - 1), d: Math.min(9, y1 - y0 - 2), h: pick([80, 95]), style: pick(['entrepot', 'entrepot2']), sign: pick(['DOCK 3', 'CIVORA FRET', 'IMPORT', 'ENTREPÔT 12']), signSize: 18, signColor: '#ffffff', glow: '#f2c230', doorU: 3, scale: .55 });
    else for (let yy = y0 + 1; yy < y1; yy += 3) for (let xx = x0 + 1; xx + 1 <= x1; xx += 3) if (R() > .25) EXTRA_DECOR.push({ type: 'container', x: xx, y: yy, color: pick(cols), stack: R() > .5 ? 2 : 1 });
  }
  for (let y = 95; y < H; y += 6) EXTRA_DECOR.push({ type: 'bollard', x: 8, y });
  // Brickell : tours de bureaux
  const towers = ['CIVORA BANK', 'SKYLINE', 'NOVA TOWER', 'BRICKELL ONE', 'OCEAN TRADE', 'VEGA', 'ATLAS'];
  for (const [y0, y1] of yBlocks.slice(4, 7)) for (const [x0, x1] of xBlocks.south.slice(0, 2)) {
    const w = Math.min(10, x1 - x0 - 2), d = Math.min(9, y1 - y0 - 3);
    const sign = towers[n % towers.length];
    add({ x: x0 + 1, y: y0 + 1, w, d, h: pick([280, 320, 360]), style: pick(['verre', 'verre2', 'verre3']), sign, signSize: 20, signColor: '#ffffff', glow: '#7fd3ff', doorU: w / 2, scale: .45, poi: sign === 'CIVORA BANK' ? 'bank' : undefined });
    for (const [px, py] of [[x1 - 1, y0 + 1], [x1 - 1, y1 - 1], [x0 + 1, y1 - 1]]) EXTRA_DECOR.push({ type: 'palm', x: px, y: py });
  }
  // Les Palmiers : villas avec jardins
  for (const [y0, y1] of yBlocks.slice(4)) {
    const [x0, x1] = xBlocks.south[2];
    if (y1 - y0 < 6) continue;
    add({ x: x0 + 1, y: y0 + 1, w: 8, d: Math.min(6, y1 - y0 - 4), h: pick([60, 75]), style: 'villa', noDoor: false, doorU: 4, scale: .7 });
    EXTRA_DECOR.push({ type: 'pool', x: x0 + 10, y: y0 + 1 }, { type: 'palm', x: x1, y: y0 }, { type: 'palm', x: x0 + 1, y: y1 - 1 }, { type: 'lounger', x: x0 + 10, y: y0 + 5, back: 'north', w: 1, d: 2 });
  }
  // Parc du Lac
  for (const [x, y] of [[48, 112], [52, 116], [56, 121], [60, 113], [64, 122], [77, 112], [78, 121], [50, 127], [58, 127], [70, 127]]) EXTRA_DECOR.push({ type: 'palm', x, y });
  EXTRA_DECOR.push({ type: 'bench', x: 64, y: 116, back: 'west', w: 1, d: 2 }, { type: 'bench', x: 77, y: 116, back: 'east', w: 1, d: 2 }, { type: 'fountain', x: 54, y: 118 });
  // habitants des nouveaux quartiers
  const L = (skin, hair, top, bottom) => ({ skin, hair, top, bottom });
  EXTRA_NPCS.push(
    { id: 'rosa', name: 'Rosa', look: L('cuivre', 'noir', 'jaune', 'jean'), x: 18, y: 34, facing: 'south', role: 'wander' },
    { id: 'diego', name: 'Diego', look: L('mat', 'noir', 'rouge', 'noir'), x: 6, y: 20, facing: 'east', role: 'wander' },
    { id: 'sam', name: 'Sam · Docker', look: L('clair', 'roux', 'orange', 'jean'), x: 20, y: 80, facing: 'south', role: 'wander' },
    { id: 'clara', name: 'Clara', look: L('porcelaine', 'blond', 'marine', 'marine'), x: 63, y: 64, facing: 'west', role: 'wander' },
    { id: 'hugo', name: 'Hugo', look: L('brun', 'noir', 'blanc', 'beige'), x: 90, y: 70, facing: 'south', role: 'wander' },
    { id: 'lea', name: 'Léa', look: L('clair', 'chatain', 'menthe', 'blanc'), x: 58, y: 118, facing: 'east', role: 'wander' },
    { id: 'agent2', name: 'Agente Moreau · Police', look: L('mat', 'brun', 'marine', 'marine'), x: 46, y: 74, facing: 'south', role: 'police' }
  );
})();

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
      { type: 'plant', x: 13, y: 7 }, { type: 'plant', x: 0, y: 11 },
      { type: 'plant', x: 13, y: 4 }, { type: 'plant', x: 13, y: 11 }, { type: 'plant', x: 0, y: 9 }, { type: 'plant', x: 5, y: 11 }, { type: 'plant', x: 8, y: 11 }
    ],
    npcs: [
      { id: 'yanis', name: 'Yanis', look: { skin: 'clair', hair: 'brun', top: 'gris', bottom: 'jean' }, x: 4, y: 2, facing: 'south', role: 'meet' },
      { id: 'lyes', name: 'Lyes', look: { skin: 'cuivre', hair: 'noir', top: 'beige', bottom: 'beige' }, x: 0, y: 2, facing: 'east', role: 'cafe' },
      { id: 'marco', name: 'Marco · Réception', look: { skin: 'mat', hair: 'chatain', top: 'rouge', bottom: 'noir' }, x: 11, y: 1, facing: 'south', role: 'parcel' },
      { id: 'nora', name: 'Nora', look: { skin: 'clair', hair: 'blond', top: 'blanc', bottom: 'blanc' }, x: 12, y: 6, facing: 'west', role: 'wander' },
      { id: 'karim', name: 'Karim', look: { skin: 'brun', hair: 'noir', top: 'noir', bottom: 'noir' }, x: 6, y: 3, facing: 'south', role: 'wander' },
      { id: 'ines', name: 'Inès', look: { skin: 'mat', hair: 'chatain', top: 'beige', bottom: 'beige' }, x: 5, y: 9, facing: 'east', role: 'wander' },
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
  const list = [...EXTRA_DECOR];
  // palmiers le long d'Ocean Drive et du ponton, toute la côte
  for (let y = 1; y < H - 1; y += 4) { if (!isRoadTile(101, y)) list.push({ type: 'palm', x: 101, y }); if (!isRoadTile(97, y + 2) && y + 2 < H - 1) list.push({ type: 'palm', x: 97, y: y + 2 }); }
  // plage : parasols, transats, postes de secours
  for (let y = 3; y < H - 3; y += 5) {
    if ((y + 2) % 26 < 5) continue;
    list.push({ type: 'umbrella', x: 104 + (y % 3), y });
    list.push({ type: 'lounger', x: 105 + (y % 3), y: y + 1, back: 'west', w: 2, d: 1 });
  }
  // lampadaires le long des rues
  for (const [a] of ROAD_ROWS) for (let x = 2; x <= 96; x += 8) if (!isRoadTile(x, a - 1) && !HARBOR(x, a - 1)) list.push({ type: 'streetlamp', x, y: a - 1 });
  for (const [, b] of ROAD_COLS) for (let y = 3; y < H; y += 9) if (!isRoadTile(b + 1, y) && b + 1 < W) list.push({ type: 'streetlamp', x: b + 1, y });
  // parc du Centre
  const C = (x, y) => [x + OX, y];
  list.push({ type: 'fountain', x: 23 + OX, y: 32 });
  for (const [x, y] of [[18, 28], [29, 28], [18, 37], [29, 37], [21, 30], [27, 35], [20, 34], [28, 31]]) list.push({ type: 'palm', x: x + OX, y });
  list.push({ type: 'bench', x: 20 + OX, y: 31, back: 'west', w: 1, d: 2 }, { type: 'bench', x: 27 + OX, y: 31, back: 'east', w: 1, d: 2 });
  list.push({ type: 'bench', x: 22 + OX, y: 28, back: 'north' }, { type: 'bench', x: 24 + OX, y: 36, back: 'south' });
  for (const [x, y] of [[3, 7], [7, 7], [20, 7], [26, 7], [38, 7], [44, 7], [5, 26], [9, 39], [37, 26], [45, 26]]) list.push({ type: (x + y) % 3 ? 'palm' : 'planter', x: x + OX, y });
  list.push({ type: 'parked_car', x: 4 + OX, y: 9, model: 'berline', color: 'blanc', dir: 'xp' });
  list.push({ type: 'parked_car', x: 44 + OX, y: 25, model: 'coupe', color: 'orange', dir: 'xn' });
  // ne garder que le décor posé sur un sol praticable et hors des bâtiments
  return list.filter(f => !BUILDINGS.some(b => f.x >= b.x && f.x < b.x + b.w && f.y >= b.y && f.y < b.y + b.d) && !HARBOR(f.x, f.y) && !LAKE(f.x, f.y));
}
// lifeguards (postes de secours) sur toute la plage
for (let y = 18, k = 0; y < H - 4; y += 26, k++) BUILDINGS.push({ id: 'guard' + k, x: 106, y, w: 2, d: 2, h: 70, style: k % 2 ? 'rose' : 'ciel', noDoor: true, decor: true, scale: 1 });

export const POLICE = { id: 'agent', name: 'Agent Durand · Police', look: { skin: 'ebene', hair: 'noir', top: 'marine', bottom: 'marine' }, x: 31 + OX, y: 26, facing: 'west', role: 'police' };
export const STREET_NPCS = [
  POLICE,
  { id: 'ines', name: 'Inès', look: { skin: 'clair', hair: 'roux', top: 'rose', bottom: 'blanc' }, x: 24 + OX, y: 30, facing: 'south', role: 'wander' },
  { id: 'malik', name: 'Malik', look: { skin: 'brun', hair: 'noir', top: 'jaune', bottom: 'jean' }, x: 104, y: 30, facing: 'west', role: 'wander' },
  { id: 'jade', name: 'Jade', look: { skin: 'mat', hair: 'blond', top: 'menthe', bottom: 'blanc' }, x: 101, y: 14, facing: 'south', role: 'wander' },
  ...EXTRA_NPCS
];

// ---------- Génération du sol ----------
export function generateGround() {
  const g = new Uint8Array(W * H).fill(G.PLAZA);
  const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < W && y < H) g[y * W + x] = v; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x >= 112) set(x, y, G.WATER);
    else if (x === 111) set(x, y, G.SURF);
    else if (x >= 103) set(x, y, G.SAND);
    else if (x >= 101) set(x, y, G.BOARD);
  }
  // parcs
  for (let y = 27; y <= 38; y++) for (let x = 17 + OX; x <= 30 + OX; x++) set(x, y, (x === 23 + OX || x === 24 + OX || y === 32 || y === 33) ? G.PATH : G.GRASS);
  for (let y = 27; y <= 38; y++) for (let x = 13; x <= 25; x++) set(x, y, (x === 19 || y === 32) ? G.PATH : G.GRASS);
  for (let y = 110; y <= 123; y++) for (let x = 46; x <= 79; x++) set(x, y, (y === 116 || x === 62) ? G.PATH : G.GRASS);
  for (let y = 126; y < H; y++) for (let x = 46; x <= 79; x++) set(x, y, G.GRASS);
  for (let y = 57; y < H; y++) for (let x = 83; x <= 96; x++) if (g[y * W + x] === G.PLAZA) set(x, y, G.GRASS);
  // routes + marquages
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (isRoadTile(x, y)) set(x, y, G.ASPH);
  for (const [, b] of ROAD_ROWS) for (let x = 0; x <= 99; x++) if (isRoadTile(x, b) && !ROAD_COLS.some(([c, d]) => x >= c - 1 && x <= d + 1) && x % 2 === 0) set(x, b, G.DASHX);
  for (const [, b] of ROAD_COLS) for (let y = 0; y < H; y++) if (!ROAD_ROWS.some(([c, d]) => y >= c - 1 && y <= d + 1) && y % 2 === 0 && isRoadTile(b, y)) set(b, y, G.DASHY);
  for (const [ra, rb] of ROAD_ROWS) for (const [ca, cb] of ROAD_COLS) {
    for (const y of [ra, rb]) { if (isRoadTile(ca - 1, y)) set(ca - 1, y, G.CROSSX); if (cb + 1 <= 99 && isRoadTile(cb + 1, y)) set(cb + 1, y, G.CROSSX); }
    for (const x of [ca, cb]) { if (isRoadTile(x, ra - 1)) set(x, ra - 1, G.CROSSY); if (isRoadTile(x, rb + 1)) set(x, rb + 1, G.CROSSY); }
  }
  // bassin du port et lac
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (HARBOR(x, y)) set(x, y, G.WATER);
    else if (x <= 9 && y >= 94) set(x, y, G.BOARD);
    if (LAKE(x, y)) set(x, y, G.WATER);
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
    for (const [wall, u0, u1] of [['R', .5, 4.6], ['L', 6.6, 11.4]]) paintCityWindow(ctx, wall, u0, u1, 46, wh - 16, {});
    hotelCrownSign(ctx, wh);
    wallRect(ctx, 'L', .2, 5.9, 38, wh - 10, '#3a2318');
    paintElevator(ctx, 6.15, 7.85, wh);
    onWall(ctx, 'L', 4.6, 112); ctx.font = 'italic 700 34px Georgia, serif'; ctx.shadowColor = '#ff8a2a'; ctx.shadowBlur = 16; ctx.fillStyle = '#ffd59a'; ctx.fillText('Café', 0, 0); ctx.shadowBlur = 0; resetWall(ctx);
    sconces(ctx, [['R', 5.6], ['R', 8.4], ['L', 6.2]]);
    wallGreenery(ctx, 'R', 0, 5.9, wh, 11); wallGreenery(ctx, 'R', 8.3, b.w, wh, 12); wallGreenery(ctx, 'L', 0, b.d, wh, 13);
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
  const hgt = 16, night = b.enter === 'hotel', col = night ? '#2a2430' : '#e9e3da', top = night ? '#c99a3c' : '#f7f3ee';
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

// Sol du lobby : marbre sombre brillant, reflets des fenêtres, flaques de lumière dorée, tapis rouge.
function paintHotelFloor(ctx, b, cp) {
  const R = rng(77);
  for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) {
    const x = b.x + i, y = b.y + j;
    poly(ctx, [P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)], (i + j) % 2 ? '#2e2a34' : '#36313d', 'rgba(232,192,120,.13)', 1);
    ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 1;
    for (let k = 0; k < 2; k++) { const a = P(x + R(), y + R()), c = P(x + R(), y + R()), m = P(x + R(), y + R()); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(m.x, m.y, c.x, c.y); ctx.stroke(); }
  }
  const pts = [P(b.x, b.y), P(b.x + b.w, b.y), P(b.x + b.w, b.y + b.d), P(b.x, b.y + b.d)];
  ctx.save(); ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  // reflets violets des baies vitrées
  for (const [wall, u0, u1] of [['R', .5, 4.6], ['L', 6.6, 11.4]]) {
    const A = wall === 'R' ? P(b.x + (u0 + u1) / 2, b.y) : P(b.x, b.y + (u0 + u1) / 2), B2 = wall === 'R' ? P(b.x + (u0 + u1) / 2, b.y + 5) : P(b.x + 5, b.y + (u0 + u1) / 2);
    const g = ctx.createLinearGradient(A.x, A.y, B2.x, B2.y); g.addColorStop(0, 'rgba(150,80,190,.30)'); g.addColorStop(1, 'rgba(150,80,190,0)');
    const q = wall === 'R' ? [P(b.x + u0, b.y), P(b.x + u1, b.y), P(b.x + u1, b.y + 5), P(b.x + u0, b.y + 5)] : [P(b.x, b.y + u0), P(b.x, b.y + u1), P(b.x + 5, b.y + u1), P(b.x + 5, b.y + u0)];
    poly(ctx, q, g);
  }
  // flaques de lumière : lampadaires, appliques, fontaine, réception, café
  const pool = (x, y, r, col) => { const c = P(x, y), g = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.save(); ctx.translate(c.x, c.y); ctx.scale(1, .55); ctx.translate(-c.x, -c.y); ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, 7); ctx.fill(); ctx.restore(); };
  for (const f of INTERIORS.hotel.furniture) if (f.type === 'lamp') pool(b.x + f.x + .5, b.y + f.y + .5, 190, 'rgba(255,186,90,.34)');
  pool(b.x + 10, b.y + 6, 230, 'rgba(70,210,255,.30)');
  pool(b.x + 11.5, b.y + 3.2, 200, 'rgba(255,190,100,.22)');
  pool(b.x + 2, b.y + 2.5, 220, 'rgba(255,150,70,.22)');
  pool(b.x + 7, b.y + .8, 170, 'rgba(255,210,140,.20)');
  // brillance du marbre
  for (let k = 0; k < 22; k++) { const c = P(b.x + R() * b.w, b.y + R() * b.d); ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.beginPath(); ctx.ellipse(c.x, c.y, 40 + R() * 40, 3 + R() * 3, -.46, 0, 7); ctx.fill(); }
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
  // tapis rouge bordé d'or
  const x0 = b.x + cp.x0, x1 = b.x + cp.x1, y0 = b.y, y1 = b.y + b.d;
  poly(ctx, [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], '#8e1525');
  poly(ctx, [P(x0 + .3, y0), P(x1 - .3, y0), P(x1 - .3, y1), P(x0 + .3, y1)], '#a01a2c');
  poly(ctx, [P(x0 + .08, y0), P(x1 - .08, y0), P(x1 - .08, y1), P(x0 + .08, y1)], null, '#e0b04a', 2.5);
  poly(ctx, [P(x0 + .16, y0), P(x1 - .16, y0), P(x1 - .16, y1), P(x0 + .16, y1)], null, 'rgba(224,176,74,.5)', 1);
}

// Végétation suspendue en haut des murs (lianes et feuillages)
function wallGreenery(ctx, wall, u0, u1, wh, seed) {
  const R = rng(seed), greens = ['#1d4f26', '#2a6b30', '#3a8a38', '#4fa346', '#24602b'];
  for (let u = u0; u < u1; u += .16) {
    const drop = R() * 26;
    for (let k = 0; k < 6; k++) {
      onWall(ctx, wall, u + R() * .2, wh - 2 - R() * (8 + drop));
      ctx.fillStyle = greens[Math.floor(R() * greens.length)];
      ctx.beginPath(); ctx.ellipse(0, 0, 6 + R() * 5, 3 + R() * 2.5, R() * 3, 0, 7); ctx.fill();
    }
    if (R() < .35) { // liane qui pend
      const len = 20 + R() * 40; onWall(ctx, wall, u + .08, wh - 6);
      ctx.strokeStyle = '#2a6b30'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(4, len / 2, 0, len); ctx.stroke();
      for (let v = 6; v < len; v += 7) { ctx.fillStyle = greens[Math.floor(R() * 5)]; ctx.beginPath(); ctx.ellipse((v / 7 % 2 ? 3 : -3), v, 4, 2.2, .6, 0, 7); ctx.fill(); }
    }
  }
  resetWall(ctx);
}

// Enseigne lumineuse CIVORA HOTEL avec couronne, sur le mur de droite
function hotelCrownSign(ctx, wh) {
  wallRect(ctx, 'R', 9.25, 13.55, 34, wh - 6, '#16111c');
  for (let u = 9.5; u < 13.4; u += .45) wallRect(ctx, 'R', u, u + .018, 38, wh - 10, 'rgba(217,169,68,.16)');
  wallRect(ctx, 'R', 9.25, 13.55, 34, 37, '#c99a3c'); wallRect(ctx, 'R', 9.25, 13.55, wh - 10, wh - 6, '#c99a3c');
  wallRect(ctx, 'R', 9.25, 9.3, 34, wh - 6, '#c99a3c'); wallRect(ctx, 'R', 13.5, 13.55, 34, wh - 6, '#c99a3c');
  onWall(ctx, 'R', 11.4, 98);
  const gold = ctx.createLinearGradient(0, -50, 0, 40); gold.addColorStop(0, '#fff4c8'); gold.addColorStop(.5, '#f2c25a'); gold.addColorStop(1, '#c4862a');
  ctx.shadowColor = '#ffae3a'; ctx.shadowBlur = 22; ctx.fillStyle = gold;
  // couronne
  ctx.beginPath(); ctx.moveTo(-26, -12); ctx.lineTo(-30, -40); ctx.lineTo(-15, -26); ctx.lineTo(0, -48); ctx.lineTo(15, -26); ctx.lineTo(30, -40); ctx.lineTo(26, -12); ctx.closePath(); ctx.fill();
  ctx.fillRect(-27, -11, 54, 6);
  for (const [x, y] of [[-30, -42], [0, -51], [30, -42]]) { ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fill(); }
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = '900 40px Georgia, "Times New Roman", serif'; ctx.fillText('CIVORA', 0, 30);
  ctx.shadowBlur = 10; ctx.font = '700 15px Georgia, serif'; ctx.fillText('— H O T E L —', 0, 50);
  ctx.shadowBlur = 0; ctx.textAlign = 'start'; resetWall(ctx);
}

// Éclairage d'une pièce : voile sombre autour (on ne voit que la pièce, comme Habbo), et pour le lobby
// une ambiance de nuit chaude avec des halos lumineux.
function ensureGlow(scene) {
  if (scene.textures.exists('fx:glow')) return;
  const t = scene.textures.createCanvas('fx:glow', 128, 128), c = t.getContext();
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128); t.refresh();
}
function roomLighting(scene, b, wh) {
  const objs = [];
  const Ct = P(b.x, b.y, wh + 40), Rt = P(b.x + b.w, b.y, wh + 40), Rf = P(b.x + b.w, b.y, 0), Ff = P(b.x + b.w, b.y + b.d, 0), Lf = P(b.x, b.y + b.d, 0), Lt = P(b.x, b.y + b.d, wh + 40);
  const hole = [{ x: Ct.x, y: Ct.y - 30 }, { x: Rt.x + 14, y: Rt.y }, { x: Rf.x + 14, y: Rf.y + 16 }, { x: Ff.x, y: Ff.y + 22 }, { x: Lf.x - 14, y: Lf.y + 16 }, { x: Lt.x - 14, y: Lt.y }];
  const cx = (Rf.x + Lf.x) / 2, cy = (Ct.y + Ff.y) / 2, K = 80;
  const veil = scene.add.graphics().setDepth(1e9);
  veil.fillStyle(0x07060b, 1);
  for (let i = 0; i < 6; i++) {
    const a = hole[i], c = hole[(i + 1) % 6];
    veil.fillPoints([a, c, { x: cx + (c.x - cx) * K, y: cy + (c.y - cy) * K }, { x: cx + (a.x - cx) * K, y: cy + (a.y - cy) * K }], true);
  }
  objs.push(veil);
  if (b.enter === 'hotel') {
    ensureGlow(scene);
    const shade2 = scene.add.graphics().setDepth(8e8).setBlendMode(Phaser.BlendModes.MULTIPLY);
    shade2.fillStyle(0xcdbdb0, 1).fillPoints(hole, true); objs.push(shade2);
    const glow = (x, y, z, tint, sc, a, pulse) => {
      const p = P(x, y, z), g = scene.add.image(p.x, p.y, 'fx:glow').setTint(tint).setScale(sc).setAlpha(a).setBlendMode(Phaser.BlendModes.ADD).setDepth(9e8);
      if (pulse) scene.tweens.add({ targets: g, alpha: a * .6, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      objs.push(g);
    };
    for (const f of INTERIORS.hotel.furniture) if (f.type === 'lamp') { glow(b.x + f.x + .5, b.y + f.y + .5, 138, 0xffc46a, .9, .75); glow(b.x + f.x + .5, b.y + f.y + .5, 120, 0xff9a40, 2.6, .25); }
    for (const [w, u] of [['R', 5.6], ['R', 8.4], ['L', 6.2]]) glow(w === 'R' ? b.x + u : b.x, w === 'R' ? b.y : b.y + u, 132, 0xffd08a, 1.4, .5);
    glow(b.x + 10, b.y + 6, 60, 0x46d8ff, 3.2, .38, true); glow(b.x + 10, b.y + 6, 95, 0x9ff0ff, 1.1, .5, true);
    glow(b.x + 11.4, b.y, 98, 0xffa83a, 4.2, .28, true);
    glow(b.x, b.y + 4.6, 112, 0xff8a2a, 2.4, .3);
    glow(b.x + 11.5, b.y + 3, 70, 0xffc070, 2.2, .18);
  }
  return objs;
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
  const carpetKey = bake(scene, 'hotel:floor', { x: toScreen(hotel.x, hotel.y + hotel.d).x - 10, y: toScreen(hotel.x, hotel.y).y - 10, w: (hotel.w + hotel.d) * 48 + 20, h: (hotel.w + hotel.d) * 24 + 20 }, ctx => paintHotelFloor(ctx, hotel, cp));
  world.carpet = scene.add.image(carpetKey.x, carpetKey.y, carpetKey.key).setOrigin(0).setDepth(-999000);

  // bâtiments
  for (const b of BUILDINGS) {
    const plotRec = b.plot ? state.properties.find(p => p.type === b.plot) : null;
    const pad = 60, sx0 = toScreen(b.x, b.y + b.d).x - pad, sx1 = toScreen(b.x + b.w, b.y).x + pad;
    const sy0 = toScreen(b.x, b.y).y - b.h - pad - 30, sy1 = toScreen(b.x + b.w, b.y + b.d).y + pad;
    const front = b.door ? b.door.side : 'south';
    const doorU = b.door ? (b.door.side === 'south' ? b.door.at - b.x + .5 : b.y + b.d - b.door.at - .5) : b.doorU;
    // les bâtiments de décor identiques partagent la même texture (cuite une fois, dessinée à l'origine)
    let ext, ox = 0, oy = 0;
    const sc = b.scale || (b.decor ? 1 : .8);
    if (b.decor) {
      const key = 'bldt:' + [b.style, b.w, b.d, b.h, b.sign || '', b.doorU, b.noDoor ? 1 : 0, sc].join(':');
      const o = toScreen(b.x, b.y), z = toScreen(0, 0);
      ext = bake(scene, key, { x: sx0 - o.x + z.x, y: sy0 - o.y + z.y, w: sx1 - sx0, h: sy1 - sy0 }, ctx => building(ctx, { ...b, x: 0, y: 0, front, doorU }), false, sc);
      ox = o.x - z.x; oy = o.y - z.y;
    } else ext = bake(scene, 'bld:' + b.id + ':ext:' + (b.plot ? (plotRec ? 1 : 0) : ''), { x: sx0, y: sy0, w: sx1 - sx0, h: sy1 - sy0 }, ctx => building(ctx, { ...b, front, doorU, sign: b.plot ? (plotRec ? b.sign : b.sign + ' · À VENDRE') : b.sign }), false, b.scale || .8);
    const base = depthOf(b.x + b.w - .5, b.y + b.d - .5, 5);
    const B = { ...b, front, plotRec, base, inside: false, sx0, sx1, sy0, sy1 };
    B.ext = scene.add.image(ext.x + ox, ext.y + oy, ext.key).setOrigin(0).setDepth(base).setScale(1 / sc);
    if (b.enter) {
      const def = b.plot ? { wallH: 130 } : INTERIORS[b.enter];
      const wh = (def.wallH || 130) + 20;
      // Murs intérieurs, murets avant et fond sombre : créés seulement quand on entre, libérés à la sortie
      // (garder ces grandes images en mémoire pour tous les bâtiments faisait planter les iPhone).
      B.open = () => {
        if (B.walls) return;
        const iw = bake(scene, 'bld:' + b.id + ':walls', { x: sx0, y: toScreen(b.x, b.y).y - wh - 20, w: sx1 - sx0, h: (b.w + b.d) * 24 + wh + 40 }, ctx => paintInterior(ctx, b, def, B.plotRec), true);
        B.walls = scene.add.image(iw.x, iw.y, iw.key).setOrigin(0).setDepth(depthOf(b.x, b.y, -60));
        const st = bake(scene, 'bld:' + b.id + ':stub', { x: sx0, y: toScreen(b.x + b.w, b.y).y - 30, w: sx1 - sx0, h: (b.w + b.d) * 24 + 60 }, ctx => paintStub(ctx, b), true);
        B.stub = scene.add.image(st.x, st.y, st.key).setOrigin(0).setDepth(base);
        const g = scene.add.graphics().setDepth(depthOf(b.x, b.y, -61));
        const L = P(b.x, b.y + b.d, wh - 2), C = P(b.x, b.y, wh - 2), R = P(b.x + b.w, b.y, wh - 2);
        g.fillStyle(0x0c0a12, 1).fillPoints([{ x: L.x - 600, y: L.y + 200 }, L, C, R, { x: R.x + 600, y: R.y + 200 }, { x: R.x + 600, y: C.y - 1400 }, { x: L.x - 600, y: C.y - 1400 }], true);
        B.backdrop = g;
        B.light = roomLighting(scene, b, def.wallH || 130);
      };
      B.close = () => {
        if (!B.walls) return;
        for (const k of ['walls', 'stub']) { const key = B[k].texture.key; B[k].destroy(); B[k] = null; if (scene.textures.exists(key)) scene.textures.remove(key); }
        B.backdrop.destroy(); B.backdrop = null;
        for (const o of B.light) o.destroy(); B.light = null;
      };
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
  const art=manifest.furniture?.[f.type];
  const texture=art?.atlas || 'furni:'+f.type;
  let img;
  if(art && scene.textures.exists(texture) && (!art.frame || scene.textures.get(texture).has(art.frame))){
    const anchor=toScreen(f.x+fp.w/2,f.y+fp.d/2);
    img=scene.add.image(anchor.x,anchor.y,texture,art.frame).setOrigin(art.originX??.5,art.originY??1);
    img.setScale((art.height||def.height)/img.height);
  } else {
  const key = 'furni-bake:' + f.type + ':' + fp.w + 'x' + fp.d + ':' + fp.back + ':' + (f.size || 1) + ':' + (f.model || '') + (f.color || '') + (f.dir || '');
  const bx = toScreen(f.x, f.y + fp.d).x - 40, by = toScreen(f.x, f.y).y - def.height - 40;
  const ex = toScreen(f.x + fp.w, f.y).x + 40, ey = toScreen(f.x + fp.w, f.y + fp.d).y + 16;
  if (!scene.textures.exists(key)) {
    const o = { ...item, x: 0, y: 0 };
    const b0 = { x: toScreen(0, fp.d).x - 40, y: toScreen(0, 0).y - def.height - 40 };
    bake(scene, key, { x: b0.x, y: b0.y, w: ex - bx, h: ey - by }, c => def.draw(c, o));
  }
  img = scene.add.image(bx, by, key).setOrigin(0);
  }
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
