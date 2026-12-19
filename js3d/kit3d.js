// Affichage des éléments des planches de référence dans la scène 3D (vue isométrique fixe).
// - Bâtiments / murs : l'image est projetée sur leurs deux façades visibles (ordre d'affichage correct avec les personnages).
// - Objets : panneau face à la caméra, posé sur sa pointe avant.
// - Ambiance : teinte nuit bleutée côté Mafia, lumière chaude côté Miami (dégradé au boulevard).
import * as THREE from 'three';
import { W, H, T, MAFIA_X } from './zone.js?v=49';

export const shared = {
  uPlayer: { value: new THREE.Vector3() }, uRadius: { value: 2.4 },
  uMafia: { value: new THREE.Vector3(.44, .47, .68) }, uMiami: { value: new THREE.Vector3(1.0, .97, .93) }, uSplit: { value: MAFIA_X + 2 }
};
const loader = new THREE.TextureLoader();
const texCache = new Map();
export function kitTex(key) {
  if (texCache.has(key)) return texCache.get(key);
  const t = loader.load('assets/kit/' + key + '.png?v=1');
  t.colorSpace = THREE.SRGBColorSpace;
  // Sprites pixel art : conserver les contours nets au zoom, sans interpolation floue.
  // Pas de mipmaps : conserver la résolution native des façades au zoom rapproché.
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  texCache.set(key, t);
  return t;
}

// Matériau commun : image du sprite, découpe alpha nette, teinte d'ambiance selon le quartier,
// aucun élément du décor ne disparaît jamais (pas de découpe autour du joueur).
export function spriteMaterial(map, opts = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, ...shared, uGlow: { value: opts.glow || 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vView; varying float vWX;
      void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vWX = w.x; vec4 mv = viewMatrix * w; vView = mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 uPlayer; uniform float uRadius; uniform float uGlow;
      uniform vec3 uMafia; uniform vec3 uMiami; uniform float uSplit;
      varying vec2 vUv; varying vec3 vView; varying float vWX;
      void main(){
        if (vUv.x < 0.0 || vUv.x > 1.0 || vUv.y < 0.0 || vUv.y > 1.0) discard;
        vec4 c = texture2D(map, vUv);
        if (c.a < 0.5) discard;
        float m = smoothstep(uSplit - 3.0, uSplit + 3.0, vWX);
        vec3 tint = mix(uMafia, uMiami, m);
        gl_FragColor = vec4(c.rgb * mix(tint, vec3(1.0), uGlow), 1.0);
        #include <colorspace_fragment>
      }`
  });
}

// Silhouette d'un personnage caché derrière un décor : dessinée seulement là où quelque chose est devant lui
// (le décor ne disparaît jamais).
export function ghostMaterial(map) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map } }, transparent: true, depthWrite: false, depthFunc: THREE.GreaterDepth,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main(){ if (texture2D(map, vUv).a < 0.5) discard; gl_FragColor = vec4(0.12, 0.10, 0.22, 0.55); }'
  });
}

// Coordonnées « écran » (plan de vue) d'un point du monde
export function makeProjector(SCR_R, SCR_U) { return (x, y, z) => [x * SCR_R.x + y * SCR_R.y + z * SCR_R.z, x * SCR_U.x + y * SCR_U.y + z * SCR_U.z]; }

// Bâtiment : image projetée sur ses façades sud (+Z) et est (+X)
function solidMesh(o, meta, proj) {
  const s = o.s, Wp = meta.w, Hp = meta.h, ax = meta.fx * Wp;
  const [aF, bF] = proj(o.fx, 0, o.fz);
  const Ht = (Hp / s) / .866 + 2;
  const uv = (x, y, z) => { const [a, b] = proj(x, y, z); return [(ax + (a - aF) * s) / Wp, ((b - bF) * s) / Hp]; };
  const v = [], u = [];
  const quad = (p) => { for (const i of [0, 1, 2, 0, 2, 3]) { v.push(...p[i]); u.push(...uv(...p[i])); } };
  const x0 = o.fx - o.w, z0 = o.fz - o.d;
  quad([[x0, 0, o.fz], [o.fx, 0, o.fz], [o.fx, Ht, o.fz], [x0, Ht, o.fz]]);
  quad([[o.fx, 0, o.fz], [o.fx, 0, z0], [o.fx, Ht, z0], [o.fx, Ht, o.fz]]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  return new THREE.Mesh(g, spriteMaterial(kitTex(o.key), { cut: true }));
}
// Objet plat (piscine, plaque, ponton) : image projetée sur le sol
export function flatMesh(o, meta, proj) {
  const s = o.s, Wp = meta.w, Hp = meta.h, ax = meta.fx * Wp;
  const [aF, bF] = proj(o.fx, 0, o.fz);
  const uv = (x, y, z) => { const [a, b] = proj(x, y, z); return [(ax + (a - aF) * s) / Wp, ((b - bF) * s) / Hp]; };
  const ext = Hp / s * 1.6, x0 = o.fx - o.w - ext, z0 = o.fz - o.d - ext, y = .015;
  const p = [[x0, y, o.fz + .5], [o.fx + .5, y, o.fz + .5], [o.fx + .5, y, z0], [x0, y, z0]], v = [], u = [];
  for (const i of [0, 1, 2, 0, 2, 3]) { v.push(...p[i]); u.push(...uv(...p[i])); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  return new THREE.Mesh(g, spriteMaterial(kitTex(o.key)));
}
// Objet debout face à la caméra, posé sur sa pointe avant
export function billboard(key, meta, s, CAM_Q, opts = {}) {
  const w = meta.w / s, h = meta.h / s;
  const geo = new THREE.PlaneGeometry(w, h); geo.translate((.5 - meta.fx) * w, h / 2, 0);
  const root = new THREE.Object3D(); root.quaternion.copy(CAM_Q);
  const mesh = new THREE.Mesh(geo, spriteMaterial(kitTex(key), { cut: opts.cut }));
  if (opts.flip) mesh.scale.x = -1;
  root.add(mesh);
  return { root, mesh };
}

export function buildKitScene(scene, zone, kit, CAM_Q, SCR_R, SCR_U) {
  const proj = makeProjector(SCR_R, SCR_U);
  const list = [];
  for (const o of zone.objects) {
    const meta = kit[o.key];
    if (o.flat) { const m = flatMesh(o, meta, proj); scene.add(m); list.push(m); continue; }
    if (o.solid) { const m = solidMesh(o, meta, proj); scene.add(m); list.push(m); continue; }
    const b = billboard(o.key, meta, o.s, CAM_Q, { cut: meta.h / o.s > 2.6, flip: o.flip });
    b.root.position.set(o.fx, 0, o.fz); scene.add(b.root); list.push(b.root);
  }
  return list;
}

// ---------- Sol fait des tuiles de la planche « Sols & tuiles » (redressées en carrés) ----------
const solCache = new Map();
function solTex(key) {
  if (solCache.has(key)) return solCache.get(key);
  let t;
  if (key==='herbe_pixel') {
    // Palette verte issue du sol pixel art historique, sans filtre photoréaliste.
    const c=document.createElement('canvas'); c.width=c.height=64;
    const q=c.getContext('2d'); q.fillStyle='#68b558'; q.fillRect(0,0,64,64);
    let s=193;
    for(let i=0;i<320;i++){
      s=(Math.imul(s,1664525)+1013904223)>>>0; const x=s&63,y=(s>>>8)&63;
      q.fillStyle=['#559f47','#7cc96a','#60aa50','#72be60'][(s>>>16)&3];
      q.fillRect(x,y,1+(s>>>26&1),2+(s>>>27&1));
    }
    t=new THREE.CanvasTexture(c);
    t.magFilter=THREE.NearestFilter; t.minFilter=THREE.NearestMipmapNearestFilter;
  } else t = loader.load('assets/sols/' + key + '.png?v=1');
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if(key!=='herbe_pixel') t.minFilter = THREE.LinearMipmapLinearFilter;
  solCache.set(key, t); return t;
}
export function groundMaterial(map) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { map: { value: map }, uMafia: shared.uMafia, uMiami: shared.uMiami, uSplit: shared.uSplit, uScroll: { value: new THREE.Vector2() } },
    vertexShader: `varying vec2 vUv; varying float vWX; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vWX = w.x; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 uMafia; uniform vec3 uMiami; uniform float uSplit; uniform vec2 uScroll; varying vec2 vUv; varying float vWX;
      void main(){ vec3 c = texture2D(map, vUv + uScroll).rgb; float m = smoothstep(uSplit - 3.0, uSplit + 3.0, vWX);
        gl_FragColor = vec4(c * mix(uMafia, uMiami, m), 1.0);
        #include <colorspace_fragment>
      }`
  });
}
// Choix de la tuile pour chaque case + coordonnées de texture (taille de répétition, sens de la route)
export function buildGround(scene, zone) {
  const groups = new Map(), materials = new Map();
  const material = key => { if(!materials.has(key)) materials.set(key,groundMaterial(solTex(key))); return materials.get(key); };
  let last;
  const add = (key, x, z, rep, swap, ox = 0, oz = 0) => {
    if (!groups.has(key)) groups.set(key, { p: [], u: [] });
    const gq = groups.get(key);
    // Fusionner les cases contiguës avec les mêmes UV.
    if(last && last.x===x && last.z===z && last.gq===gq && last.swap===swap && last.ox===ox && last.oz===oz && last.rep===rep){
      last.x++;
      for(const i of [1,2,4]) {
        gq.p[gq.p.length-18+i*3]=x+1;
        gq.u[gq.u.length-12+i*2+(swap?1:0)]=(x+1-ox)/rep;
      }
      return;
    }
    last={x:x+1,z,gq,swap,ox,oz,rep};
    const corners = [[x, z], [x + 1, z], [x + 1, z + 1], [x, z], [x + 1, z + 1], [x, z + 1]];
    for (const [cx, cz] of corners) { gq.p.push(cx, 0, cz); const a = (cx - ox) / rep, b = (cz - oz) / rep; gq.u.push(swap ? b : a, swap ? a : b); }
  };
  const at = zone.at;
  const hash = (x, z) => ((x * 73856093) ^ (z * 19349663)) >>> 0;
  const CHUNK=48;
  // Petits maillages avec bounds indépendants : Three.js écarte ceux hors caméra.
  for(let cz=0;cz<H;cz+=CHUNK) for(let cx=0;cx<W;cx+=CHUNK) {
  groups.clear(); last=null;
  for (let z = cz; z < Math.min(cz+CHUNK,H); z++) for (let x = cx; x < Math.min(cx+CHUNK,W); x++) {
    const t = at(x, z), mafia = x < MAFIA_X;
    if (t === T.ROAD) {
      const a=zone.roadX(x,z), b=zone.roadZ(x,z);
      if(a!=null && b!=null) add('asphalte',x,z,4,false,a,b);
      else {
        const vertical=a!=null, along=vertical?z:x;
        const cross=pos=>vertical?zone.roadZ(x,pos):zone.roadX(pos,z);
        const before=cross(along-4), after=cross(along+4);
        const start=before!=null?before+4:after!=null?after-4:null;
        const texture=start!=null?'zebra':mafia || (a??b)%3===0?'route_centrale':'route_double';
        add(texture,x,z,4,!vertical,a??start??0,b??start??0);
      }
    } else if (t === T.SIDEWALK) add(hash(x >> 1, z >> 1) % 5 === 0 ? 'dalles_grises' : 'trottoir_fissure', x, z, 2, false);
    else if (t === T.TERRACE || t === T.PLAZA) add('dalles_claires', x, z, 3, false);
    else if (t === T.PATH) add('paves_brique', x, z, 2, false);
    else if (t === T.LOT) add('asphalte', x, z, 4, false);
    else if (t === T.BRIDGE) add('asphalte', x, z, 4, false);
    else if (t === T.DOCK) add('quai', x, z, 2, false);
    else if (t === T.POOL) add('piscine_eau', x, z, 3, false);
    else if (t === T.GRASS) add('paves_deco', x, z, 3, false);
    else if (t === T.GREEN) add('herbe_pixel', x, z, 3, false);
    else if (t === T.DECK) add(x >= 66 ? 'bois_use' : 'ponton', x, z, 2, true);
    else if (t === T.SAND) { const v = hash(Math.floor(x / 3), Math.floor(z / 3)) % 7; add(v === 0 ? 'sable_coquillages' : v === 1 ? 'sable_pas' : 'sable', x, z, 3, false); }
    else if (t === T.SHALLOW) add('rivage', x, z, 2, false, 66, 0);
    else if (t === T.WATER) add('mer',x,z,3,false);
  }
  for (const [key, gq] of groups) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(gq.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(gq.u, 2));
    g.computeBoundingSphere();
    scene.add(new THREE.Mesh(g, material(key)));
  }
  }
  // Tous les secteurs d'eau partagent le même matériau animé, y compris au-delà de l'ancienne carte.
  const sea = {material:material('mer')};
  // flaques de lumière des lampadaires
  const c = document.createElement('canvas'); c.width = c.height = 128; const x2 = c.getContext('2d');
  const gr = x2.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,205,130,.6)'); gr.addColorStop(1, 'rgba(255,205,130,0)'); x2.fillStyle = gr; x2.fillRect(0, 0, 128, 128);
  const lt = new THREE.CanvasTexture(c), lm = new THREE.MeshBasicMaterial({ map: lt, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const lampGeo=new THREE.PlaneGeometry(6,6);
  for (const l of zone.lamps) { const m = new THREE.Mesh(lampGeo, lm); m.rotation.x = -Math.PI / 2; m.position.set(l.x, .02, l.y); scene.add(m); }
  return sea;
}

// ---------- (ancien) sol peint : 24 px par case ----------
const GP = 24;
export function groundTexture(zone) {
  const c = document.createElement('canvas'); c.width = W * GP; c.height = H * GP;
  const x = c.getContext('2d');
  let s = 7; const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const at = zone.at;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const t = at(i, j), px = i * GP, py = j * GP, mafia = i < MAFIA_X;
    if (t === T.WATER) continue;
    if (t === T.ROAD) {
      x.fillStyle = mafia ? '#34363d' : '#4a4c55'; x.fillRect(px, py, GP, GP);
      for (let k = 0; k < 10; k++) { x.fillStyle = R() < .5 ? 'rgba(0,0,0,.18)' : 'rgba(255,255,255,.05)'; x.fillRect(px + R() * GP, py + R() * GP, 2, 2); }
    } else if (t === T.SIDEWALK) {
      x.fillStyle = (i + j) % 2 ? '#7d7f86' : '#85878e'; x.fillRect(px, py, GP, GP);
      x.fillStyle = '#55575e'; x.fillRect(px, py, GP, 2); x.fillRect(px, py, 2, GP);
      if (R() < .15) { x.strokeStyle = 'rgba(30,30,35,.5)'; x.lineWidth = 1; x.beginPath(); x.moveTo(px + R() * GP, py + R() * GP); x.lineTo(px + R() * GP, py + R() * GP); x.stroke(); }
    } else if (t === T.TERRACE) {
      x.fillStyle = (i + j) % 2 ? '#f3e7d6' : '#ede0cc'; x.fillRect(px, py, GP, GP);
      x.fillStyle = '#d8c4a6'; x.fillRect(px, py, GP, 2); x.fillRect(px, py, 2, GP);
    } else if (t === T.DECK) {
      x.fillStyle = '#b98252'; x.fillRect(px, py, GP, GP);
      for (let k = 0; k < GP; k += 6) { x.fillStyle = '#8f5f36'; x.fillRect(px + k, py, 2, GP); }
      x.fillStyle = '#d09a66'; x.fillRect(px + 2, py, 1, GP);
    } else if (t === T.SAND) {
      x.fillStyle = '#f2dca4'; x.fillRect(px, py, GP, GP);
      for (let k = 0; k < 8; k++) { x.fillStyle = R() < .5 ? '#e6cb8c' : '#f9e8be'; x.fillRect(px + R() * GP, py + R() * GP, 2, 2); }
    } else if (t === T.SHALLOW) {
      x.fillStyle = '#6fd6dc'; x.fillRect(px, py, GP, GP);
      if ((i + j * 3) % 4 === 0) { x.fillStyle = 'rgba(255,255,255,.8)'; x.fillRect(px + 4, py + 10, 12, 2); }
    } else if (t === T.GRASS) {
      x.fillStyle = '#68b558'; x.fillRect(px, py, GP, GP);
      for (let k = 0; k < 10; k++) { x.fillStyle = R() < .5 ? '#559f47' : '#7cc96a'; x.fillRect(px + R() * GP, py + R() * GP, 2, 3); }
    }
    // bordure claire du trottoir le long de la route, écume sur le sable
    for (const [di, dj, rx, ry, rw, rh] of [[1, 0, GP - 3, 0, 3, GP], [-1, 0, 0, 0, 3, GP], [0, 1, 0, GP - 3, GP, 3], [0, -1, 0, 0, GP, 3]]) {
      const n = at(i + di, j + dj);
      if (t !== T.ROAD && n === T.ROAD) { x.fillStyle = mafia ? '#9a9ca3' : '#ffffff'; x.fillRect(px + rx, py + ry, rw, rh); }
      if (t === T.SAND && n === T.SHALLOW) { x.fillStyle = 'rgba(255,255,255,.85)'; x.fillRect(px + rx, py + ry, rw, rh); }
    }
  }
  // flaques et reflets sur l'asphalte du quartier mafia
  for (let k = 0; k < 40; k++) {
    const i = Math.floor(R() * W), j = Math.floor(R() * H);
    if (at(i, j) !== T.ROAD && at(i, j) !== T.SIDEWALK || i >= MAFIA_X) continue;
    const cx = i * GP + R() * GP, cy = j * GP + R() * GP, rx = 10 + R() * 26, ry = 5 + R() * 10;
    x.fillStyle = 'rgba(40,60,95,.65)'; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, 7); x.fill();
    x.fillStyle = 'rgba(255,90,140,.25)'; x.beginPath(); x.ellipse(cx - rx * .3, cy - 1, rx * .4, ry * .35, 0, 0, 7); x.fill();
    x.fillStyle = 'rgba(200,220,255,.35)'; x.fillRect(cx - rx * .5, cy - 1, rx * .5, 1);
  }
  // marquages : tirets blancs (mafia) / jaunes (Miami), passages piétons au carrefour
  x.fillStyle = '#f2f2f2';
  for (let j = 0; j < H; j += 2) { x.fillStyle = '#e9d26a'; x.fillRect((MAFIA_X + 2) * GP - 2, j * GP + 4, 4, GP - 8); }
  for (let i = 0; i < 60; i += 2) { x.fillStyle = i < MAFIA_X ? '#d9d9d9' : '#e9d26a'; x.fillRect(i * GP + 4, 32 * GP - 2, GP - 8, 4); }
  for (let k = 0; k < 4; k++) for (let s2 = 0; s2 < 6; s2++) {
    x.fillStyle = 'rgba(255,255,255,.85)';
    x.fillRect((MAFIA_X - 2) * GP + s2 * 8, (30 + k) * GP + 3, 5, GP - 6);
    x.fillRect((MAFIA_X + 4) * GP + s2 * 8, (30 + k) * GP + 3, 5, GP - 6);
  }
  // flaques de lumière des lampadaires
  x.globalCompositeOperation = 'lighter';
  for (const l of zone.lamps) {
    const cx = l.x * GP, cy = l.y * GP, gr = x.createRadialGradient(cx, cy, 2, cx, cy, GP * 3.5);
    gr.addColorStop(0, 'rgba(255,205,120,.55)'); gr.addColorStop(1, 'rgba(255,205,120,0)');
    x.fillStyle = gr; x.fillRect(cx - GP * 4, cy - GP * 4, GP * 8, GP * 8);
  }
  x.globalCompositeOperation = 'source-over';
  return c;
}


