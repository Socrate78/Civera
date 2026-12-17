// Outils de dessin isométrique sur Canvas 2D.
// Le décor provisoire est "cuit" dans des textures (une par meuble) pour garder de bonnes
// performances sur iPhone : rien n'est redessiné à chaque frame.
// Quand de vraies textures pixel art existent (manifest.furniture), elles remplacent ces dessins.
import { toScreen, TW, TH } from '../core/iso.js';

export const P = (x, y, z = 0) => { const s = toScreen(x, y); return { x: s.x, y: s.y - z }; };

export function shade(hex, f) {
  let r, g, b;
  if (hex[0] === '#') { const n = parseInt(hex.slice(1), 16); r = n >> 16; g = (n >> 8) & 255; b = n & 255; }
  else { [r, g, b] = (hex.match(/[\d.]+/g) || [0, 0, 0]).map(Number); }
  if (f < 1) { r *= f; g *= f; b *= f; } else { r += (255 - r) * (f - 1); g += (255 - g) * (f - 1); b += (255 - b) * (f - 1); }
  return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
}

export function poly(ctx, pts, fill, stroke, lw = 1) {
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

// Boîte isométrique : footprint [x,x+w]×[y,y+d], hauteur h, posée à l'altitude z0.
export function box(ctx, x, y, w, d, h, z0, color, o = {}) {
  const top = o.top || shade(color, 1.18), left = o.left || color, right = o.right || shade(color, 0.72);
  poly(ctx, [P(x, y + d, z0), P(x + w, y + d, z0), P(x + w, y + d, z0 + h), P(x, y + d, z0 + h)], left, o.edge, 1);
  poly(ctx, [P(x + w, y, z0), P(x + w, y + d, z0), P(x + w, y + d, z0 + h), P(x + w, y, z0 + h)], right, o.edge, 1);
  poly(ctx, [P(x, y, z0 + h), P(x + w, y, z0 + h), P(x + w, y + d, z0 + h), P(x, y + d, z0 + h)], top, o.edge, 1);
  if (o.trim) { // liseré doré sur l'arête supérieure avant
    ctx.strokeStyle = o.trim; ctx.lineWidth = o.trimW || 2; ctx.beginPath();
    const a = P(x, y + d, z0 + h), b = P(x + w, y + d, z0 + h), c = P(x + w, y, z0 + h);
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.stroke();
  }
}

// Ellipse correspondant à un cercle au sol de rayon r (en tuiles).
export function isoEllipse(ctx, cx, cy, r, z, fill, stroke, lw = 1) {
  const p = P(cx, cy, z);
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r * TW / Math.SQRT2, r * TH / Math.SQRT2, 0, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

// Cylindre vertical (pots, colonnes, bassins).
export function cylinder(ctx, cx, cy, r, h, z0, color, topColor) {
  const p0 = P(cx, cy, z0), p1 = P(cx, cy, z0 + h), rx = r * TW / Math.SQRT2, ry = r * TH / Math.SQRT2;
  const g = ctx.createLinearGradient(p0.x - rx, 0, p0.x + rx, 0);
  g.addColorStop(0, shade(color, 1.1)); g.addColorStop(0.45, color); g.addColorStop(1, shade(color, 0.6));
  ctx.beginPath(); ctx.ellipse(p0.x, p0.y, rx, ry, 0, 0, Math.PI); ctx.lineTo(p1.x - rx, p1.y);
  ctx.ellipse(p1.x, p1.y, rx, ry, 0, Math.PI, 0, true); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
  ctx.beginPath(); ctx.ellipse(p1.x, p1.y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = topColor || shade(color, 1.2); ctx.fill();
}

// Plan de mur : 'R' = mur du fond droit (y = 0), 'L' = mur du fond gauche (x = 0).
// Origine des murs : (0,0) pour une pièce seule, coin nord-ouest du bâtiment dans le monde ouvert.
const WO = { x: 0, y: 0 };
export function setWallOrigin(x, y) { WO.x = x; WO.y = y; }
export function wallPt(wall, u, v) { return wall === 'R' ? P(WO.x + u, WO.y, v) : P(WO.x, WO.y + u, v); }
export function wallRect(ctx, wall, u0, u1, v0, v1, fill, stroke, lw) {
  poly(ctx, [wallPt(wall, u0, v0), wallPt(wall, u1, v0), wallPt(wall, u1, v1), wallPt(wall, u0, v1)], fill, stroke, lw);
}
// Applique une transformation qui "plaque" le dessin 2D sur un mur (texte, enseignes).
export function onWall(ctx, wall, u, v) {
  const p = wallPt(wall, u, v), o = ctx.__origin || { x: 0, y: 0 }, k = ctx.__scale || 1;
  if (wall === 'R') ctx.setTransform(0.894 * k, 0.447 * k, 0, k, (p.x - o.x) * k, (p.y - o.y) * k);
  else ctx.setTransform(0.894 * k, -0.447 * k, 0, k, (p.x - o.x) * k, (p.y - o.y) * k);
}

export function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// Cuisson d'un dessin dans une texture Phaser.
// bounds = {x, y, w, h} en coordonnées écran du monde ; retourne {key, x, y}.
// scale < 1 : texture cuite en plus basse définition (décors lointains, économie de mémoire sur mobile).
export function bake(scene, key, bounds, draw, force = false, scale = 1) {
  const w = Math.ceil(bounds.w * scale), h = Math.ceil(bounds.h * scale);
  if (scene.textures.exists(key)) { if (!force) return { key, x: bounds.x, y: bounds.y, scale }; scene.textures.remove(key); }
  const tex = scene.textures.createCanvas(key, w, h);
  const ctx = tex.getContext();
  ctx.save(); ctx.scale(scale, scale); ctx.translate(-bounds.x, -bounds.y);
  ctx.__origin = { x: bounds.x, y: bounds.y }; ctx.__scale = scale;
  draw(ctx);
  ctx.restore();
  tex.refresh();
  return { key, x: bounds.x, y: bounds.y, scale };
}

// Réinitialise la transformation "murale" en conservant la translation de cuisson.
export function resetWall(ctx) {
  const o = ctx.__origin || { x: 0, y: 0 }, k = ctx.__scale || 1;
  ctx.setTransform(k, 0, 0, k, -o.x * k, -o.y * k);
}
