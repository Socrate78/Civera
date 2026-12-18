// Véhicules 3D low-poly (rendu pixel art grâce à la basse résolution) + circulation sur les voies.
import * as THREE from 'three';
import { T, W, H } from './miami.js';

export const CAR_TYPES = {
  citadine: { name: 'Citadine', L: 1.35, Wd: .78, H: .34, cab: [.75, .3, -.02], price: 4000 },
  berline: { name: 'Berline', L: 1.75, Wd: .82, H: .32, cab: [.85, .3, -.05], price: 9000 },
  suv: { name: 'SUV', L: 1.8, Wd: .9, H: .5, cab: [1.05, .34, -.1], price: 16000 },
  sport: { name: 'Sportive', L: 1.85, Wd: .86, H: .26, cab: [.7, .22, -.1], price: 38000 },
  taxi: { name: 'Taxi', L: 1.75, Wd: .82, H: .32, cab: [.85, .3, -.05], price: 0 }
};
export const CAR_COLORS = { blanc: '#eef0f2', noir: '#25262c', rouge: '#d0343c', bleu: '#3a6fd0', jaune: '#f2c43c', rose: '#f08ab8', menthe: '#7fd8bf', argent: '#a9b0b8', orange: '#ee8a32', violet: '#7c55c8' };

// Fabrique (et met en cache) la géométrie d'un modèle : carrosserie, habitacle vitré, roues, phares.
const geoCache = new Map();
function carGeometry(type, color) {
  const key = type + ':' + color;
  if (geoCache.has(key)) return geoCache.get(key);
  const t = CAR_TYPES[type], parts = [];
  const col = new THREE.Color(CAR_COLORS[color] || color).convertSRGBToLinear();
  const box = (sx, sy, sz, x, y, z, c) => {
    const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x, y, z);
    const n = g.attributes.position.count, cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); parts.push(g.toNonIndexed ? g.toNonIndexed() : g);
  };
  const C = h => new THREE.Color(h).convertSRGBToLinear();
  const wh = .14;
  box(t.L, t.H, t.Wd, 0, wh + t.H / 2, 0, col);                                  // carrosserie
  box(t.L * .98, .04, t.Wd * 1.02, 0, wh + .05, 0, C('#1c1c22'));                // bas de caisse
  const [cl, ch, cx] = t.cab;
  box(cl, ch, t.Wd * .86, cx, wh + t.H + ch / 2, 0, C('#2a3550'));               // vitres
  box(cl * .9, .03, t.Wd * .8, cx, wh + t.H + ch + .015, 0, type === 'taxi' ? C('#f2c43c') : col); // toit
  if (type === 'taxi') box(.22, .1, .3, cx, wh + t.H + ch + .08, 0, C('#fff2a0'));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(.3, .28, .12, sx * t.L * .32, .14, sz * (t.Wd / 2 - .02), C('#141418'));
  box(.04, .07, .16, t.L / 2 + .01, wh + t.H * .6, t.Wd * .3, C('#fff6cc')); box(.04, .07, .16, t.L / 2 + .01, wh + t.H * .6, -t.Wd * .3, C('#fff6cc'));
  box(.04, .07, .14, -t.L / 2 - .01, wh + t.H * .6, t.Wd * .32, C('#ff3040')); box(.04, .07, .14, -t.L / 2 - .01, wh + t.H * .6, -t.Wd * .32, C('#ff3040'));
  const merged = mergeGeos(parts);
  geoCache.set(key, merged);
  return merged;
}
function mergeGeos(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of list) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); m.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return m;
}
const carMat = new THREE.MeshLambertMaterial({ vertexColors: true });
export function makeCar(type, color) {
  const m = new THREE.Mesh(carGeometry(type, color), carMat);
  m.scale.set(1.45, 1.6, 1.25);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// ---------- Règles des voies (conduite à droite) ----------
// Routes doubles : rangées y%16 ∈ {8,9} ; colonnes x%16 ∈ {8,9} sur le continent ; 140/141, 152/153, 162/163 à Miami Beach.
const BEACH_COL = { 140: 1, 141: -1, 152: 1, 153: -1, 162: 1, 163: -1 };
function laneOK(x, y, dx, dy) {
  if (dx) return (y % 16 === 9 && dx > 0) || (y % 16 === 8 && dx < 0);
  if (x <= 105) return (x % 16 === 8 && dy > 0) || (x % 16 === 9 && dy < 0);
  return BEACH_COL[x] === dy;
}
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export class Traffic {
  constructor(scene, map, count) {
    this.scene = scene; this.map = map; this.cars = [];
    this.occ = new Map();
    const R = (() => { let s = 4242; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
    this.R = R;
    const roadAt = (x, y) => { const t = map.at(x, y); return t === T.ROAD || t === T.BRIDGE; };
    this.roadAt = roadAt;
    const types = ['citadine', 'berline', 'berline', 'suv', 'sport', 'taxi', 'taxi'], colors = Object.keys(CAR_COLORS);
    let tries = 0;
    while (this.cars.length < count && tries++ < count * 40) {
      const x = Math.floor(R() * W), y = Math.floor(R() * H);
      if (!roadAt(x, y) || this.occ.has(x + ',' + y)) continue;
      const opts = DIRS.filter(([dx, dy]) => laneOK(x, y, dx, dy) && roadAt(x + dx, y + dy));
      if (!opts.length) continue;
      const [dx, dy] = opts[Math.floor(R() * opts.length)];
      const type = types[Math.floor(R() * types.length)];
      const mesh = makeCar(type, type === 'taxi' ? 'jaune' : colors[Math.floor(R() * colors.length)]);
      scene.add(mesh);
      const c = { mesh, x: x + .5, y: y + .5, tx: x, ty: y, dx, dy, speed: 3.2 + R() * 1.6, rot: Math.atan2(-dy, dx) };
      this.occ.set(x + ',' + y, c);
      this.cars.push(c);
      this.place(c);
    }
  }
  place(c) { c.mesh.position.set(c.x, 0, c.y); c.mesh.rotation.y = c.rot; }
  // Choix de la direction suivante au centre d'une case
  next(c) {
    const { tx: x, ty: y } = c;
    const opts = DIRS.filter(([dx, dy]) => !(dx === -c.dx && dy === -c.dy) && laneOK(x, y, dx, dy) && this.roadAt(x + dx, y + dy));
    if (!opts.length) {   // cul-de-sac : demi-tour sur l'autre voie
      for (const [dx, dy] of DIRS) if (laneOK(x, y, dx, dy) && this.roadAt(x + dx, y + dy)) return [dx, dy];
      const side = c.dx ? [0, c.dx > 0 ? -1 : 1] : [c.dy > 0 ? 1 : -1, 0];
      if (this.roadAt(x + side[0], y + side[1])) return side;
      return null;
    }
    const straight = opts.find(([dx, dy]) => dx === c.dx && dy === c.dy);
    if (straight && this.R() < .72) return straight;
    return opts[Math.floor(this.R() * opts.length)];
  }
  // Chaque voiture possède sa case ; avant d'avancer elle réserve la suivante (pas de chevauchement).
  update(dt, blockers) {
    for (const c of this.cars) {
      if (!c.moving) {
        const nx = c.tx + c.dx, ny = c.ty + c.dy, key = nx + ',' + ny;
        if (this.occ.has(key) || blockers(nx, ny)) continue;   // attend que la voie se libère
        this.occ.set(key, c); c.moving = true; c.nx = nx; c.ny = ny;
      }
      const tgtX = c.nx + .5, tgtY = c.ny + .5, remain = Math.hypot(tgtX - c.x, tgtY - c.y), st = c.speed * dt;
      if (st >= remain) {
        this.occ.delete(c.tx + ',' + c.ty); c.tx = c.nx; c.ty = c.ny; c.x = tgtX; c.y = tgtY; c.moving = false;
        const d = this.next(c); if (d) { c.dx = d[0]; c.dy = d[1]; }
      } else { c.x += (tgtX - c.x) / remain * st; c.y += (tgtY - c.y) / remain * st; }
      const want = Math.atan2(-c.dy, c.dx);
      let diff = want - c.rot; while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
      c.rot += diff * Math.min(1, dt * 9);
      this.place(c);
    }
  }
}
