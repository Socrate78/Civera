// Intérieurs (planche « Architecture intérieure & mobilier achetable ») :
// sols et murs redressés depuis la planche, meubles découpés tels quels (assets/interieur/).
// Les pièces sont construites à l'écart de la ville ; quand on est dedans, la ville est masquée (comme une pièce Habbo).
import * as THREE from 'three';
import { NavGrid } from '../js/core/pathfinding.js';
import { billboard, flatMesh, makeProjector } from './kit3d.js';
import { ROOMS, roomAt } from './rooms-data.js';

const DIR = '../interieur/';                 // kitTex lit 'assets/kit/' + clé → assets/interieur/…
const WALL_H = 2.5;                          // un pan de mur de la planche = 2 cases de large, 2,5 de haut
// hauteur à l'écran de chaque meuble (le personnage mesure 1,6)
const HEIGHT = { lit: 1.55, canape: 1.25, fauteuil: 1.25, comptoir: 2.1, tabouret: .95, table_chaises: 1.6, table_basse: .75, tv: 1.45,
  jukebox: 1.95, arcade2: 2.25, billard: 1.35, armoire: 2.35, bibliotheque: 2.45, lampadaire_int: 2.05, plante_int: 1.55, tapis_salon: .7 };
// places assises : décalage (en cases) depuis la pointe avant du meuble
const SEATS = { canape: [[-.55, -.8, 1], [-.55, -1.8, 1]], fauteuil: [[-.55, -.55, 1]], tabouret: [[-.3, -.3]], table_chaises: [[-1.1, -.65]] };

const LAYOUT = {
  donsbar: { floor: 'damier', rep: 2, wall: 'mur_brique', door: 'mur_brique_porte', windows: [],
    items: [['comptoir', 9.9, 3.6], ['jukebox', 6.0, 1.2], ['arcade2', 7.6, 1.15], ['billard', 6.2, 6.1], ['table_chaises', 2.9, 7.4],
      ['tabouret', 9.6, 5.0], ['tabouret', 8.5, 5.0], ['plante_int', 1.0, 3.2], ['lampadaire_int', 7.9, 7.8], ['fauteuil', 9.6, 7.7]] },
  appart: { floor: 'parquet', rep: 2, wall: 'mur_appart', door: 'mur_porte', windows: [['x', 1], ['z', 2]],
    items: [['tapis_salon', 5.6, 5.4], ['lit', 2.9, 3.0], ['armoire', 4.6, 1.0], ['bibliotheque', 1.0, 6.2], ['canape', 7.9, 5.6],
      ['table_basse', 5.2, 5.0], ['tv', 4.2, 6.9], ['fauteuil', 7.8, 2.6], ['plante_int', 7.9, 1.0], ['lampadaire_int', 1.0, 4.4]] },
  billards: { floor: 'damier', rep: 2, wall: 'mur_brique', door: 'mur_brique_porte', windows: [],
    items: [['billard', 5.5, 3.8], ['table_chaises', 2.3, 6.2], ['fauteuil', 8.4, 6.1], ['jukebox', 8.6, 1.4], ['plante_int', 1.0, 1.5], ['lampadaire_int', 1.2, 7.2]] },
  pawnshop: { floor: 'parquet', rep: 2, wall: 'mur_brique', door: 'mur_brique_porte', windows: [],
    items: [['comptoir', 8.6, 2.0], ['armoire', 1.0, 1.0], ['bibliotheque', 1.0, 5.8], ['table_chaises', 5.0, 6.2], ['fauteuil', 8.0, 6.6], ['plante_int', 8.5, 1.2]] },
  notte: { floor: 'damier', rep: 2, wall: 'mur_brique', door: 'mur_brique_porte', windows: [],
    items: [['comptoir', 8.8, 3.0], ['jukebox', 6.5, 1.2], ['arcade2', 4.8, 1.2], ['fauteuil', 2.0, 6.2], ['table_chaises', 5.2, 6.3], ['lampadaire_int', 1.0, 2.0], ['plante_int', 8.5, 6.8]] },
  boutique: { floor: 'parquet', rep: 2, wall: 'mur_appart', door: 'mur_porte', windows: [['x', 1]], 
    items: [['comptoir', 8.6, 2.2], ['armoire', 1.0, 1.0], ['bibliotheque', 1.0, 5.7], ['fauteuil', 6.8, 6.4], ['plante_int', 8.5, 6.7], ['lampadaire_int', 2.0, 6.8]] },
  hotel: { floor: 'parquet', rep: 2, wall: 'mur_appart', door: 'mur_porte', windows: [['x', 1], ['z', 2]],
    items: [['canape', 5.5, 5.7], ['fauteuil', 8.2, 5.8], ['table_basse', 5.0, 5.0], ['comptoir', 8.6, 2.0], ['plante_int', 1.0, 1.2], ['lampadaire_int', 1.0, 6.8]] },
  miamiclub: { floor: 'damier', rep: 2, wall: 'mur_brique', door: 'mur_brique_porte', windows: [],
    items: [['comptoir', 8.8, 2.6], ['jukebox', 6.2, 1.3], ['arcade2', 4.5, 1.3], ['table_chaises', 2.4, 6.2], ['fauteuil', 8.2, 6.7], ['lampadaire_int', 1.0, 2.0], ['plante_int', 1.0, 6.8]] }
};

function tex(key, repX = 1, repY = 1) {
  const t = new THREE.TextureLoader().load('assets/interieur/' + key + '.png?v=1');
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repX, repY);
  t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  return t;
}
const basic = map => new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide });

export async function buildInteriors(scene, map, CAM_Q, SCR_R, SCR_U) {
  const meta = await (await fetch('assets/interieur/meubles.json?v=1')).json();
  const proj = makeProjector(SCR_R, SCR_U);
  // grille de déplacement élargie : la ville (72 cases) + les pièces ; tout est bloqué sauf le sol des pièces
  const old = map.nav, NW = 140, nav = new NavGrid(NW, old.h);
  nav.blocked.fill(1);
  for (let y = 0; y < old.h; y++) for (let x = 0; x < old.w; x++) nav.blocked[y * NW + x] = old.blocked[y * old.w + x];
  map.nav = nav;
  const groups = {};
  const seats = new Map(), objects = [];
  for (const [id, R] of Object.entries(ROOMS)) {
    const L = LAYOUT[id], group = groups[id] = new THREE.Group(); group.visible = false; scene.add(group);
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
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, WALL_H), basic(tex(key)));
      if (along === 'x') m.position.set(R.ox + at + 1, WALL_H / 2, R.oz);
      else { m.rotation.y = Math.PI / 2; m.position.set(R.ox, WALL_H / 2, R.oz + at + 1); }
      group.add(m);
    };
    for (let a = 0; a < R.w; a += 2) wallPiece(L.windows.some(([ax, p]) => ax === 'x' && p === a) ? 'mur_fenetre' : L.wall, 'x', a);
    // porte de sortie : pan « porte » posé devant le mur, centré sur la case de sortie
    { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, WALL_H), basic(tex(L.door))); m.position.set(R.exit.x + .5, WALL_H / 2, R.oz + .01); group.add(m); }
    for (let a = 0; a < R.d; a += 2) wallPiece(L.windows.some(([ax, p]) => ax === 'z' && p === a) ? 'mur_fenetre' : L.wall, 'z', a);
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
    // la case devant la porte de sortie reste libre
    nav.blocked[R.exit.y * NW + R.exit.x] = 0;
  }
  return {
    groups, seats, objects,
    show(id) { for (const [k, g] of Object.entries(groups)) g.visible = k === id; },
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
