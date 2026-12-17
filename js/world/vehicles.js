// Véhicules : catalogue, dessin isométrique (4 directions) et déplacement sur la route.
import { P, box, shade, isoEllipse } from './paint.js';
import { toScreen, depthOf } from '../core/iso.js';

export const VEHICLES = {
  scooter: { name: 'Scooter Vespetta', price: 2500, len: .9, wid: .32, bodyH: 14, cabH: 0, speed: 5.5, seats: 1, desc: 'Agile et économique.' },
  citadine: { name: 'Citadine Clio-X', price: 9000, len: 1.35, wid: .7, bodyH: 18, cabH: 16, cab: [.18, .82], speed: 6, seats: 4, desc: 'Parfaite pour la ville.' },
  berline: { name: 'Berline Executive', price: 22000, len: 1.75, wid: .74, bodyH: 18, cabH: 16, cab: [.25, .72], speed: 6.8, seats: 4, desc: 'Confort et prestance.' },
  suv: { name: 'SUV Montana', price: 34000, len: 1.8, wid: .8, bodyH: 24, cabH: 20, cab: [.2, .85], speed: 6.4, seats: 5, desc: 'Haut, large, imposant.' },
  coupe: { name: 'Coupé sport GT', price: 58000, len: 1.75, wid: .74, bodyH: 14, cabH: 12, cab: [.32, .7], speed: 8, seats: 2, desc: 'Le plus rapide du concessionnaire.' },
  taxi: { name: 'Taxi Civora', price: 15000, len: 1.7, wid: .74, bodyH: 18, cabH: 16, cab: [.25, .72], speed: 6.5, seats: 4, fixedColor: '#f2c230', desc: 'Pour le futur métier de chauffeur.' }
};
export const CAR_COLORS = { noir: '#1d1e22', blanc: '#e9ecef', rouge: '#b3172a', bleu: '#1f4f9a', gris: '#7d838c', vert: '#1f6b45', orange: '#e0762a' };
export const DIRS = ['xp', 'xn', 'yp', 'yn']; // avant vers +x, -x, +y, -y

// Dessine un véhicule centré sur la case (0,0)–(1,1).
export function drawVehicle(ctx, model, color, dir) {
  const v = VEHICLES[model], col = v.fixedColor || color;
  const alongX = dir === 'xp' || dir === 'xn', fwd = dir === 'xp' || dir === 'yp';
  const L = v.len, W = v.wid, c = .5;
  // emprise : rectangle centré
  const bx = alongX ? c - L / 2 : c - W / 2, by = alongX ? c - W / 2 : c - L / 2, bw = alongX ? L : W, bd = alongX ? W : L;
  isoEllipse(ctx, c, c, Math.max(L, W) * .55, 0, 'rgba(0,0,0,.3)');
  // roues
  const wheels = alongX ? [[bx + .2, by + bd], [bx + bw - .25, by + bd], [bx + bw - .25, by]] : [[bx + bw, by + .2], [bx + bw, by + bd - .25], [bx, by + bd - .25]];
  for (const [wx, wy] of wheels) { const p = P(wx, wy, 6); ctx.fillStyle = '#111'; ctx.beginPath(); ctx.ellipse(p.x, p.y, 7, 6, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#888'; ctx.beginPath(); ctx.ellipse(p.x, p.y, 3, 2.5, 0, 0, 7); ctx.fill(); }
  if (model === 'scooter') {
    box(ctx, bx, by, bw, bd, v.bodyH, 6, col, { edge: shade(col, .5) });
    const h = fwd ? (alongX ? P(bx + bw - .1, c, 34) : P(c, by + bd - .1, 34)) : (alongX ? P(bx + .1, c, 34) : P(c, by + .1, 34));
    ctx.strokeStyle = '#222'; ctx.lineWidth = 2.5; const b = alongX ? P(fwd ? bx + bw - .15 : bx + .15, c, 18) : P(c, fwd ? by + bd - .15 : by + .15, 18);
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(h.x, h.y); ctx.stroke();
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(h.x, h.y, 3, 0, 7); ctx.fill();
    return;
  }
  box(ctx, bx, by, bw, bd, v.bodyH, 6, col, { top: shade(col, 1.2), right: shade(col, .7), edge: shade(col, .45) });
  // habitacle vitré
  const [c0, c1] = v.cab, s0 = fwd ? c0 : 1 - c1, s1 = fwd ? c1 : 1 - c0;
  const cx = alongX ? bx + bw * s0 : bx + .06, cy = alongX ? by + .06 : by + bd * s0;
  const cw = alongX ? bw * (s1 - s0) : bw - .12, cd = alongX ? bd - .12 : bd * (s1 - s0);
  box(ctx, cx, cy, cw, cd, v.cabH, 6 + v.bodyH, '#1b2733', { top: shade(col, 1.1), right: '#13202b', edge: '#0b1218' });
  // reflets des vitres
  ctx.save(); ctx.globalAlpha = .35; ctx.strokeStyle = '#bfe6ff'; ctx.lineWidth = 1.5;
  const r0 = alongX ? P(cx + cw * .2, cy + cd, 6 + v.bodyH + v.cabH * .8) : P(cx + cw, cy + cd * .2, 6 + v.bodyH + v.cabH * .8);
  const r1 = alongX ? P(cx + cw * .5, cy + cd, 6 + v.bodyH + 3) : P(cx + cw, cy + cd * .5, 6 + v.bodyH + 3);
  ctx.beginPath(); ctx.moveTo(r0.x, r0.y); ctx.lineTo(r1.x, r1.y); ctx.stroke(); ctx.restore();
  // phares (avant) ou feux (arrière) sur la face visible du bout
  const endVisible = alongX ? bx + bw : by + bd; // face +x ou +y
  const lightCol = fwd ? '#fff4c2' : '#ff3b3b';
  for (const t of [.2, .8]) {
    const p = alongX ? P(endVisible, by + bd * t, 6 + v.bodyH * .55) : P(bx + bw * t, endVisible, 6 + v.bodyH * .55);
    ctx.fillStyle = lightCol; ctx.fillRect(p.x - 3, p.y - 2, 6, 4);
  }
  if (model === 'taxi') { const p = P(c, c, 6 + v.bodyH + v.cabH + 4); ctx.fillStyle = '#222'; ctx.fillRect(p.x - 9, p.y - 5, 18, 7); ctx.fillStyle = '#f2c230'; ctx.font = '800 6px Inter, sans-serif'; ctx.fillText('TAXI', p.x - 8, p.y); }
}

export function carTextureKey(model, color, dir) { return 'car:' + model + ':' + color + ':' + dir; }
export function ensureCarTexture(scene, model, color, dir) {
  const key = carTextureKey(model, color, dir);
  if (scene.textures.exists(key)) return key;
  const t = scene.textures.createCanvas(key, 220, 150), c = t.getContext();
  c.translate(110, 100 - 24); drawVehicle(c, model, CAR_COLORS[color] || color, dir); t.refresh();
  return key;
}

// Véhicule posé dans le monde.
export class Vehicle {
  constructor(scene, rec) {
    this.scene = scene; this.rec = rec; this.id = rec.id; this.model = rec.model; this.color = rec.color;
    this.x = rec.x + .5; this.y = rec.y + .5; this.dir = rec.dir || 'xp'; this.path = [];
    this.img = scene.add.image(0, 0, ensureCarTexture(scene, this.model, this.color, this.dir)).setOrigin(110 / 220, 100 / 150);
    this.place();
  }
  get tileX() { return Math.floor(this.x); }
  get tileY() { return Math.floor(this.y); }
  setDir(d) { if (d && d !== this.dir) { this.dir = d; this.img.setTexture(ensureCarTexture(this.scene, this.model, this.color, d)); } }
  setPath(path, onArrive) { this.path = path ? path.slice() : []; this.onArrive = onArrive; if (!this.path.length && onArrive) onArrive(); }
  update(dt) {
    if (!this.path.length) return;
    const t = this.path[0];
    // avant d'entrer sur une case : la scène vérifie qu'elle est libre (piéton, autre véhicule) ; sinon on attend
    if (!t.entered) { if (this.beforeStep && this.beforeStep(t) === false) { this.wait = (this.wait || 0) + dt; return; } t.entered = true; this.wait = 0; }
    const tx = t.x + .5, ty = t.y + .5, vx = tx - this.x, vy = ty - this.y, d = Math.hypot(vx, vy);
    const step = VEHICLES[this.model].speed * dt;
    if (Math.abs(vx) > Math.abs(vy)) this.setDir(vx > 0 ? 'xp' : 'xn'); else if (vy) this.setDir(vy > 0 ? 'yp' : 'yn');
    if (d <= step) { this.x = tx; this.y = ty; this.path.shift(); if (!this.path.length) { const cb = this.onArrive; this.onArrive = null; cb && cb(); } }
    else { this.x += vx / d * step; this.y += vy / d * step; }
    this.place();
  }
  place() { const p = toScreen(this.x, this.y); this.img.setPosition(p.x, p.y).setDepth(depthOf(this.x, this.y, 8)); }
  save() { this.rec.x = this.tileX; this.rec.y = this.tileY; this.rec.dir = this.dir; }
  destroy() { this.img.destroy(); }
}
