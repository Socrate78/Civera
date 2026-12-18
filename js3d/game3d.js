// CIVORA 3D — ville de Miami en 3D, rendu pixel art (rendu basse résolution agrandi sans lissage).
// Caméra isométrique fixe (comme Habbo), avatars pixel art dessinés par code (habbo.js).
import * as THREE from 'three';
import { buildMiami, districtAt, T, W, H, FLOOR } from './miami.js';
import { openCreator } from './creator.js';
import { Traffic, makeCar, CAR_TYPES } from './vehicles3d.js';
import { NavGrid } from '../js/core/pathfinding.js';
import { SERVER_URL } from './config.js';
import { Net } from './net.js';
import { makeSheet, FW, FH, FRAMES, DEFAULT_LOOK, SKIN, HAIR, CLOTH, HAIRSTYLES, TOPS, BOTTOMS } from './habbo.js';
import { groundCanvas, GP, facadeCanvases, shopCanvases, FU, FF, FT_W, FT_H, palmCanvas, lampCanvas, lampGlowCanvas, parasolCanvas, signCanvas, COLORS, SP, shade } from './textures.js';

// ---------- Rendu ----------
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.BasicShadowMap;           // ombres nettes, pixelisées
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#1b2140');

// Caméra : vue 2:1 (élévation 30°, rotation 45°), exactement l'angle du pixel art isométrique
const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 600);
const CAM_DIR = new THREE.Vector3(Math.cos(Math.PI / 6) * Math.SQRT1_2, Math.sin(Math.PI / 6), Math.cos(Math.PI / 6) * Math.SQRT1_2).normalize();
camera.position.copy(CAM_DIR).multiplyScalar(200);
camera.up.set(0, 1, 0);
camera.lookAt(0, 0, 0);
camera.updateMatrixWorld();
const CAM_Q = camera.quaternion.clone();
const SCR_R = new THREE.Vector3(1, 0, 0).applyQuaternion(CAM_Q), SCR_U = new THREE.Vector3(0, 1, 0).applyQuaternion(CAM_Q);

let PIX = 1, PPU = 60, userZoom = 1;
// Rendu en pleine résolution ; un personnage mesure ~15 % de la hauteur d'écran comme sur les scènes de référence.
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  PPU = Math.min(h * .15 / 1.6, w / 9) * userZoom;
  camera.left = -w / 2 / PPU; camera.right = w / 2 / PPU; camera.top = h / 2 / PPU; camera.bottom = -h / 2 / PPU;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

// ---------- Lumières : fin de journée à Miami ----------
scene.add(new THREE.HemisphereLight('#ffb98a', '#3a3360', 1.25));
const sun = new THREE.DirectionalLight('#ffc48a', 1.9);
sun.position.set(30, 22, -14);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 140 });
sun.shadow.bias = -0.002;
scene.add(sun, sun.target);

// ---------- Carte ----------
const map = buildMiami();
const tex = (c, rep) => { const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } return t; };

// eau animée (pixels scintillants)
const waterMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 } },
  vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `uniform float uTime; varying vec3 vW;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
    void main(){
      vec2 p = floor(vW.xz * 8.0);
      float n = h(p);
      vec3 deep = vec3(0.07,0.30,0.48), mid = vec3(0.11,0.45,0.62);
      vec3 c = mix(deep, mid, step(0.55, h(floor(vW.xz * 2.0) + floor(uTime * 0.7))));
      float wave = step(0.985, h(p + floor(uTime * 3.0)));
      float line = step(0.93, fract(vW.x * 0.25 + vW.z * 0.25 + uTime * 0.12)) * step(0.5, n);
      c += vec3(0.55,0.65,0.7) * max(wave, line * 0.35);
      c = mix(c, vec3(0.42,0.26,0.45), 0.18);
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`
});
const water = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), waterMat);
water.rotation.x = -Math.PI / 2; water.position.set(W / 2, -0.25, H / 2);
scene.add(water);

// sol
const groundTex = tex(groundCanvas(map));
const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshLambertMaterial({ map: groundTex, alphaTest: 0.5 }));
ground.rotation.x = -Math.PI / 2; ground.position.set(W / 2, 0, H / 2);
ground.receiveShadow = true;
scene.add(ground);

// ---------- Bâtiments : seules les deux façades visibles (+X et +Z) et le toit sont construits ----------
// « Rayons X » : les façades entre la caméra et le joueur sont trouées (motif en damier pixel) pour le garder visible.
const cut = { uPlayer: { value: new THREE.Vector3() }, uRadius: { value: 2.6 } };
function addCutaway(mat) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, cut);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uPlayer; uniform float uRadius;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        { vec3 vp = -vViewPosition; vec2 d = vp.xy - uPlayer.xy; float r = length(d * vec2(1.0, 0.8));
          if (vp.z > uPlayer.z + 0.3 && r < uRadius) {
            vec2 q = floor(gl_FragCoord.xy);
            if (r < uRadius - 0.6 || mod(q.x + q.y, 2.0) < 1.0) discard;
          } }`);
  };
  return mat;
}

const groups = new Map(); // matériau -> géométrie en construction
function groupFor(key, makeMat) {
  if (!groups.has(key)) groups.set(key, { mat: makeMat(), pos: [], nor: [], uv: [], col: [] });
  return groups.get(key);
}
function quad(gp, a, b, c, d, n, uvs, col) {
  for (const [p, t] of [[a, uvs[0]], [b, uvs[1]], [c, uvs[2]], [a, uvs[0]], [c, uvs[2]], [d, uvs[3]]]) {
    gp.pos.push(p[0], p[1], p[2]); gp.nor.push(n[0], n[1], n[2]); gp.uv.push(t[0], t[1]);
    if (col) gp.col.push(col[0], col[1], col[2]);
  }
}
const facadeCache = new Map();
function facadeMat(style, color) {
  const key = style + ':' + color;
  return groupFor('f:' + key, () => {
    const [c, e] = facadeCanvases(style, color, key.length * 97 + color.charCodeAt(0));
    return addCutaway(new THREE.MeshLambertMaterial({ map: tex(c, true), emissiveMap: tex(e, true), emissive: new THREE.Color('#ffffff'), emissiveIntensity: 1 }));
  });
}
const shopGroup = groupFor('shop', () => { const [c, e] = shopCanvases(9); return addCutaway(new THREE.MeshLambertMaterial({ map: tex(c, true), emissiveMap: tex(e, true), emissive: new THREE.Color('#ffffff') })); });
const roofGroup = groupFor('roof', () => addCutaway(new THREE.MeshLambertMaterial({ vertexColors: true })));
const rgb = h => { const c = new THREE.Color(h); c.convertSRGBToLinear(); return [c.r, c.g, c.b]; };

function addBox(b, x0, z0, w, d, y0, y1, style, color, withShop, uOff) {
  const x1 = x0 + w, z1 = z0 + d;
  const fg = facadeMat(style, color);
  const fu = 1 / FT_W, fv = 1 / (FT_H * FLOOR);
  const band = (gp, ya, yb, vA, vB) => {
    // façade sud (+Z) puis est (+X)
    quad(gp, [x0, ya, z1], [x1, ya, z1], [x1, yb, z1], [x0, yb, z1], [0, 0, 1], [[uOff, vA], [uOff + w * fu, vA], [uOff + w * fu, vB], [uOff, vB]]);
    quad(gp, [x1, ya, z1], [x1, ya, z0], [x1, yb, z0], [x1, yb, z1], [1, 0, 0], [[uOff + .37, vA], [uOff + .37 + d * fu, vA], [uOff + .37 + d * fu, vB], [uOff + .37, vB]]);
  };
  const hasShop = withShop && y0 === 0;
  if (hasShop) band(shopGroup, 0, FLOOR, 0, 1);
  const ya = hasShop ? FLOOR : y0;
  if (y1 > ya) band(fg, ya, y1, (ya - FLOOR) * fv + uOff * 3, (y1 - FLOOR) * fv + uOff * 3);
  // toit avec acrotère
  const rc = rgb(shade(COLORS[color] || '#888888', style === 'glass' ? .55 : .8)), rim = rgb(shade(COLORS[color] || '#888888', style === 'glass' ? .75 : 1.05));
  quad(roofGroup, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], rc);
  const e = .12;
  quad(roofGroup, [x0, y1 + .01, z1], [x1, y1 + .01, z1], [x1, y1 + .01, z1 - e], [x0, y1 + .01, z1 - e], [0, 1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], rim);
  quad(roofGroup, [x1 - e, y1 + .01, z1], [x1, y1 + .01, z1], [x1, y1 + .01, z0], [x1 - e, y1 + .01, z0], [0, 1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], rim);
  quad(roofGroup, [x0, y1 + .01, z0 + e], [x1, y1 + .01, z0 + e], [x1, y1 + .01, z0], [x0, y1 + .01, z0], [0, 1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], rim);
  quad(roofGroup, [x0, y1 + .01, z1], [x0 + e, y1 + .01, z1], [x0 + e, y1 + .01, z0], [x0, y1 + .01, z0], [0, 1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], rim);
}

const signs = [];
const SIGN_NAMES = ['FLAMINGO', 'CORAL', 'OCÉANE', 'PALMS', 'LE SUD', 'MIAMI', 'BREEZE', 'SUNSET', 'NEPTUNE', 'AVALON', 'TIDES', 'LIDO', 'MARLIN', 'CARLYLE'];
const NEON_NAMES = ['CLUB VICE', 'BAR', 'LOUNGE', 'NEON', 'DISCO', 'KARAOKE', 'MOTEL', 'TACOS', '24/7', 'ARCADE'];
let signI = 0;
for (const b of map.buildings) {
  const h = b.floors * FLOOR;
  const uOff = ((b.x * 7 + b.y * 13) % 8) / 8;
  const shop = b.style === 'deco' || b.style === 'neon' || b.style === 'glass';
  if (b.style === 'container') { addBox(b, b.x + .05, b.y + .05, b.w - .1, b.d - .1, 0, b.floors * 1.2, 'container', b.color, false, uOff); continue; }
  addBox(b, b.x, b.y, b.w, b.d, 0, h, b.style, b.color, shop, uOff);
  if (b.style === 'glass' && b.crown) addBox(b, b.x + 1, b.y + 1, b.w - 2, b.d - 2, h, h + FLOOR * 2, 'glass', b.color, false, uOff);
  if (b.style === 'deco') addBox(b, b.x + b.w / 2 - .6, b.y + b.d - 1.2, 1.2, 1.2, h, h + 1.4, 'deco', b.color, false, uOff); // tourelle art déco
  if (b.sign) signs.push({ b, h, text: b.style === 'neon' ? NEON_NAMES[signI++ % NEON_NAMES.length] : SIGN_NAMES[signI++ % SIGN_NAMES.length], neon: b.style === 'neon' });
}
for (const [, gp] of groups) {
  if (!gp.pos.length) continue;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(gp.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(gp.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(gp.uv, 2));
  if (gp.col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(gp.col, 3));
  const m = new THREE.Mesh(g, gp.mat); m.castShadow = true; m.receiveShadow = true;
  scene.add(m);
}
// enseignes lumineuses
const SIGN_COLORS = ['#ff5fb0', '#4fe7ff', '#ffd35f', '#9b7bff', '#5fff9b'];
for (const [i, s] of signs.entries()) {
  const col = SIGN_COLORS[i % SIGN_COLORS.length];
  const c = signCanvas(s.text, col), t = tex(c);
  const wU = c.width / 16, hU = c.height / 16;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wU, hU), addCutaway(new THREE.MeshLambertMaterial({ color: '#000000', emissive: new THREE.Color('#ffffff'), emissiveMap: t })));
  const b = s.b;
  if (b.x >= 154 || s.neon && (i % 2)) { mesh.rotation.y = Math.PI / 2; mesh.position.set(b.x + b.w + .02, s.h - .6, b.y + b.d / 2); }
  else { mesh.position.set(b.x + b.w / 2, s.neon ? FLOOR + .55 : s.h - .6, b.y + b.d + .02); }
  scene.add(mesh);
}

// ---------- Décor en sprites instanciés (face à la caméra) ----------
function spriteField(canvasEl, list, unitsW, unitsH, opts = {}) {
  if (!list.length) return null;
  const geo = new THREE.PlaneGeometry(unitsW, unitsH); geo.translate(0, unitsH / 2, 0); geo.applyQuaternion(CAM_Q);
  const mat = new THREE.MeshLambertMaterial({ map: tex(canvasEl), alphaTest: .5, side: THREE.DoubleSide, emissive: opts.emissive ? new THREE.Color('#ffffff') : new THREE.Color('#000000'), emissiveMap: opts.emissive ? tex(opts.emissive) : null });
  const im = new THREE.InstancedMesh(geo, mat, list.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  list.forEach((p, i) => { const s = p.s || 1; sc.set(s, s, s); m4.compose(new THREE.Vector3(p.x, 0, p.y), q, sc); im.setMatrixAt(i, m4); });
  im.castShadow = !!opts.shadow;
  scene.add(im);
  return im;
}
spriteField(palmCanvas(), map.palms.map(p => ({ ...p, s: p.s * .72 })), 72 / SP, 120 / SP, { shadow: true });
spriteField(lampCanvas(), map.lamps, 24 / SP, 96 / SP, { emissive: lampGlowCanvas() });
for (const col of ['rouge', 'bleu', 'jaune', 'menthe']) spriteField(parasolCanvas(col), map.props.filter(p => p.type === 'parasol' && p.c === col).map(p => ({ x: p.x + .5, y: p.y + .5 })), 48 / SP, 60 / SP);

// ---------- Personnages ----------
const SPEED = 2.4, STEP = 0.24;   // cases par seconde, distance par image de marche
const AV_H = 1.6, AV_W = .7;
const avatarGeo = new THREE.PlaneGeometry(AV_W, AV_H); avatarGeo.translate(0, AV_H / 2 - 5 / 28, 0); avatarGeo.applyQuaternion(CAM_Q);
const shadowGeo = new THREE.CircleGeometry(.36, 16); shadowGeo.rotateX(-Math.PI / 2); shadowGeo.scale(1, 1, .6);
const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: .32, depthWrite: false });

// Sprites des personnages : découpés tels quels dans les planches de référence (assets/chars/).
const CHAR_POSES = ['normal', 'walk', 'run', 'arme'];
const charTex = {};
const texLoader = new THREE.TextureLoader();
for (const g of ['m', 'f']) for (const p of CHAR_POSES) {
  const t = texLoader.load('assets/chars/' + g + '_' + p + '.png?v=1', tt => { tt.userData.ready = true; });
  t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4;
  charTex[g + '_' + p] = t;
}
// taille d'origine (px) de chaque pose ; 301 px de haut = 1,6 case
const CHAR_PX = { m_normal: [120, 301], m_walk: [157, 298], m_run: [202, 289], m_arme: [203, 301], f_normal: [122, 305], f_walk: [147, 301], f_run: [197, 290], f_arme: [216, 303] };
const CHAR_H = 1.6, PX_PER_UNIT = 301 / CHAR_H;
const unitPlane = new THREE.PlaneGeometry(1, 1); unitPlane.translate(0, .5, 0);

class Avatar {
  constructor(look, x, y, name) {
    this.look = { gender: look && look.gender === 'f' ? 'f' : 'm' }; this.name = name;
    this.x = x + .5; this.y = y + .5; this.path = []; this.dist = 0; this.flip = false; this.run = false;
    this.root = new THREE.Object3D(); this.root.quaternion.copy(CAM_Q);
    this.mesh = new THREE.Mesh(unitPlane, new THREE.MeshLambertMaterial({ alphaTest: .5, emissive: new THREE.Color('#3a2c30') }));
    this.root.add(this.mesh);
    this.shadow = new THREE.Mesh(shadowGeo, shadowMat);
    scene.add(this.root, this.shadow);
    this.pose = ''; this.setPose('normal');
    this.place();
  }
  setLook(look) { this.look = { gender: look && look.gender === 'f' ? 'f' : 'm' }; this.pose = ''; this.setPose(this.poseName || 'normal'); }
  setPose(p) {
    this.poseName = p;
    const key = this.look.gender + '_' + p;
    if (this.pose === key + this.flip) return;
    this.pose = key + this.flip;
    const [w, h] = CHAR_PX[key];
    this.mesh.material.map = charTex[key]; this.mesh.material.needsUpdate = true;
    this.mesh.scale.set((this.flip ? -1 : 1) * w / PX_PER_UNIT, h / PX_PER_UNIT, 1);
  }
  get visible() { return this.root.visible; }
  set visible(v) { this.root.visible = v; this.shadow.visible = v; }
  // les planches montrent le personnage tourné vers la droite : miroir quand il va vers la gauche de l'écran
  faceDelta(dx, dy) { if (!dx && !dy) return; const sx = dx - dy; if (sx) this.flip = sx < 0; }
  walkTo(tx, ty) {
    const p = map.nav.findPath(Math.floor(this.x), Math.floor(this.y), tx, ty, 'x');
    if (p) { this.path = p; this.run = p.length > 10; }
    return !!p;
  }
  update(dt) {
    if (this.path.length) {
      const sp = this.run ? SPEED * 1.75 : SPEED;
      const t = this.path[0], tx = t.x + .5, ty = t.y + .5, vx = tx - this.x, vy = ty - this.y, d = Math.hypot(vx, vy), st = sp * dt;
      this.faceDelta(Math.sign(Math.round(vx * 10)), Math.sign(Math.round(vy * 10)));
      if (d <= st) { this.x = tx; this.y = ty; this.path.shift(); } else { this.x += vx / d * st; this.y += vy / d * st; }
      this.dist += Math.min(st, d);
      const ph = Math.floor(this.dist / (this.run ? .5 : .42)) % 2;
      this.setPose(this.run ? (ph ? 'run' : 'walk') : (ph ? 'walk' : 'normal'));
      this.bob = ph ? .03 : 0;
    } else { this.setPose('normal'); this.bob = 0; this.dist = 0; }
    this.place();
  }
  place() { this.root.position.set(this.x, this.bob || 0, this.y); this.shadow.position.set(this.x, .02, this.y); }
}

// joueur : look sauvegardé (ou par défaut)
const SAVE = 'civora3d-save';
let saved = null; try { saved = JSON.parse(localStorage.getItem(SAVE) || 'null'); } catch (e) { /* rien */ }
const start = saved && saved.pos && map.nav.inside(saved.pos.x, saved.pos.y) && !map.nav.isStaticBlocked(saved.pos.x, saved.pos.y) ? saved.pos : map.spawn;
const player = new Avatar(saved ? saved.look : DEFAULT_LOOK, start.x, start.y, saved ? saved.name : '');
function save() { try { localStorage.setItem(SAVE, JSON.stringify({ look: player.look, name: player.name, pos: { x: Math.floor(player.x), y: Math.floor(player.y) }, car: typeof myCar === 'undefined' ? null : { type: myCar.type, color: myCar.color, x: Math.floor(myCar.x), y: Math.floor(myCar.y), rot: myCar.rot } })); } catch (e) { /* stockage plein */ } }
setInterval(save, 5000); addEventListener('pagehide', save);
function showName() { document.getElementById('pseudo').textContent = player.name ? '♛ ' + player.name : ''; }
const editor = first => {
  openCreator({ look: player.look, name: player.name, first, onDone: (look, name) => {
    player.setLook(look); if (!online) player.name = name; showName(); save();
    if (online) net.send({ t: 'look', look });
  } });
  const inp = document.getElementById('crname'); inp.disabled = online; if (online) inp.value = player.name;
};
document.getElementById('me').addEventListener('click', () => editor(false));
showName();

// passants (PNJ, clairement des habitants : pas de faux joueurs)
const R = (() => { let s = 99; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
const pick = o => { const k = Object.keys(o); return k[Math.floor(R() * k.length)]; };
const npcs = [];
const walkable = (x, y) => map.nav.inside(x, y) && !map.nav.isStaticBlocked(x, y);
function randomLook() { return { gender: R() < .5 ? 'f' : 'm' }; }
for (let k = 0; k < 16; k++) {
  let x, y, tries = 0;
  do { x = 134 + Math.floor(R() * 46); y = 10 + Math.floor(R() * 170); if (k > 30) { x = 50 + Math.floor(R() * 55); y = 40 + Math.floor(R() * 120); } } while (!walkable(x, y) && ++tries < 50);
  if (walkable(x, y)) npcs.push(new Avatar(randomLook(), x, y, 'Passant'));
}
// ---------- Véhicules : circulation + voiture du joueur ----------
const traffic = new Traffic(scene, map, 70);
const isRoad = (x, y) => { const t = map.at(x, y); return t === T.ROAD || t === T.BRIDGE; };
const roadNav = new NavGrid(W, H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!isRoad(x, y)) roadNav.block(x, y);
// voiture personnelle garée sur le trottoir près du joueur (stationnement)
function curbNear(x0, y0) {
  for (let r = 1; r < 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = x0 + dx, y = y0 + dy;
    if (walkable(x, y) && !isRoad(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => isRoad(x + a, y + b))) return { x, y };
  }
  return null;
}
const carSave = (saved && saved.car) || null;
const myCar = { type: carSave ? carSave.type : 'sport', color: carSave ? carSave.color : 'rose', path: [], rot: 0 };
{ const p = carSave && walkable(carSave.x, carSave.y) ? carSave : curbNear(Math.floor(player.x), Math.floor(player.y)) || { x: Math.floor(player.x) + 1, y: Math.floor(player.y) };
  myCar.x = p.x + .5; myCar.y = p.y + .5; myCar.rot = carSave ? carSave.rot || 0 : 0; }
myCar.mesh = makeCar(myCar.type, myCar.color); scene.add(myCar.mesh);
const placeCar = () => { myCar.mesh.position.set(myCar.x, 0, myCar.y); myCar.mesh.rotation.y = myCar.rot; };
placeCar();
let driving = false;
const carBtn = document.getElementById('carbtn');
function enterCar() { driving = true; player.visible = false; player.path = []; carBtn.textContent = '🚶 Descendre'; }
function leaveCar() {
  // on se gare sur le trottoir le plus proche
  const cx = Math.floor(myCar.x), cy = Math.floor(myCar.y);
  const spot = isRoad(cx, cy) ? curbNear(cx, cy) : { x: cx, y: cy };
  if (spot) { myCar.x = spot.x + .5; myCar.y = spot.y + .5; placeCar(); }
  let out = null;
  for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const x = Math.floor(myCar.x) + dx, y = Math.floor(myCar.y) + dy; if (walkable(x, y)) { out = { x, y }; break; } }
  out = out || { x: Math.floor(myCar.x), y: Math.floor(myCar.y) };
  player.x = out.x + .5; player.y = out.y + .5; player.place();
  driving = false; myCar.path = []; player.visible = true; carBtn.textContent = '🚗 Monter';
  save();
}
carBtn.addEventListener('click', () => driving ? leaveCar() : enterCar());
function driveTo(tx, ty) {
  // case de route la plus proche du point touché
  let best = null;
  for (let r = 0; r < 5 && !best; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (!best && isRoad(tx + dx, ty + dy)) best = { x: tx + dx, y: ty + dy };
  if (!best) return false;
  const sx = Math.floor(myCar.x), sy = Math.floor(myCar.y), i = sy * W + sx, was = roadNav.blocked[i];
  roadNav.blocked[i] = 0;
  const p = roadNav.findPath(sx, sy, best.x, best.y, 'car', true);
  roadNav.blocked[i] = was;
  if (!p) return false;
  myCar.path = p; marker.position.set(best.x + .5, .04, best.y + .5); marker.visible = true;
  return true;
}
function updateCar(dt) {
  if (!myCar.path.length) return;
  const t = myCar.path[0], tx = t.x + .5, ty = t.y + .5, vx = tx - myCar.x, vy = ty - myCar.y, d = Math.hypot(vx, vy);
  if (traffic.occ.has(t.x + ',' + t.y) && d < 1.05 && d > .5) return;   // attend derrière une voiture
  const st = 6 * dt;
  if (d <= st) { myCar.x = tx; myCar.y = ty; myCar.path.shift(); } else { myCar.x += vx / d * st; myCar.y += vy / d * st; }
  if (d > .01) { const want = Math.atan2(-vy, vx); let diff = want - myCar.rot; while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2; myCar.rot += diff * Math.min(1, dt * 10); }
  placeCar();
  player.x = myCar.x; player.y = myCar.y;
}

function wander(a) {
  for (let t = 0; t < 8; t++) {
    const x = Math.floor(a.x) + Math.floor(R() * 21) - 10, y = Math.floor(a.y) + Math.floor(R() * 21) - 10;
    if (walkable(x, y) && a.walkTo(x, y)) return;
  }
}

// ---------- Entrées : toucher pour marcher, pincer / molette pour zoomer, clavier ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
const marker = new THREE.Mesh(new THREE.RingGeometry(.25, .38, 4), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .85, depthWrite: false }));
marker.rotation.x = -Math.PI / 2; marker.rotation.z = Math.PI / 4; marker.visible = false; scene.add(marker);
function tileAt(cx, cy) {
  ndc.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray.ray.intersectPlane(plane, hit) ? { x: Math.floor(hit.x), y: Math.floor(hit.z) } : null;
}
let down = null, pinch = null;
canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
canvas.addEventListener('pointerup', e => {
  if (!down || pinch) { down = null; return; }
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10) {
    const t = tileAt(e.clientX, e.clientY);
    if (t && driving) driveTo(t.x, t.y);
    else if (t && walkable(t.x, t.y) && player.walkTo(t.x, t.y)) { marker.position.set(t.x + .5, .04, t.y + .5); marker.visible = true; }
  }
  down = null;
});
const touches = new Map();
canvas.addEventListener('touchstart', e => { for (const t of e.changedTouches) touches.set(t.identifier, t); if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); } }, { passive: true });
canvas.addEventListener('touchmove', e => { for (const t of e.changedTouches) touches.set(t.identifier, t); if (touches.size === 2 && pinch) { const [a, b] = [...touches.values()]; const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); zoom(d / pinch); pinch = d; } }, { passive: true });
canvas.addEventListener('touchend', e => { for (const t of e.changedTouches) touches.delete(t.identifier); if (touches.size < 2) setTimeout(() => { pinch = null; }, 60); }, { passive: true });
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY > 0 ? 1 / 1.12 : 1.12); }, { passive: false });
function zoom(f) { userZoom = Math.min(2, Math.max(.35, userZoom * f)); resize(); }
document.querySelectorAll('[data-zoom]').forEach(b => b.addEventListener('click', () => zoom(b.dataset.zoom === 'in' ? 1.25 : 1 / 1.25)));
const keys = new Set();
addEventListener('keydown', e => { if (document.activeElement && document.activeElement.tagName === 'INPUT') return; keys.add(e.key.toLowerCase()); });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
function keyboard() {
  if (driving || player.path.length > 1) return;
  let dx = 0, dy = 0;
  if (keys.has('arrowup') || keys.has('z') || keys.has('w')) { dx--; dy--; }
  if (keys.has('arrowdown') || keys.has('s')) { dx++; dy++; }
  if (keys.has('arrowleft') || keys.has('q') || keys.has('a')) { dx--; dy++; }
  if (keys.has('arrowright') || keys.has('d')) { dx++; dy--; }
  dx = Math.sign(dx); dy = Math.sign(dy);
  if (!dx && !dy) return;
  const x = Math.floor(player.x), y = Math.floor(player.y);
  if (map.nav.canStep(x, y, dx, dy, 'x')) player.path = [{ x: x + dx, y: y + dy }];
  else if (dx && map.nav.canStep(x, y, dx, 0, 'x')) player.path = [{ x: x + dx, y }];
  else if (dy && map.nav.canStep(x, y, 0, dy, 'x')) player.path = [{ x, y: y + dy }];
}

// ---------- Mini-carte ----------
const mm = document.getElementById('mm'), mmx = mm.getContext('2d');
const mmBase = document.createElement('canvas'); mmBase.width = W; mmBase.height = H;
{
  const x = mmBase.getContext('2d'), img = x.createImageData(W, H);
  const C = { [T.WATER]: [40, 110, 160], [T.SHALLOW]: [90, 200, 210], [T.SAND]: [235, 212, 156], [T.GRASS]: [80, 150, 72], [T.ROAD]: [60, 62, 70], [T.BRIDGE]: [80, 82, 90], [T.LOT]: [150, 140, 170], [T.DOCK]: [150, 105, 66], [T.POOL]: [70, 195, 234] };
  for (let i = 0; i < W * H; i++) { const c = C[map.ground[i]] || [200, 192, 180]; img.data.set([...c, 255], i * 4); }
  x.putImageData(img, 0, 0);
}
function drawMinimap() {
  const s = mm.width, z = 3, cx = player.x, cy = player.y;
  mmx.save(); mmx.clearRect(0, 0, s, s);
  mmx.translate(s / 2, s / 2); mmx.rotate(Math.PI / 4); mmx.scale(z, z); mmx.translate(-cx, -cy);
  mmx.imageSmoothingEnabled = false; mmx.drawImage(mmBase, 0, 0);
  mmx.restore();
  mmx.fillStyle = '#ffffff'; mmx.strokeStyle = '#7a4cff'; mmx.lineWidth = 3;
  mmx.beginPath(); mmx.arc(s / 2, s / 2, 6, 0, 7); mmx.fill(); mmx.stroke();
}

// ---------- Boucle ----------
const label = document.getElementById('district');
let last = performance.now(), lastDist = '', mmT = 0;
const pv = new THREE.Vector3();
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  keyboard();
  if (driving) { updateCar(dt); if (!myCar.path.length) marker.visible = false; }
  else { player.update(dt); if (!player.path.length) marker.visible = false; }
  traffic.update(dt, (x, y) => (Math.floor(player.x) === x && Math.floor(player.y) === y) || (Math.floor(myCar.x) === x && Math.floor(myCar.y) === y));
  const near = !driving && Math.hypot(myCar.x - player.x, myCar.y - player.y) < 2.2;
  carBtn.hidden = !(near || driving);
  for (const n of npcs) { if (!n.path.length && R() < dt * .5) wander(n); n.update(dt); }
  updateRemotes(dt);
  netTick(dt);
  waterMat.uniforms.uTime.value = now / 1000;
  // caméra : suit le joueur, alignée sur la grille de pixels (pas de scintillement)
  const tgt = new THREE.Vector3(player.x, .8, player.y);
  const a = tgt.dot(SCR_R), b = tgt.dot(SCR_U);
  tgt.addScaledVector(SCR_R, Math.round(a * PPU) / PPU - a).addScaledVector(SCR_U, Math.round(b * PPU) / PPU - b);
  camera.position.copy(tgt).addScaledVector(CAM_DIR, 200);
  camera.updateMatrixWorld();
  sun.position.set(player.x + 30, 22, player.y - 14); sun.target.position.set(player.x, 0, player.y); sun.target.updateMatrixWorld();
  pv.set(player.x, .75, player.y).applyMatrix4(camera.matrixWorldInverse); cut.uPlayer.value.copy(pv);
  const d = districtAt(Math.floor(player.x), Math.floor(player.y));
  if (d !== lastDist) { lastDist = d; label.textContent = d; }
  if ((mmT += dt) > .1) { mmT = 0; drawMinimap(); }
  renderer.render(scene, camera);
  drawBubbles();
  requestAnimationFrame(frame);
}
// ---------- Multijoueur ----------
const serverUrl = new URLSearchParams(location.search).get('server') || SERVER_URL;
let net = null, online = false, myId = 0, lastPathRef = null, sendT = 0;
const remotes = new Map();
const $ = id => document.getElementById(id);
function setNet(txt, ok) { $('net').textContent = txt; $('net').className = ok ? '' : 'off'; }
function addRemote(p) {
  if (remotes.has(p.id)) return;
  const av = new Avatar(p.look, Math.floor(p.x), Math.floor(p.y), p.name);
  av.x = p.x; av.y = p.y; av.place();
  const r = { id: p.id, name: p.name, av, car: null, tgt: null };
  remotes.set(p.id, r); applyPos(r, p);
}
function removeRemote(id) {
  const r = remotes.get(id); if (!r) return;
  scene.remove(r.av.root, r.av.shadow); r.av.mesh.material.dispose();
  if (r.car) scene.remove(r.car);
  remotes.delete(id);
}
function applyPos(r, m) {
  if (m.car) {
    if (!r.car || r.carKey !== m.car.type + m.car.color) { if (r.car) scene.remove(r.car); r.car = makeCar(m.car.type, m.car.color); r.carKey = m.car.type + m.car.color; scene.add(r.car); r.car.position.set(m.x, 0, m.y); r.car.rotation.y = m.car.rot; }
    r.tgt = { x: m.x, y: m.y, rot: m.car.rot };
    r.av.visible = false; r.av.x = m.x; r.av.y = m.y;
    return;
  }
  if (r.car) { scene.remove(r.car); r.car = null; r.av.visible = true; }
  if (Math.hypot(r.av.x - m.x, r.av.y - m.y) > 3) { r.av.x = m.x; r.av.y = m.y; r.av.place(); }
  const path = (m.path || []).map(([x, y]) => ({ x, y }));
  r.av.path = path.length ? path : (Math.hypot(r.av.x - m.x, r.av.y - m.y) > .6 ? [{ x: Math.floor(m.x), y: Math.floor(m.y) }] : []);
}
function updateRemotes(dt) {
  for (const r of remotes.values()) {
    if (r.car && r.tgt) {
      const k = Math.min(1, dt * 8);
      r.car.position.x += (r.tgt.x - r.car.position.x) * k; r.car.position.z += (r.tgt.y - r.car.position.z) * k;
      let d = r.tgt.rot - r.car.rotation.y; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; r.car.rotation.y += d * k;
    } else r.av.update(dt);
  }
}
function netTick(dt) {
  if (!online) return;
  sendT += dt;
  const pathChanged = !driving && player.path !== lastPathRef && player.path.length;
  if (pathChanged || sendT > (driving ? .2 : 1.5)) {
    lastPathRef = player.path; sendT = 0;
    net.send({ t: 'pos', x: driving ? myCar.x : player.x, y: driving ? myCar.y : player.y, path: driving ? [] : player.path.map(s => [s.x, s.y]),
      car: driving ? { type: myCar.type, color: myCar.color, rot: myCar.rot } : null,
      ownCar: { type: myCar.type, color: myCar.color, x: myCar.x, y: myCar.y, rot: myCar.rot } });
  }
}
// --- chat : bulles façon Habbo (elles montent quand un nouveau message arrive) ---
const bubbles = [], hv = new THREE.Vector3();
function bubble(actor, name, text, me) {
  for (const b of bubbles) b.up += 1;
  const el = document.createElement('div'); el.className = 'bub' + (me ? ' me' : '');
  const bn = document.createElement('b'); bn.textContent = name + ' :'; el.append(bn, document.createTextNode(' ' + text));
  $('bubbles').appendChild(el);
  bubbles.push({ el, x: actor.x, y: actor.y, up: 0, born: performance.now() });
}
function drawBubbles() {
  const now = performance.now();
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i], age = (now - b.born) / 1000;
    if (age > 14 || b.up > 9) { b.el.remove(); bubbles.splice(i, 1); continue; }
    hv.set(b.x, AV_H * 1.02, b.y).project(camera);
    b.el.style.left = ((hv.x + 1) / 2 * innerWidth) + 'px';
    b.el.style.top = ((1 - hv.y) / 2 * innerHeight - b.up * 31 - age * 3) + 'px';
    b.el.style.opacity = age > 12 ? String(Math.max(0, 14 - age) / 2) : '1';
  }
}
function logLine(html, cls) {
  const d = document.createElement('div'); d.className = cls || ''; d.innerHTML = html; $('chatlog').appendChild(d);
  while ($('chatlog').children.length > 5) $('chatlog').firstChild.remove();
  setTimeout(() => { d.style.opacity = '0'; setTimeout(() => d.remove(), 700); }, 15000);
}
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
$('chatbar').addEventListener('submit', e => {
  e.preventDefault();
  const v = $('chatin').value.trim(); $('chatin').value = ''; $('chatin').blur();
  if (!v) return;
  let m;
  if (/^\/g\s+/i.test(v)) m = { t: 'chat', scope: 'global', text: v.replace(/^\/g\s+/i, '') };
  else if (/^\/mp\s+\S+\s+/i.test(v)) { const [, to, text] = v.match(/^\/mp\s+(\S+)\s+(.+)$/i); m = { t: 'pm', to, text }; }
  else m = { t: 'chat', scope: 'local', text: v };
  if (online) net.send(m);
  else if (m.t === 'chat') bubble(player, player.name || 'Moi', v.replace(/^\/g\s+/i, ''), true);
  else logLine('Messages privés : il faut être connecté au serveur.', 'sys');
});
function onNet(m) {
  switch (m.t) {
    case 'auth':
      if (!m.ok) { if (m.expired) { localStorage.removeItem('civora-token'); showLogin(); } else { showLogin(); $('lgerr').textContent = m.err; } return; }
      localStorage.setItem('civora-token', m.token);
      online = true; myId = m.id; player.name = m.name; showName(); $('login').hidden = true; setNet('● En ligne', true);
      if (m.profile.look) {
        player.setLook(m.profile.look);
        if (walkable(m.profile.x, m.profile.y)) { player.x = m.profile.x + .5; player.y = m.profile.y + .5; player.path = []; player.place(); }
        if (m.profile.car && walkable(m.profile.car.x, m.profile.car.y)) { myCar.x = m.profile.car.x + .5; myCar.y = m.profile.car.y + .5; myCar.rot = m.profile.car.rot || 0; placeCar(); }
        save();
      } else editor(true);
      sendT = 99;
      break;
    case 'snap': for (const p of m.players) addRemote(p); break;
    case 'join': addRemote(m.p); break;
    case 'leave': removeRemote(m.id); break;
    case 'pos': { const r = remotes.get(m.id); if (r) applyPos(r, m); break; }
    case 'look': { const r = remotes.get(m.id); if (r) r.av.setLook(m.look); break; }
    case 'chat': {
      const a = m.id === myId ? player : remotes.get(m.id)?.av;
      if (m.scope === 'global') logLine(`<b>[Global] ${esc(m.name)} :</b> ${esc(m.text)}`, 'g');
      else if (a) bubble(a, m.name, m.text, m.id === myId);
      break;
    }
    case 'pm': logLine(m.mine ? `<b>→ ${esc(m.to)} :</b> ${esc(m.text)}` : `<b>✉ ${esc(m.from)} :</b> ${esc(m.text)}`, 'pm'); break;
    case 'sys': logLine(esc(m.text), 'sys'); break;
    case 'correct': player.x = m.x; player.y = m.y; player.path = []; player.place(); break;
    case 'kicked': online = false; setNet('Déconnecté', false); logLine(esc(m.msg), 'sys'); break;
    case 'disconnected':
      if (!online) return;
      online = false; setNet('Reconnexion…', false);
      for (const id of [...remotes.keys()]) removeRemote(id);
      setTimeout(async function retry() {
        if (await net.connect()) { const tok = localStorage.getItem('civora-token'); if (tok) net.send({ t: 'resume', token: tok }); }
        else setTimeout(retry, 4000);
      }, 2000);
      break;
  }
}
function showLogin() {
  $('login').hidden = false;
  if (saved && saved.name && !$('lgname').value) $('lgname').value = saved.name;
  const go = t => { $('lgerr').textContent = ''; net.send({ t, name: $('lgname').value.trim(), pass: $('lgpass').value }); };
  $('lglogin').onclick = () => go('login');
  $('lgreg').onclick = () => go('register');
  $('lgpass').onkeydown = e => { if (e.key === 'Enter') go('login'); };
  $('lgsolo').onclick = () => { $('login').hidden = true; net.closedByUs = true; try { net.ws.close(); } catch (e) { /* */ } net = null; setNet('Solo', false); if (!saved || !saved.name) editor(true); };
}
async function startSession() {
  if (serverUrl) {
    net = new Net(serverUrl, onNet);
    setNet('Connexion…', false);
    if (await net.connect()) {
      const tok = localStorage.getItem('civora-token');
      if (tok) net.send({ t: 'resume', token: tok }); else showLogin();
      return;
    }
    net = null; setNet('Solo (serveur injoignable)', false);
  }
  if (!saved || !saved.name) editor(true);
}

resize();
document.getElementById('loader').hidden = true;
startSession();
requestAnimationFrame(frame);
window.civora3d = { remotes, get online() { return online; }, player, map, npcs, camera, renderer, scene, zoom, traffic, myCar, enterCar, leaveCar, driveTo };
