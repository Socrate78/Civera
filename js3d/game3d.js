// CIVORA 3D — ville de Miami en 3D, rendu pixel art (rendu basse résolution agrandi sans lissage).
// Caméra isométrique fixe (comme Habbo), avatars pixel art dessinés par code (habbo.js).
import * as THREE from 'three';
import { buildZone, districtAt, T, W, H, MAFIA_X } from './zone.js';
import { buildKitScene, buildGround, billboard, spriteMaterial, ghostMaterial, shared, kitTex } from './kit3d.js';
import { openCreator } from './creator.js';
import { NavGrid } from '../js/core/pathfinding.js';
import { SERVER_URL } from './config.js';
import { Net } from './net.js';
import { buildInteriors } from './interiors.js';
import { ROOMS, roomAt } from './rooms-data.js';
import { cleanAvatar } from './looks.js';
const DEFAULT_LOOK = { gender: 'm', tenue: 'classique', coupe: 'chauve' };

// ---------- Rendu ----------
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = false;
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

// ---------- Carte : première zone, faite des éléments des planches de référence ----------
const kit = await (await fetch('assets/kit/kit.json?v=1')).json();
const map = buildZone(kit);

// sol et mer faits des tuiles de référence
const sea = buildGround(scene, map);
const waterMat = { uniforms: { uTime: { value: 0 } } };
// la ville noire autour du quartier mafia (bord de carte)
const edge = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ color: '#15151c' }));
edge.rotation.x = -Math.PI / 2; edge.position.set(MAFIA_X - 200 - .01, -.02, H / 2); scene.add(edge);
// bâtiments, décor, végétation, véhicules garés
buildKitScene(scene, map, kit, CAM_Q, SCR_R, SCR_U);
// halos des lampadaires et néons (côté mafia, la nuit)
{
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.3, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const gt = new THREE.CanvasTexture(c);
  const glow = (px, py, pz, col, size, op) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false })); sp.position.set(px, py, pz); sp.scale.set(size, size, 1); scene.add(sp); };
  for (const l of map.lamps) glow(l.x, l.key === 'reverbere_double' ? 4.2 : 3.6, l.y, '#ffd38a', 3.2, .55);
  for (const o of map.objects) {
    if (o.key === 'porte_club') glow(o.fx - o.w * .4, 3.2, o.fz - .2, '#ff4fa0', 5, .45);
    if (o.key === 'baril_feu') glow(o.fx - .8, 1.6, o.fz - .8, '#ff8a2a', 3.2, .6);
    if (o.key === 'neon_miami') glow(o.fx - 1, 1.6, o.fz - 1, '#ff7fd8', 4, .35);
  }
}

// intérieurs (Don's Bar, appartement) : tout ce qui précède est la ville, masquée quand on est dans une pièce
const outdoor = scene.children.slice();
const inter = await buildInteriors(scene, map, CAM_Q, SCR_R, SCR_U);

// ---------- Personnages ----------
const SPEED = 2.4, STEP = 0.24;   // cases par seconde, distance par image de marche
const AV_H = 1.6, AV_W = .7;
const avatarGeo = new THREE.PlaneGeometry(AV_W, AV_H); avatarGeo.translate(0, AV_H / 2 - 5 / 28, 0); avatarGeo.applyQuaternion(CAM_Q);
const shadowGeo = new THREE.CircleGeometry(.36, 16); shadowGeo.rotateX(-Math.PI / 2); shadowGeo.scale(1, 1, .6);
const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: .32, depthWrite: false });

// Sprites des personnages : découpés tels quels dans les planches de référence (assets/chars/).
// chars.json : [largeur, hauteur, pixels par case] de chaque image (normal, marche, course, arme, dos1-4, poses).
const CHARS = await (await fetch('assets/chars/chars.json?v=2')).json();
// tenues modulaires (assets/chars/mod/) : chargées seulement quand quelqu'un les porte
const MOD = await (await fetch('assets/chars/mod/mod.json?v=1')).json();
Object.assign(CHARS, MOD);
const texLoader = new THREE.TextureLoader(), texCache = {};
const charTex = new Proxy({}, { get(_, key) {
  if (!texCache[key]) {
    const t = texLoader.load('assets/chars/' + (MOD[key] ? 'mod/' + key + '.png?v=1' : key + '.png?v=2'));
    t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4;
    texCache[key] = t;
  }
  return texCache[key];
} });
// nom de pose du jeu → cadre de la planche modulaire
const MOD_FRAME = { normal: 'debout', face1: 'f1', face2: 'f2', face3: 'f3', face4: 'f4', dos1: 'b1', dos2: 'b2', dos3: 'b3', dos4: 'b4', chaise: 'assise' };
export const POSES = { salut: 'Saluer', danse: 'Danser', chaise: 'S’asseoir', terre: 'Assis par terre', accroupi: 'Accroupi', saut: 'Sauter', combat: 'Combat', blesse: 'Blessé' };
const FACE_LEFT = new Set(['normal', 'salut', 'terre', 'danse']);
const unitPlane = new THREE.PlaneGeometry(1, 1); unitPlane.translate(0, .5, 0);

class Avatar {
  constructor(look, x, y, name) {
    this.look = cleanAvatar(look); this.name = name;
    this.x = x + .5; this.y = y + .5; this.path = []; this.dist = 0; this.flip = false; this.back = false; this.run = false; this.action = null; this.t = 0;
    this.root = new THREE.Object3D(); this.root.quaternion.copy(CAM_Q);
    this.mesh = new THREE.Mesh(unitPlane, spriteMaterial(charTex.m_normal));
    this.ghost = new THREE.Mesh(unitPlane, ghostMaterial(charTex.m_normal)); this.ghost.renderOrder = 50;
    this.root.add(this.mesh, this.ghost);
    this.shadow = new THREE.Mesh(shadowGeo, shadowMat);
    scene.add(this.root, this.shadow);
    this.pose = ''; this.setPose('normal');
    this.place();
  }
  setLook(look) { this.look = cleanAvatar(look); this.pose = ''; this.setPose(this.poseName || 'normal'); }
  get modular() { return this.look.tenue !== 'classique'; }
  // les sprites de face regardent vers la droite, ceux de dos vers la gauche : miroir selon la direction
  setPose(p) {
    this.poseName = p;
    // certains sprites des planches regardent vers la gauche (dos, debout, salut…) : on les retourne pour garder la direction de marche
    let key, flip;
    if (this.modular) {   // planche modulaire : de face vers la droite, de dos vers la gauche
      key = 'm_' + this.look.tenue + '_' + this.look.coupe + '_' + (MOD_FRAME[p] || 'debout');
      flip = p.startsWith('dos') ? !this.flip : this.flip;
    } else {
      if (p.startsWith('face')) p = +p[4] % 2 ? 'walk' : 'normal';
      key = this.look.gender + '_' + p; flip = (p.startsWith('dos') || FACE_LEFT.has(p)) ? !this.flip : this.flip;
    }
    if (this.pose === key + flip) return;
    this.pose = key + flip;
    const [w, h, ppu] = CHARS[key];
    this.mesh.material.uniforms.map.value = charTex[key]; this.ghost.material.uniforms.map.value = charTex[key];
    this.mesh.scale.set((flip ? -1 : 1) * w / ppu, h / ppu, 1); this.ghost.scale.copy(this.mesh.scale);
  }
  get visible() { return this.root.visible; }
  set visible(v) { this.root.visible = v; this.shadow.visible = v; }
  // direction : de dos si on s'éloigne de la caméra ; un pas purement latéral à l'écran (dx + dy = 0) garde face/dos d'avant
  faceDelta(dx, dy) { if (!dx && !dy) return; if (dx + dy) this.back = dx + dy < 0; const sx = dx - dy; if (sx) this.flip = this.back ? sx > 0 : sx < 0; else this.flip = dx < 0; }
  walkTo(tx, ty) {
    const p = map.nav.findPath(Math.floor(this.x), Math.floor(this.y), tx, ty, 'x');
    if (p) { this.path = p; this.run = p.length > 10; this.action = null; }
    return !!p;
  }
  doAction(a) { this.action = a; this.t = 0; this.path = []; }
  update(dt) {
    this.t += dt; let lift = 0;
    if (this.path.length) {
      this.action = null;
      const sp = this.run ? SPEED * 1.75 : SPEED;
      const t = this.path[0], tx = t.x + .5, ty = t.y + .5, vx = tx - this.x, vy = ty - this.y, d = Math.hypot(vx, vy), st = sp * dt;
      this.faceDelta(Math.sign(Math.round(vx * 10)), Math.sign(Math.round(vy * 10)));
      if (d <= st) { this.x = tx; this.y = ty; this.path.shift(); } else { this.x += vx / d * st; this.y += vy / d * st; }
      this.dist += Math.min(st, d);
      if (this.back) this.setPose('dos' + (1 + Math.floor(this.dist / .32) % 4));       // marche de dos : 4 cadres
      else if (this.modular) this.setPose('face' + (1 + Math.floor(this.dist / (this.run ? .36 : .3)) % 4));   // 4 cadres de face
      else { const ph = Math.floor(this.dist / (this.run ? .5 : .42)) % 2; this.setPose(this.run ? (ph ? 'run' : 'walk') : (ph ? 'walk' : 'normal')); }
    } else if (this.action) {
      this.setPose(this.action);
      if (this.action === 'saut') lift = Math.max(0, Math.sin(this.t * 6)) * .35;
      if (this.action === 'danse') lift = Math.abs(Math.sin(this.t * 7)) * .06;
    } else { this.setPose(this.back ? 'dos2' : 'normal'); this.dist = 0; }
    this.bob = lift;
    this.place();
  }
  place() {
    this.root.position.set(this.x, this.bob || 0, this.y); this.shadow.position.set(this.x, .02, this.y);
    // assis : on avance le sprite vers la caméra (même place à l'écran) pour qu'il passe devant le canapé ou le tabouret
    if (this.action === 'chaise') this.root.position.addScaledVector(CAM_DIR, 3);
  }
}

// joueur : look sauvegardé (ou par défaut)
const SAVE = 'civora3d-save';
let saved = null; try { saved = JSON.parse(localStorage.getItem(SAVE) || 'null'); } catch (e) { /* rien */ }
const start = saved && saved.pos && map.nav.inside(saved.pos.x, saved.pos.y) && !map.nav.isStaticBlocked(saved.pos.x, saved.pos.y) ? saved.pos : map.spawn;
const player = new Avatar(saved ? saved.look : DEFAULT_LOOK, start.x, start.y, saved ? saved.name : '');
function save() { try { localStorage.setItem(SAVE, JSON.stringify({ look: player.look, name: player.name, pos: { x: Math.floor(player.x), y: Math.floor(player.y) }, car: typeof myCar === 'undefined' ? null : { type: myCar.type, color: myCar.color, x: Math.floor(myCar.x), y: Math.floor(myCar.y), rot: myCar.rot } })); } catch (e) { /* stockage plein */ } }
setInterval(save, 5000); addEventListener('pagehide', save);
function showName() { document.getElementById('pseudo').textContent = player.name ? '♛ ' + player.name : ''; }
const WARDROBE_KEY = 'civora3d-wardrobe';
let wardrobe = ['classique'];
try {
  const owned = JSON.parse(localStorage.getItem(WARDROBE_KEY) || 'null');
  if (Array.isArray(owned)) wardrobe = [...new Set(['classique', ...owned.filter(k => ['bomber', 'cuir', 'torse'].includes(k))])];
} catch (e) { /* vestiaire neuf */ }
const editor = first => {
  openCreator({ look: player.look, name: player.name, first, unlocked: wardrobe, onBuy: (key, price) => {
    if (wardrobe.includes(key)) return true;
    if (career.cash < price) { document.getElementById('crnote').textContent = 'Solde insuffisant : il te faut ' + price + '.'; return false; }
    career.cash -= price;
    wardrobe = [...wardrobe, key];
    try { localStorage.setItem(WARDROBE_KEY, JSON.stringify(wardrobe)); } catch (e) { /* stockage indisponible */ }
    saveCareer();
    document.getElementById('crnote').textContent = 'Tenue débloquée ! Elle est maintenant dans ton vestiaire.';
    return true;
  }, onDone: (look, name) => {
    player.setLook(look); if (!online) player.name = name; showName(); save();
    if (online) net.send({ t: 'look', look });
  } });
  const inp = document.getElementById('crname'); inp.disabled = online; if (online) inp.value = player.name;
};
document.getElementById('me').addEventListener('click', () => editor(false));
// Actions (poses des planches de référence)
{
  const box = document.getElementById('actions');
  box.innerHTML = Object.entries(POSES).map(([k, n]) => `<button data-pose="${k}">${n}</button>`).join('');
  box.addEventListener('click', e => { const b = e.target.closest('[data-pose]'); if (!b) return; player.doAction(b.dataset.pose); box.hidden = true; if (typeof sendT !== 'undefined') sendT = 99; });
  document.getElementById('actbtn').addEventListener('click', () => { box.hidden = !box.hidden; });
}
showName();

// passants (PNJ, clairement des habitants : pas de faux joueurs)
const R = (() => { let s = 99; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
const pick = o => { const k = Object.keys(o); return k[Math.floor(R() * k.length)]; };
const npcs = [];
const walkable = (x, y) => map.nav.inside(x, y) && !map.nav.isStaticBlocked(x, y);
function randomLook() { return { gender: R() < .5 ? 'f' : 'm' }; }
const RESIDENTS = [
  ['Maya', 'Serveuse', 'Bienvenue dans le quartier ! Tu connais déjà les bonnes adresses ?'],
  ['Enzo', 'Mécanicien', 'Les rues sont animées ce soir. Garde un œil sur ta voiture.'],
  ['Lina', 'Étudiante', 'Le front de mer est magnifique à cette heure.'],
  ['Noah', 'Livreur', 'Je connais chaque ruelle de Miami, même les plus discrètes.'],
  ['Sofia', 'Commerçante', 'Les boutiques du quartier ont toujours quelque chose à proposer.'],
  ['Diego', 'Barman', 'Passe au Don’s Bar quand tu veux prendre une pause.'],
  ['Inès', 'Habitante', 'Tu viens d’arriver ? Ici, tout le monde finit par se connaître.'],
  ['Lucas', 'Agent immobilier', 'Il y a de beaux appartements dans le quartier.']
];
for (let k = 0; k < RESIDENTS.length; k++) {
  let x, y, tries = 0;
  do { x = Math.floor(R() * 60); y = Math.floor(R() * H); } while (!walkable(x, y) && ++tries < 80);
  if (walkable(x, y)) {
    const [name, job, greeting] = RESIDENTS[k];
    const npc = new Avatar(randomLook(), x, y, name);
    Object.assign(npc, { residentId: k, job, greeting });
    npcs.push(npc);
  }
}
// Rencontres et progression locale : chaque habitant ne rapporte de l'XP qu'une fois.
const RESIDENT_PROGRESS_KEY = 'civora3d-resident-progress';
let residentProgress = { xp: 0, met: [] };
try {
  const p = JSON.parse(localStorage.getItem(RESIDENT_PROGRESS_KEY) || 'null');
  if (p && Number.isFinite(p.xp) && Array.isArray(p.met)) residentProgress = { xp: Math.max(0, p.xp), met: p.met.filter(Number.isInteger) };
} catch (e) { /* progression neuve */ }
const talkBtn = document.getElementById('talkbtn');
const residentPanel = document.getElementById('residentpanel');
let nearbyResident = null;
function renderResidentProgress() {
  const level = Math.floor(residentProgress.xp / 100) + 1;
  document.getElementById('residentprogress').textContent = 'Niveau ' + level + ' · ' + residentProgress.xp + ' XP · ' + residentProgress.met.length + '/8 habitants';
}
function updateResidentInteraction() {
  nearbyResident = null;
  if (!driving && !inRoom) {
    let best = 2.6;
    for (const n of npcs) {
      const d = Math.hypot(player.x - n.x, player.y - n.y);
      if (d < best) { best = d; nearbyResident = n; }
    }
  }
  talkBtn.hidden = !nearbyResident;
}
talkBtn.addEventListener('click', () => {
  if (!nearbyResident) return;
  const n = nearbyResident;
  document.getElementById('residentname').textContent = n.name;
  document.getElementById('residentjob').textContent = n.job;
  document.getElementById('residentgreeting').textContent = '« ' + n.greeting + ' »';
  const met = residentProgress.met.includes(n.residentId);
  const meet = document.getElementById('residentmeet');
  meet.textContent = met ? 'Déjà rencontré' : 'Faire connaissance · +25 XP';
  meet.disabled = met;
  meet.onclick = () => {
    if (residentProgress.met.includes(n.residentId)) return;
    residentProgress.met.push(n.residentId);
    residentProgress.xp += 25;
    if (residentProgress.met.length === 3 && !residentProgress.welcomeClaimed) {
      residentProgress.xp += 100;
      residentProgress.welcomeClaimed = true;
      document.getElementById('residentgreeting').textContent = 'Mission terminée ! Bonus de bienvenue : +100 XP.';
    }
    try { localStorage.setItem(RESIDENT_PROGRESS_KEY, JSON.stringify(residentProgress)); } catch (e) { /* stockage indisponible */ }
    renderResidentProgress();
    meet.textContent = 'Rencontre enregistrée ✓';
    meet.disabled = true;
  };
  jobStart.disabled = !!career.active;
  residentPanel.hidden = false;
});
document.getElementById('residentclose').addEventListener('click', () => { residentPanel.hidden = true; });
renderResidentProgress();

// ---------- Petits boulots & économie locale (sauvegarde sur cet appareil) ----------
const CAREER_KEY = 'civora3d-career';
let career = { cash: 250, completed: 0, active: null };
try {
  const c = JSON.parse(localStorage.getItem(CAREER_KEY) || 'null');
  if (c && Number.isFinite(c.cash) && Number.isFinite(c.completed)) career = { cash: Math.max(0, c.cash), completed: Math.max(0, c.completed), active: c.active || null };
} catch (e) { /* nouvelle sauvegarde */ }
const jobStatus = document.getElementById('jobstatus');
const jobStart = document.getElementById('jobstart');
const jobTargets = {
  'Serveuse': { x: 8, y: 27, place: 'The Don’s Bar', task: 'Apporte une commande au Don’s Bar.' },
  'Barman': { x: 8, y: 27, place: 'The Don’s Bar', task: 'Rejoins le bar pour prendre ton service.' },
  'Mécanicien': { x: 50, y: 34, place: 'Le parking du bord de mer', task: 'Va vérifier le véhicule au parking.' },
  'Livreur': { x: 17, y: 27, place: 'Pawn Shop', task: 'Dépose le colis au Pawn Shop.' },
  'Commerçante': { x: 17, y: 27, place: 'Pawn Shop', task: 'Va réapprovisionner la boutique.' },
  'Agent immobilier': { x: 3, y: 27, place: 'Résidence', task: 'Va faire visiter la résidence.' },
  'Étudiante': { x: 3, y: 27, place: 'Résidence', task: 'Apporte les documents à la résidence.' },
  'Habitante': { x: 8, y: 27, place: 'The Don’s Bar', task: 'Récupère un petit paquet au bar.' }
};
function saveCareer() {
  try { localStorage.setItem(CAREER_KEY, JSON.stringify(career)); } catch (e) { /* stockage indisponible */ }
  renderCareer();
}
function renderCareer() {
  document.getElementById('jobcash').textContent = ' : sprites des planches de référence ----------
const isRoad = (x, y) => map.at(x, y) === T.ROAD;
const roadNav = new NavGrid(W, H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!isRoad(x, y)) roadNav.block(x, y);
const CAR_S = 64;
// voiture : la planche la montre de 3/4, nez vers le bas à gauche ; miroir quand elle roule vers la droite de l'écran
// Voiture : si la planche existe sous 4 angles (berline4, cabrio4), on prend la vue qui correspond à la direction ;
// sinon l'unique vue (nez vers le bas à gauche) est retournée en miroir.
const VIEW_OF = rot => { const dx = Math.round(Math.cos(rot)), dz = Math.round(-Math.sin(rot)); return dx > 0 ? 'ad' : dx < 0 ? 'arg' : dz > 0 ? 'ag' : 'ard'; };
function carSprite(key) {
  const multi = !!kit[key + '_ad'];
  const parts = {};
  const make = k => { const meta = kit[k], sc = (kit[k].sheet === 'vehang') ? 126 : CAR_S, b = billboard(k, meta, sc, CAM_Q, { cut: false });
    b.w = meta.fx * meta.w / (.7071 * sc); b.d = (1 - meta.fx) * meta.w / (.7071 * sc); b.root.visible = false; scene.add(b.root); return b; };
  if (multi) for (const v of ['ad', 'ag', 'ard', 'arg']) parts[v] = make(key + '_' + v); else parts.one = make(key);
  let cur = null;
  return { key, get root() { return cur ? cur.root : parts.one ? parts.one.root : parts.ad.root; },
    remove() { for (const p of Object.values(parts)) scene.remove(p.root); },
    set(x, z, rot) {
      let b, flip = false;
      if (multi) b = parts[VIEW_OF(rot)]; else { b = parts.one; flip = Math.cos(rot) + Math.sin(rot) > 0; b.mesh.scale.x = flip ? -1 : 1; }
      if (cur && cur !== b) cur.root.visible = false;
      cur = b; b.root.visible = true;
      b.root.position.set(x + (flip ? b.d : b.w) / 2, 0, z + (flip ? b.w : b.d) / 2);
    } };
}
// Voitures de la ville : garées, immobiles (pas d'animation). Chaque voiture bloque les cases qu'elle occupe.
const PARKED = [
  ['berline4', MAFIA_X, 8, Math.PI / 2], ['police', MAFIA_X, 18, Math.PI / 2], ['break', MAFIA_X, 46, Math.PI / 2],
  ['limousine', MAFIA_X + 3, 12, -Math.PI / 2], ['van_noir', MAFIA_X + 3, 52, -Math.PI / 2], ['berline4', MAFIA_X + 3, 62, -Math.PI / 2],
  ['pickup', 10, 30, Math.PI], ['fourgon_blinde', 22, 30, Math.PI], ['van_surf', 44, 33, 0]
];
const traffic = { cars: [] };
for (const [k, x, z, rot] of PARKED) {
  if (!isRoad(x, z)) continue;
  const spr = carSprite(k); spr.set(x + .5, z + .5, rot);
  const along = Math.abs(Math.cos(rot)) > .5;   // voiture orientée selon x
  for (let i = -1; i <= 1; i++) { const tx = along ? x + i : x, tz = along ? z : z + i;
    if (map.nav.inside(tx, tz)) { map.nav.block(tx, tz); roadNav.block(tx, tz); } }
  traffic.cars.push({ spr, key: k, x, z });
}
// voiture personnelle : cabriolet rouge garé près du resort
function curbNear(x0, y0) {
  for (let r = 1; r < 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = x0 + dx, y = y0 + dy;
    if (walkable(x, y) && !isRoad(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => isRoad(x + a, y + b))) return { x, y };
  }
  return null;
}
const carSave = (saved && saved.car && saved.car.type === 'cabrio4') ? saved.car : null;
const myCar = { type: 'cabrio4', color: 'blanc', path: [], rot: -Math.PI / 2 };
{ const p = carSave && walkable(carSave.x, carSave.y) ? carSave : { x: 50, y: 34 };
  myCar.x = p.x + .5; myCar.y = p.y + .5; myCar.rot = carSave ? carSave.rot || 0 : -Math.PI / 2; }
myCar.spr = carSprite('cabrio4');
const placeCar = () => myCar.spr.set(myCar.x, myCar.y, myCar.rot);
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
    const seat = t && inRoom ? inter.seatAt(t.x, t.y) : null;
    if (t && driving) driveTo(t.x, t.y);
    else if (seat) goSit(seat);
    else if (t && player.seated) { standUp(); if (walkable(t.x, t.y)) player.walkTo(t.x, t.y); }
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
  if (player.seated) standUp();
  const x = Math.floor(player.x), y = Math.floor(player.y);
  if (map.nav.canStep(x, y, dx, dy, 'x')) player.path = [{ x: x + dx, y: y + dy }];
  else if (dx && map.nav.canStep(x, y, dx, 0, 'x')) player.path = [{ x: x + dx, y }];
  else if (dy && map.nav.canStep(x, y, 0, dy, 'x')) player.path = [{ x, y: y + dy }];
}

// ---------- Entrer / sortir des bâtiments, s'asseoir ----------
const doorBtn = document.getElementById('doorbtn');
let inRoom = null, doorAction = null;
function setRoom(id) {
  inRoom = id;
  for (const o of outdoor) o.visible = !id;
  inter.show(id);
  scene.background.set(id ? '#0d0b14' : '#1b2140');
  document.getElementById('mmwrap').style.display = id ? 'none' : '';
}
function warp(x, y, id) {
  standUp(); player.x = x + .5; player.y = y + .5; player.path = []; player.action = null; player.place();
  setRoom(id); warpTo = id || 'out'; sendT = 99; save();
}
function updateRoom() {
  doorAction = null;
  if (driving) { doorBtn.hidden = true; return; }
  if (inRoom) {
    const R = ROOMS[inRoom];
    if (Math.hypot(player.x - R.exit.x - .5, player.y - R.exit.y - .5) < 2.2) {
      doorAction = () => warp(R.door.x, R.door.y, null);
      doorBtn.textContent = '🚪 Sortir';
    }
  } else {
    let nearest = null, nearestDistance = Infinity;
    for (const [id, R] of Object.entries(ROOMS)) {
      const distance = Math.hypot(player.x - R.door.x - .5, player.y - R.door.y - .5);
      if (distance < nearestDistance) { nearest = { id, room: R }; nearestDistance = distance; }
    }
    if (nearest && nearestDistance < 5.5) {
      const { id, room: R } = nearest;
      doorAction = () => warp(R.exit.x, R.exit.y + 1, id);
      doorBtn.textContent = '🚪 Entrer — ' + R.name;
    }
  }
  doorBtn.hidden = !doorAction;
}
doorBtn.addEventListener('click', () => { if (doorAction) doorAction(); });
function goSit(seat) {
  if (player.seated) standUp();
  const ap = inter.approach(seat); if (!ap) return;
  const here = Math.floor(player.x) === ap.x && Math.floor(player.y) === ap.y;
  if (here || player.walkTo(ap.x, ap.y)) player.pendingSeat = { seat, ap };
}
function standUp() {
  if (!player.seated) return;
  const { ap } = player.seated; player.seated = null; player.action = null;
  player.x = ap.x + .5; player.y = ap.y + .5; player.place();
}
function sitTick() {
  const ps = player.pendingSeat; if (!ps || player.path.length) return;
  player.pendingSeat = null;
  if (Math.floor(player.x) !== ps.ap.x || Math.floor(player.y) !== ps.ap.y) return;
  player.x = ps.seat.x; player.y = ps.seat.y; player.seated = ps; player.flip = ps.seat.flip; player.back = false; player.doAction('chaise'); sendT = 99;
}
setRoom(roomAt(Math.floor(player.x), Math.floor(player.y)));

// ---------- Mini-carte ----------
const mm = document.getElementById('mm'), mmx = mm.getContext('2d');
const mmBase = document.createElement('canvas'); mmBase.width = W; mmBase.height = H;
{
  const x = mmBase.getContext('2d'), img = x.createImageData(W, H);
  const C = { [T.WATER]: [40, 110, 160], [T.SHALLOW]: [90, 200, 210], [T.SAND]: [235, 212, 156], [T.GRASS]: [80, 150, 72], [T.ROAD]: [60, 62, 70], [T.BRIDGE]: [80, 82, 90], [T.LOT]: [150, 140, 170], [T.DOCK]: [150, 105, 66], [T.POOL]: [70, 195, 234], [T.TERRACE]: [240, 226, 205], [T.DECK]: [185, 130, 82], [T.SIDEWALK]: [110, 112, 120] };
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
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  keyboard();
  if (driving) { updateCar(dt); if (!myCar.path.length) marker.visible = false; }
  else { player.update(dt); sitTick(); if (!player.path.length) marker.visible = false; }
  const near = !driving && Math.hypot(myCar.x - player.x, myCar.y - player.y) < 2.2;
  carBtn.hidden = true;   // voitures = décor (achat et garage plus tard)
  updateRoom();
  updateResidentInteraction();
  updateJobShift();
  for (const n of npcs) { if (!n.path.length && R() < dt * .5) wander(n); n.update(dt); }
  updateRemotes(dt);
  netTick(dt);
  sea.material.uniforms.uScroll.value.set(now / 40000, now / 60000);
  // caméra : suit le joueur, alignée sur la grille de pixels (pas de scintillement)
  const tgt = new THREE.Vector3(player.x, .8, player.y);
  const a = tgt.dot(SCR_R), b = tgt.dot(SCR_U);
  tgt.addScaledVector(SCR_R, Math.round(a * PPU) / PPU - a).addScaledVector(SCR_U, Math.round(b * PPU) / PPU - b);
  camera.position.copy(tgt).addScaledVector(CAM_DIR, 200);
  camera.updateMatrixWorld();
  sun.position.set(player.x + 30, 22, player.y - 14); sun.target.position.set(player.x, 0, player.y); sun.target.updateMatrixWorld();
  const d = inRoom ? ROOMS[inRoom].name : districtAt(Math.floor(player.x), Math.floor(player.y));
  if (d !== lastDist) { lastDist = d; label.textContent = d; }
  if ((mmT += dt) > .1) { mmT = 0; drawMinimap(); }
  renderer.render(scene, camera);
  drawBubbles();
  requestAnimationFrame(frame);
}
// ---------- Multijoueur ----------
const serverUrl = new URLSearchParams(location.search).get('server') || SERVER_URL;
let net = null, online = false, myId = 0, lastPathRef = null, sendT = 0, warpTo = null;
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
  if (r.car) r.car.remove();
  remotes.delete(id);
}
function applyPos(r, m) {
  if (m.car) {
    const key = (kit[m.car.type] || kit[m.car.type + '_ad']) ? m.car.type : 'cabrio4';
    if (!r.car || r.carKey !== key) { if (r.car) r.car.remove(); r.car = carSprite(key); r.carKey = key; r.cx = m.x; r.cy = m.y; }
    r.tgt = { x: m.x, y: m.y, rot: m.car.rot };
    r.av.visible = false; r.av.x = m.x; r.av.y = m.y;
    return;
  }
  if (r.car) { r.car.remove(); r.car = null; r.av.visible = true; }
  if (Math.hypot(r.av.x - m.x, r.av.y - m.y) > 3) { r.av.x = m.x; r.av.y = m.y; r.av.place(); }
  const path = (m.path || []).map(([x, y]) => ({ x, y }));
  if (!path.length && m.pose && POSES[m.pose]) { r.av.doAction(m.pose); return; }
  r.av.path = path.length ? path : (Math.hypot(r.av.x - m.x, r.av.y - m.y) > .6 ? [{ x: Math.floor(m.x), y: Math.floor(m.y) }] : []);
}
function updateRemotes(dt) {
  for (const r of remotes.values()) {
    if (r.car && r.tgt) {
      const k = Math.min(1, dt * 8);
      r.cx += (r.tgt.x - r.cx) * k; r.cy += (r.tgt.y - r.cy) * k; r.car.set(r.cx, r.cy, r.tgt.rot);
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
      car: driving ? { type: myCar.type, color: myCar.color, rot: myCar.rot } : null, pose: driving ? null : player.action,
      ownCar: { type: myCar.type, color: myCar.color, x: myCar.x, y: myCar.y, rot: myCar.rot }, warp: warpTo });
    warpTo = null;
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
window.civora3d = { THREE, inter, remotes, get online() { return online; }, player, map, npcs, camera, renderer, scene, zoom, traffic, myCar, enterCar, leaveCar, driveTo };
 + career.cash.toLocaleString('fr-FR');
  document.getElementById('jobcount').textContent = career.completed + ' services';
  if (career.active) {
    jobStatus.textContent = career.active.task + ' Destination : ' + career.active.place + '.';
    jobStart.textContent = 'Service en cours';
    jobStart.disabled = true;
  } else {
    jobStatus.textContent = 'Aucun service en cours. Parle à un habitant pour travailler.';
    jobStart.textContent = 'Prendre un service';
    jobStart.disabled = false;
  }
}
function beginResidentJob(n) {
  const spec = jobTargets[n.job] || jobTargets['Habitante'];
  career.active = { residentId: n.residentId, job: n.job, x: spec.x, y: spec.y, place: spec.place, task: spec.task };
  saveCareer();
  document.getElementById('residentgreeting').textContent = 'Service accepté ! ' + spec.task;
  residentPanel.hidden = true;
  logLine('Service accepté : ' + esc(spec.task), 'sys');
}
jobStart.addEventListener('click', () => {
  if (!nearbyResident || career.active) return;
  beginResidentJob(nearbyResident);
});
function updateJobShift() {
  if (!career.active || driving || inRoom) return;
  const target = career.active;
  if (Math.hypot(player.x - target.x - .5, player.y - target.y - .5) > 2.15) return;
  career.cash += 75;
  career.completed += 1;
  residentProgress.xp += 20;
  try { localStorage.setItem(RESIDENT_PROGRESS_KEY, JSON.stringify(residentProgress)); } catch (e) { /* stockage indisponible */ }
  career.active = null;
  saveCareer();
  renderResidentProgress();
  logLine('Service terminé : +75 $ et +20 XP !', 'sys');
}
renderCareer();
// ---------- Véhicules : sprites des planches de référence ----------
const isRoad = (x, y) => map.at(x, y) === T.ROAD;
const roadNav = new NavGrid(W, H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!isRoad(x, y)) roadNav.block(x, y);
const CAR_S = 64;
// voiture : la planche la montre de 3/4, nez vers le bas à gauche ; miroir quand elle roule vers la droite de l'écran
// Voiture : si la planche existe sous 4 angles (berline4, cabrio4), on prend la vue qui correspond à la direction ;
// sinon l'unique vue (nez vers le bas à gauche) est retournée en miroir.
const VIEW_OF = rot => { const dx = Math.round(Math.cos(rot)), dz = Math.round(-Math.sin(rot)); return dx > 0 ? 'ad' : dx < 0 ? 'arg' : dz > 0 ? 'ag' : 'ard'; };
function carSprite(key) {
  const multi = !!kit[key + '_ad'];
  const parts = {};
  const make = k => { const meta = kit[k], sc = (kit[k].sheet === 'vehang') ? 126 : CAR_S, b = billboard(k, meta, sc, CAM_Q, { cut: false });
    b.w = meta.fx * meta.w / (.7071 * sc); b.d = (1 - meta.fx) * meta.w / (.7071 * sc); b.root.visible = false; scene.add(b.root); return b; };
  if (multi) for (const v of ['ad', 'ag', 'ard', 'arg']) parts[v] = make(key + '_' + v); else parts.one = make(key);
  let cur = null;
  return { key, get root() { return cur ? cur.root : parts.one ? parts.one.root : parts.ad.root; },
    remove() { for (const p of Object.values(parts)) scene.remove(p.root); },
    set(x, z, rot) {
      let b, flip = false;
      if (multi) b = parts[VIEW_OF(rot)]; else { b = parts.one; flip = Math.cos(rot) + Math.sin(rot) > 0; b.mesh.scale.x = flip ? -1 : 1; }
      if (cur && cur !== b) cur.root.visible = false;
      cur = b; b.root.visible = true;
      b.root.position.set(x + (flip ? b.d : b.w) / 2, 0, z + (flip ? b.w : b.d) / 2);
    } };
}
// Voitures de la ville : garées, immobiles (pas d'animation). Chaque voiture bloque les cases qu'elle occupe.
const PARKED = [
  ['berline4', MAFIA_X, 8, Math.PI / 2], ['police', MAFIA_X, 18, Math.PI / 2], ['break', MAFIA_X, 46, Math.PI / 2],
  ['limousine', MAFIA_X + 3, 12, -Math.PI / 2], ['van_noir', MAFIA_X + 3, 52, -Math.PI / 2], ['berline4', MAFIA_X + 3, 62, -Math.PI / 2],
  ['pickup', 10, 30, Math.PI], ['fourgon_blinde', 22, 30, Math.PI], ['van_surf', 44, 33, 0]
];
const traffic = { cars: [] };
for (const [k, x, z, rot] of PARKED) {
  if (!isRoad(x, z)) continue;
  const spr = carSprite(k); spr.set(x + .5, z + .5, rot);
  const along = Math.abs(Math.cos(rot)) > .5;   // voiture orientée selon x
  for (let i = -1; i <= 1; i++) { const tx = along ? x + i : x, tz = along ? z : z + i;
    if (map.nav.inside(tx, tz)) { map.nav.block(tx, tz); roadNav.block(tx, tz); } }
  traffic.cars.push({ spr, key: k, x, z });
}
// voiture personnelle : cabriolet rouge garé près du resort
function curbNear(x0, y0) {
  for (let r = 1; r < 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = x0 + dx, y = y0 + dy;
    if (walkable(x, y) && !isRoad(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => isRoad(x + a, y + b))) return { x, y };
  }
  return null;
}
const carSave = (saved && saved.car && saved.car.type === 'cabrio4') ? saved.car : null;
const myCar = { type: 'cabrio4', color: 'blanc', path: [], rot: -Math.PI / 2 };
{ const p = carSave && walkable(carSave.x, carSave.y) ? carSave : { x: 50, y: 34 };
  myCar.x = p.x + .5; myCar.y = p.y + .5; myCar.rot = carSave ? carSave.rot || 0 : -Math.PI / 2; }
myCar.spr = carSprite('cabrio4');
const placeCar = () => myCar.spr.set(myCar.x, myCar.y, myCar.rot);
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
    const seat = t && inRoom ? inter.seatAt(t.x, t.y) : null;
    if (t && driving) driveTo(t.x, t.y);
    else if (seat) goSit(seat);
    else if (t && player.seated) { standUp(); if (walkable(t.x, t.y)) player.walkTo(t.x, t.y); }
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
  if (player.seated) standUp();
  const x = Math.floor(player.x), y = Math.floor(player.y);
  if (map.nav.canStep(x, y, dx, dy, 'x')) player.path = [{ x: x + dx, y: y + dy }];
  else if (dx && map.nav.canStep(x, y, dx, 0, 'x')) player.path = [{ x: x + dx, y }];
  else if (dy && map.nav.canStep(x, y, 0, dy, 'x')) player.path = [{ x, y: y + dy }];
}

// ---------- Entrer / sortir des bâtiments, s'asseoir ----------
const doorBtn = document.getElementById('doorbtn');
let inRoom = null, doorAction = null;
function setRoom(id) {
  inRoom = id;
  for (const o of outdoor) o.visible = !id;
  inter.show(id);
  scene.background.set(id ? '#0d0b14' : '#1b2140');
  document.getElementById('mmwrap').style.display = id ? 'none' : '';
}
function warp(x, y, id) {
  standUp(); player.x = x + .5; player.y = y + .5; player.path = []; player.action = null; player.place();
  setRoom(id); warpTo = id || 'out'; sendT = 99; save();
}
function updateRoom() {
  doorAction = null;
  if (driving) { doorBtn.hidden = true; return; }
  if (inRoom) {
    const R = ROOMS[inRoom];
    if (Math.hypot(player.x - R.exit.x - .5, player.y - R.exit.y - .5) < 2.2) {
      doorAction = () => warp(R.door.x, R.door.y, null);
      doorBtn.textContent = '🚪 Sortir';
    }
  } else {
    let nearest = null, nearestDistance = Infinity;
    for (const [id, R] of Object.entries(ROOMS)) {
      const distance = Math.hypot(player.x - R.door.x - .5, player.y - R.door.y - .5);
      if (distance < nearestDistance) { nearest = { id, room: R }; nearestDistance = distance; }
    }
    if (nearest && nearestDistance < 5.5) {
      const { id, room: R } = nearest;
      doorAction = () => warp(R.exit.x, R.exit.y + 1, id);
      doorBtn.textContent = '🚪 Entrer — ' + R.name;
    }
  }
  doorBtn.hidden = !doorAction;
}
doorBtn.addEventListener('click', () => { if (doorAction) doorAction(); });
function goSit(seat) {
  if (player.seated) standUp();
  const ap = inter.approach(seat); if (!ap) return;
  const here = Math.floor(player.x) === ap.x && Math.floor(player.y) === ap.y;
  if (here || player.walkTo(ap.x, ap.y)) player.pendingSeat = { seat, ap };
}
function standUp() {
  if (!player.seated) return;
  const { ap } = player.seated; player.seated = null; player.action = null;
  player.x = ap.x + .5; player.y = ap.y + .5; player.place();
}
function sitTick() {
  const ps = player.pendingSeat; if (!ps || player.path.length) return;
  player.pendingSeat = null;
  if (Math.floor(player.x) !== ps.ap.x || Math.floor(player.y) !== ps.ap.y) return;
  player.x = ps.seat.x; player.y = ps.seat.y; player.seated = ps; player.flip = ps.seat.flip; player.back = false; player.doAction('chaise'); sendT = 99;
}
setRoom(roomAt(Math.floor(player.x), Math.floor(player.y)));

// ---------- Mini-carte ----------
const mm = document.getElementById('mm'), mmx = mm.getContext('2d');
const mmBase = document.createElement('canvas'); mmBase.width = W; mmBase.height = H;
{
  const x = mmBase.getContext('2d'), img = x.createImageData(W, H);
  const C = { [T.WATER]: [40, 110, 160], [T.SHALLOW]: [90, 200, 210], [T.SAND]: [235, 212, 156], [T.GRASS]: [80, 150, 72], [T.ROAD]: [60, 62, 70], [T.BRIDGE]: [80, 82, 90], [T.LOT]: [150, 140, 170], [T.DOCK]: [150, 105, 66], [T.POOL]: [70, 195, 234], [T.TERRACE]: [240, 226, 205], [T.DECK]: [185, 130, 82], [T.SIDEWALK]: [110, 112, 120] };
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
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  keyboard();
  if (driving) { updateCar(dt); if (!myCar.path.length) marker.visible = false; }
  else { player.update(dt); sitTick(); if (!player.path.length) marker.visible = false; }
  const near = !driving && Math.hypot(myCar.x - player.x, myCar.y - player.y) < 2.2;
  carBtn.hidden = true;   // voitures = décor (achat et garage plus tard)
  updateRoom();
  updateResidentInteraction();
  for (const n of npcs) { if (!n.path.length && R() < dt * .5) wander(n); n.update(dt); }
  updateRemotes(dt);
  netTick(dt);
  sea.material.uniforms.uScroll.value.set(now / 40000, now / 60000);
  // caméra : suit le joueur, alignée sur la grille de pixels (pas de scintillement)
  const tgt = new THREE.Vector3(player.x, .8, player.y);
  const a = tgt.dot(SCR_R), b = tgt.dot(SCR_U);
  tgt.addScaledVector(SCR_R, Math.round(a * PPU) / PPU - a).addScaledVector(SCR_U, Math.round(b * PPU) / PPU - b);
  camera.position.copy(tgt).addScaledVector(CAM_DIR, 200);
  camera.updateMatrixWorld();
  sun.position.set(player.x + 30, 22, player.y - 14); sun.target.position.set(player.x, 0, player.y); sun.target.updateMatrixWorld();
  const d = inRoom ? ROOMS[inRoom].name : districtAt(Math.floor(player.x), Math.floor(player.y));
  if (d !== lastDist) { lastDist = d; label.textContent = d; }
  if ((mmT += dt) > .1) { mmT = 0; drawMinimap(); }
  renderer.render(scene, camera);
  drawBubbles();
  requestAnimationFrame(frame);
}
// ---------- Multijoueur ----------
const serverUrl = new URLSearchParams(location.search).get('server') || SERVER_URL;
let net = null, online = false, myId = 0, lastPathRef = null, sendT = 0, warpTo = null;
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
  if (r.car) r.car.remove();
  remotes.delete(id);
}
function applyPos(r, m) {
  if (m.car) {
    const key = (kit[m.car.type] || kit[m.car.type + '_ad']) ? m.car.type : 'cabrio4';
    if (!r.car || r.carKey !== key) { if (r.car) r.car.remove(); r.car = carSprite(key); r.carKey = key; r.cx = m.x; r.cy = m.y; }
    r.tgt = { x: m.x, y: m.y, rot: m.car.rot };
    r.av.visible = false; r.av.x = m.x; r.av.y = m.y;
    return;
  }
  if (r.car) { r.car.remove(); r.car = null; r.av.visible = true; }
  if (Math.hypot(r.av.x - m.x, r.av.y - m.y) > 3) { r.av.x = m.x; r.av.y = m.y; r.av.place(); }
  const path = (m.path || []).map(([x, y]) => ({ x, y }));
  if (!path.length && m.pose && POSES[m.pose]) { r.av.doAction(m.pose); return; }
  r.av.path = path.length ? path : (Math.hypot(r.av.x - m.x, r.av.y - m.y) > .6 ? [{ x: Math.floor(m.x), y: Math.floor(m.y) }] : []);
}
function updateRemotes(dt) {
  for (const r of remotes.values()) {
    if (r.car && r.tgt) {
      const k = Math.min(1, dt * 8);
      r.cx += (r.tgt.x - r.cx) * k; r.cy += (r.tgt.y - r.cy) * k; r.car.set(r.cx, r.cy, r.tgt.rot);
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
      car: driving ? { type: myCar.type, color: myCar.color, rot: myCar.rot } : null, pose: driving ? null : player.action,
      ownCar: { type: myCar.type, color: myCar.color, x: myCar.x, y: myCar.y, rot: myCar.rot }, warp: warpTo });
    warpTo = null;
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
window.civora3d = { THREE, inter, remotes, get online() { return online; }, player, map, npcs, camera, renderer, scene, zoom, traffic, myCar, enterCar, leaveCar, driveTo };
 + price + '.'; return false; }
    career.cash -= price;
    wardrobe = [...wardrobe, key];
    try { localStorage.setItem(WARDROBE_KEY, JSON.stringify(wardrobe)); } catch (e) { /* stockage indisponible */ }
    saveCareer();
    document.getElementById('crnote').textContent = 'Tenue débloquée ! Elle est maintenant dans ton vestiaire.';
    return true;
  }, onDone: (look, name) => {
    player.setLook(look); if (!online) player.name = name; showName(); save();
    if (online) net.send({ t: 'look', look });
  } });
  const inp = document.getElementById('crname'); inp.disabled = online; if (online) inp.value = player.name;
};
document.getElementById('me').addEventListener('click', () => editor(false));
// Actions (poses des planches de référence)
{
  const box = document.getElementById('actions');
  box.innerHTML = Object.entries(POSES).map(([k, n]) => `<button data-pose="${k}">${n}</button>`).join('');
  box.addEventListener('click', e => { const b = e.target.closest('[data-pose]'); if (!b) return; player.doAction(b.dataset.pose); box.hidden = true; if (typeof sendT !== 'undefined') sendT = 99; });
  document.getElementById('actbtn').addEventListener('click', () => { box.hidden = !box.hidden; });
}
showName();

// passants (PNJ, clairement des habitants : pas de faux joueurs)
const R = (() => { let s = 99; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
const pick = o => { const k = Object.keys(o); return k[Math.floor(R() * k.length)]; };
const npcs = [];
const walkable = (x, y) => map.nav.inside(x, y) && !map.nav.isStaticBlocked(x, y);
function randomLook() { return { gender: R() < .5 ? 'f' : 'm' }; }
const RESIDENTS = [
  ['Maya', 'Serveuse', 'Bienvenue dans le quartier ! Tu connais déjà les bonnes adresses ?'],
  ['Enzo', 'Mécanicien', 'Les rues sont animées ce soir. Garde un œil sur ta voiture.'],
  ['Lina', 'Étudiante', 'Le front de mer est magnifique à cette heure.'],
  ['Noah', 'Livreur', 'Je connais chaque ruelle de Miami, même les plus discrètes.'],
  ['Sofia', 'Commerçante', 'Les boutiques du quartier ont toujours quelque chose à proposer.'],
  ['Diego', 'Barman', 'Passe au Don’s Bar quand tu veux prendre une pause.'],
  ['Inès', 'Habitante', 'Tu viens d’arriver ? Ici, tout le monde finit par se connaître.'],
  ['Lucas', 'Agent immobilier', 'Il y a de beaux appartements dans le quartier.']
];
for (let k = 0; k < RESIDENTS.length; k++) {
  let x, y, tries = 0;
  do { x = Math.floor(R() * 60); y = Math.floor(R() * H); } while (!walkable(x, y) && ++tries < 80);
  if (walkable(x, y)) {
    const [name, job, greeting] = RESIDENTS[k];
    const npc = new Avatar(randomLook(), x, y, name);
    Object.assign(npc, { residentId: k, job, greeting });
    npcs.push(npc);
  }
}
// Rencontres et progression locale : chaque habitant ne rapporte de l'XP qu'une fois.
const RESIDENT_PROGRESS_KEY = 'civora3d-resident-progress';
let residentProgress = { xp: 0, met: [] };
try {
  const p = JSON.parse(localStorage.getItem(RESIDENT_PROGRESS_KEY) || 'null');
  if (p && Number.isFinite(p.xp) && Array.isArray(p.met)) residentProgress = { xp: Math.max(0, p.xp), met: p.met.filter(Number.isInteger) };
} catch (e) { /* progression neuve */ }
const talkBtn = document.getElementById('talkbtn');
const residentPanel = document.getElementById('residentpanel');
let nearbyResident = null;
function renderResidentProgress() {
  const level = Math.floor(residentProgress.xp / 100) + 1;
  document.getElementById('residentprogress').textContent = 'Niveau ' + level + ' · ' + residentProgress.xp + ' XP · ' + residentProgress.met.length + '/8 habitants';
}
function updateResidentInteraction() {
  nearbyResident = null;
  if (!driving && !inRoom) {
    let best = 2.6;
    for (const n of npcs) {
      const d = Math.hypot(player.x - n.x, player.y - n.y);
      if (d < best) { best = d; nearbyResident = n; }
    }
  }
  talkBtn.hidden = !nearbyResident;
}
talkBtn.addEventListener('click', () => {
  if (!nearbyResident) return;
  const n = nearbyResident;
  document.getElementById('residentname').textContent = n.name;
  document.getElementById('residentjob').textContent = n.job;
  document.getElementById('residentgreeting').textContent = '« ' + n.greeting + ' »';
  const met = residentProgress.met.includes(n.residentId);
  const meet = document.getElementById('residentmeet');
  meet.textContent = met ? 'Déjà rencontré' : 'Faire connaissance · +25 XP';
  meet.disabled = met;
  meet.onclick = () => {
    if (residentProgress.met.includes(n.residentId)) return;
    residentProgress.met.push(n.residentId);
    residentProgress.xp += 25;
    if (residentProgress.met.length === 3 && !residentProgress.welcomeClaimed) {
      residentProgress.xp += 100;
      residentProgress.welcomeClaimed = true;
      document.getElementById('residentgreeting').textContent = 'Mission terminée ! Bonus de bienvenue : +100 XP.';
    }
    try { localStorage.setItem(RESIDENT_PROGRESS_KEY, JSON.stringify(residentProgress)); } catch (e) { /* stockage indisponible */ }
    renderResidentProgress();
    meet.textContent = 'Rencontre enregistrée ✓';
    meet.disabled = true;
  };
  jobStart.disabled = !!career.active;
  residentPanel.hidden = false;
});
document.getElementById('residentclose').addEventListener('click', () => { residentPanel.hidden = true; });
renderResidentProgress();

// ---------- Petits boulots & économie locale (sauvegarde sur cet appareil) ----------
const CAREER_KEY = 'civora3d-career';
let career = { cash: 250, completed: 0, active: null };
try {
  const c = JSON.parse(localStorage.getItem(CAREER_KEY) || 'null');
  if (c && Number.isFinite(c.cash) && Number.isFinite(c.completed)) career = { cash: Math.max(0, c.cash), completed: Math.max(0, c.completed), active: c.active || null };
} catch (e) { /* nouvelle sauvegarde */ }
const jobStatus = document.getElementById('jobstatus');
const jobStart = document.getElementById('jobstart');
const jobTargets = {
  'Serveuse': { x: 8, y: 27, place: 'The Don’s Bar', task: 'Apporte une commande au Don’s Bar.' },
  'Barman': { x: 8, y: 27, place: 'The Don’s Bar', task: 'Rejoins le bar pour prendre ton service.' },
  'Mécanicien': { x: 50, y: 34, place: 'Le parking du bord de mer', task: 'Va vérifier le véhicule au parking.' },
  'Livreur': { x: 17, y: 27, place: 'Pawn Shop', task: 'Dépose le colis au Pawn Shop.' },
  'Commerçante': { x: 17, y: 27, place: 'Pawn Shop', task: 'Va réapprovisionner la boutique.' },
  'Agent immobilier': { x: 3, y: 27, place: 'Résidence', task: 'Va faire visiter la résidence.' },
  'Étudiante': { x: 3, y: 27, place: 'Résidence', task: 'Apporte les documents à la résidence.' },
  'Habitante': { x: 8, y: 27, place: 'The Don’s Bar', task: 'Récupère un petit paquet au bar.' }
};
function saveCareer() {
  try { localStorage.setItem(CAREER_KEY, JSON.stringify(career)); } catch (e) { /* stockage indisponible */ }
  renderCareer();
}
function renderCareer() {
  document.getElementById('jobcash').textContent = ' : sprites des planches de référence ----------
const isRoad = (x, y) => map.at(x, y) === T.ROAD;
const roadNav = new NavGrid(W, H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!isRoad(x, y)) roadNav.block(x, y);
const CAR_S = 64;
// voiture : la planche la montre de 3/4, nez vers le bas à gauche ; miroir quand elle roule vers la droite de l'écran
// Voiture : si la planche existe sous 4 angles (berline4, cabrio4), on prend la vue qui correspond à la direction ;
// sinon l'unique vue (nez vers le bas à gauche) est retournée en miroir.
const VIEW_OF = rot => { const dx = Math.round(Math.cos(rot)), dz = Math.round(-Math.sin(rot)); return dx > 0 ? 'ad' : dx < 0 ? 'arg' : dz > 0 ? 'ag' : 'ard'; };
function carSprite(key) {
  const multi = !!kit[key + '_ad'];
  const parts = {};
  const make = k => { const meta = kit[k], sc = (kit[k].sheet === 'vehang') ? 126 : CAR_S, b = billboard(k, meta, sc, CAM_Q, { cut: false });
    b.w = meta.fx * meta.w / (.7071 * sc); b.d = (1 - meta.fx) * meta.w / (.7071 * sc); b.root.visible = false; scene.add(b.root); return b; };
  if (multi) for (const v of ['ad', 'ag', 'ard', 'arg']) parts[v] = make(key + '_' + v); else parts.one = make(key);
  let cur = null;
  return { key, get root() { return cur ? cur.root : parts.one ? parts.one.root : parts.ad.root; },
    remove() { for (const p of Object.values(parts)) scene.remove(p.root); },
    set(x, z, rot) {
      let b, flip = false;
      if (multi) b = parts[VIEW_OF(rot)]; else { b = parts.one; flip = Math.cos(rot) + Math.sin(rot) > 0; b.mesh.scale.x = flip ? -1 : 1; }
      if (cur && cur !== b) cur.root.visible = false;
      cur = b; b.root.visible = true;
      b.root.position.set(x + (flip ? b.d : b.w) / 2, 0, z + (flip ? b.w : b.d) / 2);
    } };
}
// Voitures de la ville : garées, immobiles (pas d'animation). Chaque voiture bloque les cases qu'elle occupe.
const PARKED = [
  ['berline4', MAFIA_X, 8, Math.PI / 2], ['police', MAFIA_X, 18, Math.PI / 2], ['break', MAFIA_X, 46, Math.PI / 2],
  ['limousine', MAFIA_X + 3, 12, -Math.PI / 2], ['van_noir', MAFIA_X + 3, 52, -Math.PI / 2], ['berline4', MAFIA_X + 3, 62, -Math.PI / 2],
  ['pickup', 10, 30, Math.PI], ['fourgon_blinde', 22, 30, Math.PI], ['van_surf', 44, 33, 0]
];
const traffic = { cars: [] };
for (const [k, x, z, rot] of PARKED) {
  if (!isRoad(x, z)) continue;
  const spr = carSprite(k); spr.set(x + .5, z + .5, rot);
  const along = Math.abs(Math.cos(rot)) > .5;   // voiture orientée selon x
  for (let i = -1; i <= 1; i++) { const tx = along ? x + i : x, tz = along ? z : z + i;
    if (map.nav.inside(tx, tz)) { map.nav.block(tx, tz); roadNav.block(tx, tz); } }
  traffic.cars.push({ spr, key: k, x, z });
}
// voiture personnelle : cabriolet rouge garé près du resort
function curbNear(x0, y0) {
  for (let r = 1; r < 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = x0 + dx, y = y0 + dy;
    if (walkable(x, y) && !isRoad(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => isRoad(x + a, y + b))) return { x, y };
  }
  return null;
}
const carSave = (saved && saved.car && saved.car.type === 'cabrio4') ? saved.car : null;
const myCar = { type: 'cabrio4', color: 'blanc', path: [], rot: -Math.PI / 2 };
{ const p = carSave && walkable(carSave.x, carSave.y) ? carSave : { x: 50, y: 34 };
  myCar.x = p.x + .5; myCar.y = p.y + .5; myCar.rot = carSave ? carSave.rot || 0 : -Math.PI / 2; }
myCar.spr = carSprite('cabrio4');
const placeCar = () => myCar.spr.set(myCar.x, myCar.y, myCar.rot);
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
    const seat = t && inRoom ? inter.seatAt(t.x, t.y) : null;
    if (t && driving) driveTo(t.x, t.y);
    else if (seat) goSit(seat);
    else if (t && player.seated) { standUp(); if (walkable(t.x, t.y)) player.walkTo(t.x, t.y); }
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
  if (player.seated) standUp();
  const x = Math.floor(player.x), y = Math.floor(player.y);
  if (map.nav.canStep(x, y, dx, dy, 'x')) player.path = [{ x: x + dx, y: y + dy }];
  else if (dx && map.nav.canStep(x, y, dx, 0, 'x')) player.path = [{ x: x + dx, y }];
  else if (dy && map.nav.canStep(x, y, 0, dy, 'x')) player.path = [{ x, y: y + dy }];
}

// ---------- Entrer / sortir des bâtiments, s'asseoir ----------
const doorBtn = document.getElementById('doorbtn');
let inRoom = null, doorAction = null;
function setRoom(id) {
  inRoom = id;
  for (const o of outdoor) o.visible = !id;
  inter.show(id);
  scene.background.set(id ? '#0d0b14' : '#1b2140');
  document.getElementById('mmwrap').style.display = id ? 'none' : '';
}
function warp(x, y, id) {
  standUp(); player.x = x + .5; player.y = y + .5; player.path = []; player.action = null; player.place();
  setRoom(id); warpTo = id || 'out'; sendT = 99; save();
}
function updateRoom() {
  doorAction = null;
  if (driving) { doorBtn.hidden = true; return; }
  if (inRoom) {
    const R = ROOMS[inRoom];
    if (Math.hypot(player.x - R.exit.x - .5, player.y - R.exit.y - .5) < 2.2) {
      doorAction = () => warp(R.door.x, R.door.y, null);
      doorBtn.textContent = '🚪 Sortir';
    }
  } else {
    let nearest = null, nearestDistance = Infinity;
    for (const [id, R] of Object.entries(ROOMS)) {
      const distance = Math.hypot(player.x - R.door.x - .5, player.y - R.door.y - .5);
      if (distance < nearestDistance) { nearest = { id, room: R }; nearestDistance = distance; }
    }
    if (nearest && nearestDistance < 5.5) {
      const { id, room: R } = nearest;
      doorAction = () => warp(R.exit.x, R.exit.y + 1, id);
      doorBtn.textContent = '🚪 Entrer — ' + R.name;
    }
  }
  doorBtn.hidden = !doorAction;
}
doorBtn.addEventListener('click', () => { if (doorAction) doorAction(); });
function goSit(seat) {
  if (player.seated) standUp();
  const ap = inter.approach(seat); if (!ap) return;
  const here = Math.floor(player.x) === ap.x && Math.floor(player.y) === ap.y;
  if (here || player.walkTo(ap.x, ap.y)) player.pendingSeat = { seat, ap };
}
function standUp() {
  if (!player.seated) return;
  const { ap } = player.seated; player.seated = null; player.action = null;
  player.x = ap.x + .5; player.y = ap.y + .5; player.place();
}
function sitTick() {
  const ps = player.pendingSeat; if (!ps || player.path.length) return;
  player.pendingSeat = null;
  if (Math.floor(player.x) !== ps.ap.x || Math.floor(player.y) !== ps.ap.y) return;
  player.x = ps.seat.x; player.y = ps.seat.y; player.seated = ps; player.flip = ps.seat.flip; player.back = false; player.doAction('chaise'); sendT = 99;
}
setRoom(roomAt(Math.floor(player.x), Math.floor(player.y)));

// ---------- Mini-carte ----------
const mm = document.getElementById('mm'), mmx = mm.getContext('2d');
const mmBase = document.createElement('canvas'); mmBase.width = W; mmBase.height = H;
{
  const x = mmBase.getContext('2d'), img = x.createImageData(W, H);
  const C = { [T.WATER]: [40, 110, 160], [T.SHALLOW]: [90, 200, 210], [T.SAND]: [235, 212, 156], [T.GRASS]: [80, 150, 72], [T.ROAD]: [60, 62, 70], [T.BRIDGE]: [80, 82, 90], [T.LOT]: [150, 140, 170], [T.DOCK]: [150, 105, 66], [T.POOL]: [70, 195, 234], [T.TERRACE]: [240, 226, 205], [T.DECK]: [185, 130, 82], [T.SIDEWALK]: [110, 112, 120] };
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
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  keyboard();
  if (driving) { updateCar(dt); if (!myCar.path.length) marker.visible = false; }
  else { player.update(dt); sitTick(); if (!player.path.length) marker.visible = false; }
  const near = !driving && Math.hypot(myCar.x - player.x, myCar.y - player.y) < 2.2;
  carBtn.hidden = true;   // voitures = décor (achat et garage plus tard)
  updateRoom();
  updateResidentInteraction();
  updateJobShift();
  for (const n of npcs) { if (!n.path.length && R() < dt * .5) wander(n); n.update(dt); }
  updateRemotes(dt);
  netTick(dt);
  sea.material.uniforms.uScroll.value.set(now / 40000, now / 60000);
  // caméra : suit le joueur, alignée sur la grille de pixels (pas de scintillement)
  const tgt = new THREE.Vector3(player.x, .8, player.y);
  const a = tgt.dot(SCR_R), b = tgt.dot(SCR_U);
  tgt.addScaledVector(SCR_R, Math.round(a * PPU) / PPU - a).addScaledVector(SCR_U, Math.round(b * PPU) / PPU - b);
  camera.position.copy(tgt).addScaledVector(CAM_DIR, 200);
  camera.updateMatrixWorld();
  sun.position.set(player.x + 30, 22, player.y - 14); sun.target.position.set(player.x, 0, player.y); sun.target.updateMatrixWorld();
  const d = inRoom ? ROOMS[inRoom].name : districtAt(Math.floor(player.x), Math.floor(player.y));
  if (d !== lastDist) { lastDist = d; label.textContent = d; }
  if ((mmT += dt) > .1) { mmT = 0; drawMinimap(); }
  renderer.render(scene, camera);
  drawBubbles();
  requestAnimationFrame(frame);
}
// ---------- Multijoueur ----------
const serverUrl = new URLSearchParams(location.search).get('server') || SERVER_URL;
let net = null, online = false, myId = 0, lastPathRef = null, sendT = 0, warpTo = null;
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
  if (r.car) r.car.remove();
  remotes.delete(id);
}
function applyPos(r, m) {
  if (m.car) {
    const key = (kit[m.car.type] || kit[m.car.type + '_ad']) ? m.car.type : 'cabrio4';
    if (!r.car || r.carKey !== key) { if (r.car) r.car.remove(); r.car = carSprite(key); r.carKey = key; r.cx = m.x; r.cy = m.y; }
    r.tgt = { x: m.x, y: m.y, rot: m.car.rot };
    r.av.visible = false; r.av.x = m.x; r.av.y = m.y;
    return;
  }
  if (r.car) { r.car.remove(); r.car = null; r.av.visible = true; }
  if (Math.hypot(r.av.x - m.x, r.av.y - m.y) > 3) { r.av.x = m.x; r.av.y = m.y; r.av.place(); }
  const path = (m.path || []).map(([x, y]) => ({ x, y }));
  if (!path.length && m.pose && POSES[m.pose]) { r.av.doAction(m.pose); return; }
  r.av.path = path.length ? path : (Math.hypot(r.av.x - m.x, r.av.y - m.y) > .6 ? [{ x: Math.floor(m.x), y: Math.floor(m.y) }] : []);
}
function updateRemotes(dt) {
  for (const r of remotes.values()) {
    if (r.car && r.tgt) {
      const k = Math.min(1, dt * 8);
      r.cx += (r.tgt.x - r.cx) * k; r.cy += (r.tgt.y - r.cy) * k; r.car.set(r.cx, r.cy, r.tgt.rot);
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
      car: driving ? { type: myCar.type, color: myCar.color, rot: myCar.rot } : null, pose: driving ? null : player.action,
      ownCar: { type: myCar.type, color: myCar.color, x: myCar.x, y: myCar.y, rot: myCar.rot }, warp: warpTo });
    warpTo = null;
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
window.civora3d = { THREE, inter, remotes, get online() { return online; }, player, map, npcs, camera, renderer, scene, zoom, traffic, myCar, enterCar, leaveCar, driveTo };
 + career.cash.toLocaleString('fr-FR');
  document.getElementById('jobcount').textContent = career.completed + ' services';
  if (career.active) {
    jobStatus.textContent = career.active.task + ' Destination : ' + career.active.place + '.';
    jobStart.textContent = 'Service en cours';
    jobStart.disabled = true;
  } else {
    jobStatus.textContent = 'Aucun service en cours. Parle à un habitant pour travailler.';
    jobStart.textContent = 'Prendre un service';
    jobStart.disabled = false;
  }
}
function beginResidentJob(n) {
  const spec = jobTargets[n.job] || jobTargets['Habitante'];
  career.active = { residentId: n.residentId, job: n.job, x: spec.x, y: spec.y, place: spec.place, task: spec.task };
  saveCareer();
  document.getElementById('residentgreeting').textContent = 'Service accepté ! ' + spec.task;
  residentPanel.hidden = true;
  logLine('Service accepté : ' + esc(spec.task), 'sys');
}
jobStart.addEventListener('click', () => {
  if (!nearbyResident || career.active) return;
  beginResidentJob(nearbyResident);
});
function updateJobShift() {
  if (!career.active || driving || inRoom) return;
  const target = career.active;
  if (Math.hypot(player.x - target.x - .5, player.y - target.y - .5) > 2.15) return;
  career.cash += 75;
  career.completed += 1;
  residentProgress.xp += 20;
  try { localStorage.setItem(RESIDENT_PROGRESS_KEY, JSON.stringify(residentProgress)); } catch (e) { /* stockage indisponible */ }
  career.active = null;
  saveCareer();
  renderResidentProgress();
  logLine('Service terminé : +75 $ et +20 XP !', 'sys');
}
renderCareer();
// ---------- Véhicules : sprites des planches de référence ----------
const isRoad = (x, y) => map.at(x, y) === T.ROAD;
const roadNav = new NavGrid(W, H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!isRoad(x, y)) roadNav.block(x, y);
const CAR_S = 64;
// voiture : la planche la montre de 3/4, nez vers le bas à gauche ; miroir quand elle roule vers la droite de l'écran
// Voiture : si la planche existe sous 4 angles (berline4, cabrio4), on prend la vue qui correspond à la direction ;
// sinon l'unique vue (nez vers le bas à gauche) est retournée en miroir.
const VIEW_OF = rot => { const dx = Math.round(Math.cos(rot)), dz = Math.round(-Math.sin(rot)); return dx > 0 ? 'ad' : dx < 0 ? 'arg' : dz > 0 ? 'ag' : 'ard'; };
function carSprite(key) {
  const multi = !!kit[key + '_ad'];
  const parts = {};
  const make = k => { const meta = kit[k], sc = (kit[k].sheet === 'vehang') ? 126 : CAR_S, b = billboard(k, meta, sc, CAM_Q, { cut: false });
    b.w = meta.fx * meta.w / (.7071 * sc); b.d = (1 - meta.fx) * meta.w / (.7071 * sc); b.root.visible = false; scene.add(b.root); return b; };
  if (multi) for (const v of ['ad', 'ag', 'ard', 'arg']) parts[v] = make(key + '_' + v); else parts.one = make(key);
  let cur = null;
  return { key, get root() { return cur ? cur.root : parts.one ? parts.one.root : parts.ad.root; },
    remove() { for (const p of Object.values(parts)) scene.remove(p.root); },
    set(x, z, rot) {
      let b, flip = false;
      if (multi) b = parts[VIEW_OF(rot)]; else { b = parts.one; flip = Math.cos(rot) + Math.sin(rot) > 0; b.mesh.scale.x = flip ? -1 : 1; }
      if (cur && cur !== b) cur.root.visible = false;
      cur = b; b.root.visible = true;
      b.root.position.set(x + (flip ? b.d : b.w) / 2, 0, z + (flip ? b.w : b.d) / 2);
    } };
}
// Voitures de la ville : garées, immobiles (pas d'animation). Chaque voiture bloque les cases qu'elle occupe.
const PARKED = [
  ['berline4', MAFIA_X, 8, Math.PI / 2], ['police', MAFIA_X, 18, Math.PI / 2], ['break', MAFIA_X, 46, Math.PI / 2],
  ['limousine', MAFIA_X + 3, 12, -Math.PI / 2], ['van_noir', MAFIA_X + 3, 52, -Math.PI / 2], ['berline4', MAFIA_X + 3, 62, -Math.PI / 2],
  ['pickup', 10, 30, Math.PI], ['fourgon_blinde', 22, 30, Math.PI], ['van_surf', 44, 33, 0]
];
const traffic = { cars: [] };
for (const [k, x, z, rot] of PARKED) {
  if (!isRoad(x, z)) continue;
  const spr = carSprite(k); spr.set(x + .5, z + .5, rot);
  const along = Math.abs(Math.cos(rot)) > .5;   // voiture orientée selon x
  for (let i = -1; i <= 1; i++) { const tx = along ? x + i : x, tz = along ? z : z + i;
    if (map.nav.inside(tx, tz)) { map.nav.block(tx, tz); roadNav.block(tx, tz); } }
  traffic.cars.push({ spr, key: k, x, z });
}
// voiture personnelle : cabriolet rouge garé près du resort
function curbNear(x0, y0) {
  for (let r = 1; r < 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = x0 + dx, y = y0 + dy;
    if (walkable(x, y) && !isRoad(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => isRoad(x + a, y + b))) return { x, y };
  }
  return null;
}
const carSave = (saved && saved.car && saved.car.type === 'cabrio4') ? saved.car : null;
const myCar = { type: 'cabrio4', color: 'blanc', path: [], rot: -Math.PI / 2 };
{ const p = carSave && walkable(carSave.x, carSave.y) ? carSave : { x: 50, y: 34 };
  myCar.x = p.x + .5; myCar.y = p.y + .5; myCar.rot = carSave ? carSave.rot || 0 : -Math.PI / 2; }
myCar.spr = carSprite('cabrio4');
const placeCar = () => myCar.spr.set(myCar.x, myCar.y, myCar.rot);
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
    const seat = t && inRoom ? inter.seatAt(t.x, t.y) : null;
    if (t && driving) driveTo(t.x, t.y);
    else if (seat) goSit(seat);
    else if (t && player.seated) { standUp(); if (walkable(t.x, t.y)) player.walkTo(t.x, t.y); }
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
  if (player.seated) standUp();
  const x = Math.floor(player.x), y = Math.floor(player.y);
  if (map.nav.canStep(x, y, dx, dy, 'x')) player.path = [{ x: x + dx, y: y + dy }];
  else if (dx && map.nav.canStep(x, y, dx, 0, 'x')) player.path = [{ x: x + dx, y }];
  else if (dy && map.nav.canStep(x, y, 0, dy, 'x')) player.path = [{ x, y: y + dy }];
}

// ---------- Entrer / sortir des bâtiments, s'asseoir ----------
const doorBtn = document.getElementById('doorbtn');
let inRoom = null, doorAction = null;
function setRoom(id) {
  inRoom = id;
  for (const o of outdoor) o.visible = !id;
  inter.show(id);
  scene.background.set(id ? '#0d0b14' : '#1b2140');
  document.getElementById('mmwrap').style.display = id ? 'none' : '';
}
function warp(x, y, id) {
  standUp(); player.x = x + .5; player.y = y + .5; player.path = []; player.action = null; player.place();
  setRoom(id); warpTo = id || 'out'; sendT = 99; save();
}
function updateRoom() {
  doorAction = null;
  if (driving) { doorBtn.hidden = true; return; }
  if (inRoom) {
    const R = ROOMS[inRoom];
    if (Math.hypot(player.x - R.exit.x - .5, player.y - R.exit.y - .5) < 2.2) {
      doorAction = () => warp(R.door.x, R.door.y, null);
      doorBtn.textContent = '🚪 Sortir';
    }
  } else {
    let nearest = null, nearestDistance = Infinity;
    for (const [id, R] of Object.entries(ROOMS)) {
      const distance = Math.hypot(player.x - R.door.x - .5, player.y - R.door.y - .5);
      if (distance < nearestDistance) { nearest = { id, room: R }; nearestDistance = distance; }
    }
    if (nearest && nearestDistance < 5.5) {
      const { id, room: R } = nearest;
      doorAction = () => warp(R.exit.x, R.exit.y + 1, id);
      doorBtn.textContent = '🚪 Entrer — ' + R.name;
    }
  }
  doorBtn.hidden = !doorAction;
}
doorBtn.addEventListener('click', () => { if (doorAction) doorAction(); });
function goSit(seat) {
  if (player.seated) standUp();
  const ap = inter.approach(seat); if (!ap) return;
  const here = Math.floor(player.x) === ap.x && Math.floor(player.y) === ap.y;
  if (here || player.walkTo(ap.x, ap.y)) player.pendingSeat = { seat, ap };
}
function standUp() {
  if (!player.seated) return;
  const { ap } = player.seated; player.seated = null; player.action = null;
  player.x = ap.x + .5; player.y = ap.y + .5; player.place();
}
function sitTick() {
  const ps = player.pendingSeat; if (!ps || player.path.length) return;
  player.pendingSeat = null;
  if (Math.floor(player.x) !== ps.ap.x || Math.floor(player.y) !== ps.ap.y) return;
  player.x = ps.seat.x; player.y = ps.seat.y; player.seated = ps; player.flip = ps.seat.flip; player.back = false; player.doAction('chaise'); sendT = 99;
}
setRoom(roomAt(Math.floor(player.x), Math.floor(player.y)));

// ---------- Mini-carte ----------
const mm = document.getElementById('mm'), mmx = mm.getContext('2d');
const mmBase = document.createElement('canvas'); mmBase.width = W; mmBase.height = H;
{
  const x = mmBase.getContext('2d'), img = x.createImageData(W, H);
  const C = { [T.WATER]: [40, 110, 160], [T.SHALLOW]: [90, 200, 210], [T.SAND]: [235, 212, 156], [T.GRASS]: [80, 150, 72], [T.ROAD]: [60, 62, 70], [T.BRIDGE]: [80, 82, 90], [T.LOT]: [150, 140, 170], [T.DOCK]: [150, 105, 66], [T.POOL]: [70, 195, 234], [T.TERRACE]: [240, 226, 205], [T.DECK]: [185, 130, 82], [T.SIDEWALK]: [110, 112, 120] };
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
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  keyboard();
  if (driving) { updateCar(dt); if (!myCar.path.length) marker.visible = false; }
  else { player.update(dt); sitTick(); if (!player.path.length) marker.visible = false; }
  const near = !driving && Math.hypot(myCar.x - player.x, myCar.y - player.y) < 2.2;
  carBtn.hidden = true;   // voitures = décor (achat et garage plus tard)
  updateRoom();
  updateResidentInteraction();
  for (const n of npcs) { if (!n.path.length && R() < dt * .5) wander(n); n.update(dt); }
  updateRemotes(dt);
  netTick(dt);
  sea.material.uniforms.uScroll.value.set(now / 40000, now / 60000);
  // caméra : suit le joueur, alignée sur la grille de pixels (pas de scintillement)
  const tgt = new THREE.Vector3(player.x, .8, player.y);
  const a = tgt.dot(SCR_R), b = tgt.dot(SCR_U);
  tgt.addScaledVector(SCR_R, Math.round(a * PPU) / PPU - a).addScaledVector(SCR_U, Math.round(b * PPU) / PPU - b);
  camera.position.copy(tgt).addScaledVector(CAM_DIR, 200);
  camera.updateMatrixWorld();
  sun.position.set(player.x + 30, 22, player.y - 14); sun.target.position.set(player.x, 0, player.y); sun.target.updateMatrixWorld();
  const d = inRoom ? ROOMS[inRoom].name : districtAt(Math.floor(player.x), Math.floor(player.y));
  if (d !== lastDist) { lastDist = d; label.textContent = d; }
  if ((mmT += dt) > .1) { mmT = 0; drawMinimap(); }
  renderer.render(scene, camera);
  drawBubbles();
  requestAnimationFrame(frame);
}
// ---------- Multijoueur ----------
const serverUrl = new URLSearchParams(location.search).get('server') || SERVER_URL;
let net = null, online = false, myId = 0, lastPathRef = null, sendT = 0, warpTo = null;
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
  if (r.car) r.car.remove();
  remotes.delete(id);
}
function applyPos(r, m) {
  if (m.car) {
    const key = (kit[m.car.type] || kit[m.car.type + '_ad']) ? m.car.type : 'cabrio4';
    if (!r.car || r.carKey !== key) { if (r.car) r.car.remove(); r.car = carSprite(key); r.carKey = key; r.cx = m.x; r.cy = m.y; }
    r.tgt = { x: m.x, y: m.y, rot: m.car.rot };
    r.av.visible = false; r.av.x = m.x; r.av.y = m.y;
    return;
  }
  if (r.car) { r.car.remove(); r.car = null; r.av.visible = true; }
  if (Math.hypot(r.av.x - m.x, r.av.y - m.y) > 3) { r.av.x = m.x; r.av.y = m.y; r.av.place(); }
  const path = (m.path || []).map(([x, y]) => ({ x, y }));
  if (!path.length && m.pose && POSES[m.pose]) { r.av.doAction(m.pose); return; }
  r.av.path = path.length ? path : (Math.hypot(r.av.x - m.x, r.av.y - m.y) > .6 ? [{ x: Math.floor(m.x), y: Math.floor(m.y) }] : []);
}
function updateRemotes(dt) {
  for (const r of remotes.values()) {
    if (r.car && r.tgt) {
      const k = Math.min(1, dt * 8);
      r.cx += (r.tgt.x - r.cx) * k; r.cy += (r.tgt.y - r.cy) * k; r.car.set(r.cx, r.cy, r.tgt.rot);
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
      car: driving ? { type: myCar.type, color: myCar.color, rot: myCar.rot } : null, pose: driving ? null : player.action,
      ownCar: { type: myCar.type, color: myCar.color, x: myCar.x, y: myCar.y, rot: myCar.rot }, warp: warpTo });
    warpTo = null;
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
window.civora3d = { THREE, inter, remotes, get online() { return online; }, player, map, npcs, camera, renderer, scene, zoom, traffic, myCar, enterCar, leaveCar, driveTo };
