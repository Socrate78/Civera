// Première zone jouable de CIVORA, construite uniquement avec les éléments des planches de référence (assets/kit).
// Ouest : quartier Mafia (nuit, briques, néons, ruelles). Est : Miami Vice (resort, piscine, plage, océan).
// Les deux se rejoignent au carrefour du boulevard (x 32-35) et de la rue (y 30-33).
import { NavGrid } from '../js/core/pathfinding.js?v=47';

export const W = 700, H = 700;
// Échelle de la grande carte CIVORA : 700 × 700 cases de 10 m = 7 × 7 km (49 km²).
export const GRID_METERS = 10, MAP_WIDTH_METERS = W * GRID_METERS, MAP_HEIGHT_METERS = H * GRID_METERS;
export const T = { SIDEWALK: 0, ROAD: 1, SAND: 2, WATER: 3, GRASS: 4, DOCK: 5, PATH: 6, SHALLOW: 7, LOT: 8, BRIDGE: 9, PLAZA: 10, POOL: 11, TERRACE: 12, DECK: 13, GREEN: 14 };
export const MAFIA_X = 32;          // à l'ouest : quartier mafia

// Échelle de chaque élément (pixels de la planche par case), réglée sur les scènes de référence :
// un personnage = 1,6 case de haut ; un immeuble de brique ≈ 7 personnages ; une berline ≈ 2,5 personnages.
export const SCALE = {
  batiments: 24, vehicules: 64, arbres: 46, decor1: 58, decor2: 58, bmafia: 62, bmiami: 62, mobilier: 72, vehang: 126,
  bassin: 93, yacht4_ad: 52, yacht4_ag: 52, yacht4_ard: 52, yacht4_arg: 52, lampadaire_rue: 76, banc: 80, marina: 56, bar_plage: 66,
  piscine: 28, lampadaire_borne: 44, reverbere_double: 58, facade_escalier: 34, porte_club: 34, porte_garage: 34,
  bateau: 46, jetski: 60, ponton: 30, neon_miami: 52, fontaine: 46, villa_deco: 21, villa_moderne: 21, motel: 22, entrepot: 22,
  bar_tiki: 52, cabana: 52, stand_surf: 48, dj_booth: 52, cabane_sauveteur: 50, echafaudage: 48, plaque_egout: 52, hamac: 44
};
// Hauteur à l'écran (en cases) mesurée sur les scènes de référence ; le personnage debout = 1,6.
// Prioritaire sur SCALE : les planches ne dessinent pas tous les objets à la même échelle.
export const TARGET = {
  catalog_bar: 6.4, catalog_brick: 10.5, catalog_club: 6.7, catalog_diner: 5.1, catalog_garage: 5.8, catalog_hotel: 9.5, catalog_motel: 6.2, catalog_pawn: 5.3, catalog_police: 7.5, catalog_villa: 6.2,
  tenement2: 11, dons_bar: 6.4, billards: 5.2, pawn_shop: 5.2, club_notte: 5.2,
  vice_hotel: 7.5, miami_club: 9, boutique: 4.8, villa_luxe: 7.5, marina: 7.5, bar_plage: 4.6,
  poubelle: .95, bouche: .8, baril2: 1.3, conteneur: 1.6, caisses2: 1.7, grillage: 2.3, poker: 1.4, banc: 1.05, distrib: 2.1,
  lampadaire_rue: 4.6, palmier2: 5.6, transat2: 1.45, parasol: 2.4, bar_tiki2: 3.8, bassin: 3.2
};
// Éléments « pleins » (bâtiments, murs) : posés sur leurs deux façades visibles pour un bon ordre d'affichage.
export const SOLID = new Set(['catalog_bar', 'catalog_brick', 'catalog_club', 'catalog_diner', 'catalog_garage', 'catalog_hotel', 'catalog_motel', 'catalog_pawn', 'catalog_police', 'catalog_villa', 'tenement2', 'dons_bar', 'billards', 'pawn_shop', 'club_notte', 'vice_hotel', 'miami_club', 'boutique', 'villa_luxe', 'marina', 'bar_plage', 'conteneur', 'distrib', 'villa_deco', 'bungalow', 'villa_moderne', 'maison_pastel', 'tenement', 'commerce', 'motel', 'entrepot', 'maison_quartier',
  'facade_escalier', 'porte_club', 'porte_garage', 'lierre_mur', 'haie', 'cabana', 'bar_tiki', 'stand_surf', 'cabane_sauveteur', 'poste_garde', 'cabine_tel', 'benne', 'dj_booth', 'echafaudage']);
// Éléments posés à plat sur le sol (on marche dessus / autour)
export const FLAT = new Set(['piscine', 'bassin', 'plaque_egout', 'ponton']);
// Éléments qu'on peut traverser (ne bloquent pas la marche)
export const WALKABLE = new Set(['plaque_egout', 'ponton', 'neon_miami', 'lampadaire_borne', 'reverbere_double', 'buissons', 'arbuste_fleurs']);

export function districtAt(x, y) {
  if (x>=90 && x<=136 && y>=6 && y<=55) return 'Île des Coraux';
  if (y >= 182 && y < 218 && x < 184) {
    if (x < 32) return 'Marché de Westside';
    if (x < 72) return 'Jardin de Little Havana';
    if (x < 112) return 'Ateliers du Sud';
    if (x < 144) return 'Palms Resort';
    return 'Place des Arts';
  }
  if (x >= 668) return x >= 685 ? 'Océan Atlantique' : 'Promenade Atlantique';
  if (x >= 308 && x < 344 && y >= 142) return 'Les berges de Rivière Sol';
  if (x >= 144) {
    if (y < 160) return 'North Miami';
    if (y < 320) return x < 360 ? 'Wynwood' : 'Downtown East';
    if (y < 480) return x < 360 ? 'Little Haiti' : 'Brickell';
    if (y < 640) return x < 360 ? 'Coral Gables' : 'Port of Miami';
    return 'South Miami';
  }
  if (y >= 106 && x < 32) return 'Little Havana';
  if (y >= 106 && x < 72) return 'Downtown Miami';
  if (y >= 106 && x < 112) return 'Art Deco District';
  if (y >= 106) return 'Ocean Drive South';
  if (y >= 72 && x < 32) return 'Westside';
  if (y >= 72 && x < 72) return 'Little Havana';
  if (y >= 72 && x < 112) return 'Downtown Miami';
  if (y >= 72) return 'South Beach';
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
  fill(36, 0, 55, 2, T.GRASS); fill(36, 28, 55, 29, T.GRASS);   // pavés art déco devant les bâtiments Miami

  const nav = new NavGrid(W, H);
  const objects = [];
  const occ = new Uint8Array(W * H);
  // pose un élément : (fx, fz) = pointe avant de son emprise au sol
  const fp = (key) => {
    const m = kit[key], s = TARGET[key] ? m.h / TARGET[key] : (SCALE[key] || SCALE[m.sheet] || 50), k = .7071 * s;
    return { w: (m.fx * m.w) / k, d: ((1 - m.fx) * m.w) / k, s };
  };
  function put(key, fx, fz, opts = {}) {
    if (!kit[key]) return false;
    const { w, d, s } = fp(key);
    let x0 = Math.floor(fx - w + .3), x1 = Math.ceil(fx - .3) - 1, z0 = Math.floor(fz - d + .3), z1 = Math.ceil(fz - .3) - 1;
    if (/^(palmier|arbre|lampadaire|reverbere)/.test(key)) {
      x0 = x1 = Math.floor(fx - .1);
      z0 = z1 = Math.floor(fz - .1);
    }
    if (!opts.force) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (x < 0 || z < 0 || x >= W || z >= H || occ[z * W + x] || (at(x,z) === T.WATER && fx >= 144) || at(x, z) === T.ROAD && !opts.onRoad) return false;
    const walk = WALKABLE.has(key) || (FLAT.has(key) && key !== 'piscine' && key !== 'bassin') || opts.walk;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { if (x < 0 || z < 0 || x >= W || z >= H) continue; if (!opts.noOcc) occ[z * W + x] = 1; if (!walk) nav.block(x, z); }
    objects.push({ key, fx, fz, w, d, s, flip: !!opts.flip, solid: SOLID.has(key), flat: FLAT.has(key) });
    return true;
  }

  // pose une rangée de bâtiments côte à côte, façades alignées sur fz
  function row(keys, x, fz, gap = 1, end = W) {
    for (const k of keys) {
      if (!kit[k]) continue;
      const { w } = fp(k);
      if (x + w > end || !put(k, x + w, fz)) continue;
      // Réserver le trottoir au joueur, sans y ajouter de collision.
      for (let z = Math.floor(fz); z < Math.floor(fz)+2; z++)
        for (let i = Math.floor(x); i < x+w; i++) if (i>=0 && i<W && z>=0 && z<H) occ[z*W+i] = 1;
      x += w + gap;
    }
  }

  // ================= QUARTIER MAFIA =================
  row(['tenement2', 'dons_bar', 'billards', 'pawn_shop', 'club_notte'], 0, 27.2, .3);
  row(['entrepot', 'maison_quartier'], 0, 13);
  row(['motel'], 21, 13);
  row(['commerce', 'tenement', 'facade_escalier', 'porte_garage'], 1, 70.5, .5);
  row(['club_notte', 'pawn_shop', 'tenement2'], 2, 54, .5);
  const mafiaProps = [
    ['poker', 9, 41], ['baril2', 15, 40], ['caisses2', 4, 44], ['conteneur', 22, 39], ['grillage', 27, 44], ['grillage', 28.8, 41.8],
    ['reverbere_double', 13, 36.4], ['lampadaire_borne', 3, 36.4], ['lampadaire_borne', 24, 36.4], ['lampadaire_borne', 30.6, 29.4], ['lampadaire_borne', 30.6, 36.4],
    ['poubelle', 6, 29.2], ['bouche', 18, 29.4], ['distrib', 30.5, 47], ['cabine_tel', 26, 29.2], ['baril_feu', 12, 47], ['caisses', 20, 47],
    ['police_epave', 7, 58], ['pneus', 3, 15], ['conteneur', 22, 15], ['tonneaux', 27, 15.2], ['arbre_grille', 11, 36.4], ['arbre_mort', 2, 50], ['buissons', 5, 62],
    ['plaque_egout', 20, 32], ['plaque_egout', 10, 32], ['barriere_beton', 31, 70], ['berline_noire', 28, 37.6]
  ];
  for (const [k, x, z, o] of mafiaProps) put(k, x, z, o);

  // Sunset Motel : entrée identifiable, éclairage de parking et végétation tropicale.
  const motelProps = [
    ['neon_miami', 28.0, 15.0], ['lampadaire_rue', 20.0, 18.5], ['lampadaire_rue', 35.0, 18.5],
    ['palmier2', 20.0, 24.0], ['palmier2', 35.0, 24.0], ['banc', 24.0, 24.5],
    ['poubelle', 33.0, 24.0], ['plantes_tropicales', 22.0, 16.5]
  ];
  for (const [k, x, z] of motelProps) put(k, x, z);

  // ================= MIAMI VICE =================
  row(['vice_hotel', 'miami_club'], 36.5, 27.2, .5);
  row(['villa_luxe', 'boutique'], 36.5, 13, .5);
  put('bassin', 50, 50);
  row(['villa_moderne', 'maison_pastel'], 36.5, 71, 1);
  const miamiProps = [
    ['transat2', 41, 44], ['transat2', 43.6, 44], ['transat2', 46.2, 44], ['parasol', 39.4, 43], ['divan', 40, 54], ['table_terrasse', 44, 56],
    ['bar_tiki2', 57, 61], ['cabana', 39, 62], ['dj_booth', 53, 58], ['plantes_tropicales', 38, 48], ['plantes_tropicales', 55, 40],
    ['palmier_pot', 37, 38.5], ['palmier_pot', 55.5, 46], ['palmier_main_pot', 37, 58], ['arbuste_fleurs', 47, 58.5], ['glaciere', 45, 61],
    ['palmier2', 40, 36.2], ['palmier2', 49, 36.2], ['palmier_royal', 56, 36.2], ['lampadaire_rue', 44, 36.4], ['lampadaire_rue', 53, 36.4],
    ['lampadaire_rue', 44, 29.4], ['banc', 47.5, 36.6], ['poubelle', 51, 29.3], ['fontaine', 57, 30],
    ['limousine', 58, 16], ['sport_blanche', 58, 25.5],
    // plage
    ['bar_plage', 65.6, 52], ['cabane_sauveteur', 64.5, 16], ['stand_surf', 64.5, 40], ['hamac', 65, 28], ['kayak', 64, 34],
    ['rack_planches', 62, 58], ['douche', 61.5, 8], ['panneau', 61, 33], ['palmier_plage', 62.5, 22], ['palmier_elance', 63, 44],
    ['transat2', 63.4, 37], ['transat2', 63.4, 62], ['parasol', 62.4, 61.2], ['van_surf', 61, 71], ['pickup', 58.5, 33],
    // océan et marina
    ['marina', 74, 12, { force: true }], ['yacht4_ad', 76, 26, { force: true, walk: true }], ['ponton', 72, 40, { force: true }], ['jetski', 71, 52, { force: true, walk: true }]
  ];
  for (const [k, x, z, o] of miamiProps) put(k, x, z, o || {});
  // la marina est construite sur l'eau : on peut marcher sur son ponton
  for (const o of objects) if (o.key === 'marina') for (let z = Math.floor(o.fz - o.d); z < Math.ceil(o.fz); z++) for (let x = 66; x < Math.ceil(o.fx); x++) if (x < W && z >= 0 && z < H) set(x, z, T.DOCK);

  // Salon de plage et terrasse. Les transats et les tables laissent un axe vers le bassin.
  for(const [key,x,z] of [
    ['arbuste_fleurs',38.5,35.8],['arbuste_fleurs',46,35.8],['palmier_main_pot',52,36],
    ['table_terrasse',52,43],['parasol',54,43],['table_terrasse',52,48],
    ['bananier',55,52],['arbuste_fleurs',48,55],['bambou',41,60],
    ['transat',65,55],['parasol',62,55],['transat',64,47],['glaciere',63,48],
    ['banc',54,59],['scooter_livraison',39,17],['palmier_pot',51,28]
  ]) put(key,x,z);

  // ================= EXTENSION SUD : QUATRE NOUVEAUX QUARTIERS =================
  // Trame urbaine cohérente : mêmes cases, façades et proportions que la zone d'origine.
  fill(0, 72, W - 1, H - 1, T.SIDEWALK);
  fill(0, 72, 31, 143, T.SIDEWALK);
  fill(36, 72, 71, 143, T.TERRACE);
  fill(76, 72, 111, 143, T.SIDEWALK);
  fill(116, 72, 143, 143, T.TERRACE);
  fill(32, 72, 35, 143, T.ROAD);
  fill(72, 72, 75, 143, T.ROAD);
  fill(112, 72, 115, 143, T.ROAD);
  fill(0, 102, 143, 105, T.ROAD);
  fill(0, 138, 143, 141, T.ROAD);
  // Westside : immeubles populaires, commerces de proximité et ruelles.
  row(['tenement2', 'commerce', 'motel', 'maison_quartier'], 0, 94, .7);
  row(['entrepot', 'tenement', 'commerce'], 0, 130.5, 1);
  // Little Havana : maisons pastel, petits commerces et places plantées.
  row(['maison_pastel', 'maison_quartier', 'commerce', 'motel'], 37, 94, .8);
  row(['maison_pastel', 'tenement', 'maison_quartier'], 37, 130.5, 1);
  // Downtown : façades plus denses, hôtel et bâtiments de bureaux.
  row(['tenement2', 'vice_hotel', 'commerce'], 77, 94, .8);
  row(['entrepot', 'motel', 'tenement'], 77, 130.5, 1);
  // South Beach : villas, boutiques et résidences Art déco.
  row(['villa_moderne', 'boutique', 'maison_pastel'], 117, 94, .7);
  row(['villa_luxe', 'maison_quartier'], 117, 130.5, .8);
  const southProps = [
    ['palmier2', 8, 84], ['lampadaire_rue', 18, 88], ['banc', 25, 89], ['poubelle', 28, 96],
    ['palmier_pot', 42, 84], ['arbuste_fleurs', 53, 89], ['fontaine', 64, 88],
    ['palmier_royal', 83, 84], ['lampadaire_rue', 98, 88], ['neon_miami', 106, 91],
    ['palmier2', 123, 84], ['lampadaire_rue', 136, 88], ['plantes_tropicales', 129, 116],
    ['baril2', 8, 119], ['caisses2', 20, 120], ['arbre_mort', 29, 119],
    ['palmier_pot', 46, 118], ['banc', 57, 120], ['fontaine', 67, 119],
    ['poubelle', 85, 119], ['palmier2', 96, 119], ['lampadaire_rue', 106, 119],
    ['palmier_royal', 124, 119], ['arbuste_fleurs', 136, 121]
  ];
  for (const [k, x, y] of southProps) put(k, x, y);

  // Les axes sont aussi utilisés pour orienter les textures et les traversées.
  const avenues = [32,72,112], streets = [102];
  for (let x=144; x+3<W; x+=40) avenues.push(x);
  for (let z=138; z+3<H; z+=40) streets.push(z);
  fill(68,52,143,55,T.DECK);
  fill(144,0,W-1,H-1,T.SIDEWALK);
  for (const x of avenues) fill(x,x===32 || x>=144 ? 0 : 72,x+3,H-1,T.ROAD);
  for (const z of streets) fill(0,z,W-1,z+3,T.ROAD);
  for (const z of [0,40,80]) fill(144,z,W-1,z+3,T.ROAD);
  const roadX = (x,z) => avenues.find(a=>x>=a && x<a+4 && (a===32 || a>=144 || z>=72));
  const northStreets = [0,40,80];
  const roadZ = (x,z) => (z<102 ? x<60 ? [30] : x>=144 ? northStreets : [] : streets).find(a=>z>=a && z<a+4);
  // Une côte continue et une rivière traversent la grande zone ; les axes est-ouest
  // restent praticables par des ponts. Les zones ne recouvrent aucun bâtiment historique.
  fill(668,0,677,H-1,T.DECK);
  fill(678,0,683,H-1,T.SAND);
  fill(684,0,685,H-1,T.SHALLOW);
  fill(686,0,W-1,H-1,T.WATER);
  fill(308,142,343,H-1,T.GRASS);
  fill(312,142,314,H-1,T.PATH);
  fill(315,142,316,H-1,T.SAND);
  fill(317,142,334,H-1,T.WATER);
  fill(335,142,336,H-1,T.SAND);
  fill(337,142,339,H-1,T.PATH);
  for(const z of streets.filter(z=>z>=178)) {
    fill(308,z,343,z+3,T.ROAD);
  }
  const landmarks = [
    {name:'Promenade Atlantique',door:{x:672,y:166}},
    {name:'Plage des Palmiers',door:{x:681,y:245}},
    {name:'Berges de Rivière Sol',door:{x:312,y:165}},
    {name:'Pont de Rivière Sol',door:{x:326,y:219}},
    {name:'Parc des Palmiers',door:{x:338,y:286}}
  ];
  for (let z=12;z<H-6;z+=20) {
    put('palmier_royal',671,z);
    put('lampadaire_rue',676,z+4);
    put('banc',673,z+8);
    if(z%40===12) {
      put('cabane_sauveteur',683,z+1);
      put('parasol',682,z+10);
      put('transat2',680,z+10);
    } else {
      put('stand_surf',677,z+2);
      put('table_terrasse',674,z+12);
    }
  }
  for(let z=150;z<H-10;z+=40){
    put('palmier_double',310,z+7);
    put('banc',312,z+15);
    put('lampadaire_rue',340,z+12);
    put('arbuste_fleurs',342,z+23);
    put('palmier_royal',342,z+8);
    if(z%80===70) put('fontaine',342,z+18);
  }

  // Île des Coraux : véritable îlot paysager aux contours arrondis,
  // relié au continent par le ponton de la promenade existante.
  for(let z=6;z<=48;z++){
    const half=Math.floor(23*Math.sqrt(Math.max(0,1-((z-27)/22)**2)));
    fill(114-half-2,z,114+half+2,z,T.SHALLOW);
    fill(114-half,z,114+half,z,T.SAND);
    if(half>5)fill(116-half,z,112+half,z,T.GREEN);
  }
  fill(103,17,125,36,T.TERRACE);
  fill(117,35,120,55,T.DECK);
  fill(103,29,127,31,T.PATH);
  fill(117,11,120,44,T.PATH);
  row(['villa_deco','bungalow'],96,22,2,115);
  row(['bungalow'],121,23,2,133);
  put('bassin',110,35);put('transat2',105,37);put('parasol',104,32);
  put('bar_tiki2',129,34);put('table_terrasse',127,38);put('cabana',109,42);
  for(const [x,z] of [[100,27],[106,15],[128,23],[98,34],[125,43],[111,44]])put('palmier_royal',x,z);
  put('banc',124,30);put('lampadaire_rue',116,36);put('stand_surf',123,41);
  // Deux belvédères décalés, reliés au chemin central par une jetée.
  fill(83,28,102,30,T.DECK);
  fill(80,25,87,33,T.DECK);
  fill(82,34,84,38,T.DECK);
  put('banc',86,27);put('lampadaire_rue',81,32);
  put('lampadaire_rue',91,29);put('banc',87,33);
  fill(130,29,141,31,T.DECK);
  fill(137,26,142,36,T.DECK);
  put('banc',140,28);put('lampadaire_rue',142,35);
  landmarks.push({name:'Coraux · Jetée du couchant',door:{x:83,y:37}},
    {name:'Coraux · Belvédère est',door:{x:140,y:32}});
  landmarks.push({name:'Île des Coraux · Resort',door:{x:118,y:43}});
  row(['commerce'],148,114);
  put('neon_miami',151,116,{force:true});
  let seed = 73817;
  const roll = n => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0) % n);
  const gardens = ['villa_deco','villa_moderne','maison_pastel','villa_luxe','boutique','bungalow','catalog_villa','catalog_motel'];
  const brick = ['tenement2','commerce','maison_quartier','billards','tenement','entrepot','catalog_brick','catalog_diner','catalog_pawn'];
  const port = ['entrepot','commerce','motel','porte_garage','tenement','catalog_garage','catalog_police'];
  const centre = ['vice_hotel','boutique','tenement2','maison_pastel','commerce','catalog_hotel','catalog_club','catalog_bar'];
  // Chaque composition laisse un axe piéton continu du sud au nord.
  // Les objets, bâtiments et végétaux restent ceux du kit pixel art original.
  function themedBlock(kind,x,z,right,bottom,label) {
    const mid=Math.floor((x+right)/2), end=right-2;
    const rect=(a,b,c,d,t)=>fill(x+a,z+b,Math.min(x+c,end),Math.min(z+d,bottom-2),t);
    const props=entries=>{for(const [key,a,b] of entries) put(key,x+a,z+b);};
    const buildings=(keys,xx,yy,gap=2)=>row(keys,x+xx,z+yy,gap,mid-2);
    const east=(keys,yy)=>row(keys,mid+4,z+yy,2,right-2);
    rect(2,2,right-x-3,bottom-z-3,T.TERRACE);
    switch(kind) {
      case 'market':
        rect(2,15,right-x-3,29,T.PLAZA);
        buildings(['commerce','maison_pastel'],2,11,1);
        props([['table_terrasse',6,18],['parasol',9,20],['table_terrasse',12,25],['palmier_pot',6,28],['banc',10,30],
          ['table_terrasse',23,18],['parasol',25,20],['stand_surf',28,13],['glaciere',25,27],['arbuste_fleurs',27,30]]);
        break;
      case 'garden':
        rect(2,2,right-x-3,33,T.GREEN);
        rect(2,16,right-x-3,18,T.PATH);
        props([['chene',7,8],['marronnier',11,11],['palmier_double',25,8],['fontaine',8,14],['banc',8,20],
          ['arbuste_fleurs',11,26],['palmier_royal',28,25],['table_terrasse',25,27],['banc',25,16],['chene',7,32],['bananier',28,32]]);
        break;
      case 'workshop':
        rect(2,2,right-x-3,33,T.LOT);
        buildings(['entrepot'],2,13);
        props([['pneus',7,16],['caisses2',10,18],['pickup',9,25],['baril2',6,29],['porte_garage',27,11],
          ['conteneur',27,18],['benne',26,22],['fourgon_blinde',25,29],['lampadaire_rue',10,30]]);
        break;
      case 'resort':
        rect(2,2,right-x-3,33,T.GREEN);
        buildings(['villa_moderne'],2,12);
        rect(2,16,12,30,T.TERRACE); rect(20,5,30,30,T.TERRACE);
        props([['bassin',12,24],['transat2',8,16],['parasol',6,20],['palmier_double',7,30],['cabana',26,13],
          ['table_terrasse',25,18],['parasol',28,21],['transat2',24,26],['palmier_royal',28,31]]);
        break;
      case 'arts':
        rect(2,2,right-x-3,33,T.PLAZA);
        buildings(['boutique','commerce'],2,10,1);
        props([['dj_booth',9,19],['neon_miami',8,15],['table_terrasse',10,25],['banc',6,29],
          ['fontaine',26,16],['plantes_tropicales',24,20],['banc',26,24],['palmier_pot',28,30],['lampadaire_rue',5,31]]);
        break;
      case 'grove':
        rect(1,1,right-x-2,33,T.GREEN);
        rect(2,13,right-x-3,15,T.PATH);rect(2,25,right-x-3,27,T.PATH);
        props([['chene',8,7],['marronnier',10,11],['bouleau',7,23],['arbuste_fleurs',11,20],['banc',9,28],
          ['palmier_royal',25,8],['bananier',26,12],['bambou',25,21],['palmier_double',26,31],['banc',23,24]]);
        break;
      case 'plaza':
        rect(2,2,right-x-3,33,T.PLAZA);
        buildings(['boutique','commerce'],2,10,1);
        props([['fontaine',10,20],['banc',7,23],['palmier_royal',10,30],['palmier_royal',25,12],
          ['table_terrasse',25,20],['parasol',28,21],['arbuste_fleurs',26,28],['lampadaire_rue',6,31]]);
        break;
      case 'residential':
        rect(2,2,right-x-3,33,T.GREEN);
        rect(2,15,right-x-3,17,T.PATH);
        buildings(['maison_quartier','maison_pastel'],2,12,2);
        east(['tenement','bungalow'],13);
        props([['haie',10,20],['banc',7,25],['chene',10,30],['arbuste_fleurs',23,20],['table_terrasse',25,24],['palmier_double',28,30]]);
        break;
      case 'nightlife':
        rect(2,2,right-x-3,33,T.PLAZA);
        buildings(['club_notte','dons_bar'],2,12,2);
        east(['billards','boutique'],12);
        props([['neon_miami',8,16],['dj_booth',9,23],['table_terrasse',7,29],['lampadaire_rue',10,30],
          ['palmier_pot',25,16],['divan',27,23],['table_terrasse',25,28],['parasol',28,30]]);
        break;
      case 'hotelcourt':
        rect(2,2,right-x-3,33,T.TERRACE);
        buildings(['vice_hotel'],2,13);
        east(['motel','boutique'],13);
        rect(2,24,12,32,T.LOT);
        props([['fontaine',10,20],['banc',6,22],['sport_blanche',10,29],['palmier_royal',25,18],['table_terrasse',24,24],['parasol',27,27],['arbuste_fleurs',23,30]]);
        break;
      case 'depot':
        rect(2,2,right-x-3,33,T.LOT);
        buildings(['entrepot'],2,12);
        east(['entrepot','porte_garage'],13);
        props([['conteneur',9,18],['fourgon_blinde',11,25],['caisses2',8,30],['benne',26,18],['pneus',25,22],['pickup',28,28],['lampadaire_rue',24,31]]);
        break;
      case 'parking':
        rect(2,2,right-x-3,33,T.LOT);
        buildings(['motel','commerce'],2,10,1);
        props([['berline_noire',8,17],['pickup',9,24],['sport_blanche',10,30],['van_surf',25,17],
          ['limousine',26,24],['lampadaire_rue',27,29],['palmier_pot',5,31]]);
        break;
    }
    // Ne jamais superposer un décor à l'allée centrale : les compositions la contournent.
    fill(mid-1,z+1,mid+1,bottom-1,T.PATH);
    const door={x:mid,y:bottom-3};
    if(label && !nav.isStaticBlocked(door.x,door.y)) landmarks.push({name:label,door});
    themed.push({kind,x,z,right,bottom,door});
  }
  const themed=[];
  const bounds = [-4,...avenues,W], lanes = [0,40,80,...streets,H];
  for(let i=1;i<bounds.length;i++) for(let j=1;j<lanes.length;j++){
    const x=bounds[i-1]+4, right=bounds[i], z=lanes[j-1]+4, bottom=lanes[j];
    if(x<144 && z<142 || bottom-z<14 || x>=668 || (x===308 && z>=142)) continue;
    // Quartier catalogue : dix nouvelles façades, avec parvis libres et trottoirs.
    // Les commerces historiques et leurs portes n'ont pas bougé.
    const catalogBlocks = {
      0: ['catalog_brick','catalog_bar'],
      36: ['catalog_police','catalog_pawn'],
      76: ['catalog_garage','catalog_diner'],
      116: ['catalog_hotel','catalog_club'],
      148: ['catalog_motel','catalog_villa']
    };
    if (z===142 && catalogBlocks[x] && catalogBlocks[x].every(k=>kit[k])) {
      fill(x+1,z+1,right-2,bottom-2,T.TERRACE);
      row([catalogBlocks[x][0]],x+3,z+13,3,right-2);
      row([catalogBlocks[x][1]],x+13,bottom-8,3,right-2);
      fill(x+1,z+15,right-2,z+17,T.PATH);
      put('lampadaire_rue',x+2,z+15);
      put('palmier_pot',right-3,z+19);
      put('banc',x+5,bottom-4);
      continue;
    }
    const flagship = z===182 ? {
      0:['market','Marché de Westside'],
      36:['garden','Jardin de Little Havana'],
      76:['workshop','Ateliers du Sud'],
      116:['resort','Palms Resort'],
      148:['arts','Place des Arts'],
      188:['grove','Bois des Palmiers']
    }[x] : z===222 ? {
      0:['residential','Cour résidentielle de Westside'],
      36:['nightlife','Calle Notte · Quartier de nuit'],
      76:['hotelcourt','Boulevard des Hôtels'],
      116:['depot','Dépôt industriel de Vice']
    }[x] : null;
    const themeHash=((i*73856093)^(j*19349663))>>>0;
    if(bottom-z>=34 && (flagship ? right-x>=28 : right-x>=30 && z>=222 && themeHash%5<2)) {
      const pool=z>=480&&x>=360?['workshop','parking','plaza','depot']:z>=480?['grove','garden','resort','residential']:x<360?['market','garden','arts','residential','nightlife']:['plaza','parking','resort','arts','nightlife','hotelcourt'];
      const [kind,label]=flagship||[pool[(themeHash>>>4)%pool.length],null];
      themedBlock(kind,x,z,right,bottom,label);
      continue;
    }
    const pool = z>=480 && x>=360 ? port : z<160 || z>=480 ? gardens : x<360 ? brick : centre;
    const park = roll(9)===0 && !(x===148 && z===106);
    if(park || pool===gardens) fill(x+2,z+2,right-3,bottom-3,park?T.GRASS:T.TERRACE);
    // Espaces publics variés : chaque îlot garde des accès depuis les rues.
    const variant=(i*17+j*31)%11;
    if(!park && x>=188 && bottom-z>=30 && variant===0){
      fill(x+3,z+3,right-4,bottom-4,T.GRASS);
      fill(x+3,z+15,right-4,z+17,T.PATH);
      fill(x+15,z+3,x+17,bottom-4,T.PATH);
      for(const [dx,dz] of [[6,7],[25,7],[6,24],[25,24]]) put('palmier_royal',x+dx,z+dz);
      put('fontaine',x+20,z+12);put('banc',x+9,z+14);put('banc',x+24,z+20);
      continue;
    }
    if(!park && x>=188 && bottom-z>=30 && variant===1){
      fill(x+3,z+3,right-4,bottom-4,T.LOT);
      row(['commerce','boutique','maison_pastel'],x+2,z+10,2,right-2);
      for(const dx of [6,14,22,28]) put('lampadaire_rue',x+dx,z+20);
      put('pickup',x+8,z+25);put('berline_noire',x+17,z+25);put('palmier_pot',x+27,z+12);
      continue;
    }
    if(!park && x>=188 && bottom-z>=30 && variant===2 && pool===gardens){
      fill(x+3,z+3,right-4,bottom-4,T.GRASS);
      row(['villa_moderne','villa_deco'],x+2,z+12,4,right-2);
      fill(x+3,z+17,right-4,bottom-4,T.TERRACE);
      put('bassin',x+14,z+24);put('parasol',x+21,z+23);put('transat2',x+24,z+25);
      put('palmier_double',x+6,z+25);put('arbuste_fleurs',x+28,z+18);
      continue;
    }
    if(park){
      for(let k=x+6;k<right-3;k+=7) put(roll(2)?'palmier_royal':'arbre_grille',k,bottom-7);
      put('fontaine',x+14,z+10);
      put('banc',right-6,bottom-4);
      put('chene',x+8,bottom-12);
      put('arbuste_fleurs',x+6,z+6);
      put('marronnier',right-5,z+8);
      put('table_terrasse',x+17,bottom-10);
    } else {
      const face = y=>row(Array.from({length:5},()=>pool[roll(pool.length)]),x+1+roll(3),y,1+roll(3),right-1);
      if(bottom-z>28){
        // Cours adaptées au quartier, avec les mêmes planches que le centre historique.
        if(roll(3)) face(z+12);
        else if(pool===gardens){
          put('bassin',x+15,z+12);put('palmier_double',x+7,z+7);
          put('transat2',x+20,z+12);put('parasol',x+23,z+10);
        } else if(pool===port){
          put('entrepot',x+12,z+12);put('fourgon_blinde',x+20,z+12);
          put('tonneaux',x+26,z+9);put('caisses2',x+24,z+11);
        } else if(pool===brick){
          put('grillage',x+8,z+8);put('poker',x+14,z+11);
          put('chopper',x+20,z+11);put('benne',x+25,z+9);
        } else {
          put('fontaine',x+12,z+11);put('palmier_royal',x+6,z+9);
          put('banc',x+17,z+10);put('table_terrasse',x+22,z+10);
        }
      }
      face(bottom-5-roll(3));
      put(pool===port?'caisses2':pool===brick?'conteneur':'palmier_pot',x+5,bottom-2);
      put(['banc','bouche','poubelle','arbuste_fleurs'][roll(4)],right-6,bottom-2);
    }
    if(roll(3)===0) put('lampadaire_rue',right-2,bottom-2);
  }

  // eau : non marchable, sauf ponton
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (at(x, y) === T.WATER) nav.block(x, y); else if (at(x, y) === T.DOCK && x >= 66) nav.blocked[y * W + x] = 0; }
  for (const o of objects) if (o.key === 'ponton') for (let z = Math.floor(o.fz - o.d); z < Math.ceil(o.fz); z++) for (let x = Math.floor(o.fx - o.w); x < Math.ceil(o.fx); x++) if (x >= 0 && z >= 0 && x < W && z < H) nav.blocked[z * W + x] = 0;

  const lamps = objects.filter(o => o.key === 'lampadaire_borne' || o.key === 'reverbere_double' || o.key === 'lampadaire_rue').map(o => ({ x: o.fx - .4, y: o.fz - .4, key: o.key }));
  const spawn = { x: 42, y: 39 };
  return { W, H, ground: g, at, roadX, roadZ, nav, objects, lamps, spawn, landmarks, themed, palms: [], props: [], buildings: [] };
}


