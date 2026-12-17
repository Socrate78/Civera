// Carte de Miami (fictive) pour la version 3D : 192 × 192 cases, générée de façon déterministe.
// D'ouest en est : Little Havana / South District, Downtown, Brickell, Neon District au nord,
// la baie de Biscayne avec ses îles et ses ponts, Miami Beach (Ocean Drive), la plage puis l'océan.
import { NavGrid } from '../js/core/pathfinding.js';

export const W = 192, H = 192;
export const T = { SIDEWALK: 0, ROAD: 1, SAND: 2, WATER: 3, GRASS: 4, DOCK: 5, PATH: 6, SHALLOW: 7, LOT: 8, BRIDGE: 9, PLAZA: 10, POOL: 11 };
export const FLOOR = 1.5;           // hauteur d'un étage (en cases)

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

const ROAD_STEP = 16;
const isRoadLine = v => (v % ROAD_STEP === 8 || v % ROAD_STEP === 9);
const BEACH_ROADS = [140, 141, 152, 153, 162, 163];

export function districtAt(x, y) {
  if (x >= 108 && x <= 131) return 'Baie de Biscayne';
  if (x >= 164) return x >= 184 ? 'Océan' : 'Plage de South Beach';
  if (x >= 160) return 'Ocean Drive';
  if (x >= 132) return 'Miami Beach';
  if (y < 40) return 'Neon District';
  if (x < 46) return y > 140 ? 'South District' : 'Little Havana';
  return y > 110 ? 'Brickell' : 'Downtown';
}

export function buildMiami() {
  const R = rng(305);
  const g = new Uint8Array(W * H).fill(T.SIDEWALK);
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? T.WATER : g[y * W + x];
  const set = (x, y, t) => { if (x >= 0 && y >= 0 && x < W && y < H) g[y * W + x] = t; };
  const fill = (x0, y0, x1, y1, t) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, t); };
  const disc = (cx, cy, r, t) => { for (let y = cy - r - 1; y <= cy + r + 1; y++) for (let x = cx - r - 1; x <= cx + r + 1; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + r) set(x, y, t); };

  // --- eau : baie, océan, bords nord/sud de Miami Beach ---
  fill(108, 0, 131, H - 1, T.WATER);
  fill(184, 0, W - 1, H - 1, T.WATER);
  fill(181, 0, 183, H - 1, T.SHALLOW);
  fill(164, 0, 180, H - 1, T.SAND);
  fill(132, 0, 183, 2, T.WATER); fill(132, H - 3, 183, H - 1, T.WATER);
  // quais en bois le long de la baie (Bayfront / Bayside)
  fill(106, 0, 107, H - 1, T.DOCK);
  fill(132, 3, 133, H - 4, T.DOCK);

  // --- îles de la baie ---
  const islands = [
    { id: 'luxury', cx: 120, cy: 64, r: 7, kind: 'villas', name: 'Luxury Island' },
    { id: 'star', cx: 119, cy: 120, r: 5, kind: 'villas', name: 'Star Island' },
    { id: 'tiny1', cx: 116, cy: 36, r: 3, kind: 'palms', name: 'Île aux Palmiers' },
    { id: 'tiny2', cx: 124, cy: 172, r: 3, kind: 'palms', name: 'Îlot du Phare' }
  ];
  for (const i of islands) { disc(i.cx, i.cy, i.r + 1, T.SAND); disc(i.cx, i.cy, i.r, T.GRASS); }
  // Vice Marina : île portuaire rectangulaire
  fill(111, 140, 128, 158, T.PLAZA); fill(110, 139, 129, 139, T.DOCK); fill(110, 159, 129, 159, T.DOCK);
  for (let x = 112; x <= 127; x += 4) fill(x, 160, x, 165, T.DOCK);  // pontons

  // --- routes ---
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const land = at(x, y) !== T.WATER && at(x, y) !== T.SHALLOW && at(x, y) !== T.SAND;
    if (x <= 105) { if (isRoadLine(x) || isRoadLine(y)) set(x, y, T.ROAD); }
    else if (x >= 134 && x <= 163 && y >= 3 && y <= H - 4) { if (BEACH_ROADS.includes(x) || isRoadLine(y)) set(x, y, T.ROAD); }
    else if (land && at(x, y) === T.PLAZA && isRoadLine(y)) set(x, y, T.ROAD);
  }
  // ponts (causeways) au-dessus de la baie
  for (const y of [24, 25, 88, 89, 152, 153]) for (let x = 106; x <= 133; x++) set(x, y, at(x, y) === T.WATER || at(x, y) === T.DOCK ? T.BRIDGE : T.ROAD);
  // accès aux îles (petits ponts)
  fill(120, 72, 121, 88, T.BRIDGE); fill(119, 126, 120, 152, T.BRIDGE);
  fill(119, 140, 120, 152, T.ROAD);

  // --- îlots et bâtiments ---
  const buildings = [], palms = [], lamps = [], props = [];
  const lotFree = (x0, y0, w, d) => { for (let y = y0; y < y0 + d; y++) for (let x = x0; x < x0 + w; x++) if (at(x, y) !== T.SIDEWALK) return false; return true; };
  const addB = (b) => { buildings.push(b); for (let y = b.y; y < b.y + b.d; y++) for (let x = b.x; x < b.x + b.w; x++) set(x, y, T.LOT); };
  const PASTEL = ['rose', 'menthe', 'ciel', 'jaune', 'lilas', 'peche', 'blanc', 'corail'];

  // blocs du continent et de Miami Beach : zones entre les routes
  const blocks = [];
  const spans = (lo, hi) => { const out = []; let s = null; for (let v = lo; v <= hi; v++) { const r = isRoadLine(v); if (!r && s === null) s = v; if ((r || v === hi) && s !== null) { out.push([s, r ? v - 1 : v]); s = null; } } return out; };
  for (const [x0, x1] of spans(0, 105)) for (const [y0, y1] of spans(0, H - 1)) blocks.push({ x0, x1, y0, y1, zone: 'main' });
  const beachCols = [[134, 139], [142, 151], [154, 161]];
  for (const [x0, x1] of beachCols) for (const [y0, y1] of spans(3, H - 4)) blocks.push({ x0, x1, y0, y1, zone: 'beach' });

  for (const bl of blocks) {
    const cx = (bl.x0 + bl.x1) / 2, cy = (bl.y0 + bl.y1) / 2, dist = districtAt(Math.round(cx), Math.round(cy));
    // trottoir de 1 case autour de l'îlot
    const ix0 = bl.x0 + 1, iy0 = bl.y0 + 1, ix1 = bl.x1 - 1, iy1 = bl.y1 - 1;
    const iw = ix1 - ix0 + 1, ih = iy1 - iy0 + 1;
    if (iw < 3 || ih < 3) continue;
    // parcs
    const park = (bl.zone === 'main' && R() < .09) || (dist === 'Downtown' && bl.x1 >= 103 && bl.y0 > 56 && bl.y1 < 90);
    if (park) {
      fill(ix0, iy0, ix1, iy1, T.GRASS);
      const mx = Math.round(cx), my = Math.round(cy);
      fill(ix0, my, ix1, my, T.PATH); fill(mx, iy0, mx, iy1, T.PATH);
      for (let k = 0; k < iw * ih / 10; k++) { const x = ix0 + Math.floor(R() * iw), y = iy0 + Math.floor(R() * ih); if (at(x, y) === T.GRASS) palms.push({ x: x + .5, y: y + .5, s: .8 + R() * .5 }); }
      props.push({ type: 'fountain', x: mx, y: my });
      continue;
    }
    if (bl.zone === 'beach') {
      // Art déco pastel : immeubles de 2 à 5 étages, plus hauts côté Ocean Drive
      const ocean = bl.x0 >= 154;
      let y = iy0;
      while (y <= iy1 - 2) {
        const d = Math.min(iy1 - y + 1, 4 + Math.floor(R() * 3));
        if (d < 3) break;
        const w = iw;
        if (lotFree(ix0, y, w, d)) addB({ x: ix0, y, w, d, floors: ocean ? 3 + Math.floor(R() * 3) : 2 + Math.floor(R() * 3), style: 'deco', color: PASTEL[Math.floor(R() * PASTEL.length)], sign: ocean && R() < .7 });
        y += d + (R() < .3 ? 1 : 0);
      }
      continue;
    }
    if (dist === 'Downtown' || dist === 'Brickell') {
      // tours de verre : 1 à 2 par îlot, places et palmiers autour
      fill(ix0, iy0, ix1, iy1, T.PLAZA);
      const two = iw >= 12 && R() < .5;
      const n = two ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const w = two ? Math.floor(iw / 2) - 2 : Math.min(iw - 2, 6 + Math.floor(R() * 4)), d = Math.min(ih - 2, 6 + Math.floor(R() * 4));
        const x = two ? ix0 + 1 + k * (Math.floor(iw / 2)) : ix0 + 1 + Math.floor(R() * (iw - w - 1)), y = iy0 + 1 + Math.floor(R() * Math.max(1, ih - d - 1));
        const tall = dist === 'Brickell' ? 10 + Math.floor(R() * 16) : 7 + Math.floor(R() * 20);
        for (let j = y; j < y + d; j++) for (let i = x; i < x + w; i++) set(i, j, T.SIDEWALK);
        addB({ x, y, w, d, floors: tall, style: 'glass', color: ['bleu', 'vert', 'or', 'gris', 'turquoise'][Math.floor(R() * 5)], crown: R() < .4 });
      }
      for (let k = 0; k < 6; k++) { const x = ix0 + Math.floor(R() * iw), y = iy0 + Math.floor(R() * ih); if (at(x, y) === T.PLAZA) palms.push({ x: x + .5, y: y + .5, s: .9 + R() * .4 }); }
      continue;
    }
    if (dist === 'Neon District') {
      let x = ix0;
      while (x <= ix1 - 3) {
        const w = Math.min(ix1 - x + 1, 4 + Math.floor(R() * 4)); if (w < 3) break;
        addB({ x, y: iy0, w, d: Math.min(ih, 5 + Math.floor(R() * 3)), floors: 2 + Math.floor(R() * 4), style: 'neon', color: ['noir', 'violet', 'bordeaux', 'gris'][Math.floor(R() * 4)], sign: true });
        x += w + 1;
      }
      // seconde rangée côté sud
      let x2 = ix0;
      while (x2 <= ix1 - 3) {
        const w = Math.min(ix1 - x2 + 1, 4 + Math.floor(R() * 4)); if (w < 3) break; const d = 4;
        if (lotFree(x2, iy1 - d + 1, w, d)) addB({ x: x2, y: iy1 - d + 1, w, d, floors: 2 + Math.floor(R() * 3), style: 'neon', color: ['noir', 'violet', 'bordeaux', 'gris'][Math.floor(R() * 4)], sign: R() < .6 });
        x2 += w + 1;
      }
      continue;
    }
    // Little Havana / South District : petites maisons colorées avec jardins
    fill(ix0, iy0, ix1, iy1, T.GRASS);
    for (let y = iy0; y <= iy1 - 2; y += 5) for (let x = ix0; x <= ix1 - 2; x += 5) {
      const w = Math.min(4, ix1 - x + 1), d = Math.min(4, iy1 - y + 1); if (w < 3 || d < 3) continue;
      for (let j = y; j < y + d; j++) for (let i = x; i < x + w; i++) set(i, j, T.SIDEWALK);
      addB({ x, y, w, d, floors: 1 + (R() < .35 ? 1 : 0), style: 'house', color: PASTEL[Math.floor(R() * PASTEL.length)], roof: R() < .5 });
      if (R() < .6) palms.push({ x: x + w + .5, y: y + .5, s: .7 + R() * .3 });
    }
  }

  // villas sur les îles de luxe, palmiers sur les petites îles
  for (const i of islands) {
    if (i.kind === 'villas') {
      for (const [dx, dy] of [[-4, -4], [1, -4], [-4, 1], [1, 1]]) {
        const x = i.cx + dx, y = i.cy + dy;
        addB({ x, y, w: 3, d: 3, floors: 1 + (R() < .5 ? 1 : 0), style: 'villa', color: 'blanc' });
        set(x + 3, y + 1, T.POOL); set(x + 3, y + 2, T.POOL);
      }
    }
    for (let k = 0; k < i.r * 3; k++) { const a = R() * 6.28, r = R() * (i.r - .5); const x = Math.round(i.cx + Math.cos(a) * r), y = Math.round(i.cy + Math.sin(a) * r); if (at(x, y) === T.GRASS || at(x, y) === T.SAND) palms.push({ x: x + .5, y: y + .5, s: .8 + R() * .4 }); }
  }
  // Vice Marina : entrepôts et conteneurs
  addB({ x: 112, y: 142, w: 6, d: 5, floors: 2, style: 'warehouse', color: 'gris' });
  addB({ x: 120, y: 142, w: 7, d: 5, floors: 2, style: 'warehouse', color: 'bleu' });
  for (let k = 0; k < 14; k++) { const x = 112 + (k % 7) * 2, y = 150 + Math.floor(k / 7) * 3; addB({ x, y, w: 2, d: 1, floors: k % 3 === 0 ? 2 : 1, style: 'container', color: ['rouge', 'bleu', 'vert', 'orange', 'jaune'][k % 5], low: true }); }

  // palmiers de la plage et d'Ocean Drive, lampadaires le long des routes
  for (let y = 4; y < H - 4; y += 5) { palms.push({ x: 164.5, y: y + .5, s: 1 + R() * .3 }); if (R() < .4) palms.push({ x: 170 + R() * 8, y: y + R(), s: .9 + R() * .4 }); }
  for (let y = 6; y < H - 6; y += 7) props.push({ type: 'parasol', x: 172 + Math.floor(R() * 6), y, c: ['rouge', 'bleu', 'jaune', 'menthe'][Math.floor(R() * 4)] });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (at(x, y) !== T.SIDEWALK && at(x, y) !== T.PLAZA) continue;
    const nearRoad = at(x + 1, y) === T.ROAD || at(x - 1, y) === T.ROAD || at(x, y + 1) === T.ROAD || at(x, y - 1) === T.ROAD;
    if (nearRoad && (x * 7 + y * 13) % 9 === 0) lamps.push({ x: x + .5, y: y + .5 });
    else if (nearRoad && x >= 132 && (x * 3 + y * 5) % 17 === 0) palms.push({ x: x + .5, y: y + .5, s: .9 + R() * .3 });
  }

  // --- navigation ---
  const nav = new NavGrid(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = g[y * W + x]; if (t === T.WATER || t === T.LOT || t === T.POOL) nav.block(x, y); }
  for (const p of palms) nav.block(Math.floor(p.x), Math.floor(p.y));

  const spawn = { x: 158, y: 89 };  // Ocean Drive, au croisement du pont central
  return { W, H, ground: g, buildings, palms, lamps, props, nav, islands, spawn, at };
}
