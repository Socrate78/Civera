import {properties,keysFor,buy} from './housing.js';
import {styleKeys,ownedTenues,purchaseStyle,paidStyles} from './wardrobe.js';
import {CARE_MS,nearBed,localLine} from './roleplay.js';
import {installGuide} from './places.js?v=41';
import {act,guns,loadout,lineClear} from './duel.js?v=41';
// CIVORA 3D — ville de Miami en 3D, rendu pixel art (rendu basse résolution agrandi sans lissage).
// Caméra isométrique fixe (comme Habbo), avatars pixel art dessinés par code (habbo.js).
import * as THREE from 'three';
import { buildZone, districtAt, T, W, H, MAFIA_X } from './zone.js?v=50';
import { buildKitScene, buildGround, billboard, spriteMaterial, shared, kitTex } from './kit3d.js?v=50';
import {frameIndex} from './styles.js';
import { openCreator } from './creator.js?v=55';
import { NavGrid } from '../js/core/pathfinding.js?v=47';
import { SERVER_URL } from './config.js';
import { Net } from './net.js';
import { buildInteriors } from './interiors.js?v=53';
import { ROOMS, roomAt, GYM_STATIONS } from './rooms-data.js?v=53';
import { cleanAvatar } from './looks.js?v=51';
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
const kit = await (await fetch('assets/kit/kit.json?v=46')).json();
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
// Enseigne médicale pixel art, portée par la façade sans obstacle au sol.
function medicalSign(){
  const c=document.createElement('canvas'); c.width=c.height=32;
  const g=c.getContext('2d');
  for(const [x,y,w,h,color] of [[2,3,28,27,'#122333'],[4,2,24,28,'#122333'],[4,4,24,23,'#54c1bd'],[5,5,22,21,'#ecfff7'],[7,12,18,6,'#c6435c'],[13,6,6,18,'#c6435c'],[14,7,4,1,'#ff8992'],[8,13,5,1,'#ff8992'],[6,28,20,1,'#366377']]){
    g.fillStyle=color;g.fillRect(x,y,w,h);
  }
  const map=new THREE.CanvasTexture(c);map.magFilter=THREE.NearestFilter;map.colorSpace=THREE.SRGBColorSpace;
  const sign=new THREE.Sprite(new THREE.SpriteMaterial({map,transparent:true,depthWrite:false}));
  sign.position.set(53.5,2.4,94.25); sign.scale.setScalar(1.35); scene.add(sign);
}
medicalSign();
const outdoor = scene.children.slice();
const inter = await buildInteriors(scene, map, CAM_Q, SCR_R, SCR_U, kit);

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
    t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.NearestMipmapNearestFilter; t.magFilter = THREE.NearestFilter; t.generateMipmaps = true;
    texCache[key] = t;
  }
  return texCache[key];
} });
// nom de pose du jeu → cadre de la planche modulaire
const MOD_FRAME = { normal: 'debout', face1: 'f1', face2: 'f2', face3: 'f3', face4: 'f4', dos1: 'b1', dos2: 'b2', dos3: 'b3', dos4: 'b4', chaise: 'assise' };
export const POSES = { salut: 'Saluer', danse: 'Danser', chaise: 'S’asseoir', terre: 'Assis par terre', accroupi: 'Accroupi', saut: 'Sauter', combat: 'Combat', blesse: 'Blessé' };
const FACE_LEFT = new Set(['normal', 'salut', 'terre', 'danse']);
const unitPlane = new THREE.PlaneGeometry(1, 1); unitPlane.translate(0, .5, 0);
const sheetPlanes=Array.from({length:10},(_,i)=>{
  const geometry=unitPlane.clone(), uv=geometry.attributes.uv;
  for(let n=0;n<uv.count;n++)uv.setX(n,(uv.getX(n)+i)/10);
  uv.needsUpdate=true;
  return geometry;
});

class Avatar {
  constructor(look, x, y, name) {
    this.look = cleanAvatar(look); this.name = name;
    this.x = x + .5; this.y = y + .5; this.path = []; this.dist = 0; this.flip = false; this.back = false; this.run = false; this.action = null; this.t = 0;
    this.root = new THREE.Object3D(); this.root.quaternion.copy(CAM_Q);
    this.mesh = new THREE.Mesh(unitPlane, spriteMaterial(charTex.m_normal));
    // Un seul sprite par personnage : évite le double contour violet façon hologramme.
    this.root.add(this.mesh);
    this.shadow = new THREE.Mesh(shadowGeo, shadowMat);
    scene.add(this.root, this.shadow);
    this.pose = ''; this.setPose('normal');
    this.place();
  }
  setLook(look) { this.look = cleanAvatar(look); this.pose = ''; this.setPose(this.poseName || 'normal'); }
  get modular() { return !!this.look.sheet || this.look.tenue !== 'classique'; }
  // les sprites de face regardent vers la droite, ceux de dos vers la gauche : miroir selon la direction
  setPose(p) {
    this.poseName = p;
    // Rester sur les planches d'origine, y compris pendant les activités RP.
    if (p.startsWith('gym_bench')) p = 'chaise';
    else if (p.startsWith('gym_lift')) p = 'normal';
    else if (this.gear?.weapon && p === 'normal' && !this.modular) p = 'arme';
    // certains sprites des planches regardent vers la gauche (dos, debout, salut…) : on les retourne pour garder la direction de marche
    if(this.look.sheet){
      const id=this.look.sheet,i=frameIndex(p),sign=this.flip?-1:1;
      const token=id+':'+i+':'+sign;
      if(this.pose===token)return;
      this.pose=token;
      // Le ShaderMaterial échantillonne directement vUv : repeat/offset d'une
      // Texture ne sont pas appliqués automatiquement. Une géométrie UV par pose
      // évite de comprimer les dix sprites dans un seul personnage.
      const cacheKey='sheet:'+id;
      if(!texCache[cacheKey]){
        const sheet=texLoader.load('assets/styles/'+id+'.webp');
        sheet.colorSpace=THREE.SRGBColorSpace;
        sheet.magFilter=sheet.minFilter=THREE.NearestFilter;sheet.generateMipmaps=false;
        texCache[cacheKey]=sheet;
      }
      this.mesh.geometry=sheetPlanes[i];
      this.mesh.material.uniforms.map.value=texCache[cacheKey];
      this.mesh.scale.set(sign*90/76,130/76,1);return;
    }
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
    this.mesh.geometry=unitPlane;
    const [w, h, ppu] = CHARS[key];
    this.mesh.material.uniforms.map.value = charTex[key];
    this.mesh.scale.set((flip ? -1 : 1) * w / ppu, h / ppu, 1);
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
      const boost = this === player && typeof fitness !== 'undefined' ? 1 + Math.min(.15, fitness.endurance * .01) : 1;
      const sp = (this.run ? SPEED * 1.75 : SPEED) * boost;
      const t = this.path[0], tx = t.x + .5, ty = t.y + .5, vx = tx - this.x, vy = ty - this.y, d = Math.hypot(vx, vy), st = sp * dt;
      this.faceDelta(Math.sign(Math.round(vx * 10)), Math.sign(Math.round(vy * 10)));
      if (d <= st) { this.x = tx; this.y = ty; this.path.shift(); } else { this.x += vx / d * st; this.y += vy / d * st; }
      this.dist += Math.min(st, d);
      if (this.back) this.setPose('dos' + (1 + Math.floor(this.dist / .32) % 4));       // marche de dos : 4 cadres
      else if (this.modular) this.setPose('face' + (1 + Math.floor(this.dist / (this.run ? .36 : .3)) % 4));   // 4 cadres de face
      else { const ph = Math.floor(this.dist / (this.run ? .5 : .42)) % 2; this.setPose(this.run ? (ph ? 'run' : 'walk') : (ph ? 'walk' : 'normal')); }
    } else if (this.action) {
      if(this.action==='gym_cardio'){
        this.setPose(this.modular?'face'+(1+Math.floor(this.t*9)%4):(Math.floor(this.t*9)%2?'run':'walk'));
        lift=Math.abs(Math.sin(this.t*14))*.055;
      } else if(this.action==='gym_squat'){
        this.setPose('normal');
        lift=-.22*(1-Math.cos(this.t*Math.PI*2/1.6))*.5;
      } else if (this.action === 'gym_bench' || this.action === 'gym_lift') {
        const phase = Math.floor((this.t % 1.6) / .4);
        this.setPose(this.action + phase);
        // Mouvement du corps sans remplacer les planches PNG originales.
        const effort = (1-Math.cos(this.t*Math.PI*2/1.6))*.5;
        lift = this.action === 'gym_lift' ? effort*.075 : effort*.035;
        if (!this.gymWeights) {
          this.gymWeights = new THREE.Group();
          const part=(x,w,h,d,color)=>{
            const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshBasicMaterial({color}));
            m.position.x=x;this.gymWeights.add(m);
          };
          part(0,.82,.055,.055,'#bfc4ce');
          for(const x of [-.38,.38]) part(x,.13,.23,.23,'#30343e');
          this.root.add(this.gymWeights);
        }
        this.gymWeights.visible=true;
        this.gymWeights.quaternion.identity();
        this.gymWeights.position.set(0,(this.action==='gym_bench'?.65:.78)+effort*.32,.12);

      } else this.setPose(this.action);
      if (this.action === 'saut') lift = Math.max(0, Math.sin(this.t * 6)) * .35;
      if (this.action === 'danse') lift = Math.abs(Math.sin(this.t * 7)) * .06;
    } else { this.setPose(this.back ? 'dos2' : 'normal'); this.dist = 0; }
    if(this.gymWeights && !['gym_bench','gym_lift'].includes(this.action)) this.gymWeights.visible=false;
    this.bob = lift;
    this.place();
  }
  gesture(kind) { this.motion={kind,start:performance.now()}; }
  place() {
    this.mesh.position.set(0,0,0);this.mesh.rotation.z=0;
    if(this.motion){
      const {kind,start}=this.motion;
      const t=(performance.now()-start)/({care:CARE_MS,talk:840,express:1100,sit:400,rise:400,fire:180,reload:1250,hit:360,meal:1000,door:390,vest:580}[kind]||440);
      if(t>=1||this.path.length)this.motion=null;
      else {
        const pulse=Math.sin(Math.PI*t),side=this.mesh.scale.x<0?-1:1;
        const [dx,dy,angle]=({fire:[-.085,.02,.065],hit:[-.12,-.06,.12],reload:[0,-.08,-.09],
          talk:[0,.025*Math.sin(t*4*Math.PI),.025],express:[.045,.07,-.075],
          care:[0,-.055+.018*Math.cos(8*Math.PI*t),-.055],sit:[0,-.075,-.04],rise:[0,.07,.035],
          equip:[.03,.04,-.055],holster:[0,-.045,.06],vest:[0,-.05,-.03],meal:[0,.03,.05*Math.cos(4*Math.PI*t)],door:[.055,.065,0]})[kind]||[0,0,0];
        this.mesh.position.set(dx*pulse*side,dy*pulse,0);this.mesh.rotation.z=angle*pulse*side;
      }
    }
    this.root.position.set(this.x, this.bob || 0, this.y); this.shadow.position.set(this.x, .02, this.y);
    // assis : on avance le sprite vers la caméra (même place à l'écran) pour qu'il passe devant le canapé ou le tabouret
    if (this.action === 'chaise') this.root.position.addScaledVector(CAM_DIR, 3);
  }
}

// joueur : look sauvegardé (ou par défaut)
const SAVE = 'civora3d-save';
let saved = null; try { saved = JSON.parse(localStorage.getItem(SAVE) || 'null'); } catch (e) { /* rien */ }
let birthDate = saved && saved.birthDate || '';
let fitness = saved && saved.fitness && typeof saved.fitness === 'object' ? { strength: Math.max(0, Math.min(20, Number(saved.fitness.strength) || 0)), endurance: Math.max(0, Math.min(20, Number(saved.fitness.endurance) || 0)), health: Math.max(50, Math.min(120, Number(saved.fitness.health) || 100)), reps: Math.max(0, Math.min(1000000, Number(saved.fitness.reps) || 0)) } : { strength: 0, endurance: 0, health: 100, reps: 0 };
const physiqueFor = n => n >= 10 ? 'muscle' : n >= 4 ? 'athletique' : 'normal';
const pos = saved?.pos;
const restored = pos && roomAt(pos.x,pos.y);
let homes=keysFor(saved?.homes);
const initialRoom = !saved?'starter':restored && (!ROOMS[restored].private||homes.includes(restored)) && (saved.room === undefined || saved.room === restored) && !inter.indoor.isStaticBlocked(pos.x,pos.y) ? restored : null;
const start = !saved?{x:687,y:321}:initialRoom || (pos && map.nav.inside(pos.x,pos.y) && !map.nav.isStaticBlocked(pos.x,pos.y)) ? pos : map.spawn;
const initialLook = { ...(saved ? saved.look : DEFAULT_LOOK), physique: physiqueFor(fitness.strength) };
const player = new Avatar(initialLook, start.x, start.y, saved ? saved.name : '');
function save() { try { localStorage.setItem(SAVE, JSON.stringify({ look: player.look, name: player.name, birthDate, fitness, homes, room: inRoom, pos: { x: Math.floor(player.x), y: Math.floor(player.y) }, car: typeof myCar === 'undefined' ? null : { type: myCar.type, color: myCar.color, x: Math.floor(myCar.x), y: Math.floor(myCar.y), rot: myCar.rot } })); } catch (e) { /* stockage plein */ } }
setInterval(save, 5000); addEventListener('pagehide', save);
function showName() { document.getElementById('pseudo').textContent = player.name ? '♛ ' + player.name : ''; }
const WARDROBE_KEY = 'civora3d-wardrobe';
const STYLE_KEY = 'civora3d-style-inventory';
function readStyleList(key){
  try{const a=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(a)?a:[];}catch{return [];}
}
// Existing offline purchases migrate into the shared catalogue without resetting them.
const soloStyles=styleKeys([...readStyleList(WARDROBE_KEY),...readStyleList(STYLE_KEY)],saved?.look);
const styleInventory=[...soloStyles];
let pendingStyle=null,styleRequest=0;
function replaceStyleInventory(ids){styleInventory.splice(0,styleInventory.length,...styleKeys(ids));}
function styleNote(message){const note=document.getElementById('crnote');if(note)note.textContent=message;}
function finishStylePurchase(ok,error){
  if(!pendingStyle)return;
  const p=pendingStyle;pendingStyle=null;clearTimeout(p.timer);
  if(!ok)styleNote(error||'Achat non confirmé.');
  p.resolve(ok);
}
const editor = (first, context = 'creator') => {
  openCreator({
    look: player.look, name: player.name, birthDate, first, context,
    unlocked: ownedTenues(styleInventory), unlockedItems: styleInventory, online,
    onBuy: async id => {
      if(styleInventory.includes(id))return true;
      if(!Object.hasOwn(paidStyles,id))return false;
      if(net&&!online){styleNote('Reconnexion en cours. Réessaie dans un instant.');return false;}
      if(online){
        if(pendingStyle)return false;
        const rid=++styleRequest;
        return new Promise(resolve=>{
          pendingStyle={rid,resolve,timer:setTimeout(()=>finishStylePurchase(false,'Achat non confirmé. Tu peux réessayer sans double paiement.'),7000)};
          sendT=99;netTick(0);net.send({t:'purchase',id,rid});
        });
      }
      const state={cash:career.cash,styles:styleInventory,look:player.look,gear:player.gear};
      const err=purchaseStyle(state,id,inRoom);
      if(err){styleNote(err);return false;}
      career.cash=state.cash;soloStyles.splice(0,soloStyles.length,...styleInventory);
      try{localStorage.setItem(STYLE_KEY,JSON.stringify(soloStyles));}catch{}
      saveCareer();return true;
    },
    onDone: (look, name, dob) => {
      player.setLook(look); refreshGear();
      if (context === 'creator') { if (!online) player.name = name; birthDate = dob || birthDate; }
      showName(); save();
      if (online) { net.send({ t: 'look', look }); net.send({ t: 'profile', birthDate, fitness }); }
    }
  });
  const inp = document.getElementById('crname'); inp.disabled = online;
  if (online && context === 'creator') inp.value = player.name;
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
  document.getElementById('jobcash').textContent = '$' + career.cash.toLocaleString('fr-FR');
  document.getElementById('jobcount').textContent = career.completed + ' services';
  if (career.active) {
    jobStatus.hidden=false;
    jobStatus.textContent = career.active.task + ' Destination : ' + career.active.place + '.';
    jobStart.textContent = 'Service en cours';
    jobStart.disabled = true;
  } else {
    jobStatus.hidden=true;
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
  if(online){sendT=99;netTick(0);net.send({t:'service'});}
  else career.cash += 75;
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
    if(!player.gear.hp){ down=null; return; }
    if(player.gear.weapon && !inRoom){
      const id=targetAt(e.clientX,e.clientY);
      if(id!=null){ shoot(id); down=null; return; }
    }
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
  for(const n of npcs) n.visible=!id;
  for(const car of traffic.cars) car.spr.root.visible=!id;
  for (const o of outdoor) o.visible = !id;
  inter.show(id);
  if(player.gear){player.gear.weapon=null; refreshGear();}
  scene.background.set(id ? (ROOMS[id].openAir ? '#25344e' : '#0d0b14') : '#1b2140');
  document.getElementById('mmwrap').style.display = id ? 'none' : '';
}
function warp(x, y, id, protocol = id || 'out') {
  standUp(); player.x = x + .5; player.y = y + .5; player.path = []; player.action = null; player.place();
  player.gesture('door'); setRoom(id); warpTo = protocol; sendT = 99; save();
}
let care=null;
function updateCare(){
  const atBed=nearBed(inRoom,player.x,player.y,ROOMS.ward);
  if(care && (!atBed||player.path.length||!player.gear.hp||online!==care.online||
     Math.hypot(player.x-care.x,player.y-care.y)>=.2)){
    care=null;player.motion=null;
    if(online)net.send({t:'care',step:'cancel'});
  }
  if(!atBed||!player.gear.hp||player.path.length||doorAction)return;
  if(care){
    const left=CARE_MS-(performance.now()-care.time);
    doorBtn.textContent='Soins · '+Math.max(0,Math.ceil(left/1000))+' s';
    doorBtn.hidden=false;
    if(left<=0){
      care=null;
      if(online)net.send({t:'care',step:'finish'});
      else {player.gear.hp=fitness.health;refreshGear();logLine('Bilan terminé · Santé '+fitness.health,'sys');}
    }
    return;
  }
  doorBtn.hidden=false;doorBtn.textContent='Bilan et soins · 4 s';
  doorAction=()=>{
    if(care)return;
    care={x:player.x,y:player.y,time:performance.now(),online};
    player.gesture('care');
    if(online){sendT=99;netTick(0);net.send({t:'care',step:'begin'});}
  };
}
function updateRoom() {
  doorAction = null;
  if (!player.gear.hp || driving) { doorBtn.hidden = true; return; }
  if (inRoom) {
    const R = ROOMS[inRoom];
    if (Math.hypot(player.x - R.exit.x - .5, player.y - R.exit.y - .5) < 2.2) {
      doorAction = () => warp(R.door.x, R.door.y, R.parent || null, 'out');
      doorBtn.textContent = R.private?'Retour à la réception':R.parent==='hospital' ? 'Retour à l’accueil' : R.parent ? '↓ Redescendre' : '🚪 Sortir';
    } else {
      const child=Object.entries(ROOMS).find(([,r])=>r.parent===inRoom && Math.hypot(player.x-r.door.x-.5,player.y-r.door.y-.5)<2.2);
      if(child){
        const [id,r]=child;
        if(r.private){
          if(homes.includes(id)){
            doorBtn.textContent='🔑 '+r.name;
            doorAction=()=>warp(r.exit.x,r.exit.y+1,id);
          }else{
            const price=properties[id].price;
            doorBtn.textContent=r.name+' · '+price+' $';
            doorAction=()=>{
              if(career.cash<price){logLine('Il manque '+(price-career.cash)+' $ pour ce logement.','sys');return;}
              if(!confirm('Acheter '+r.name+' pour '+price+' $ ? Ta chambre au motel reste disponible.'))return;
              if(online){sendT=99;netTick(0);net.send({t:'buyHome',id});return;}
              const state={cash:career.cash,homes};
              if(buy(state,id)){career.cash=state.cash;saveCareer();save();logLine('Clés reçues · '+r.name,'sys');}
            };
          }
          doorBtn.hidden=false;return;
        }
        doorAction=()=>warp(r.exit.x,r.exit.y+1,id);
        doorBtn.textContent=id==='ward'?'Entrer dans l’unité de soins':'↑ Monter sur le rooftop';
      }
    }
  } else {
    let nearest = null, nearestDistance = Infinity;
    for (const [id, R] of Object.entries(ROOMS)) {
      if(R.parent)continue;
      const distance = Math.hypot(player.x - R.door.x - .5, player.y - R.door.y - .5);
      if (distance < nearestDistance) { nearest = { id, room: R }; nearestDistance = distance; }
    }
    if (nearest && nearestDistance < 3) {
      const { id, room: R } = nearest;
      doorAction = () => warp(R.exit.x, R.exit.y + 1, id);
      doorBtn.textContent = '🚪 Entrer — ' + R.name;
    }
  }
  doorBtn.hidden = !doorAction;
}

doorBtn.addEventListener('click', () => { if (doorAction) doorAction(); });
// ---------- Vice Fitness : séances animées ----------
const gymUI = document.createElement('section');
gymUI.id = 'gympanel';
gymUI.style.cssText = 'position:fixed;z-index:25;left:50%;bottom:calc(env(safe-area-inset-bottom) + 22px);transform:translateX(-50%);width:min(360px,calc(100vw - 24px));padding:14px;border:2px solid #e58aa1;border-radius:14px;background:rgba(18,16,25,.96);color:#fff;font:700 14px system-ui;display:none;text-align:center;box-shadow:0 8px 30px #0009';
gymUI.innerHTML = '<div id="gymtitle" style="font-size:17px;margin-bottom:5px">VICE FITNESS</div><div id="gymhint" style="font-weight:500;margin-bottom:10px">Choisis ton exercice.</div><div id="gymstats" style="margin-bottom:10px;color:#f5c2d0"></div><button id="gympress" style="padding:11px 16px;border:0;border-radius:9px;background:#e58aa1;color:#17131a;font-weight:900;margin:3px">Commencer</button><button id="gymstop" style="padding:11px 16px;border:1px solid #888;border-radius:9px;background:#333;color:#fff;margin:3px">Terminer</button>';
document.body.appendChild(gymUI);
const gymHint = gymUI.querySelector('#gymhint'), gymStats = gymUI.querySelector('#gymstats'), gymPress = gymUI.querySelector('#gympress');
const gymTiming = document.createElement('div');
gymTiming.id = 'gymtiming'; gymTiming.style.cssText = 'height:8px;border-radius:8px;background:#383440;overflow:hidden;margin:8px 0';
gymTiming.innerHTML = '<div id="gymtimingfill" style="height:100%;width:0;background:#e58aa1;transition:width .08s linear"></div>';
gymHint.insertAdjacentElement('afterend', gymTiming);
let gymMode = null, gymReps = 0, gymCue = 0, gymLastCue = -1;
const gymStations = GYM_STATIONS;
const nearestGymStation = () => gymStations.reduce((a,b)=>Math.hypot(player.x-a.x,player.y-a.y)<=Math.hypot(player.x-b.x,player.y-b.y)?a:b);
const gymStatsText = () => 'Force '+fitness.strength+'/20 · Endurance '+fitness.endurance+'/20 · Vie max '+fitness.health+'/120 · Répétitions '+fitness.reps;
function gymStop() {
  gymMode = null; player.action = null; player.setPose('normal'); if(player.gymWeights) player.gymWeights.visible=false;
  gymUI.style.display = 'none'; gymPress.textContent = 'Commencer'; gymTiming.style.display = 'none';
  if (online && net) net.send({ t:'pos', x:player.x, y:player.y, path:[], pose:'normal', warp:null });
  save();
}
gymUI.querySelector('#gymstop').onclick = gymStop;
function gymPressRep() {
  if (!gymMode) {
    const target = nearestGymStation();
    if(inRoom!=='gym'||Math.hypot(player.x-target.x,player.y-target.y)>3.2)return;
    gymMode=target.mode; gymReps=0; gymCue=performance.now(); gymLastCue=-1;
    player.x = target.x; player.y = target.y; player.path = []; player.back = false; player.action = 'gym_'+gymMode;
    player.t = 0; player.place(); sendT = 99;
    gymPress.textContent = 'APPUYER · ESPACE'; gymTiming.style.display = 'block';
    gymHint.textContent = target.label+' : appuie au bon moment !';
    gymStats.textContent = 'Répétitions : 0/5 · Série 1'; return;
  }
  if(inRoom !== 'gym' || player.path.length || player.action !== 'gym_'+gymMode){gymStop();return;}
  const elapsed = ((performance.now() - gymCue) % 1600) / 1600;
  const cycle = Math.floor((performance.now() - gymCue) / 1600);
  if (cycle === gymLastCue) { gymHint.textContent = 'Une seule tentative par répétition. Attends le prochain mouvement.'; return; }
  gymLastCue = cycle;
  if (elapsed >= .40 && elapsed <= .78) {
    if(online && net) { sendT=99; netTick(0); net.send({t:"rep"}); }
    gymReps++; fitness.reps = Math.min(1000000, (fitness.reps || 0) + 1);
    gymHint.textContent = 'Bien joué ! Répétition '+gymReps+'/5';
    gymStats.textContent = 'Répétitions : '+(gymReps%5 || 5)+'/5 · Série '+(Math.floor((gymReps-1)/5)+1);
    if (fitness.reps % 5 === 0) {
      if (gymMode !== 'cardio' && fitness.strength < 20) fitness.strength++;
      if ((gymMode === 'cardio' || fitness.reps % 10 === 0) && fitness.endurance < 20) fitness.endurance++;
      if (fitness.reps % 15 === 0 && fitness.health < 120) { fitness.health++; player.gear.hp++; refreshGear(); }
      player.setLook({ ...player.look, mass:Math.max(0,player.look.mass-1), physique: physiqueFor(fitness.strength) });
      save(); gymStats.textContent = gymStatsText();
      if (online && net) { net.send({ t:'look', look:player.look }); net.send({ t:'profile', birthDate, fitness }); }
      gymHint.textContent = 'Série terminée ! Force '+fitness.strength+'/20. Continue pour progresser.';
    }
  } else gymHint.textContent = 'Raté ! Appuie pendant la phase de poussée.';
}
gymPress.onclick = gymPressRep;
document.addEventListener('keydown', e => {
  if (gymUI.style.display === 'block' && gymMode && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); if(!e.repeat) gymPressRep(); }
});
function updateGymInteraction() {
  if (!inRoom || inRoom !== 'gym' || driving) { if (gymMode) gymStop(); else gymUI.style.display = 'none'; return; }
  if (gymMode) {
    if (player.path.length || player.action !== 'gym_'+gymMode) { gymStop(); return; }
    gymUI.style.display = 'block';
    const phase = (((performance.now()-gymCue) % 1600) / 1600) * 100;
    const bar = gymTiming.querySelector('#gymtimingfill');
    bar.style.width = phase + '%';
    bar.style.background = phase >= 40 && phase <= 78 ? '#65d9a0' : '#e58aa1';
    return;
  }
  const station=nearestGymStation();
  if (Math.hypot(player.x-station.x,player.y-station.y)<3.2) {
    gymUI.style.display = 'block'; gymPress.textContent = 'Commencer la séance'; gymTiming.style.display = 'none';
    gymHint.textContent = station.label+' · commence ta séance.';
    gymStats.textContent = gymStatsText();
  } else gymUI.style.display = 'none';
}

// ---------- Coiffeurs et boutique de vêtements ----------
 const shopUI = document.createElement('section');
 shopUI.id = 'shopservice';
 shopUI.style.cssText = 'position:fixed;z-index:24;left:50%;bottom:calc(env(safe-area-inset-bottom) + 22px);transform:translateX(-50%);width:min(350px,calc(100vw - 24px));padding:14px;border:2px solid #8fc6ee;border-radius:14px;background:rgba(18,16,25,.96);color:#fff;font:700 14px system-ui;display:none;text-align:center;box-shadow:0 8px 30px #0009';
 shopUI.innerHTML = '<div id="shopservicetitle" style="font-size:17px;margin-bottom:5px">CIVORA STYLE</div><div id="shopservicehint" style="font-weight:500;margin-bottom:10px">Choisis ton service.</div><button id="shopserviceopen" style="padding:11px 16px;border:0;border-radius:9px;background:#8fc6ee;color:#17131a;font-weight:900">Ouvrir le catalogue</button>';
 document.body.appendChild(shopUI);
 const shopTitle = shopUI.querySelector('#shopservicetitle'), shopHint = shopUI.querySelector('#shopservicehint');
 shopUI.querySelector('#shopserviceopen').onclick = () => {
   if (inRoom === 'barber_men' && player.look.gender !== 'm') { shopHint.textContent = 'Ce salon est réservé aux coupes homme. Va au Salon Élégance.'; return; }
   if (inRoom === 'barber_women' && player.look.gender !== 'f') { shopHint.textContent = 'Ce salon est réservé aux coupes femme. Va au Barber Club.'; return; }
   if (inRoom === 'barber_men' || inRoom === 'barber_women' || inRoom === 'clothing_store') editor(false, inRoom);
 };
 function updateShopInteraction() {
   if (!inRoom || !['barber_men','barber_women','clothing_store'].includes(inRoom) || driving) { shopUI.style.display = 'none'; return; }
   shopUI.style.display = 'block';
   if (inRoom === 'barber_men') { shopTitle.textContent = 'BARBER CLUB'; shopHint.textContent = player.look.gender === 'm' ? 'Coiffures, couleurs et barbe. Les prestations sont payantes.' : 'Salon homme : utilise le Salon Élégance pour ton personnage.'; }
   else if (inRoom === 'barber_women') { shopTitle.textContent = 'SALON ÉLÉGANCE'; shopHint.textContent = player.look.gender === 'f' ? 'Coiffures, couleurs et styles. Les prestations sont payantes.' : 'Salon femme : utilise le Barber Club pour ton personnage.'; }
   else { shopTitle.textContent = 'VICE FASHION'; shopHint.textContent = 'Essaie des hauts, pantalons, chaussures et accessoires. Achète avec ton argent.'; }
 }

function goSit(seat) {
  if (player.seated) standUp();
  const ap = inter.approach(seat); if (!ap) return;
  const here = Math.floor(player.x) === ap.x && Math.floor(player.y) === ap.y;
  if (here || player.walkTo(ap.x, ap.y)) player.pendingSeat = { seat, ap };
}
function standUp() {
  if (!player.seated) return;
  const { ap } = player.seated; player.seated = null; player.action = null; player.gesture('rise');
  player.x = ap.x + .5; player.y = ap.y + .5; player.place();
}
function sitTick() {
  const ps = player.pendingSeat; if (!ps || player.path.length) return;
  player.pendingSeat = null;
  if (Math.floor(player.x) !== ps.ap.x || Math.floor(player.y) !== ps.ap.y) return;
  player.x = ps.seat.x; player.y = ps.seat.y; player.seated = ps; player.flip = ps.seat.flip; player.back = false; player.doAction('chaise'); player.gesture('sit'); sendT = 99;
}
setRoom(initialRoom);

// ---------- Mini-carte ----------
const mm = document.getElementById('mm'), mmx = mm.getContext('2d');
const mmBase = document.createElement('canvas'); mmBase.width = W; mmBase.height = H;
{
  const x = mmBase.getContext('2d'), img = x.createImageData(W, H);
  const C = { [T.WATER]: [40, 110, 160], [T.SHALLOW]: [90, 200, 210], [T.SAND]: [235, 212, 156], [T.GRASS]: [80, 150, 72], [T.GREEN]: [79, 163, 71], [T.ROAD]: [60, 62, 70], [T.BRIDGE]: [80, 82, 90], [T.LOT]: [150, 140, 170], [T.DOCK]: [150, 105, 66], [T.POOL]: [70, 195, 234], [T.TERRACE]: [240, 226, 205], [T.DECK]: [185, 130, 82], [T.SIDEWALK]: [110, 112, 120] };
  for (let i = 0; i < W * H; i++) { const c = C[map.ground[i]] || [200, 192, 180]; img.data.set([...c, 255], i * 4); }
  x.putImageData(img, 0, 0);
}
const catalogNames = {
  catalog_brick:'Résidence en briques', catalog_bar:'The Don’s Bar (annexe)',
  catalog_police:'Commissariat', catalog_pawn:'Prêteur sur gages (annexe)',
  catalog_garage:'Garage & atelier', catalog_diner:'Burger Diner',
  catalog_hotel:'Hôtel Art déco', catalog_club:'Club Notte',
  catalog_motel:'Miami Motel', catalog_villa:'Villa côtière'
};
const destinations = Object.fromEntries(Object.entries(ROOMS).filter(([,r])=>!r.parent));
for (const o of map.objects) if (catalogNames[o.key]) {
  const door = {x:Math.floor(o.fx-o.w/2),y:Math.floor(o.fz+1)};
  if (!destinations[o.key] && walkable(door.x,door.y)) destinations[o.key] = {name:catalogNames[o.key]+' · Extérieur',door};
}
for(const place of map.landmarks || []) if(walkable(place.door.x,place.door.y)) destinations[place.name]=place;
for(const [id,h] of Object.entries(properties)){
 const lobby=destinations[h.parent];
 destinations[h.parent]={...lobby,get name(){return lobby.name+' · '+(homes.includes(id)?'🔑 '+h.name.split(' · ')[1]:h.name.split(' · ')[1]+' · '+h.price+' $');}};
}
installGuide(mm,destinations,player,({x,y})=>{
  if(inRoom || !player.gear.hp || driving) return false;
  standUp();
  if(Math.floor(player.x)===x && Math.floor(player.y)===y){player.path=[];return true;}
  if(!player.walkTo(x,y)) return false;
  marker.position.set(x+.5,.04,y+.5);marker.visible=true;
  return true;
});
function drawMinimap() {
  const s = mm.width, z = 3, cx = player.x, cy = player.y;
  mmx.save(); mmx.clearRect(0, 0, s, s);
  mmx.translate(s / 2, s / 2); mmx.rotate(Math.PI / 4); mmx.scale(z, z); mmx.translate(-cx, -cy);
  mmx.imageSmoothingEnabled = false; mmx.drawImage(mmBase, 0, 0);
  mmx.fillStyle='#ffcb70';
  for(const {door} of Object.values(destinations)) mmx.fillRect(door.x-1,door.y-1,2.7,2.7);
  if(player.path.length){
    mmx.beginPath();mmx.moveTo(cx,cy);
    for(const p of player.path) mmx.lineTo(p.x+.5,p.y+.5);
    mmx.strokeStyle='#ff67ad';mmx.lineWidth=1.6;mmx.stroke();
  }
  mmx.restore();
  mmx.fillStyle = '#ffffff'; mmx.strokeStyle = '#7a4cff'; mmx.lineWidth = 3;
  mmx.beginPath(); mmx.arc(s / 2, s / 2, 6, 0, 7); mmx.fill(); mmx.stroke();
}

// ---------- Boucle ----------
const label = document.getElementById('district');
let last = performance.now(), lastDist = '', mmT = 0;
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  if(player.gear.hp && !document.getElementById('places').open) keyboard();
  else if(!player.gear.hp) player.path=[];
  if (driving) { updateCar(dt); if (!myCar.path.length) marker.visible = false; }
  else { player.update(dt); sitTick(); if (!player.path.length) marker.visible = false; }
  const near = !driving && Math.hypot(myCar.x - player.x, myCar.y - player.y) < 2.2;
  carBtn.hidden = true;   // voitures = décor (achat et garage plus tard)
  updateRoom();
  updateCare();
  updateGymInteraction();
  updateShopInteraction();
  updateResidentInteraction();
  updateJobShift();
  if(!inRoom) for (const n of npcs) { if (!n.path.length && R() < dt * .5) wander(n); n.update(dt); }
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
// Les boutons restent utilisables au toucher, sans masquer le centre de la carte.
const belt=document.createElement('section');
belt.id='belt';
belt.innerHTML=`<button id="vitals" aria-expanded="false"></button>
<div hidden><small>Sortir une arme active le duel en ligne. Touche un adversaire armé pour tirer.</small>
<button data-gun="chrome">Chrome</button><button data-gun="pulse">Pulse</button>
<button id="meal">Repas</button><button id="holster">Ranger</button><button id="vest">Gilet</button></div>
<span hidden><button id="fire">Tir</button><button id="reload">↻</button></span>`;
document.body.appendChild(belt);
const drawer=belt.querySelector('div'), trigger=belt.querySelector('span');
function equipVisual(av,gear){
  if(!av || !gear) return;
  if(av.gear!==gear && av.gear && av.gear.weapon===gear.weapon && av.gear.vest===gear.vest){ av.gear=gear; return; }
  av.gear=gear;
  av.setPose(av.poseName||'normal');
}
function refreshGear(){
  const g=player.gear;
  $('vitals').textContent=g.hp ? '♥ '+g.hp+'/'+fitness.health+'  ◆ '+(g.vest?g.armor:0)+(g.weapon?'  ·  '+guns[g.weapon].name+' '+g.ammo[g.weapon]:'  +') : 'K.O. · Transfert à l’hôpital…';
  $('meal').textContent='Repas · '+player.look.mass+'/3';
  $('vest').textContent=(g.vest?'Retirer':'Gilet')+' · '+g.armor;
  trigger.hidden=!g.weapon;
  belt.hidden=!!inRoom || driving;
  equipVisual(player,g);
}
function command(action,weapon=null,target=null){
  if(inRoom || driving || !player.gear.hp || !$('creator').hidden || !$('login').hidden) return;
  const m={t:'duel',action,weapon,target};
  if(online){ net.send(m); return; }
  if(act(player,m,null,map.nav,Date.now())){
    refreshGear();
    if(action==='fire') flash(player);else player.gesture(action==='equip'&&!weapon?'holster':action);
  }
}
function flash(av){
  av.gesture('fire');
  const pos=new THREE.Vector3(av.x,1,av.y).project(camera);
  const el=document.createElement('i');
  el.className='shot';
  el.style.left=(pos.x+1)*innerWidth/2+(av.mesh.scale.x<0?-1:1)*PPU*.34+'px';
  el.style.top=(1-pos.y)*innerHeight/2+'px';
  document.body.appendChild(el);
  setTimeout(()=>el.remove(),140);
}
function targetAt(x,y,nearest=false){
  let best=nearest?Infinity:38, id=null;
  for(const r of remotes.values()){
    const a=r.av;
    if(!a.visible || !a.gear?.weapon || r.room || r.car) continue;
    const pos=new THREE.Vector3(a.x,.8,a.y).project(camera);
    const dist=nearest ? Math.hypot(player.x-a.x,player.y-a.y) :
      Math.hypot((pos.x+1)*innerWidth/2-x,(1-pos.y)*innerHeight/2-y);
    if(dist<best && (!nearest || lineClear(map.nav,player,a))) {best=dist; id=r.id;}
  }
  return id;
}
function shoot(id=targetAt(0,0,true)){
  const a=remotes.get(id)?.av;
  if(a){ player.flip=a.x-a.y<player.x-player.y; player.setPose(player.poseName||'normal'); }
  command('fire',null,id);
}
function toggleGear(){
  drawer.hidden=!drawer.hidden;
  $('vitals').setAttribute('aria-expanded',String(!drawer.hidden));
}
$('vitals').onclick=toggleGear;
for(const button of drawer.querySelectorAll('[data-gun]')) button.onclick=()=>{command('equip',button.dataset.gun);toggleGear();};
$('holster').onclick=()=>{command('equip');toggleGear();};
$('meal').onclick=()=>{
  if(!player.gear.hp || player.look.mass>=3) return;
  player.gesture('meal'); player.setLook({...player.look,mass:player.look.mass+1});
  if(online) net.send({t:'look',look:player.look});
  refreshGear(); save();
};
$('vest').onclick=()=>command('vest');
$('reload').onclick=()=>command('reload');
$('fire').onclick=()=>shoot();
addEventListener('keydown',e=>{
  if(document.getElementById('places').open || e.repeat || inRoom || e.target.matches('input,textarea') || !$('creator').hidden || !$('login').hidden) return;
  if(e.code==='Space' && player.gear.weapon){e.preventDefault();shoot();}
  if(e.code==='KeyR') command('reload');
  if(['Digit1','Digit2','Digit0'].includes(e.code)) command('equip',[null,'chrome','pulse'][Number(e.code.slice(-1))]??null);
});
player.gear=loadout(fitness.health);
refreshGear();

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
  r.room=m.room||null; equipVisual(r.av,m.gear);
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
  if (!path.length && (m.pose === null || m.pose === 'normal')) { r.av.action = null; r.av.setPose('normal'); return; }
  if (!path.length && m.pose && (POSES[m.pose] || m.pose === 'gym_bench' || m.pose === 'gym_lift')) { r.av.doAction(m.pose); return; }
  r.av.path = path.length ? path : (Math.hypot(r.av.x - m.x, r.av.y - m.y) > .6 ? [{ x: Math.floor(m.x), y: Math.floor(m.y) }] : []);
  if (!r.av.path.length) r.av.action = null;
}
function updateRemotes(dt) {
  for (const r of remotes.values()) {
    if (r.car && r.tgt) {
      const k = Math.min(1, dt * 8);
      r.cx += (r.tgt.x - r.cx) * k; r.cy += (r.tgt.y - r.cy) * k; r.car.set(r.cx, r.cy, r.tgt.rot);
    } else r.av.update(dt);
    r.av.visible=!r.car && r.room===inRoom;
    if(r.car) r.car.root.visible=r.room===inRoom;
  }
}
function netTick(dt) {
  if (!online) return;
  sendT += dt;
  const pathChanged = !driving && player.path !== lastPathRef && player.path.length;
  if (pathChanged || sendT > (driving || player.gear.weapon ? .15 : .45)) {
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
  const [label,body,gesture]=localLine(name,text);
  name=label;text=body;
  if(gesture&&!actor.motion)actor.gesture(gesture);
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
    case 'home':
      homes=keysFor(m.homes);career.cash=m.cash;saveCareer();save();break;
    case 'stylePurchase':
      if(!online)break;
      if(Array.isArray(m.styles))replaceStyleInventory(m.styles);
      if(Number.isFinite(m.cash)){career.cash=m.cash;saveCareer();}
      if(pendingStyle?.rid===m.rid)finishStylePurchase(m.ok,m.error);
      break;
    case 'wallet':
      career.cash=m.cash; saveCareer();
      if(m.fee!=null) logLine('Vice Medical · Soins : −'+m.fee+' $','sys');
      break;
    case 'gear': {
      const av=m.id===myId?player:remotes.get(m.id)?.av;
      if(!av) break;
      equipVisual(av,m.gear);
      if(av===player) refreshGear();
      if(m.shot && av.visible) flash(av);
      else if(m.motion)av.gesture(m.motion);
      if(m.hit)(m.hit===myId?player:remotes.get(m.hit)?.av)?.gesture('hit');
      if(m.hit===myId) $('vitals').animate([{background:'#d44952'},{background:'#171827'}],340);
      if(m.hit && av===player) logLine('Touché !','sys');
      break;
    }
    case 'fitness': fitness=m.fitness; player.gear=m.gear; refreshGear(); save(); break;
    case 'auth':
      if (!m.ok) { if (m.expired) { localStorage.removeItem('civora-token'); showLogin(); } else { showLogin(); $('lgerr').textContent = m.err; } return; }
      localStorage.setItem('civora-token', m.token);
      online = true; myId = m.id; player.name = m.name; showName(); $('login').hidden = true; setNet('● En ligne', true);
      birthDate = m.profile.birthDate || birthDate;
      if (m.profile.fitness) fitness = {
        strength: Math.max(0, Math.min(20, Number(m.profile.fitness.strength) || 0)),
        endurance: Math.max(0, Math.min(20, Number(m.profile.fitness.endurance) || 0)),
        health: Math.max(50, Math.min(120, Number(m.profile.fitness.health) || 100)),
        reps: Math.max(0, Math.min(1000000, Number(m.profile.fitness.reps) || 0))
      };
      if (m.profile.look) player.setLook({ ...m.profile.look, physique: physiqueFor(fitness.strength) });
      if(Number.isFinite(m.profile.cash)){career.cash=m.profile.cash;renderCareer();}
      homes=keysFor(m.profile.homes);replaceStyleInventory(styleKeys(m.profile.styles,m.profile.look));setRoom(m.profile.room || null);
      player.gear=m.profile.gear||loadout(fitness.health);
      refreshGear();
      if (walkable(m.profile.x, m.profile.y)) { player.x = m.profile.x + .5; player.y = m.profile.y + .5; player.path = []; player.place(); }
      if (m.profile.car && walkable(m.profile.car.x, m.profile.car.y)) { myCar.x = m.profile.car.x + .5; myCar.y = m.profile.car.y + .5; myCar.rot = m.profile.car.rot || 0; placeCar(); }
      save();
      if (!m.profile.look) editor(true);
      sendT = 99;
      break;
    case 'snap': for (const p of m.players) addRemote(p); break;
    case 'join': addRemote(m.p); break;
    case 'leave': removeRemote(m.id); break;
    case 'pos': { const r = remotes.get(m.id); if (r) applyPos(r, m); break; }
    case 'look': { if(m.id===myId){player.setLook(m.look);refreshGear();save();}else{const r=remotes.get(m.id);if(r)r.av.setLook(m.look);}break; }
    case 'chat': {
      const a = m.id === myId ? player : remotes.get(m.id)?.av;
      if (m.scope === 'global') logLine(`<b>[Global] ${esc(m.name)} :</b> ${esc(m.text)}`, 'g');
      else if (a) bubble(a, m.name, m.text, m.id === myId);
      break;
    }
    case 'pm': logLine(m.mine ? `<b>→ ${esc(m.to)} :</b> ${esc(m.text)}` : `<b>✉ ${esc(m.from)} :</b> ${esc(m.text)}`, 'pm'); break;
    case 'sys': logLine(esc(m.text), 'sys'); break;
    case 'correct': if((m.room||null)!==inRoom) setRoom(m.room||null); player.x = m.x; player.y = m.y; player.path = []; player.place(); break;
    case 'kicked': finishStylePurchase(false,'Connexion interrompue.');online = false; setNet('Déconnecté', false); logLine(esc(m.msg), 'sys'); break;
    case 'disconnected':
      if (!online) return;
      finishStylePurchase(false,'Connexion interrompue.');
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
  $('lgsolo').onclick = () => { $('login').hidden = true; net.closedByUs = true; try { net.ws.close(); } catch (e) { /* */ } net = null; replaceStyleInventory(soloStyles);setNet('Solo', false); if (!saved || !saved.name) editor(true); };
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

