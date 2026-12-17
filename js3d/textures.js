// Textures pixel art générées par code pour la ville 3D (aucune image externe).
import { T, W, H } from './miami.js';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
export function shade(h, f) {
  const [r, g, b] = hex2rgb(h);
  const k = v => Math.max(0, Math.min(255, Math.round(f >= 1 ? v + (255 - v) * (f - 1) : v * f)));
  return '#' + [k(r), k(g), k(b)].map(v => v.toString(16).padStart(2, '0')).join('');
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return [c, x]; };

export const COLORS = {
  rose: '#f2a7c3', menthe: '#9fe0cf', ciel: '#9fd0f0', jaune: '#f6dc8a', lilas: '#c9b2ea', peche: '#f6c09a', blanc: '#f1ede6', corail: '#f08a7a',
  bleu: '#3f6f9e', vert: '#3f8a80', or: '#a08548', gris: '#6c7684', turquoise: '#3aa0b0',
  noir: '#2a2830', violet: '#4a3466', bordeaux: '#5a2632', rouge: '#b8343a', orange: '#e07a2e'
};

// ---------- Sol : 8 pixels par case ----------
export const GP = 8;
export function groundCanvas(map) {
  const [c, x] = canvas(W * GP, H * GP);
  const R = rng(11);
  const pal = {
    [T.SIDEWALK]: ['#b9b1a6', '#c3bbb0'], [T.PLAZA]: ['#cfc6b8', '#d8cfc1'], [T.ROAD]: ['#3a3c44', '#40424b'], [T.BRIDGE]: ['#4a4c55', '#50525b'],
    [T.SAND]: ['#ead49c', '#f0dca8'], [T.GRASS]: ['#4f9a48', '#58a64f'], [T.DOCK]: ['#9a6a42', '#a8774c'], [T.PATH]: ['#d9c7a0', '#e0cfaa'],
    [T.SHALLOW]: ['#5fd0d8', '#6fdae0'], [T.LOT]: ['#8d877f', '#8d877f'], [T.POOL]: ['#46c3ea', '#5cd0f0'], [T.WATER]: ['rgba(0,0,0,0)', 'rgba(0,0,0,0)']
  };
  const at = (i, j) => map.at(i, j);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const t = at(i, j), p = pal[t] || pal[T.SIDEWALK], px = i * GP, py = j * GP;
    if (t === T.WATER) continue;
    x.fillStyle = p[(i + j) & 1 && (t === T.SIDEWALK || t === T.PLAZA) ? 1 : 0]; x.fillRect(px, py, GP, GP);
    // grain
    for (let k = 0; k < 6; k++) { x.fillStyle = p[1]; x.fillRect(px + Math.floor(R() * GP), py + Math.floor(R() * GP), 1, 1); }
    if (t === T.GRASS) for (let k = 0; k < 4; k++) { x.fillStyle = shade(p[0], .82); x.fillRect(px + Math.floor(R() * GP), py + Math.floor(R() * GP), 1, 2); }
    if (t === T.SIDEWALK || t === T.PLAZA) { x.fillStyle = 'rgba(0,0,0,.10)'; x.fillRect(px, py, GP, 1); x.fillRect(px, py, 1, GP); }
    if (t === T.DOCK || t === T.BRIDGE && false) { x.fillStyle = 'rgba(0,0,0,.25)'; for (let k = 0; k < GP; k += 3) x.fillRect(px, py + k, GP, 1); }
    if (t === T.SHALLOW) { x.fillStyle = 'rgba(255,255,255,.55)'; if ((i + j * 3) % 4 === 0) x.fillRect(px + 1, py + 3, 5, 1); }
    if (t === T.POOL) { x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(px + 2, py + 2, 3, 1); }
    // écume là où le sable touche l'eau
    if (t === T.SAND || t === T.SHALLOW) for (const [di, dj, rx, ry, rw, rh] of [[1, 0, GP - 1, 0, 1, GP], [-1, 0, 0, 0, 1, GP], [0, 1, 0, GP - 1, GP, 1], [0, -1, 0, 0, GP, 1]]) {
      const n = at(i + di, j + dj); if (n === T.WATER || (t === T.SAND && n === T.SHALLOW)) { x.fillStyle = 'rgba(255,255,255,.8)'; x.fillRect(px + rx, py + ry, rw, rh); }
    }
    // bordure de trottoir
    if ((t === T.SIDEWALK || t === T.PLAZA) ) for (const [di, dj, rx, ry, rw, rh] of [[1, 0, GP - 1, 0, 1, GP], [-1, 0, 0, 0, 1, GP], [0, 1, 0, GP - 1, GP, 1], [0, -1, 0, 0, GP, 1]]) {
      if (at(i + di, j + dj) === T.ROAD) { x.fillStyle = '#e4ddd2'; x.fillRect(px + rx, py + ry, rw, rh); }
    }
    // garde-corps des ponts
    if (t === T.BRIDGE) for (const [di, dj, rx, ry, rw, rh] of [[0, 1, 0, GP - 2, GP, 2], [0, -1, 0, 0, GP, 2], [1, 0, GP - 2, 0, 2, GP], [-1, 0, 0, 0, 2, GP]]) {
      const n = at(i + di, j + dj); if (n === T.WATER) { x.fillStyle = '#d9d4cc'; x.fillRect(px + rx, py + ry, rw, rh); }
    }
  }
  // marquages routiers : tirets au milieu des deux voies, passages piétons aux carrefours
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const t = at(i, j); if (t !== T.ROAD && t !== T.BRIDGE) continue;
    const px = i * GP, py = j * GP;
    const roadX = (at(i + 1, j) === T.ROAD || at(i + 1, j) === T.BRIDGE) && at(i, j + 1) !== T.ROAD && at(i, j - 1) !== T.ROAD;
    const vertPair = at(i + 1, j) === t && (at(i - 1, j) !== T.ROAD && at(i - 1, j) !== T.BRIDGE);
    const horPair = at(i, j + 1) === t && (at(i, j - 1) !== T.ROAD && at(i, j - 1) !== T.BRIDGE);
    const cross = (at(i, j - 1) === T.ROAD || at(i, j + 1) === T.ROAD) && (at(i - 1, j) === T.ROAD || at(i + 1, j) === T.ROAD);
    const inter = [[-1, 0], [1, 0], [0, -1], [0, 1]].filter(([a, b]) => { const n = at(i + a, j + b); return n === T.ROAD || n === T.BRIDGE; }).length >= 3 && at(i - 1, j - 1) === T.ROAD;
    void roadX; void cross;
    if (horPair && (i % 3) !== 0) { x.fillStyle = '#f2d36a'; x.fillRect(px + 1, py + GP - 1, GP - 3, 1); }
    if (vertPair && (j % 3) !== 0) { x.fillStyle = '#f2d36a'; x.fillRect(px + GP - 1, py + 1, 1, GP - 3); }
    if (inter) { x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(px, py, GP, GP); }
  }
  // passages piétons : bandes blanches sur la route juste avant les carrefours
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    if (at(i, j) !== T.ROAD) continue;
    const vertical = at(i, j - 1) !== T.ROAD && at(i, j + 1) === T.ROAD && at(i - 1, j) === T.ROAD && at(i + 1, j) === T.ROAD && at(i, j - 1) !== T.BRIDGE;
    void vertical;
  }
  // flaques de lumière des lampadaires (soirée)
  x.globalCompositeOperation = 'lighter';
  for (const l of map.lamps) {
    const cx = l.x * GP, cy = l.y * GP, g = x.createRadialGradient(cx, cy, 1, cx, cy, GP * 3.2);
    g.addColorStop(0, 'rgba(255,190,110,.45)'); g.addColorStop(1, 'rgba(255,190,110,0)');
    x.fillStyle = g; x.fillRect(cx - GP * 4, cy - GP * 4, GP * 8, GP * 8);
  }
  x.globalCompositeOperation = 'source-over';
  // quantification légère pour garder un rendu pixel art net
  return c;
}

// ---------- Façades : 16 px par case, 24 px par étage ; texture de 8 cases × 8 étages ----------
export const FU = 16, FF = 24, FT_W = 8, FT_H = 8;
export function facadeCanvases(style, colorName, seed) {
  const [c, x] = canvas(FU * FT_W, FF * FT_H), [e, ex] = canvas(FU * FT_W, FF * FT_H);
  ex.fillStyle = '#000'; ex.fillRect(0, 0, e.width, e.height);
  const R = rng(seed), base = COLORS[colorName] || '#cccccc';
  const lit = () => ['#ffd27a', '#ffe2a6', '#ffc46a', '#fff0c8'][Math.floor(R() * 4)];
  for (let f = 0; f < FT_H; f++) for (let u = 0; u < FT_W; u++) {
    const px = u * FU, py = f * FF;
    if (style === 'glass') {
      x.fillStyle = shade(base, .9 + (u % 2) * .08); x.fillRect(px, py, FU, FF);
      x.fillStyle = shade(base, 1.35); x.fillRect(px + 2, py + 3, 5, FF - 8); x.fillRect(px + 9, py + 3, 5, FF - 8);
      x.fillStyle = shade(base, .55); x.fillRect(px, py + FF - 3, FU, 3); x.fillRect(px + 7, py, 2, FF);
      // reflet diagonal
      x.fillStyle = 'rgba(255,255,255,.18)'; for (let k = 0; k < 6; k++) x.fillRect(px + ((f * 5 + k + u * 3) % FU), py + 3 + k * 2, 2, 1);
      if (R() < .45) { ex.fillStyle = lit(); ex.fillRect(px + 2, py + 3, 5, FF - 8); if (R() < .6) ex.fillRect(px + 9, py + 3, 5, FF - 8); }
    } else if (style === 'deco' || style === 'house' || style === 'villa') {
      x.fillStyle = base; x.fillRect(px, py, FU, FF);
      x.fillStyle = shade(base, 1.12); x.fillRect(px, py, FU, 2);                 // corniche
      x.fillStyle = shade(base, .86); x.fillRect(px, py + FF - 2, FU, 2);
      const winEvery = style === 'house' ? 2 : 1;
      if (u % winEvery === 0) {
        x.fillStyle = shade(base, .7); x.fillRect(px + 3, py + 6, 10, 2);         // sourcil art déco
        x.fillStyle = '#2b3c5a'; x.fillRect(px + 4, py + 8, 8, 11);
        x.fillStyle = '#4c6a96'; x.fillRect(px + 4, py + 8, 3, 4);
        x.fillStyle = '#f4f0e8'; x.fillRect(px + 7, py + 8, 1, 11); x.fillRect(px + 4, py + 13, 8, 1);
        if (R() < .4) { ex.fillStyle = lit(); ex.fillRect(px + 4, py + 8, 3, 5); ex.fillRect(px + 8, py + 8, 4, 5); ex.fillRect(px + 4, py + 14, 3, 5); ex.fillRect(px + 8, py + 14, 4, 5); }
      }
      if (style === 'deco' && u % 4 === 3) { x.fillStyle = shade(base, 1.18); x.fillRect(px + FU - 3, py, 3, FF); }
    } else if (style === 'neon') {
      x.fillStyle = shade(base, 1); x.fillRect(px, py, FU, FF);
      for (let k = 0; k < FF; k += 4) { x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(px, py + k, FU, 1); }
      x.fillStyle = '#1a1622'; x.fillRect(px + 4, py + 7, 8, 9);
      if (R() < .5) { ex.fillStyle = ['#ff4fb0', '#8a5cff', '#ffb04f', '#4fe0ff'][Math.floor(R() * 4)]; ex.fillRect(px + 4, py + 7, 8, 9); }
      if (f % 3 === 0) { ex.fillStyle = ['#ff2fa0', '#2fe0ff'][u % 2]; ex.fillRect(px, py + 1, FU, 1); }
    } else if (style === 'warehouse' || style === 'container') {
      x.fillStyle = base; x.fillRect(px, py, FU, FF);
      for (let k = 0; k < FU; k += 3) { x.fillStyle = shade(base, .78); x.fillRect(px + k, py, 1, FF); }
      if (style === 'warehouse' && f % 2 === 1) { x.fillStyle = '#2b3c5a'; x.fillRect(px + 2, py + 3, 12, 4); }
    }
  }
  return [c, e];
}

// Rez-de-chaussée : vitrines, auvents colorés ; 8 cases × 1 étage
export function shopCanvases(seed) {
  const [c, x] = canvas(FU * FT_W, FF), [e, ex] = canvas(FU * FT_W, FF);
  ex.fillStyle = '#000'; ex.fillRect(0, 0, e.width, e.height);
  const R = rng(seed);
  const aw = ['#d8484f', '#2f8fd0', '#f2c94c', '#3fae6a', '#f08ab0', '#7b4fb6'];
  for (let u = 0; u < FT_W; u += 2) {
    const px = u * FU, col = aw[Math.floor(R() * aw.length)];
    x.fillStyle = '#e8e2d8'; x.fillRect(px, 0, FU * 2, FF);
    x.fillStyle = '#26303c'; x.fillRect(px + 2, 8, FU * 2 - 4, FF - 9);
    x.fillStyle = '#3c5068'; x.fillRect(px + 3, 9, 6, 6);
    // auvent rayé
    for (let k = 0; k < FU * 2; k += 4) { x.fillStyle = k % 8 ? col : '#ffffff'; x.fillRect(px + k, 2, 4, 5); }
    x.fillStyle = shade(col, .7); x.fillRect(px, 7, FU * 2, 1);
    ex.fillStyle = ['#ffcf8a', '#ffe1b0', '#ffb870'][Math.floor(R() * 3)]; ex.fillRect(px + 3, 10, FU * 2 - 6, FF - 12);
  }
  return [c, e];
}

// ---------- Sprites (palmier, lampadaire, parasol, fontaine) : 24 px par case ----------
export const SP = 24;
export function palmCanvas() {
  const [c, x] = canvas(72, 120);
  // tronc courbé
  for (let k = 0; k < 80; k++) { const t = k / 80, px = 36 + Math.round(Math.sin(t * 1.4) * 8), py = 118 - k; x.fillStyle = k % 6 < 3 ? '#8a6338' : '#a07444'; x.fillRect(px - 3, py, 6, 1); x.fillStyle = '#6b4a28'; x.fillRect(px - 3, py, 1, 1); }
  const top = { x: 36 + Math.round(Math.sin(1.4) * 8), y: 38 };
  const leaf = (ang, len, col) => {
    for (let k = 0; k < len; k++) {
      const t = k / len, px = top.x + Math.cos(ang) * k, py = top.y + Math.sin(ang) * k + t * t * 18;
      const w = Math.max(1, Math.round(5 * Math.sin(t * Math.PI)));
      x.fillStyle = col; x.fillRect(Math.round(px), Math.round(py) - w + 1, 2, w);
      x.fillStyle = '#163d1c'; x.fillRect(Math.round(px), Math.round(py) + 1, 2, 1);
    }
  };
  [[-2.9, 34, '#2f7f36'], [-.25, 34, '#2f7f36'], [-2.2, 30, '#3f9a3f'], [-.9, 30, '#3f9a3f'], [-1.57, 22, '#4fae46'], [2.6, 26, '#2a6f30'], [.5, 26, '#2a6f30']].forEach(([a, l, c2]) => leaf(a, l, c2));
  x.fillStyle = '#5a3a1e'; x.fillRect(top.x - 4, top.y - 2, 8, 5); x.fillStyle = '#7a5228'; x.fillRect(top.x - 3, top.y - 1, 3, 2);
  return c;
}
export function lampCanvas() {
  const [c, x] = canvas(24, 96);
  x.fillStyle = '#2a2c33'; x.fillRect(11, 14, 3, 80); x.fillStyle = '#4a4d57'; x.fillRect(11, 14, 1, 80);
  x.fillRect(8, 92, 9, 4); x.fillStyle = '#2a2c33'; x.fillRect(6, 10, 13, 5);
  x.fillStyle = '#fff0c0'; x.fillRect(7, 15, 11, 3);
  return c;
}
export function lampGlowCanvas() {
  const [c, x] = canvas(24, 96);
  x.fillStyle = '#ffe9b0'; x.fillRect(7, 15, 11, 3);
  return c;
}
export function parasolCanvas(col) {
  const [c, x] = canvas(48, 60);
  x.fillStyle = '#e8e2d8'; x.fillRect(23, 14, 2, 46);
  for (let r = 0; r < 12; r++) { const w = 4 + r * 3.4; for (let k = 0; k < w; k++) { x.fillStyle = Math.floor(k / 6) % 2 ? '#ffffff' : (COLORS[col] || '#d8484f'); x.fillRect(Math.round(24 - w / 2 + k), 4 + r, 1, 1); } }
  x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(4, 15, 40, 1);
  // serviette
  x.fillStyle = COLORS[col] || '#d8484f'; x.fillRect(8, 54, 18, 5); x.fillStyle = '#ffffff'; x.fillRect(8, 56, 18, 1);
  return c;
}
export function signCanvas(text, color) {
  const [c, x] = canvas(text.length * 9 + 10, 16);
  x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
  x.font = 'bold 12px monospace'; x.textBaseline = 'middle'; x.fillStyle = color; x.fillText(text, 5, 9);
  // seuillage : lettres nettes, sans anticrénelage
  const d = x.getImageData(0, 0, c.width, c.height); for (let i = 0; i < d.data.length; i += 4) { const on = d.data[i] + d.data[i + 1] + d.data[i + 2] > 200; if (!on) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 0; } else { const [r, g, b] = hex2rgb(color); d.data[i] = r; d.data[i + 1] = g; d.data[i + 2] = b; } d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0);
  return c;
}
