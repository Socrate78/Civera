// Intérieurs (planche « Architecture intérieure & mobilier achetable ») :
// sols et murs redressés depuis la planche, meubles découpés tels quels (assets/interieur/).
// Les pièces sont construites à l'écart de la ville ; quand on est dedans, la ville est masquée (comme une pièce Habbo).
import * as THREE from 'three';
import { NavGrid } from '../js/core/pathfinding.js?v=47';
import { billboard, flatMesh, makeProjector } from './kit3d.js?v=50';
import { HEIGHT, LAYOUT } from './interior-layouts.js?v=53';
import { ROOMS, roomAt } from './rooms-data.js?v=53';

const DIR = '../interieur/';                 // kitTex lit 'assets/kit/' + clé → assets/interieur/…
const WALL_H = 2.5;                          // un pan de mur de la planche = 2 cases de large, 2,5 de haut
// hauteur à l'écran de chaque meuble (le personnage mesure 1,6)
// places assises : décalage (en cases) depuis la pointe avant du meuble
const SEATS = { canape: [[-.55, -.8, 1], [-.55, -1.8, 1]], fauteuil: [[-.55, -.55, 1]], tabouret: [[-.3, -.3]], table_chaises: [[-1.1, -.65]] };


function tex(key, repX = 1, repY = 1) {
  const t = new THREE.TextureLoader().load('assets/interieur/' + key + '.png?v=2');
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repX, repY);
  // Garder les contours pixel art nets dans les murs, sols et meubles.
  t.minFilter = THREE.NearestMipmapNearestFilter; t.magFilter = THREE.NearestFilter;
  return t;
}
const basic = map => new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide });

export async function buildInteriors(scene, map, CAM_Q, SCR_R, SCR_U, kit = {}) {
  const meta = await (await fetch('assets/interieur/meubles.json?v=1')).json();
  const proj = makeProjector(SCR_R, SCR_U);
  // grille de déplacement élargie : la ville (72 cases) + les pièces ; tout est bloqué sauf le sol des pièces
  const old = map.nav, NW = Math.max(200, old.w), nav = new NavGrid(NW, old.h);
  nav.blocked.fill(1);

  const groups = {};
  const seats = new Map(), objects = [];
  for (const [id, R] of Object.entries(ROOMS)) {
    const L = LAYOUT[id], wallH=R.openAir ? .72 : WALL_H, group = groups[id] = new THREE.Group(); group.visible = false; scene.add(group);
    for (let j = 0; j < R.d; j++) for (let i = 0; i < R.w; i++) nav.blocked[(R.oz + j) * NW + R.ox + i] = 0;
    // sol
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(R.w, R.d), basic(tex(L.floor, R.w / L.rep, R.d / L.rep)));
    fl.rotation.x = -Math.PI / 2; fl.position.set(R.ox + R.w / 2, 0, R.oz + R.d / 2); group.add(fl);
    // tranche du plancher (bords avant, comme les pièces Habbo)
    const edgeMat = new THREE.MeshBasicMaterial({ color: '#2a2230' });
    const e1 = new THREE.Mesh(new THREE.BoxGeometry(R.w + .2, .25, .2), edgeMat); e1.position.set(R.ox + R.w / 2 + .1, -.125, R.oz + R.d + .1); group.add(e1);
    const e2 = new THREE.Mesh(new THREE.BoxGeometry(.2, .25, R.d), edgeMat); e2.position.set(R.ox + R.w + .1, -.125, R.oz + R.d / 2); group.add(e2);
    // murs du fond : le long de x (face +z) et le long de z (face +x), pans de 2 cases
    const wallPiece = (key, along, at) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, wallH), basic(tex(key)));
      if (along === 'x') m.position.set(R.ox + at + 1, wallH / 2, R.oz);
      else { m.rotation.y = Math.PI / 2; m.position.set(R.ox, wallH / 2, R.oz + at + 1); }
      group.add(m);
    };
    for (let a = 0; a < R.w; a += 2) wallPiece(L.windows.some(([ax, p]) => ax === 'x' && p === a) ? 'mur_fenetre' : L.wall, 'x', a);
    // porte de sortie : pan « porte » posé devant le mur, centré sur la case de sortie
    { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, WALL_H), basic(tex(L.door))); m.position.set(R.exit.x + .5, WALL_H / 2, R.oz + .01); group.add(m); }
    for (let a = 0; a < R.d; a += 2) wallPiece(L.windows.some(([ax, p]) => ax === 'z' && p === a) ? 'mur_fenetre' : L.wall, 'z', a);
    if(L.floorAccent==='dance') {
      // Dalles lumineuses discrètes, dans la palette néon des façades originales.
      const shades=['#4b7586','#714762','#4f456a','#334552'];
      for(let z=5;z<9;z++)for(let x=5;x<9;x++){
        const tile=new THREE.Mesh(new THREE.PlaneGeometry(.94,.94),new THREE.MeshBasicMaterial({color:shades[(x+z*3)%4],side:THREE.DoubleSide}));
        tile.rotation.x=-Math.PI/2;tile.position.set(R.ox+x+.5,.012,R.oz+z+.5);group.add(tile);
      }
    }
    // meubles
    for (const [key, lx, lz] of L.items) {
      const m = meta[key]; if (!m) continue;
      const s = m.h / HEIGHT[key], k = .7071 * s, w = m.fx * m.w / k, d = (1 - m.fx) * m.w / k;
      const fx = R.ox + lx, fz = R.oz + lz;
      if (key === 'tapis_salon') { group.add(flatMesh({ key: DIR + key, fx, fz, w, d, s }, m, proj)); continue; }
      const b = billboard(DIR + key, m, s, CAM_Q); b.root.position.set(fx, 0, fz); group.add(b.root);
      for (let z = Math.floor(fz - d + .25); z < Math.ceil(fz - .25); z++) for (let x = Math.floor(fx - w + .25); x < Math.ceil(fx - .25); x++)
        if (roomAt(x, z) === id) nav.blocked[z * NW + x] = 1;
      for (const [sx, sz, flip] of SEATS[key] || []) {
        const p = { x: fx + sx, y: fz + sz, key, room: id, flip: !!flip };
        seats.set(Math.floor(p.x) + ',' + Math.floor(p.y), p);
      }
      objects.push({ key, fx, fz, w, d, room: id });
    }
    // Accessoires issus du même atlas extérieur, à l'échelle de la pièce.
    for(const [key,lx,lz,h] of L.kitItems || []) {
      const m=kit[key]; if(!m) continue;
      const s=m.h/h,k=.7071*s,w=m.fx*m.w/k,d=(1-m.fx)*m.w/k;
      const fx=R.ox+lx,fz=R.oz+lz;
      const b=billboard(key,m,s,CAM_Q); b.root.position.set(fx,0,fz); group.add(b.root);
      for(let z=Math.floor(fz-d+.25);z<Math.ceil(fz-.25);z++) for(let x=Math.floor(fx-w+.25);x<Math.ceil(fx-.25);x++)
        if(roomAt(x,z)===id)nav.blocked[z*NW+x]=1;
      objects.push({key,fx,fz,w,d,room:id});
    }
    if(Object.values(ROOMS).some(r=>r.private&&r.parent===id)){
      const c=document.createElement('canvas');c.width=128;c.height=48;
      const q=c.getContext('2d');q.fillStyle='#132237';q.fillRect(0,0,128,48);
      q.strokeStyle='#e6b570';q.strokeRect(3,3,122,42);
      q.fillStyle='#8debd9';q.font='bold 15px monospace';q.fillText('RÉSIDENCES',17,21);
      q.fillStyle='#ffcd89';q.fillText('↑  PRIVÉ',27,38);
      const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.magFilter=THREE.NearestFilter;
      const plaque=new THREE.Mesh(new THREE.PlaneGeometry(2.4,.9),basic(t));
      plaque.rotation.y=Math.PI/2;plaque.position.set(R.ox+.04,1.8,R.oz+5.5);group.add(plaque);
    }
    if(id==='ward'||id==='hospital'){
      const c=document.createElement('canvas');c.width=64;c.height=32;
      const q=c.getContext('2d');q.fillStyle='#192f42';q.fillRect(0,0,64,32);
      q.fillStyle='#7ce5cf';q.font='bold 8px monospace';
      if(id==='ward'){
        q.fillText('ECG   72',5,10);
        for(let x=3;x<61;x++){const y=[0,0,1,1,0,-2,-7,7,3,0,0,-1][x%12];q.fillRect(x,21+y,1,2)}
      }else q.fillText('SOINS  >',8,19);
      const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.magFilter=THREE.NearestFilter;
      for(const z of id==='ward'?[4,8,12]:[7.5]){
        const m=new THREE.Mesh(new THREE.PlaneGeometry(1.7,.85),basic(tex));
        if(id==='ward')m.position.set(R.ox+z,1.9,R.oz+.04);
        else {m.rotation.y=Math.PI/2;m.position.set(R.ox+.04,1.55,R.oz+z)}
        group.add(m);
      }
    }
    if (id === 'gym') {
      const equipment = (kind, lx, lz) => {
        const c = document.createElement('canvas'); c.width = 32; c.height = 24; const q = c.getContext('2d');
        q.imageSmoothingEnabled = false; const px = (x,y,w,h,col) => { q.fillStyle=col; q.fillRect(x,y,w,h); };
        if (kind === 'dumbbell') {
          px(3,10,26,4,'#17151c'); px(1,7,5,10,'#17151c'); px(26,7,5,10,'#17151c');
          px(2,8,3,8,'#6f7482'); px(27,8,3,8,'#6f7482'); px(6,11,20,2,'#c7cbd4'); px(3,8,2,2,'#aeb4c2'); px(27,8,2,2,'#aeb4c2');
        } else {
          px(3,18,26,3,'#17151c'); px(6,15,20,3,'#292b35'); px(8,12,16,3,'#555b69'); px(5,10,4,8,'#17151c'); px(23,10,4,8,'#17151c'); px(8,9,16,3,'#9b536d'); px(9,8,14,2,'#e58aa1');
        }
        const tex = new THREE.CanvasTexture(c); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
        const root = new THREE.Object3D(); root.quaternion.copy(CAM_Q);
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(kind === 'dumbbell' ? .85 : 1.25, kind === 'dumbbell' ? .62 : .9), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
        root.add(mesh); root.position.set(R.ox + lx, .04, R.oz + lz); group.add(root);
      };
      // Mobilier fitness en volumes, palette pixel art assortie aux sprites.
      const block = (x,y,z,w,h,d,color) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshBasicMaterial({color}));
        m.position.set(R.ox+x,y,R.oz+z); group.add(m); return m;
      };
      const steel='#515968', dark='#252832', pink='#b65d79';
      // Zone cardio : deux tapis de course, consoles et poignées.
      for (const x of [3,5]) {
        block(x,.10,2.1,1.05,.20,1.8,steel);
        block(x,.22,2.1,.78,.08,1.48,dark);
        for(const dx of [-.42,.42]) block(x+dx,.65,1.45,.09,1.1,.09,steel);
        block(x,1.18,1.45,1.02,.12,.26,dark);
        block(x,1.26,1.45,.48,.06,.18,'#66c9bc');
      }
      // Rack de poids et tapis d'exercice.
      block(8,.42,1.0,2.3,.12,.55,steel);
      for(const x of [7.2,7.6,8,8.4,8.8]) {
        block(x,.57,1,.29,.12,.12,'#bfc4ce');
        for(const dx of [-.14,.14]) block(x+dx,.57,1,.12,.27,.29,dark);
      }
      for(const x of [8,10]) {
        block(x,.025,3.0,1.15,.05,1.9,pink);
        block(x,.055,2.25,1.05,.01,.12,'#e58aa1');
      }
      // Miroirs stylisés sur le mur du fond (sans reflet dynamique).
      for(const x of [7,9,11]) {
        block(x,1.45,.035,1.75,1.55,.07,steel);
        block(x,1.45,.08,1.59,1.39,.03,'#a4b9c9');
        block(x-.55,1.45,.105,.07,1.32,.02,'#d7e5ed');
      }
      // Les machines fixes bloquent la marche, les tapis restent accessibles.
      for(const [x,z] of [[3,1],[3,2],[5,1],[5,2],[7,1],[8,1],[9,1]]) {
        const gx=R.ox+x,gz=R.oz+z;
        if(roomAt(gx,gz)==='gym') nav.blocked[gz*NW+gx]=1;
      }
      equipment('bench', 5.0, 4.2); equipment('dumbbell', 3.0, 6.2); equipment('dumbbell', 7.0, 6.2); equipment('dumbbell', 10.0, 5.0);
    }
    // La case de sortie et la case d'arrivée (un pas devant la porte) restent libres.
    for (const [ex, ey] of [[R.exit.x, R.exit.y], [R.exit.x, R.exit.y + 1]])
      if (nav.inside(ex, ey)) nav.blocked[ey * NW + ex] = 0;
  }
  return {
    groups, seats, objects,
    indoor: nav, show(id) { map.nav = id ? nav : old; for (const [k, g] of Object.entries(groups)) g.visible = k === id; },
    seatAt: (x, y) => seats.get(x + ',' + y) || null,
    // case libre voisine d'un siège (pour y marcher avant de s'asseoir)
    approach(seat) {
      const sx = Math.floor(seat.x), sy = Math.floor(seat.y);
      const c = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([a, b]) => ({ x: sx + a, y: sy + b }))
        .filter(p => !nav.isStaticBlocked(p.x, p.y) && roomAt(p.x, p.y) === seat.room);
      return c[0] || null;
    }
  };
}


