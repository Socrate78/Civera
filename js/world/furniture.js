// Catalogue de mobilier.
// Chaque type déclare : taille au sol (w×d), hauteur d'affichage, si on peut le traverser,
// une interaction éventuelle et un dessin provisoire. Si manifest.furniture[type] fournit une image
// (pixel art final), elle est utilisée à la place du dessin, avec son point d'ancrage.
import { P, box, poly, shade, isoEllipse, cylinder, rng } from './paint.js';

const GOLD = '#d9a944', GOLD_D = '#9a6d1e', RED = '#9c1a2a', MARBLE = '#e9e4df';

function goldFeet(ctx, x, y, w, d) {
  for (const [fx, fy] of [[x + .12, y + d - .12], [x + w - .12, y + d - .12], [x + w - .12, y + .12]]) {
    const p = P(fx, fy, 0); ctx.fillStyle = GOLD; ctx.fillRect(p.x - 2, p.y - 7, 4, 7);
  }
}

function softShadow(ctx, x, y, w, d) {
  ctx.save(); ctx.globalAlpha = .28;
  poly(ctx, [P(x - .08, y + .05), P(x + w + .05, y - .08), P(x + w + .12, y + d + .1), P(x + .05, y + d + .14)], '#05060a');
  ctx.restore();
}

// Canapé capitonné en velours. back : côté du dossier ('north' = y-, 'south' = y+, 'west' = x-, 'east' = x+).
function sofa(ctx, f) {
  const { x, y, w, d } = f, back = f.back || 'north', col = f.color || RED, t = .26;
  softShadow(ctx, x, y, w, d);
  const parts = [];
  parts.push({ b: [x, y, w, d, 22, 4], c: col, kind: 'seat' });
  if (back === 'north') parts.push({ b: [x, y, w, t, 50, 4], c: shade(col, .9) });
  if (back === 'south') parts.push({ b: [x, y + d - t, w, t, 50, 4], c: shade(col, .9) });
  if (back === 'west') parts.push({ b: [x, y, t, d, 50, 4], c: shade(col, .9) });
  if (back === 'east') parts.push({ b: [x + w - t, y, t, d, 50, 4], c: shade(col, .9) });
  if (back === 'north' || back === 'south') { parts.push({ b: [x, y, .2, d, 34, 4], c: col }); parts.push({ b: [x + w - .2, y, .2, d, 34, 4], c: col }); }
  else { parts.push({ b: [x, y, w, .2, 34, 4], c: col }); parts.push({ b: [x, y + d - .2, w, .2, 34, 4], c: col }); }
  parts.sort((a, b) => (a.b[0] + a.b[2] / 2 + a.b[1] + a.b[3] / 2) - (b.b[0] + b.b[2] / 2 + b.b[1] + b.b[3] / 2));
  for (const p of parts) {
    const [bx, by, bw, bd, bh, z] = p.b;
    box(ctx, bx, by, bw, bd, bh, z, p.c, { top: shade(p.c, 1.25), right: shade(p.c, .62), edge: shade(p.c, .45) });
    if (p.kind === 'seat') { // coussins
      const n = Math.max(2, Math.round(Math.max(w, d)));
      for (let i = 1; i < n; i++) {
        const a = (back === 'north' || back === 'south') ? P(x + i * w / n, y + .05, 26) : P(x + .05, y + i * d / n, 26);
        const b = (back === 'north' || back === 'south') ? P(x + i * w / n, y + d - .05, 26) : P(x + w - .05, y + i * d / n, 26);
        ctx.strokeStyle = shade(col, .55); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
  }
  // capitons du dossier
  ctx.fillStyle = shade(col, .5);
  const r = rng(x * 31 + y * 7);
  for (let i = 0; i < 10 * Math.max(w, d); i++) {
    let p;
    if (back === 'north') p = P(x + .1 + r() * (w - .2), y + t, 22 + 6 + r() * 22);
    else if (back === 'west') p = P(x + t, y + .1 + r() * (d - .2), 28 + r() * 22);
    else continue;
    ctx.fillRect(p.x, p.y, 2, 2);
  }
  goldFeet(ctx, x, y, w, d);
}

function coffeeTable(ctx, f) {
  const { x, y, w, d } = f;
  softShadow(ctx, x + .1, y + .1, w - .2, d - .2);
  box(ctx, x + .08, y + .08, w - .16, d - .16, 4, 22, '#1d1a1f', { top: '#2b2730', trim: GOLD, trimW: 2.5 });
  for (const [fx, fy] of [[x + .15, y + d - .15], [x + w - .15, y + d - .15], [x + w - .15, y + .15]]) {
    const p = P(fx, fy, 0); ctx.fillStyle = GOLD; ctx.fillRect(p.x - 2, p.y - 22, 4, 22);
  }
  // reflets du plateau verre fumé
  ctx.save(); ctx.globalAlpha = .25; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  const a = P(x + .3, y + .25, 26), b = P(x + .7, y + .25, 26); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x + 10, b.y - 4); ctx.stroke(); ctx.restore();
  // bougie et coupe de fruits
  const c = P(x + w / 2, y + d / 2, 26);
  ctx.fillStyle = '#c48a2a'; ctx.beginPath(); ctx.ellipse(c.x, c.y, 13, 6, 0, 0, Math.PI * 2); ctx.fill();
  for (const [dx, dy, col] of [[-5, -4, '#e0402f'], [3, -5, '#f0c23a'], [0, -8, '#6db33f'], [6, -2, '#e0402f']]) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(c.x + dx, c.y + dy, 3.4, 0, 7); ctx.fill(); }
}

function plant(ctx, f) {
  const cx = f.x + .5, cy = f.y + .5, big = f.size || 1;
  isoEllipse(ctx, cx, cy, .36, 0, 'rgba(5,6,10,.3)');
  box(ctx, cx - .26, cy - .26, .52, .52, 40 * big, 0, '#2a2a30', { top: '#3a3a42', trim: GOLD, trimW: 2 });
  const top = P(cx, cy, 40 * big + 4);
  ctx.fillStyle = '#3b2a1c'; ctx.beginPath(); ctx.ellipse(top.x, top.y + 2, 17, 7, 0, 0, 7); ctx.fill();
  const r = rng(f.x * 13 + f.y * 101);
  const greens = ['#1f6b34', '#2c8a43', '#3da552', '#58bf62', '#2a7a3c'];
  for (let i = 0; i < 16; i++) {
    const ang = -Math.PI / 2 + (r() - .5) * 2.9, len = (34 + r() * 30) * big;
    const ex = top.x + Math.cos(ang) * len, ey = top.y - 10 + Math.sin(ang) * len * .75;
    const mx = top.x + Math.cos(ang) * len * .5, my = top.y - 26 * big + Math.sin(ang) * len * .3;
    ctx.strokeStyle = greens[(r() * greens.length) | 0]; ctx.lineWidth = 7 * big; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
    ctx.strokeStyle = 'rgba(190,240,160,.35)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(top.x, top.y - 1); ctx.quadraticCurveTo(mx, my - 2, ex, ey - 1); ctx.stroke();
  }
}

function lamp(ctx, f) {
  const cx = f.x + .5, cy = f.y + .5, b = P(cx, cy, 0);
  isoEllipse(ctx, cx, cy, .25, 0, 'rgba(5,6,10,.3)');
  ctx.fillStyle = '#16151a'; ctx.beginPath(); ctx.ellipse(b.x, b.y - 2, 12, 5, 0, 0, 7); ctx.fill();
  const g = ctx.createLinearGradient(b.x - 3, 0, b.x + 3, 0); g.addColorStop(0, '#f3d27a'); g.addColorStop(1, GOLD_D);
  ctx.fillStyle = g; ctx.fillRect(b.x - 2.5, b.y - 112, 5, 110);
  const sh = ctx.createLinearGradient(b.x - 20, 0, b.x + 20, 0); sh.addColorStop(0, '#fff3cf'); sh.addColorStop(1, '#e0b766');
  ctx.fillStyle = sh; ctx.beginPath(); ctx.moveTo(b.x - 13, b.y - 140); ctx.lineTo(b.x + 13, b.y - 140); ctx.lineTo(b.x + 21, b.y - 110); ctx.lineTo(b.x - 21, b.y - 110); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
}

function fountain(ctx, f) {
  const cx = f.x + f.w / 2, cy = f.y + f.d / 2;
  isoEllipse(ctx, cx, cy, 1.12, 0, 'rgba(5,6,10,.35)');
  cylinder(ctx, cx, cy, 1.02, 22, 0, '#bfb8b6', '#d9d3cf');
  // bassin d'eau
  const w = P(cx, cy, 22), rx = .9 * 96 / Math.SQRT2, ry = .9 * 48 / Math.SQRT2;
  const wg = ctx.createRadialGradient(w.x, w.y, 4, w.x, w.y, rx);
  wg.addColorStop(0, '#9ff3ff'); wg.addColorStop(.6, '#2aa7d6'); wg.addColorStop(1, '#0f4f7a');
  ctx.fillStyle = wg; ctx.beginPath(); ctx.ellipse(w.x, w.y, rx, ry, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(w.x, w.y - 1, rx + 6, ry + 3, 0, 0, 7); ctx.stroke();
  cylinder(ctx, cx, cy, .16, 38, 20, '#c9c2bf');
  cylinder(ctx, cx, cy, .48, 8, 56, '#bfb8b6', '#7fd8f0');
  cylinder(ctx, cx, cy, .1, 22, 62, '#c9c2bf');
  cylinder(ctx, cx, cy, .26, 6, 82, '#bfb8b6', '#9ff3ff');
  // anneau lumineux doré au pied
  ctx.save(); ctx.shadowColor = '#ffd36b'; ctx.shadowBlur = 14; ctx.strokeStyle = '#ffd36b'; ctx.lineWidth = 2.5;
  const fl = P(cx, cy, 3); ctx.beginPath(); ctx.ellipse(fl.x, fl.y, 1.06 * 96 / Math.SQRT2, 1.06 * 48 / Math.SQRT2, 0, 0, Math.PI); ctx.stroke(); ctx.restore();
}

function reception(ctx, f) {
  const { x, y, w, d } = f;
  softShadow(ctx, x, y, w, d);
  box(ctx, x, y, w, d, 54, 0, '#1b1a20', { top: MARBLE, right: '#141318', edge: '#0d0c10' });
  // bandeau de marbre et liseré or
  box(ctx, x - .04, y - .04, w + .08, d + .08, 8, 54, '#f2eeea', { top: '#fbf8f5', right: '#cfc8c2', trim: GOLD, trimW: 2 });
  for (let i = 0; i <= w; i += 1) { const a = P(x + i, y + d, 6), b = P(x + i, y + d, 50); ctx.strokeStyle = GOLD_D; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  // sonnette, écran, présentoir
  const bell = P(x + .5, y + .5, 64); ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(bell.x, bell.y - 3, 5, Math.PI, 0); ctx.fill(); ctx.fillRect(bell.x - 7, bell.y - 3, 14, 2);
  const scr = P(x + 1.6, y + .45, 62); ctx.fillStyle = '#e8edf2'; ctx.fillRect(scr.x - 10, scr.y - 22, 20, 15); ctx.fillStyle = '#5c86b0'; ctx.fillRect(scr.x - 8, scr.y - 20, 16, 11);
  const bx = P(x + 2.5, y + .5, 62); ctx.fillStyle = '#2b3c66'; ctx.fillRect(bx.x - 9, bx.y - 12, 18, 12); ctx.fillStyle = '#ffd36b'; ctx.fillRect(bx.x - 6, bx.y - 9, 12, 2);
}

function cafeCounter(ctx, f) {
  const { x, y, w, d } = f;
  softShadow(ctx, x, y, w, d);
  box(ctx, x, y, w, d, 50, 0, '#4a2d1f', { top: '#2d1b13', right: '#3a2318', trim: GOLD, trimW: 2 });
  // vitrine réfrigérée
  box(ctx, x + .1, y + .2, w - .2, d - .4, 22, 50, 'rgba(190,230,255,.28)', { top: 'rgba(220,245,255,.35)', right: 'rgba(150,200,230,.3)', edge: 'rgba(255,255,255,.5)' });
  const r = rng(77), cols = ['#f3c7d3', '#7a4a2c', '#f5e1b8', '#d24a5a', '#fff', '#b58b5a'];
  for (let i = 0; i < 18; i++) { const p = P(x + .2 + r() * (w - .4), y + .3 + r() * (d - .6), 54); ctx.fillStyle = cols[(r() * cols.length) | 0]; ctx.beginPath(); ctx.ellipse(p.x, p.y, 5, 3.5, 0, 0, 7); ctx.fill(); }
  // machine à café
  box(ctx, x + .15, y + d - .6, .5, .45, 26, 50, '#c9ccd2', { top: '#e3e6ea' });
}

function shelf(ctx, f) {
  const { x, y, w, d } = f;
  box(ctx, x, y, w, d, 120, 0, '#3a2318', { top: '#4a2d1f', right: '#2a180f', trim: GOLD, trimW: 2 });
  const r = rng(5), cols = ['#f3c7d3', '#f5e1b8', '#d24a5a', '#ffd36b', '#9ad0ff', '#e3e3e3'];
  for (let s = 0; s < 4; s++) {
    const z = 18 + s * 26;
    const a = P(x + w, y, z), b = P(x + w, y + d, z); ctx.strokeStyle = GOLD_D; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    for (let i = 0; i < 7; i++) { const p = P(x + w, y + .12 + i * (d - .24) / 6, z + 2); ctx.fillStyle = cols[(r() * cols.length) | 0]; ctx.fillRect(p.x - 3, p.y - 12 - r() * 6, 6, 12); }
  }
}

function stanchions(ctx, f) {
  const { x, y, d } = f, posts = [];
  for (let i = 0; i <= d; i++) posts.push(P(x + .5, y + i * (d - .3) / d + .15, 0));
  ctx.strokeStyle = '#a3142a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (let i = 0; i < posts.length - 1; i++) { const a = posts[i], b = posts[i + 1]; ctx.beginPath(); ctx.moveTo(a.x, a.y - 40); ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 - 26, b.x, b.y - 40); ctx.stroke(); }
  for (const p of posts) { ctx.fillStyle = '#16151a'; ctx.beginPath(); ctx.ellipse(p.x, p.y - 1, 8, 3.5, 0, 0, 7); ctx.fill(); const g = ctx.createLinearGradient(p.x - 3, 0, p.x + 3, 0); g.addColorStop(0, '#ffe08a'); g.addColorStop(1, GOLD_D); ctx.fillStyle = g; ctx.fillRect(p.x - 2.5, p.y - 44, 5, 43); ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.arc(p.x, p.y - 46, 4.5, 0, 7); ctx.fill(); }
}

function cafeTable(ctx, f) {
  const cx = f.x + .5, cy = f.y + .5;
  isoEllipse(ctx, cx, cy, .35, 0, 'rgba(5,6,10,.28)');
  cylinder(ctx, cx, cy, .06, 30, 0, '#c9a24a');
  cylinder(ctx, cx, cy, .36, 4, 30, '#efe9e4', '#fbf8f5');
  const c = P(cx + .05, cy, 36); ctx.fillStyle = '#fff'; ctx.fillRect(c.x - 4, c.y - 7, 8, 7); ctx.fillStyle = '#6b3b22'; ctx.fillRect(c.x - 3, c.y - 7, 6, 2);
}

export const FURNITURE = {
  sofa: { w: 2, d: 1, height: 70, draw: sofa, seat: true, label: 'Canapé en velours' },
  sofa3: { w: 3, d: 1, height: 70, draw: sofa, seat: true, label: 'Grand canapé' },
  coffee_table: { w: 2, d: 1, height: 50, draw: coffeeTable, label: 'Table basse dorée' },
  plant: { w: 1, d: 1, height: 130, draw: plant, label: 'Palmier en pot' },
  lamp: { w: 1, d: 1, height: 150, draw: lamp, label: 'Lampadaire doré' },
  fountain: { w: 2, d: 2, height: 110, draw: fountain, label: 'Fontaine', interact: 'wish' },
  reception: { w: 3, d: 1, height: 90, draw: reception, label: 'Réception' },
  cafe_counter: { w: 1, d: 3, height: 90, draw: cafeCounter, label: 'Comptoir du café' },
  shelf: { w: 1, d: 2, height: 140, draw: shelf, label: 'Étagère pâtisseries' },
  stanchions: { w: 1, d: 3, height: 60, draw: stanchions, label: 'Cordons VIP' },
  cafe_table: { w: 1, d: 1, height: 50, draw: cafeTable, label: 'Guéridon' }
};
