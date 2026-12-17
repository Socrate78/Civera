// Quartier extérieur « Centre-ville » : routes, trottoirs, parc, immeubles avec portes.
// La ville est pensée par quartiers : chaque quartier est une pièce extérieure reliée aux autres par ses bords
// (à venir). Les bâtiments mènent vers des intérieurs (pièces) ou des menus (agence, concession, résidence).
import { P, box, poly, shade, rng, cylinder, isoEllipse } from './paint.js';
import { FURNITURE } from './furniture.js';
import { drawVehicle, CAR_COLORS } from './vehicles.js';
import { toScreen } from '../core/iso.js';

// ---------- Dessin sur une façade ----------
function faceT(ctx, face, x, y, z) {
  const p = P(x, y, z), o = ctx.__origin || { x: 0, y: 0 };
  if (face === 'south') ctx.setTransform(0.894, 0.447, 0, 1, p.x - o.x, p.y - o.y);
  else ctx.setTransform(0.894, -0.447, 0, 1, p.x - o.x, p.y - o.y);
}
function faceReset(ctx) { const o = ctx.__origin || { x: 0, y: 0 }; ctx.setTransform(1, 0, 0, 1, -o.x, -o.y); }
// Rectangle sur une façade : u0..u1 en cases le long de la façade (de gauche à droite à l'écran), z0..z1 en px.
function faceRect(ctx, f, face, u0, u1, z0, z1, fill, stroke) {
  const { x, y, w, d } = f;
  const pt = face === 'south' ? (u, z) => P(x + u, y + d, z) : (u, z) => P(x + w, y + d - u, z);
  poly(ctx, [pt(u0, z0), pt(u1, z0), pt(u1, z1), pt(u0, z1)], fill, stroke, 1.2);
}

const STYLES = {
  hotel: { col: '#2b2130', win: '#ffd27a', ground: '#1b1419', trim: '#d9a944', glass: '#4a3a2a' },
  gun: { col: '#6a3227', win: '#ffb36b', ground: '#1c1d22', trim: '#c0392b', glass: '#2a2b31' },
  realty: { col: '#2f5f7a', win: '#bfe6ff', ground: '#e9ecef', trim: '#ffffff', glass: '#7fb6d6' },
  residence: { col: '#d8c7a8', win: '#ffe2a8', ground: '#8a7a62', trim: '#ffffff', glass: '#5a4a3a' },
  dealer: { col: '#e9ecef', win: '#bfe6ff', ground: '#2a2d33', trim: '#1f4f9a', glass: '#9fd0ee' },
  shop: { col: '#5a6b7a', win: '#ffe2a8', ground: '#3a3b40', trim: '#ffffff', glass: '#6a8aa0' }
};

function building(ctx, f) {
  const S = STYLES[f.style] || STYLES.shop, { x, y, w, d } = f, h = f.h || 180, front = f.front || 'south';
  // ombre portée
  ctx.save(); ctx.globalAlpha = .3; poly(ctx, [P(x, y + d), P(x + w, y + d), P(x + w + .6, y + d + .5), P(x + .6, y + d + .5)], '#000'); ctx.restore();
  box(ctx, x, y, w, d, h, 0, S.col, { top: shade(S.col, .8), right: shade(S.col, .72), edge: shade(S.col, .45) });
  box(ctx, x - .04, y - .04, w + .08, d + .08, 8, h, shade(S.col, .6), { top: shade(S.col, .5), trim: S.trim, trimW: 2 });
  const r = rng(x * 31 + y * 17);
  // fenêtres des étages sur les deux faces visibles
  for (const face of ['south', 'east']) {
    const len = face === 'south' ? w : d;
    const z0 = f.sign && face === front ? 124 : 66;
    for (let z = z0; z < h - 18; z += 26) for (let u = .25; u < len - .2; u += .5) {
      const lit = r() > .35;
      faceRect(ctx, f, face, u, u + .28, z, z + 15, lit ? S.win : '#1a1f29', shade(S.col, .5));
    }
    // rez-de-chaussée vitré
    faceRect(ctx, f, face, .1, len - .1, 6, 50, S.ground);
    if (face === front || f.style === 'dealer') for (let u = .2; u < len - .2; u += .6) faceRect(ctx, f, face, u, u + .5, 12, 46, S.glass, shade(S.trim, .8));
  }
  // porte
  const du = f.doorU ?? (front === 'south' ? w / 2 : d / 2);
  faceRect(ctx, f, front, du - .35, du + .35, 0, 56, '#120d14', S.trim);
  faceRect(ctx, f, front, du - .3, du - .02, 3, 52, shade(S.glass, 1.2)); faceRect(ctx, f, front, du + .02, du + .3, 3, 52, shade(S.glass, 1.2));
  // auvent
  faceRect(ctx, f, front, du - .6, du + .6, 58, 64, S.trim);
  // enseigne lumineuse
  if (f.sign) {
    const len = front === 'south' ? w : d;
    faceRect(ctx, f, front, .15, len - .15, 70, 116, '#0d0b12', S.trim);
    faceT(ctx, front, front === 'south' ? x + .35 : x + w, front === 'south' ? y + d : y + d - .35, f.sub ? 96 : 102);
    ctx.font = '900 ' + (f.signSize || 26) + 'px ' + (f.style === 'hotel' ? 'Georgia, serif' : 'Impact, "Arial Black", sans-serif');
    ctx.shadowColor = f.glow || S.trim; ctx.shadowBlur = 16; ctx.fillStyle = f.signColor || '#fff4d6';
    ctx.fillText(f.sign, 0, 0);
    if (f.sub) { ctx.font = '700 10px Inter, sans-serif'; ctx.fillText(f.sub, 2, 14); }
    ctx.shadowBlur = 0; faceReset(ctx);
  }
}

function tree(ctx, f) {
  const cx = f.x + .5, cy = f.y + .5;
  isoEllipse(ctx, cx, cy, .55, 0, 'rgba(0,0,0,.28)');
  cylinder(ctx, cx, cy, .08, 50, 0, '#5a3a22');
  const t = P(cx, cy, 70), r = rng(f.x * 3 + f.y * 11), greens = ['#1f5f2f', '#2a7a3c', '#3a9a4c', '#4fb05a'];
  for (let i = 0; i < 14; i++) { ctx.fillStyle = greens[i % 4]; ctx.beginPath(); ctx.arc(t.x + (r() - .5) * 54, t.y - 20 + (r() - .5) * 44, 14 + r() * 10, 0, 7); ctx.fill(); }
  ctx.fillStyle = 'rgba(200,255,170,.25)'; ctx.beginPath(); ctx.arc(t.x - 10, t.y - 34, 12, 0, 7); ctx.fill();
}

function streetlamp(ctx, f) {
  const cx = f.x + .5, cy = f.y + .5, b = P(cx, cy, 0);
  isoEllipse(ctx, cx, cy, .15, 0, 'rgba(0,0,0,.3)');
  ctx.fillStyle = '#23252b'; ctx.fillRect(b.x - 2.5, b.y - 140, 5, 140);
  ctx.fillRect(b.x - 2, b.y - 140, 22, 4);
  ctx.fillStyle = '#fff1c4'; ctx.beginPath(); ctx.ellipse(b.x + 20, b.y - 134, 8, 4, 0, 0, 7); ctx.fill();
}

function bench(ctx, f) {
  const { x, y, w, d } = f, back = f.back || 'north', wood = '#8a5a35';
  const along = back === 'north' || back === 'south';
  for (const t of [.1, .9]) { const p = along ? P(x + w * t, y + d / 2, 0) : P(x + w / 2, y + d * t, 0); ctx.fillStyle = '#2a2b30'; ctx.fillRect(p.x - 2, p.y - 18, 4, 18); }
  const seat = along ? [x, y + .3, w, .4] : [x + .3, y, .4, d];
  box(ctx, seat[0], seat[1], seat[2], seat[3], 4, 16, wood, { top: shade(wood, 1.2) });
  const bk = { north: [x, y + .2, w, .08], south: [x, y + .72, w, .08], west: [x + .2, y, .08, d], east: [x + .72, y, .08, d] }[back];
  box(ctx, bk[0], bk[1], bk[2], bk[3], 22, 20, wood, { top: shade(wood, 1.2) });
}

function hydrant(ctx, f) { const cx = f.x + .5, cy = f.y + .5; isoEllipse(ctx, cx, cy, .14, 0, 'rgba(0,0,0,.3)'); cylinder(ctx, cx, cy, .1, 24, 0, '#c0392b', '#e05040'); }

function parkedCar(ctx, f) {
  const s = toScreen(f.x, f.y);
  ctx.save(); ctx.translate(s.x, s.y); drawVehicle(ctx, f.model || 'berline', CAR_COLORS[f.color] || f.color || '#7d838c', f.dir || 'xp'); ctx.restore();
}

function planter(ctx, f) {
  const { x, y, w, d } = f;
  box(ctx, x + .05, y + .05, w - .1, d - .1, 14, 0, '#9a9ca3', { top: '#4f9a45' });
  const r = rng(x + y * 7); for (let i = 0; i < 6 * w * d; i++) { const p = P(x + .15 + r() * (w - .3), y + .15 + r() * (d - .3), 14); ctx.fillStyle = ['#e85a7a', '#ffd36b', '#ffffff', '#5fb052'][i % 4]; ctx.beginPath(); ctx.arc(p.x, p.y - 3, 3, 0, 7); ctx.fill(); }
}

Object.assign(FURNITURE, {
  building: { w: 1, d: 1, height: 320, draw: building, big: true, label: 'Bâtiment' },
  tree: { w: 1, d: 1, height: 140, draw: tree, label: 'Arbre', price: 150, cat: 'Jardin' },
  streetlamp: { w: 1, d: 1, height: 160, draw: streetlamp, label: 'Lampadaire de rue' },
  bench: { w: 2, d: 1, height: 60, draw: bench, seat: true, label: 'Banc public', price: 80, cat: 'Jardin' },
  hydrant: { w: 1, d: 1, height: 40, draw: hydrant, label: 'Borne incendie' },
  parked_car: { w: 1, d: 1, height: 90, draw: parkedCar, label: 'Voiture garée' },
  planter: { w: 2, d: 1, height: 40, draw: planter, label: 'Jardinière', price: 70, cat: 'Jardin' }
});

// ---------- Sol du quartier ----------
export const ROAD = { rows: [9, 10], cols: [12, 13] };
export function isRoad(x, y) { return ROAD.rows.includes(y) || ROAD.cols.includes(x); }

function paintCity(ctx, room, pass) {
  const { w, h } = room;
  if (pass === 'walls') {
    // ligne d'horizon lointaine derrière le quartier
    const R = rng(3);
    for (const wall of ['R', 'L']) {
      const len = wall === 'R' ? w : h;
      let u = 0;
      while (u < len) {
        const bw = .8 + R() * 1.6, bh = 120 + R() * 220, ue = Math.min(len, u + bw);
        const pt = (uu, v) => wall === 'R' ? P(uu, -1.2, v) : P(-1.2, uu, v);
        poly(ctx, [pt(u, 0), pt(ue, 0), pt(ue, bh), pt(u, bh)], R() > .5 ? '#141022' : '#1a1430');
        for (let v = 12; v < bh - 8; v += 12) for (let k = u + .15; k < ue - .1; k += .3) if (R() > .62) { const a = pt(k, v), b = pt(k + .1, v + 5); ctx.fillStyle = R() > .25 ? '#ffd27a' : '#ff9ad0'; ctx.fillRect(a.x, b.y, 3, 4); }
        u = ue + .05;
      }
    }
    return;
  }
  // routes
  const asph = (x0, y0, x1, y1) => poly(ctx, [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], '#2b2d33');
  asph(0, 9, w, 11); asph(12, 0, 14, h);
  // bordures
  ctx.strokeStyle = '#c9cbd1'; ctx.lineWidth = 2;
  const line = (a, b) => { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); };
  line(P(0, 9), P(12, 9)); line(P(14, 9), P(w, 9)); line(P(0, 11), P(12, 11)); line(P(14, 11), P(w, 11));
  line(P(12, 0), P(12, 9)); line(P(14, 0), P(14, 9)); line(P(12, 11), P(12, h)); line(P(14, 11), P(14, h));
  // marquages au sol
  ctx.strokeStyle = '#f2f2f2'; ctx.lineWidth = 2;
  for (let x = .3; x < w; x += 1) if (x < 11.5 || x > 14.5) line(P(x, 10), P(x + .5, 10));
  for (let y = .3; y < h; y += 1) if (y < 8.5 || y > 11.5) line(P(13, y), P(13, y + .5));
  // passages piétons
  ctx.fillStyle = 'rgba(240,240,240,.85)';
  for (let k = 0; k < 5; k++) { poly(ctx, [P(11.1, 9.1 + k * .38), P(11.85, 9.1 + k * .38), P(11.85, 9.3 + k * .38), P(11.1, 9.3 + k * .38)], '#f0f0f0'); poly(ctx, [P(14.15, 9.1 + k * .38), P(14.9, 9.1 + k * .38), P(14.9, 9.3 + k * .38), P(14.15, 9.3 + k * .38)], '#f0f0f0'); }
  for (let k = 0; k < 5; k++) { poly(ctx, [P(12.1 + k * .38, 8.1), P(12.3 + k * .38, 8.1), P(12.3 + k * .38, 8.85), P(12.1 + k * .38, 8.85)], '#f0f0f0'); poly(ctx, [P(12.1 + k * .38, 11.15), P(12.3 + k * .38, 11.15), P(12.3 + k * .38, 11.9), P(12.1 + k * .38, 11.9)], '#f0f0f0'); }
  // parc
  poly(ctx, [P(7.6, 12.6), P(11, 12.6), P(11, h - .4), P(7.6, h - .4)], '#3f8a3a', '#2f6a2c', 2);
  const r = rng(77); for (let i = 0; i < 420; i++) { const p = P(7.7 + r() * 3.2, 12.7 + r() * (h - 13.2)); ctx.fillStyle = ['#5fb052', '#3f8a3a', '#6cc15c'][i % 3]; ctx.fillRect(p.x, p.y - 3, 2, 3); }
  // flaques de lumière des lampadaires
  for (const [x, y] of LAMPS) { const p = P(x + .5, y + .5); const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 70); g.addColorStop(0, 'rgba(255,214,140,.35)'); g.addColorStop(1, 'rgba(255,214,140,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(p.x, p.y, 80, 40, 0, 0, 7); ctx.fill(); }
}

const LAMPS = [[3, 8], [9, 8], [16, 8], [23, 8], [11, 3], [14, 5], [11, 16], [14, 13], [14, 20], [19, 11], [24, 11], [5, 11]];

export const CITY = {
  name: 'Centre-ville', safe: false, outdoor: true,
  w: 26, h: 22, wallH: 360,
  spawn: { x: 11, y: 8 },
  floorKey: 'trottoir', wallKey: 'beton',
  decor: paintCity,
  entries: { lobby: { x: 4, y: 8 }, gunshop: { x: 17, y: 8 }, prop: { x: 8, y: 16 } },
  exits: [
    { x: 4, y: 7, to: 'lobby' }, { x: 17, y: 7, to: 'gunshop' }, { x: 22, y: 7, to: 'panel:realty' },
    { x: 7, y: 16, to: 'panel:homes' }, { x: 19, y: 19, to: 'panel:cars' }
  ],
  furniture: [
    { type: 'building', x: 1, y: 1, w: 7, d: 6, h: 250, style: 'hotel', sign: 'CIVORA HOTEL', signSize: 30, glow: '#ffbf47', signColor: '#ffe39a', doorU: 3.5 },
    { type: 'building', x: 15, y: 2, w: 5, d: 5, h: 150, style: 'gun', sign: 'LE CALIBRE', glow: '#ff2a3a', signColor: '#ff9aa2', sub: 'ARMES · PERMIS', doorU: 2.5 },
    { type: 'building', x: 21, y: 2, w: 4, d: 5, h: 190, style: 'realty', sign: 'AGENCE IMMO', signSize: 20, glow: '#7fd0ff', doorU: 1.5 },
    { type: 'building', x: 1, y: 13, w: 6, d: 7, h: 270, style: 'residence', front: 'east', sign: 'RÉSIDENCE', signSize: 22, glow: '#ffd27a', signColor: '#ffe9b8', doorU: 3.5 },
    { type: 'building', x: 16, y: 14, w: 7, d: 5, h: 120, style: 'dealer', sign: 'CIVORA MOTORS', signSize: 24, glow: '#4a8aff', signColor: '#cfe2ff', doorU: 3.5 },
    ...LAMPS.map(([x, y]) => ({ type: 'streetlamp', x, y })),
    { type: 'tree', x: 8, y: 13 }, { type: 'tree', x: 10, y: 15 }, { type: 'tree', x: 8, y: 19 }, { type: 'tree', x: 10, y: 20 },
    { type: 'bench', x: 8, y: 17, back: 'west', w: 1, d: 2 },
    { type: 'planter', x: 2, y: 8 }, { type: 'planter', x: 5, y: 8 }, { type: 'hydrant', x: 10, y: 8 },
    { type: 'parked_car', x: 3, y: 10, model: 'berline', color: 'gris', dir: 'xp' },
    { type: 'parked_car', x: 22, y: 10, model: 'suv', color: 'blanc', dir: 'xn' },
    { type: 'parked_car', x: 13, y: 15, model: 'taxi', dir: 'yp' },
    { type: 'parked_car', x: 18, y: 20, model: 'coupe', color: 'rouge', dir: 'xp' }
  ],
  npcs: [
    { id: 'agent', name: 'Agent Durand · Police', avatar: 'npc-blanc', x: 15, y: 11, facing: 'west', role: 'police' },
    { id: 'ines', name: 'Inès', avatar: 'npc-beige', x: 9, y: 16, facing: 'south', role: 'wander' }
  ],
  lights: [...LAMPS.map(([x, y]) => [x + .7, y + .5, 135, 1.3, 0xffd889]), [4.5, 7, 120, 2.4, 0xffbf47], [17.5, 7, 110, 2, 0xff2a3a], [19.5, 19, 80, 2.2, 0x4a8aff]]
};
