// Première zone jouable de CIVORA, construite uniquement avec les éléments des planches de référence (assets/kit).
// Ouest : quartier Mafia (nuit, briques, néons, ruelles). Est : Miami Vice (resort, piscine, plage, océan).
// Les deux se rejoignent au carrefour du boulevard (x 32-35) et de la rue (y 30-33).
import { NavGrid } from '../js/core/pathfinding.js';

export const W = 72, H = 72;
export const T = { SIDEWALK: 0, ROAD: 1, SAND: 2, WATER: 3, GRASS: 4, DOCK: 5, PATH: 6, SHALLOW: 7, LOT: 8, BRIDGE: 9, PLAZA: 10, POOL: 11, TERRACE: 12, DECK: 13 };
export const MAFIA_X = 32;          // à l'ouest : quartier mafia

// Échelle de chaque élément (pixels de la planche par case), réglée sur les scènes de référence :
// un personnage = 1,6 case de haut ; un immeuble de brique ≈ 7 personnages ; une berline ≈ 2,5 personnages.
export const SCALE = {
  batiments: 24, vehicules: 64, arbres: 46, decor1: 58, decor2: 58,
  piscine: 28, lampadaire_borne: 36, reverbere_double: 58, facade_escalier: 34, porte_club: 34, porte_garage: 34,
  bateau: 46, jetski: 60, ponton: 30, neon_miami: 52, fontaine: 46, villa_deco: 21, villa_moderne: 21, motel: 22, entrepot: 22,
  bar_tiki: 52, cabana: 52, stand_surf: 48, dj_booth: 52, cabane_sauveteur: 50, echafaudage: 48, plaque_egout: 52, hamac: 44
};
// Éléments « pleins » (bâtiments, murs) : posés sur leurs deux façades visibles pour un bon ordre d'affichage.
export const SOLID = new Set(['villa_deco', 'bungalow', 'villa_moderne', 'maison_pastel', 'tenement', 'commerce', 'motel', 'entrepot', 'maison_quartier',
  'facade_escalier', 'porte_club', 'porte_garage', 'lierre_mur', 'haie', 'cabana', 'bar_tiki', 'stand_surf', 'cabane_sauveteur', 'poste_garde', 'cabine_tel', 'benne', 'dj_booth', 'echafaudage']);
// Éléments posés à plat sur le sol (on marche dessus / autour)
export const FLAT = new Set(['piscine', 'plaque_egout', 'ponton']);
// Éléments qu'on peut traverser (ne bloquent pas la marche)
export const WALKABLE = new Set(['plaque_egout', 'ponton', 'neon_miami', 'lampadaire_borne', 'reverbere_double', 'buissons', 'arbuste_fleurs']);

export function districtAt(x, y) {
  if (x >= 66) return 'Océan';
  if (x >= 60) return 'Plage de Vice Beach';
  if (x >= 36) return 'Vice Beach Resort';
  if (x >= MAFIA_X) return 'Boulevard Ocean';
  return 'Quartier Mafia';
}

export function buildZone(kit) {
  const g = new Uint8Array(W * H);
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? T.WATER : g[y * W + x];
  const set = (x, y, t) => { if (x >= 0 && y >= 0 && x < W && y < H) g[y * W + x] = t; };
  const fill = (x0, y0, x1, y1, t) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, t); };

  // --- sol ---
  fill(0, 0, MAFIA_X - 1, H - 1, T.SIDEWALK);        // trottoirs / cours du quartier mafia
  fill(MAFIA_X + 4, 0, 59, H - 1, T.TERRACE);         // dalles claires du resort
  fill(60, 0, 65, H - 1, T.SAND);                     // plage
  fill(66, 0, 67, H - 1, T.SHALLOW);
  fill(68, 0, W - 1, H - 1, T.WATER);
  fill(MAFIA_X, 0, MAFIA_X + 3, H - 1, T.ROAD);        // boulevard nord-sud
  fill(0, 30, 59, 33, T.ROAD);                         // rue est-ouest
  fill(56, 0, 59, 29, T.DECK); fill(56, 34, 59, H - 1, T.DECK); // promenade en bois le long de la plage
  fill(37, 2, 54, 4, T.GRASS); fill(37, 22, 54, 28, T.GRASS);   // pelouses des villas

  const nav = new NavGrid(W, H);
  const objects = [];
  const occ = new Uint8Array(W * H);
  // pose un élément : (fx, fz) = pointe avant de son emprise au sol
  const fp = (key) => {
    const m = kit[key], s = SCALE[key] || SCALE[m.sheet] || 50, k = .7071 * s;
    return { w: (m.fx * m.w) / k, d: ((1 - m.fx) * m.w) / k, s };
  };
  function put(key, fx, fz, opts = {}) {
    if (!kit[key]) return false;
    const { w, d, s } = fp(key);
    const x0 = Math.floor(fx - w + .3), x1 = Math.ceil(fx - .3) - 1, z0 = Math.floor(fz - d + .3), z1 = Math.ceil(fz - .3) - 1;
    if (!opts.force) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (x < 0 || z < 0 || x >= W || z >= H || occ[z * W + x] || at(x, z) === T.ROAD && !opts.onRoad) return false;
    const walk = WALKABLE.has(key) || (FLAT.has(key) && key !== 'piscine') || opts.walk;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { if (!opts.noOcc) occ[z * W + x] = 1; if (!walk) nav.block(x, z); }
    objects.push({ key, fx, fz, w, d, s, flip: !!opts.flip, solid: SOLID.has(key), flat: FLAT.has(key) });
    return true;
  }

  // ================= QUARTIER MAFIA =================
  // rangée le long de la rue (côté nord)
  put('tenement', 8, 27); put('commerce', 16.5, 27); put('maison_quartier', 23.5, 27); put('porte_club', 30.5, 27, { force: true });
  // seconde rangée
  put('entrepot', 13, 16); put('motel', 30, 16);
  put('facade_escalier', 5, 16, { force: true }); put('tenement', 8, 8); put('porte_garage', 22, 6, { force: true });
  // côté sud de la rue : place avec table de jeu, puis immeubles
  put('tenement', 9, 52); put('commerce', 18, 52); put('lierre_mur', 22, 47); put('maison_quartier', 29, 52);
  put('entrepot', 14, 68); put('tenement', 28, 68); put('porte_club', 4, 60, { force: true });
  // mobilier urbain et ruelles
  const mafiaProps = [
    ['table_jeu', 9, 41], ['baril_feu', 15, 40], ['caisses', 4, 44], ['benne', 22, 38], ['cloture', 27, 44], ['cloture', 28.6, 42.4],
    ['lampadaire_borne', 3, 36], ['lampadaire_borne', 24, 36], ['reverbere_double', 13, 36], ['lampadaire_borne', 30.5, 29], ['lampadaire_borne', 30.5, 36],
    ['benne', 20, 20], ['tonneaux', 18, 22], ['pneus', 3, 24], ['caisses', 26, 20], ['clim', 22, 22], ['ventilation', 27, 23],
    ['cabine_tel', 30, 22], ['distributeur', 30, 45], ['arcade', 25, 57], ['police_epave', 7, 60], ['baril_feu', 12, 59], ['caisses', 20, 60],
    ['poste_garde', 22, 64], ['barriere_beton', 6, 30.5], ['echafaudage', 31, 61], ['arbre_grille', 11, 36], ['arbre_mort', 2, 52], ['buissons', 5, 66],
    ['plaque_egout', 20, 32], ['plaque_egout', 10, 32], ['rack_armes', 4, 12], ['coffre', 10, 12], ['pneus', 24, 12], ['berline_noire', 28, 37.6]
  ];
  for (const [k, x, z, o] of mafiaProps) put(k, x, z, o);

  // ================= MIAMI VICE =================
  put('villa_deco', 54, 21); put('villa_moderne', 47, 12); put('maison_pastel', 41, 21);
  put('neon_miami', 42, 29); put('fontaine', 47, 29);
  // piscine et terrasse
  put('piscine', 50, 50);
  const miamiProps = [
    ['transat', 40, 43], ['transat', 42.5, 43], ['transat', 45, 43], ['divan', 40, 53], ['table_terrasse', 44, 55], ['table_terrasse', 39, 60],
    ['bar_tiki', 56, 62], ['cabana', 41, 68], ['dj_booth', 53, 69], ['plantes_tropicales', 38, 47], ['plantes_tropicales', 54, 39],
    ['palmier_pot', 37, 38], ['palmier_pot', 55, 45], ['palmier_main_pot', 37, 64], ['arbuste_fleurs', 47, 58], ['chaises_bar', 50, 63],
    ['palmier_plage', 39, 35], ['palmier_royal', 55, 35], ['palmier_double', 38, 10], ['palmier_elance', 55, 3], ['palmier_vente', 36, 4],
    ['bananier', 44, 28], ['bambou', 51, 28], ['haie', 40, 2], ['glaciere', 45, 61],
    ['limousine', 39, 13.6], ['sport_blanche', 52, 37.6],
    // plage
    ['cabane_sauveteur', 64, 16], ['stand_surf', 64, 50], ['hamac', 65, 28], ['kayak', 64, 40], ['rack_planches', 62, 58], ['douche', 61, 8],
    ['panneau', 61, 33], ['palmier_plage', 62, 24], ['palmier_elance', 63, 44], ['palmier_double', 64, 66], ['transat', 63, 36], ['transat', 63, 62],
    ['van_surf', 61, 71], ['pickup', 58, 32.5],
    // océan
    ['ponton', 72, 40, { force: true }], ['bateau', 73, 34, { force: true, walk: true }], ['jetski', 71, 52, { force: true, walk: true }]
  ];
  for (const [k, x, z, o] of miamiProps) put(k, x, z, o || {});

  // eau : non marchable, sauf ponton
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(x, y) === T.WATER) nav.block(x, y);
  for (const o of objects) if (o.key === 'ponton') for (let z = Math.floor(o.fz - o.d); z < Math.ceil(o.fz); z++) for (let x = Math.floor(o.fx - o.w); x < Math.ceil(o.fx); x++) if (x >= 0 && z >= 0 && x < W && z < H) nav.blocked[z * W + x] = 0;

  const lamps = objects.filter(o => o.key === 'lampadaire_borne' || o.key === 'reverbere_double').map(o => ({ x: o.fx - .4, y: o.fz - .4, key: o.key }));
  const spawn = { x: 38, y: 35 };
  return { W, H, ground: g, at, nav, objects, lamps, spawn, palms: [], props: [], buildings: [] };
}
