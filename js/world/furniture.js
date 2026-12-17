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


// ---------- Mobilier d'appartement (orientable sur 4 positions) ----------
const FRONT = { north: 'south', south: 'north', east: 'west', west: 'east' };
// Panneau dessiné sur la face avant visible (sud = +y, est = +x). u0..u1 = fraction de la largeur.
function frontPanel(ctx, f, u0, u1, z0, z1, fill, stroke) {
  const front = FRONT[f.back || 'north'], { x, y, w, d } = f;
  let pts;
  if (front === 'south') pts = [P(x + w * u0, y + d, z0), P(x + w * u1, y + d, z0), P(x + w * u1, y + d, z1), P(x + w * u0, y + d, z1)];
  else if (front === 'east') pts = [P(x + w, y + d * u0, z0), P(x + w, y + d * u1, z0), P(x + w, y + d * u1, z1), P(x + w, y + d * u0, z1)];
  else return false;
  poly(ctx, pts, fill, stroke, 1.2); return true;
}
function backSlab(f, t) {
  const { x, y, w, d } = f, b = f.back || 'north';
  if (b === 'north') return [x, y, w, t]; if (b === 'south') return [x, y + d - t, w, t];
  if (b === 'west') return [x, y, t, d]; return [x + w - t, y, t, d];
}
function painter(ctx, parts) {
  parts.sort((a, b) => (a.b[0] + a.b[2] / 2 + a.b[1] + a.b[3] / 2) - (b.b[0] + b.b[2] / 2 + b.b[1] + b.b[3] / 2));
  for (const p of parts) { const [bx, by, bw, bd, bh, z] = p.b; box(ctx, bx, by, bw, bd, bh, z, p.c, p.o || { edge: shade(p.c, .5) }); }
}

function chair(ctx, f) {
  const { x, y } = f, c = f.color || '#8a5a3a';
  isoEllipse(ctx, x + .5, y + .5, .32, 0, 'rgba(5,6,10,.25)');
  for (const [lx, ly] of [[.22, .78], [.78, .78], [.78, .22]]) { const p = P(x + lx, y + ly, 0); ctx.fillStyle = shade(c, .6); ctx.fillRect(p.x - 2, p.y - 22, 4, 22); }
  const [bx, by, bw, bd] = backSlab({ ...f, x: x + .15, y: y + .15, w: .7, d: .7 }, .12);
  painter(ctx, [{ b: [x + .15, y + .15, .7, .7, 6, 20], c, o: { top: '#c8384a', edge: shade(c, .5) } }, { b: [bx, by, bw, bd, 40, 26], c }]);
}

function armchair(ctx, f) { sofa(ctx, { ...f, color: f.color || '#3b5f8a' }); }

function bed(ctx, f) {
  const { x, y, w, d } = f, back = f.back || 'north';
  softShadow(ctx, x, y, w, d);
  const wood = '#6b4429';
  box(ctx, x, y, w, d, 16, 0, wood, { edge: shade(wood, .5) });
  box(ctx, x + .06, y + .06, w - .12, d - .12, 10, 16, '#f4f1ec', { edge: '#cfc8c0' });
  // couette sur la moitié avant
  const duvet = '#3d5a8c';
  const cover = { north: [x + .04, y + d * .38, w - .08, d * .6], south: [x + .04, y + .02, w - .08, d * .6], west: [x + w * .38, y + .04, w * .6, d - .08], east: [x + .02, y + .04, w * .6, d - .08] }[back];
  box(ctx, cover[0], cover[1], cover[2], cover[3], 6, 24, duvet, { top: shade(duvet, 1.15), edge: shade(duvet, .6) });
  // oreillers + tête de lit
  const pil = { north: [[x + .15, y + .12], [x + w / 2 + .05, y + .12]], south: [[x + .15, y + d - .5], [x + w / 2 + .05, y + d - .5]], west: [[x + .12, y + .15], [x + .12, y + d / 2 + .05]], east: [[x + w - .5, y + .15], [x + w - .5, y + d / 2 + .05]] }[back];
  const pw = back === 'north' || back === 'south' ? [w / 2 - .2, .38] : [.38, d / 2 - .2];
  for (const [px, py] of pil) box(ctx, px, py, pw[0], pw[1], 7, 26, '#ffffff', { top: '#ffffff', right: '#ddd8d0', edge: '#c9c2ba' });
  const [hx, hy, hw, hd] = backSlab(f, .14);
  if (back === 'north' || back === 'west') box(ctx, hx, hy, hw, hd, 58, 0, wood, { top: shade(wood, 1.2), edge: shade(wood, .5) });
  else box(ctx, hx, hy, hw, hd, 58, 0, wood, { top: shade(wood, 1.2), edge: shade(wood, .5) });
}

function diningTable(ctx, f) {
  const { x, y, w, d } = f, c = '#7a4e2e';
  softShadow(ctx, x + .1, y + .1, w - .2, d - .2);
  for (const [lx, ly] of [[x + .12, y + d - .12], [x + w - .12, y + d - .12], [x + w - .12, y + .12]]) { const p = P(lx, ly, 0); ctx.fillStyle = shade(c, .6); ctx.fillRect(p.x - 2.5, p.y - 30, 5, 30); }
  box(ctx, x + .04, y + .04, w - .08, d - .08, 5, 30, c, { top: shade(c, 1.25), edge: shade(c, .5) });
  const m = P(x + w / 2, y + d / 2, 35); ctx.fillStyle = '#f5f0e6'; ctx.beginPath(); ctx.ellipse(m.x, m.y, 9, 4.5, 0, 0, 7); ctx.fill();
}

function wardrobe(ctx, f) {
  const { x, y, w, d } = f, c = '#5a3a25';
  softShadow(ctx, x, y, w, d);
  box(ctx, x, y, w, d, 118, 0, c, { top: shade(c, 1.25), edge: shade(c, .45) });
  frontPanel(ctx, f, .06, .49, 8, 112, shade(c, 1.08), shade(c, .45)); frontPanel(ctx, f, .51, .94, 8, 112, shade(c, 1.08), shade(c, .45));
  frontPanel(ctx, f, .44, .47, 55, 70, '#d9a944'); frontPanel(ctx, f, .53, .56, 55, 70, '#d9a944');
}

function bookshelf(ctx, f) {
  const { x, y, w, d } = f, c = '#4a2f1f';
  box(ctx, x, y, w, d, 110, 0, c, { top: shade(c, 1.25), edge: shade(c, .45) });
  const cols = ['#b33a3a', '#3a6db3', '#e0b43a', '#3a9a5a', '#d9d4cc', '#7a3ab3'], r = rng(x * 7 + y * 3);
  for (let s = 0; s < 4; s++) {
    const z = 8 + s * 26;
    frontPanel(ctx, f, .04, .96, z, z + 2, '#2a180f');
    for (let i = 0; i < 9; i++) { const u = .07 + i * .1; frontPanel(ctx, f, u, u + .07, z + 2, z + 14 + r() * 7, cols[(r() * cols.length) | 0]); }
  }
}

function tv(ctx, f) {
  const { x, y, w, d } = f, c = '#1e1d22';
  softShadow(ctx, x, y, w, d);
  box(ctx, x, y, w, d, 24, 0, '#3a3a40', { top: '#4a4a52', edge: '#111' });
  const [sx, sy, sw, sd] = backSlab({ x: x + .1, y: y + .1, w: w - .2, d: d - .2, back: f.back }, .1);
  box(ctx, sx, sy, sw, sd, 52, 30, c, { edge: '#000' });
  // écran allumé sur la face avant de la dalle
  const g = { ...f, x: sx, y: sy, w: sw, d: sd };
  frontPanel(ctx, g, .05, .95, 34, 78, '#1d4f7a') && frontPanel(ctx, g, .1, .6, 50, 74, 'rgba(120,200,255,.35)');
}

function rug(ctx, f) {
  const { x, y, w, d } = f, c = f.color || '#7a2433';
  poly(ctx, [P(x + .08, y + .08), P(x + w - .08, y + .08), P(x + w - .08, y + d - .08), P(x + .08, y + d - .08)], c, '#d9a944', 2);
  poly(ctx, [P(x + .35, y + .35), P(x + w - .35, y + .35), P(x + w - .35, y + d - .35), P(x + .35, y + d - .35)], null, 'rgba(255,220,160,.5)', 1.5);
}

function fridge(ctx, f) {
  const { x, y, w, d } = f;
  softShadow(ctx, x, y, w, d);
  box(ctx, x + .08, y + .08, w - .16, d - .16, 104, 0, '#dfe3e8', { top: '#f2f4f7', right: '#b9bec6', edge: '#8a9099' });
  const g = { ...f, x: x + .08, y: y + .08, w: w - .16, d: d - .16 };
  frontPanel(ctx, g, .02, .98, 62, 64, '#8a9099'); frontPanel(ctx, g, .8, .86, 70, 96, '#9aa0a8'); frontPanel(ctx, g, .8, .86, 30, 55, '#9aa0a8');
}

function kitchen(ctx, f) {
  const { x, y, w, d } = f, c = '#e9e4dd';
  softShadow(ctx, x, y, w, d);
  box(ctx, x, y, w, d, 48, 0, '#3c4a5a', { top: c, edge: '#222b35' });
  for (let i = 0; i < 3; i++) frontPanel(ctx, f, .03 + i * .33, .31 + i * .33, 6, 42, '#4a5c70', '#222b35');
  const s = P(x + w * .3, y + d * .5, 49); ctx.fillStyle = '#b9bec6'; ctx.beginPath(); ctx.ellipse(s.x, s.y, 16, 8, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#8a9099'; ctx.fillRect(s.x - 2, s.y - 16, 4, 12);
  const h = P(x + w * .75, y + d * .5, 49); ctx.fillStyle = '#222'; ctx.beginPath(); ctx.ellipse(h.x, h.y, 14, 7, 0, 0, 7); ctx.fill();
}

function pool(ctx, f) {
  const { x, y, w, d } = f;
  poly(ctx, [P(x, y), P(x + w, y), P(x + w, y + d), P(x, y + d)], '#e9e4dd', '#bdb6ae', 1.5);
  const a = P(x + .25, y + .25), c = P(x + w - .25, y + d - .25);
  const g = ctx.createLinearGradient(a.x, a.y, c.x, c.y); g.addColorStop(0, '#7fe3ff'); g.addColorStop(1, '#1a86c9');
  poly(ctx, [P(x + .25, y + .25), P(x + w - .25, y + .25), P(x + w - .25, y + d - .25), P(x + .25, y + d - .25)], g, '#ffffff', 2);
  ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 1.5; const r = rng(9);
  for (let i = 0; i < 10; i++) { const p = P(x + .5 + r() * (w - 1), y + .5 + r() * (d - 1)); ctx.beginPath(); ctx.moveTo(p.x - 8, p.y); ctx.quadraticCurveTo(p.x, p.y - 4, p.x + 8, p.y); ctx.stroke(); }
}

function grass(ctx, f) {
  const { x, y, w, d } = f;
  poly(ctx, [P(x, y), P(x + w, y), P(x + w, y + d), P(x, y + d)], '#4f9a45', '#3d7a36', 1);
  const r = rng(x * 5 + y), cols = ['#5fb052', '#3f8a3a', '#6cc15c'];
  for (let i = 0; i < w * d * 14; i++) { const p = P(x + r() * w, y + r() * d); ctx.fillStyle = cols[(r() * 3) | 0]; ctx.fillRect(p.x, p.y - 3, 2, 3); }
}

// Vitrine d'armurerie : comptoir vitré avec armes exposées.
let drawWeaponFn = null;
export function setWeaponPainter(fn) { drawWeaponFn = fn; }
function glassCase(ctx, f) {
  const { x, y, w, d } = f;
  softShadow(ctx, x, y, w, d);
  box(ctx, x, y, w, d, 40, 0, '#1c1d22', { top: '#2a2b31', right: '#141519', trim: '#c0392b', trimW: 2 });
  box(ctx, x + .05, y + .05, w - .1, d - .1, 20, 40, 'rgba(170,220,255,.18)', { top: 'rgba(200,235,255,.22)', right: 'rgba(150,200,230,.2)', edge: 'rgba(255,255,255,.55)' });
  if (drawWeaponFn) {
    const kinds = ['pistol', 'revolver', 'knife', 'taser', 'smg', 'baton'];
    for (let i = 0; i < Math.max(w, d) * 2; i++) {
      const p = w >= d ? P(x + .3 + i * (w - .5) / (w * 2), y + d / 2, 44) : P(x + w / 2, y + .3 + i * (d - .5) / (d * 2), 44);
      ctx.save(); ctx.translate(p.x, p.y); ctx.transform(1, w >= d ? .5 : -.5, 0, 1, 0, 0); drawWeaponFn(ctx, kinds[i % kinds.length], .42); ctx.restore();
    }
  }
}

function weaponRack(ctx, f) { // présentoir vertical d'armes longues
  const { x, y, w, d } = f;
  box(ctx, x, y, w, d, 120, 0, '#2a2b30', { top: '#3a3b42', edge: '#111' });
  if (!drawWeaponFn) return;
  const front = FRONT[f.back || 'north'];
  for (let i = 0; i < 3; i++) {
    const kinds = ['shotgun', 'smg', 'bat'];
    const p = front === 'south' ? P(x + .25 + i * (w - .5) / 2, y + d, 70) : P(x + w, y + .25 + i * (d - .5) / 2, 70);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(-Math.PI / 2 + (front === 'south' ? .15 : -.15)); drawWeaponFn(ctx, kinds[i], .7); ctx.restore();
  }
}

export const FURNITURE = {
  // Lobby
  sofa: { w: 2, d: 1, height: 70, draw: sofa, seat: true, label: 'Canapé velours', price: 250, cat: 'Salon' },
  sofa3: { w: 3, d: 1, height: 70, draw: sofa, seat: true, label: 'Grand canapé', price: 400, cat: 'Salon' },
  coffee_table: { w: 2, d: 1, height: 50, draw: coffeeTable, label: 'Table basse dorée', price: 150, cat: 'Salon' },
  plant: { w: 1, d: 1, height: 130, draw: plant, label: 'Palmier en pot', price: 0, cat: 'Déco' },
  lamp: { w: 1, d: 1, height: 150, draw: lamp, label: 'Lampadaire doré', price: 0, cat: 'Éclairage' },
  fountain: { w: 2, d: 2, height: 110, draw: fountain, label: 'Fontaine', interact: 'wish', gems: 30, cat: 'Premium' },
  reception: { w: 3, d: 1, height: 90, draw: reception, label: 'Réception' },
  cafe_counter: { w: 1, d: 3, height: 90, draw: cafeCounter, label: 'Comptoir du café' },
  shelf: { w: 1, d: 2, height: 140, draw: shelf, label: 'Étagère pâtisseries' },
  stanchions: { w: 1, d: 3, height: 60, draw: stanchions, label: 'Cordons VIP', gems: 8, cat: 'Premium' },
  cafe_table: { w: 1, d: 1, height: 50, draw: cafeTable, label: 'Guéridon', price: 90, cat: 'Salon' },
  // Appartements
  chair: { w: 1, d: 1, height: 70, draw: chair, seat: true, label: 'Chaise', price: 0, cat: 'Cuisine' },
  armchair: { w: 1, d: 1, height: 70, draw: armchair, seat: true, label: 'Fauteuil club', price: 120, cat: 'Salon' },
  bed: { w: 2, d: 3, height: 80, draw: bed, seat: true, label: 'Lit double', price: 0, cat: 'Chambre' },
  dining_table: { w: 2, d: 1, height: 50, draw: diningTable, label: 'Table à manger', price: 0, cat: 'Cuisine' },
  wardrobe: { w: 2, d: 1, height: 130, draw: wardrobe, label: 'Armoire', price: 200, cat: 'Chambre' },
  bookshelf: { w: 2, d: 1, height: 120, draw: bookshelf, label: 'Bibliothèque', price: 180, cat: 'Salon' },
  tv: { w: 2, d: 1, height: 90, draw: tv, label: 'Télévision', price: 600, cat: 'Salon' },
  rug: { w: 2, d: 3, height: 10, draw: rug, walkable: true, label: 'Tapis', price: 40, cat: 'Déco' },
  fridge: { w: 1, d: 1, height: 120, draw: fridge, label: 'Réfrigérateur', price: 350, cat: 'Cuisine' },
  kitchen: { w: 3, d: 1, height: 70, draw: kitchen, label: 'Cuisine équipée', price: 450, cat: 'Cuisine' },
  pool: { w: 4, d: 3, height: 10, draw: pool, label: 'Piscine', gems: 60, cat: 'Premium' },
  grass: { w: 3, d: 3, height: 10, draw: grass, walkable: true, label: 'Carré de pelouse', price: 60, cat: 'Jardin' },
  // Armurerie
  glass_case: { w: 3, d: 1, height: 80, draw: glassCase, label: 'Vitrine d’armes' },
  weapon_rack: { w: 2, d: 1, height: 140, draw: weaponRack, label: 'Présentoir d’armes', price: 900, cat: 'Déco' }
};

export const ORIENTS = ['north', 'east', 'south', 'west'];
// Emprise et orientation effectives selon la rotation (0..3), comme dans Habbo.
export function footprint(f) {
  const def = FURNITURE[f.type];
  let w = f.w || def.w, d = f.d || def.d;
  const rot = f.rot || 0;
  if (rot % 2 && !f.w) [w, d] = [d, w];
  return { w, d, back: f.back || ORIENTS[rot % 4] };
}
