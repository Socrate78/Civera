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
let progression = { xp: 0, talkedTo: [], welcomeQuestClaimed: false };
try { const p = JSON.parse(localStorage.getItem('civora3d-progression') || 'null'); if (p && Number.isFinite(p.xp)) progression = { ...progression, ...p, talkedTo: Array.isArray(p.talkedTo) ? p.talkedTo : [] }; } catch (e) { /* progression absente */ }
const playerLevel = () => Math.floor(progression.xp / 100) + 1;
function saveProgression() { try { localStorage.setItem('civora3d-progression', JSON.stringify(progression)); } catch (e) { /* stockage plein */ } }
function save() { try { localStorage.setItem(SAVE, JSON.stringify({ look: player.look, name: player.name, pos: { x: Math.floor(player.x), y: Math.floor(player.y) }, car: typeof myCar === 'undefined' ? null : { type: myCar.type, color: myCar.color, x: Math.floor(myCar.x), y: Math.floor(myCar.y), rot: myCar.rot } })); saveProgression(); } catch (e) { /* stockage plein */ } }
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
// Actions (poses des planches de référence)
{
  const box = document.getElementById('actions');
  box.innerHTML = Object.entries(POSES).map(([k, n]) => `<button data-pose="${k}">${n}</button>`).join('');
  box.addEventListener('click', e => { const b = e.target.closest('[data-pose]'); if (!b) return; player.doAction(b.dataset.pose); box.hidden = true; if (typeof sendT !== 'undefined') sendT = 99; });
  document.getElementById('actbtn').addEventListener('click', () => { box.hidden = !box.hidden; });
}
showName();
const talkBtn = document.getElementById('talkbtn');
const residentPanel = document.getElementById('residentpanel');
const residentTitle = document.getElementById('residenttitle');
const residentRole = document.getElementById('residentrole');
const residentText = document.getElementById('residenttext');
const residentClose = document.getElementById('residentclose');
const residentMeet = document.getElementById('residentmeet');
const progressLabel = document.getElementById('progresslabel');
const questLabel = document.getElementById('questlabel');
let nearbyResident = null;
talkBtn.addEventListener('click', () => {
  if (!nearbyResident) return;
  residentPanel.dataset.npcId = nearbyResident.npcId;
  openResident(nearbyResident);
});
function updateProgressUI() {
  progressLabel.textContent = 'Niveau ' + playerLevel() + ' · ' + progression.xp + ' XP';
  questLabel.textContent = progression.welcomeQuestClaimed ? 'Mission : Bienvenue dans le quartier · Terminée' : 'Mission : rencontrer 3 habitants · ' + Math.min(3, progression.talkedTo.length) + '/3';
}
function openResident(npc) {
  residentTitle.textContent = npc.name;
  residentRole.textContent = npc.role;
  residentText.textContent = npc.greeting;
  const known = progression.talkedTo.includes(npc.npcId);
  residentMeet.textContent = known ? 'Déjà rencontré' : 'Faire connaissance · +25 XP';
  residentMeet.disabled = known;
  residentPanel.hidden = false;
}
residentClose.addEventListener('click', () => { residentPanel.hidden = true; });
residentMeet.addEventListener('click', () => {
  const npc = npcs.find(n => n.npcId === residentPanel.dataset.npcId);
  if (!npc || progression.talkedTo.includes(npc.npcId)) return;
  progression.talkedTo.push(npc.npcId);
  progression.xp += 25;
  if (progression.talkedTo.length >= 3 && !progression.welcomeQuestClaimed) {
    progression.welcomeQuestClaimed = true;
    progression.xp += 100;
    residentText.textContent = 'Ravi de t’avoir rencontré ! Tu as terminé « Bienvenue dans le quartier » et gagné 100 XP bonus.';
  } else residentText.textContent = 'Enchanté ! Tu gagnes 25 XP. Continue à rencontrer les habitants.';
  residentMeet.textContent = 'Rencontre enregistrée';
  residentMeet.disabled = true;
  saveProgression(); updateProgressUI();
});
updateProgressUI();

// ---------- Économie locale et boutiques ----------
// Prototype hors-ligne : argent et inventaire sont sauvegardés sur cet appareil.
const ECONOMY_KEY = 'civora3d-economy';
let economy = { cash: 500, inventory: {} };
try {
  const stored = JSON.parse(localStorage.getItem(ECONOMY_KEY) || 'null');
  if (stored && Number.isFinite(stored.cash) && stored.cash >= 0 && stored.inventory && typeof stored.inventory === 'object')
    economy = { cash: Math.floor(stored.cash), inventory: stored.inventory };
} catch (e) { /* nouvelle sauvegarde */ }
const SHOPS = {
  donsbar: { title: 'The Don’s Bar', counter: { x: 119.9, y: 7.6 }, products: [
    { id: 'soda', name: 'Soda frais', price: 8, description: 'Une boisson bien fraîche.' },
    { id: 'coffee', name: 'Café serré', price: 5, description: 'Pour tenir toute la nuit.' },
    { id: 'snack', name: 'Snack du patron', price: 12, description: 'Une petite pause gourmande.' }
  ] },
  pawnshop: { title: 'Pawn Shop', counter: { x: 118.6, y: 26 }, products: [
    { id: 'watch', name: 'Montre vintage', price: 120, description: 'Une montre de seconde main.' },
    { id: 'radio', name: 'Radio portable', price: 85, description: 'Un petit poste pour la maison.' }
  ] },
  boutique: { title: 'Boutique Vice', counter: { x: 118.6, y: 46.2 }, products: [
    { id: 'shirt', name: 'T-shirt Vice', price: 65, description: 'Une pièce aux couleurs de Miami.' },
    { id: 'sunglasses', name: 'Lunettes de soleil', price: 45, description: 'Pour les journées ensoleillées.' },
    { id: 'cap', name: 'Casquette Miami', price: 35, description: 'Une casquette du quartier.' }
  ] },
  hotel: { title: 'Vice Hotel', counter: { x: 118.6, y: 56 }, products: [
    { id: 'roomnight', name: 'Nuit à l’hôtel', price: 90, description: 'Une nuit de repos (service local).' }
  ] },
  miamiclub: { title: 'Miami Club', counter: { x: 118.8, y: 66.6 }, products: [
    { id: 'clubticket', name: 'Entrée VIP', price: 40, description: 'Un accès à la soirée.' },
    { id: 'cocktail', name: 'Cocktail sans alcool', price: 14, description: 'Un cocktail fruité.' }
  ] }
};
const shopBtn = document.getElementById('shopbtn');
const shopPanel = document.getElementById('shoppanel');
const shopTitle = document.getElementById('shoptitle');
const shopBalance = document.getElementById('shopbalance');
const shopProducts = document.getElementById('shopproducts');
const shopInventory = document.getElementById('shopinventory');
const shopFeedback = document.getElementById('shopfeedback');
let nearbyShop = null;
function saveEconomy() {
  try { localStorage.setItem(ECONOMY_KEY, JSON.stringify(economy)); } catch (e) { /* stockage indisponible */ }
  document.getElementById('cashlabel').textContent = 'C$ ' + economy.cash.toLocaleString('fr-FR');
}
function renderShop(shop) {
  shopTitle.textContent = shop.title;
  shopBalance.textContent = 'Solde : C$ ' + economy.cash.toLocaleString('fr-FR');
  shopProducts.replaceChildren();
  for (const product of shop.products) {
    const row = document.createElement('div'); row.className = 'shopproduct';
    const info = document.createElement('div');
    const name = document.createElement('b'); name.textContent = product.name;
    const desc = document.createElement('small'); desc.textContent = product.description;
    info.append(name, desc);
    const buy = document.createElement('button'); buy.type = 'button'; buy.dataset.buy = product.id;
    buy.textContent = 'C$ ' + product.price; buy.disabled = economy.cash < product.price;
    row.append(info, buy); shopProducts.append(row);
  }
  const owned = Object.entries(economy.inventory).filter(([, count]) => Number.isInteger(count) && count > 0);
  shopInventory.textContent = owned.length ? 'Dans ton inventaire : ' + owned.map(([id, count]) => id + ' × ' + count).join(' · ') : 'Ton inventaire est vide.';
}
function openShop(shop) { renderShop(shop); shopFeedback.textContent = ''; shopPanel.hidden = false; }
shopBtn.addEventListener('click', () => { if (nearbyShop) openShop(nearbyShop); });
document.getElementById('shopclose').addEventListener('click', () => { shopPanel.hidden = true; });
shopProducts.addEventListener('click', e => {
  const button = e.target.closest('[data-buy]'); if (!button || !nearbyShop || shopPanel.hidden) return;
  const product = nearbyShop.products.find(p => p.id === button.dataset.buy);
  if (!product) return;
  if (economy.cash < product.price) { shopFeedback.textContent = 'Tu n’as pas assez d’argent.'; return; }
  economy.cash -= product.price;
  economy.inventory[product.id] = (Number.isInteger(economy.inventory[product.id]) ? economy.inventory[product.id] : 0) + 1;
  saveEconomy(); renderShop(nearbyShop);
  shopFeedback.textContent = product.name + ' ajouté à ton inventaire.';
});
saveEconomy();

// passants (PNJ, clairement des habitants : pas de faux joueurs)
const R = (() => { let s = 99; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
const pick = o => { const k = Object.keys(o); return k[Math.floor(R() * k.length)]; };
const npcs = [];
const walkable = (x, y) => map.nav.inside(x, y) && !map.nav.isStaticBlocked(x, y);
function randomLook() { return { gender: R() < .5 ? 'f' : 'm' }; }
const RESIDENTS = [
  ['Maya','Serveuse du Don’s Bar','Salut ! Tu découvres le quartier ? Ici, tout le monde finit par se connaître.'],
  ['Enzo','Mécanicien','Les voitures attirent les ennuis… mais elles rendent service. Bienvenue à Miami !'],
  ['Lina','Habitante','Tu devrais prendre le temps de visiter les rues. Il y a toujours quelque chose à découvrir.'],
  ['Noah','Livreur','Je connais toutes les petites rues du quartier. Si tu cherches une adresse, demande-moi.'],
  ['Sofia','Étudiante','La ville est plus sympa quand on prend le temps de rencontrer ses habitants.'],
  ['Diego','Barman','Le Don’s Bar est un bon endroit pour faire connaissance. À bientôt !'],
  ['Inès','Commerçante','Un conseil : retiens les visages. Ici, les rencontres comptent.'],
  ['Lucas','Habitant','Bienvenue dans le quartier ! On se recroisera sûrement.']
];
for (let k = 0; k < RESIDENTS.length; k++) {
  let x, y, tries = 0;
  do { x = Math.floor(R() * 60); y = Math.floor(R() * H); tries++; } while (!walkable(x, y) && tries < 80);
  if (walkable(x, y)) {
    const [name, role, greeting] = RESIDENTS[k];
    const npc = new Avatar(randomLook(), x, y, name);
    npc.npcId = 'resident-' + k; npc.role = role; npc.greeting = greeting;
    npcs.push(npc);
  }
}

// ---------- Métiers clandestins RP : contrebande, chauffeur et recel ----------
const CRIME_KEY = 'civora3d-crime-job';
const CRIME_REP_KEY = 'civora3d-crime-reputation';
let crimeJob = { status: 'idle', type: null, targetId: null };
let crimeRep = 0;
try {
  const savedJob = JSON.parse(localStorage.getItem(CRIME_KEY) || 'null');
  if (savedJob && ['idle', 'active', 'done'].includes(savedJob.status) &&
      (savedJob.targetId === null || typeof savedJob.targetId === 'string') &&
      (savedJob.type === null || ['courier', 'driver'].includes(savedJob.type))) crimeJob = savedJob;
  const savedRep = Number(localStorage.getItem(CRIME_REP_KEY));
  if (Number.isFinite(savedRep) && savedRep >= 0) crimeRep = Math.floor(savedRep);
} catch (e) { /* progression clandestine vierge */ }
const crimeBtn = document.getElementById('crimebtn');
const driverBtn = document.getElementById('driverbtn');
const fenceBtn = document.getElementById('fencebtn');
const crimeLabel = document.getElementById('crimelabel');
const crimeRank = document.getElementById('crimerank');
const DRIVER_DROP = { x: MAFIA_X + 1.5, y: 62.5 };
let nearbyCrimeContact = null;
function saveCrimeJob() {
  try {
    localStorage.setItem(CRIME_KEY, JSON.stringify(crimeJob));
    localStorage.setItem(CRIME_REP_KEY, String(crimeRep));
  } catch (e) { /* stockage indisponible */ }
}
function crimeRankName() {
  if (crimeRep >= 20) return 'Caïd';
  if (crimeRep >= 10) return 'Figure du réseau';
  if (crimeRep >= 4) return 'Associé';
  return 'Inconnu';
}
function addCrimeRep(points) {
  crimeRep += points;
  saveCrimeJob();
  crimeRank.textContent = 'Réseau : ' + crimeRankName() + ' · ' + crimeRep + ' réputation';
}
// Recherche policière RP : l'indice de recherche persiste et retombe progressivement.
const WANTED_KEY = 'civora3d-wanted';
let wantedHeat = 0, wantedSaveTimer = 0;
try {
  const savedWanted = Number(localStorage.getItem(WANTED_KEY));
  if (Number.isFinite(savedWanted) && savedWanted > 0) wantedHeat = Math.min(5, savedWanted);
} catch (e) { /* indice vierge */ }
const wantedLabel = document.getElementById('wantedlabel');
const wantedLevel = () => Math.min(5, Math.ceil(wantedHeat));
function addWantedHeat(points) {
  wantedHeat = Math.min(5, wantedHeat + points);
  try { localStorage.setItem(WANTED_KEY, String(wantedHeat)); } catch (e) { /* stockage indisponible */ }
  updateWantedUI();
}
function updateWantedUI() {
  const level = wantedLevel();
  wantedLabel.textContent = level
    ? '🚨 Recherche : ' + '★'.repeat(level) + '☆'.repeat(5 - level) + ' · ' + Math.ceil(wantedHeat * 50) + ' s'
    : '🚓 Recherche : aucune';
}
function tickWanted(dt) {
  if (wantedHeat <= 0) return;
  wantedHeat = Math.max(0, wantedHeat - dt / 50);
  wantedSaveTimer += dt;
  if (wantedSaveTimer >= 1 || wantedHeat === 0) {
    wantedSaveTimer = 0;
    try { localStorage.setItem(WANTED_KEY, String(wantedHeat)); } catch (e) { /* stockage indisponible */ }
    updateWantedUI();
  }
}
updateWantedUI();

function updateCrimeUI() {
  if (crimeJob.status === 'active' && crimeJob.type === 'courier') {
    const target = npcs.find(n => n.npcId === crimeJob.targetId);
    crimeLabel.textContent = target ? 'Contrebande : livrer le colis à ' + target.name : 'Contrebande : retrouver le contact';
  } else if (crimeJob.status === 'active' && crimeJob.type === 'driver') {
    crimeLabel.textContent = 'Chauffeur : rejoindre le point de dépôt en voiture';
  } else if (crimeJob.status === 'done') crimeLabel.textContent = 'Dernière mission clandestine terminée';
  else crimeLabel.textContent = 'Réseau clandestin : aucune mission';
  crimeRank.textContent = 'Réseau : ' + crimeRankName() + ' · ' + crimeRep + ' réputation';
}
crimeBtn.addEventListener('click', () => {
  if (crimeJob.status === 'active' && crimeJob.type === 'courier') {
    if (!nearbyCrimeContact) return;
    const target = npcs.find(n => n.npcId === crimeJob.targetId);
    if (!target || target !== nearbyCrimeContact) return;
    crimeJob.status = 'done';
    economy.cash += 180;
    economy.inventory.sealed_package = (Number.isInteger(economy.inventory.sealed_package) ? economy.inventory.sealed_package : 0) + 1;
    progression.xp += 50;
    saveEconomy(); saveProgression(); addCrimeRep(1); addWantedHeat(1);
    updateProgressUI(); updateCrimeUI();
    crimeLabel.textContent = 'Livraison réussie : +180 C$ · +50 XP · colis récupéré';
    crimeBtn.hidden = true;
    return;
  }
  if (!nearbyShop || inRoom !== 'pawnshop') return;
  const candidates = npcs.filter(n => n.npcId !== 'resident-0');
  if (!candidates.length) { crimeLabel.textContent = 'Aucun contact disponible pour le moment.'; return; }
  const target = candidates[Math.floor(R() * candidates.length)];
  crimeJob = { status: 'active', type: 'courier', targetId: target.npcId };
  saveCrimeJob(); updateCrimeUI();
});
driverBtn.addEventListener('click', () => {
  if (crimeJob.status === 'active' && crimeJob.type === 'driver') {
    if (!driving || Math.hypot(myCar.x - DRIVER_DROP.x, myCar.y - DRIVER_DROP.y) > 2.8) return;
    crimeJob.status = 'done';
    economy.cash += 260;
    progression.xp += 70;
    economy.inventory.sealed_package = (Number.isInteger(economy.inventory.sealed_package) ? economy.inventory.sealed_package : 0) + 1;
    saveEconomy(); saveProgression(); addCrimeRep(2); addWantedHeat(2);
    updateProgressUI(); updateCrimeUI();
    crimeLabel.textContent = 'Course terminée : +260 C$ · +70 XP';
    driverBtn.hidden = true;
    return;
  }
  if (!nearbyShop || inRoom !== 'pawnshop' || driving) return;
  crimeJob = { status: 'active', type: 'driver', targetId: null };
  saveCrimeJob(); updateCrimeUI();
});
fenceBtn.addEventListener('click', () => {
  if (!nearbyShop || inRoom !== 'pawnshop') return;
  const count = Number.isInteger(economy.inventory.sealed_package) ? economy.inventory.sealed_package : 0;
  if (count < 1) { crimeLabel.textContent = 'Aucun colis à écouler pour le moment.'; return; }
  economy.inventory.sealed_package = count - 1;
  economy.cash += 140;
  progression.xp += 20;
  saveEconomy(); saveProgression(); addCrimeRep(1); addWantedHeat(1);
  updateProgressUI();
  crimeLabel.textContent = 'Recel effectué : +140 C$ · +20 XP';
});
updateCrimeUI();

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
    const distance = Math.hypot(player.x - R.exit.x - .5, player.y - R.exit.y - .5);
    if (distance < 2.2) {
      doorAction = () => warp(R.door.x, R.door.y, null);
      doorBtn.textContent = '🚪 Sortir';
    }
  } else {
    // Choisir uniquement la porte la plus proche : évite les ambiguïtés entre façades voisines.
    let nearest = null, nearestDistance = Infinity;
    for (const [id, R] of Object.entries(ROOMS)) {
      const distance = Math.hypot(player.x - R.door.x - .5, player.y - R.door.y - .5);
      if (distance < nearestDistance) { nearest = { id, room: R }; nearestDistance = distance; }
    }
    // Zone d'interaction élargie pour les commandes tactiles et les cases devant les façades.
    if (nearest && nearestDistance < 3.2) {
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
  tickWanted(dt);
  keyboard();
  if (driving) { updateCar(dt); if (!myCar.path.length) marker.visible = false; }
  else { player.update(dt); sitTick(); if (!player.path.length) marker.visible = false; }
  const nearCar = Math.hypot(myCar.x - player.x, myCar.y - player.y) < 2.2;
  carBtn.hidden = driving ? false : !nearCar;
  carBtn.textContent = driving ? '🚶 Descendre' : '🚗 Monter';
  nearbyResident = !driving && !inRoom ? npcs.find(n => Math.hypot(n.x - player.x, n.y - player.y) < 2.4) : null;
  talkBtn.hidden = !nearbyResident || !player.name;
  nearbyShop = !driving && inRoom && SHOPS[inRoom] && Math.hypot(player.x - SHOPS[inRoom].counter.x, player.y - SHOPS[inRoom].counter.y) < 2.8 ? SHOPS[inRoom] : null;
  shopBtn.hidden = !nearbyShop || !player.name;
  nearbyCrimeContact = crimeJob.status === 'active' && !driving && !inRoom
    ? npcs.find(n => n.npcId === crimeJob.targetId && Math.hypot(n.x - player.x, n.y - player.y) < 2.4) || null
    : null;
  const canStartCrime = crimeJob.status !== 'active' && nearbyShop && inRoom === 'pawnshop';
  crimeBtn.hidden = !player.name || (!canStartCrime && !nearbyCrimeContact);
  crimeBtn.textContent = '📦 Livrer le colis';
  const canStartDriver = crimeJob.status !== 'active' && nearbyShop && inRoom === 'pawnshop' && !driving;
  const canFinishDriver = crimeJob.status === 'active' && crimeJob.type === 'driver' && driving &&
    Math.hypot(myCar.x - DRIVER_DROP.x, myCar.y - DRIVER_DROP.y) < 2.8;
  driverBtn.hidden = !player.name || (!canStartDriver && !canFinishDriver);
  driverBtn.textContent = canFinishDriver ? '📍 Déposer le colis' : '🚘 Chauffeur clandestin';
  const canFence = nearbyShop && inRoom === 'pawnshop' &&
    Number.isInteger(economy.inventory.sealed_package) && economy.inventory.sealed_package > 0;
  fenceBtn.hidden = !player.name || !canFence;
  if (!nearbyShop && !shopPanel.hidden) shopPanel.hidden = true;
  updateRoom();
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
