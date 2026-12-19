// Avatar pixel art façon Habbo, dessiné entièrement par code (aucune image externe).
// Chaque partie (tête, cheveux, torse, bras, jambes, chaussures) est dessinée sur son propre calque
// puis reçoit un contour noir de 1 pixel : c'est ce qui donne le rendu « Habbo » (traits entre les parties).
// Deux vues dessinées (3/4 face vers la droite, 3/4 dos vers la droite) ; les deux autres directions
// sont obtenues en miroir, comme dans Habbo. Planche : 2 vues × 6 images (repos, marche ×4, assis).

export const FW = 40, FH = 72;
export const FRAMES = ['idle', 'w0', 'w1', 'w2', 'w3', 'sit'];
export const VIEWS = ['front', 'back'];

export const SKIN = { porcelaine: '#f8dcc8', clair: '#f2c4a2', mat: '#d9a479', cuivre: '#bb8156', brun: '#8f5c3b', ebene: '#62402a' };
export const HAIR = { noir: '#2a2222', brun: '#5c3720', chatain: '#8f5a32', roux: '#c9652e', blond: '#e8c06e', platine: '#f2ead8', gris: '#a8a8a8', rose: '#ea8db5', bleu: '#4f84d6' };
export const CLOTH = {
  noir: '#2c2d33', blanc: '#f0f1f3', gris: '#8f959d', beige: '#d9c49e', kaki: '#7d7e4c', marine: '#2a3a62', bleu: '#4f7aa8',
  ciel: '#8fc6ee', rouge: '#c8313c', bordeaux: '#7e2134', rose: '#ef95b6', violet: '#7d52b8', vert: '#41915a', menthe: '#90dcc2',
  jaune: '#f2c94c', orange: '#ee8b3b', jean: '#4c6c9c', marron: '#7a5232'
};
export const HAIRSTYLES = {
  m: { meche: 'Mèche', boucles: 'Boucles', degrade: 'Dégradé', courts: 'Courts', rase: 'Rasé', crete: 'Crête', longs: 'Mi-longs' },
  f: { longs: 'Longs', queue: 'Queue de cheval', chignon: 'Chignon', carre: 'Carré', boucles: 'Boucles', tresses: 'Tresses', meche: 'Mèche' }
};
export const TOPS = { hoodie: 'Sweat à capuche', tshirt: 'T-shirt', pull: 'Pull', veste: 'Veste ouverte', chemise: 'Chemise', debardeur: 'Débardeur' };
export const BOTTOMS = { jogging: 'Jogging', jean: 'Pantalon', short: 'Short', jupe: 'Jupe' };
export const SHOES = { baskets: 'Baskets', bottines: 'Bottines' };
export const HATS = { aucun: 'Aucun', casquette: 'Casquette', bonnet: 'Bonnet', bob: 'Bob' };
export const BEARDS = { aucune: 'Aucune', courte: 'Courte', pleine: 'Pleine', bouc: 'Bouc', moustache: 'Moustache' };
export const EYES = { '#2b1a12': 'Marron', '#1c2a4a': 'Bleu foncé', '#3c6a3a': 'Vert', '#4a87c8': 'Bleu', '#141414': 'Noir' };

export const DEFAULT_LOOK = {
  build:'standard', uniform:'civil', protection:'discret', mass:0, gender: 'm', skin: 'mat', hair: 'noir', hairStyle: 'boucles', beard: 'courte', eyes: '#2b1a12',
  top: 'hoodie', topColor: 'noir', bottom: 'jogging', bottomColor: 'noir', shoes: 'baskets', shoesColor: 'blanc', hat: 'aucun', hatColor: 'noir', glasses: false, chain: false, physique: 'normal'
};

// ---------- couleurs ----------
function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
export function shade(h, f) {
  const [r, g, b] = hex2rgb(h);
  const k = v => Math.max(0, Math.min(255, Math.round(f >= 1 ? v + (255 - v) * (f - 1) : v * f)));
  return '#' + [k(r), k(g), k(b)].map(v => v.toString(16).padStart(2, '0')).join('');
}
const INK = [26, 18, 20];

// ---------- calques ----------
function layer() { const c = document.createElement('canvas'); c.width = FW; c.height = FH; return c; }
// contour intérieur : les pixels du bord de la partie deviennent noirs (comme les sprites Habbo)
function inkEdge(c) {
  const x = c.getContext('2d', { willReadFrequently: true }), img = x.getImageData(0, 0, FW, FH), d = img.data, src = new Uint8ClampedArray(d);
  const A = (i, j) => (i < 0 || j < 0 || i >= FW || j >= FH) ? 0 : src[(j * FW + i) * 4 + 3];
  for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) {
    const k = (j * FW + i) * 4; if (!src[k + 3]) continue;
    if (!A(i - 1, j) || !A(i + 1, j) || !A(i, j - 1) || !A(i, j + 1)) { d[k] = INK[0]; d[k + 1] = INK[1]; d[k + 2] = INK[2]; d[k + 3] = 255; }
  }
  x.putImageData(img, 0, 0);
  return c;
}

function drawFrame(out, look, view, frame) {
  const patrol=look.uniform==='patrouille';
  const L = patrol ? {...look,top:'chemise',topColor:'marine',bottom:'jean',bottomColor:'marine',hat:'casquette',hatColor:'marine',shoesColor:'noir'} : look, fem = L.gender === 'f', front = view === 'front', sit = frame === 'sit';
  const bench = frame.startsWith('bench'), lift = frame.startsWith('lift'), exercisePhase = Number(frame.slice(-1)) || 0;
  const skin = SKIN[L.skin] || SKIN.mat, skinD = shade(skin, .84), skinL = shade(skin, 1.1);
  const hair = HAIR[L.hair] || HAIR.noir, hairD = shade(hair, .74), hairL = shade(hair, 1.28);
  const top = CLOTH[L.topColor] || CLOTH.noir, topD = shade(top, .8), topL = shade(top, 1.14);
  const bot = CLOTH[L.bottomColor] || CLOTH.noir, botD = shade(bot, .8);
  const sh = CLOTH[L.shoesColor] || CLOTH.blanc, shD = shade(sh, .78);
  // cycle de marche Habbo : [pas jambe proche, pas jambe lointaine, balancement bras, rebond]
  const [nStep, fStep, sw, bob] = { idle: [0, 0, 0, 0], w0: [3, -3, -2, 0], w1: [1, -1, -1, -1], w2: [-3, 3, 2, 0], w3: [-1, 1, 1, -1], sit: [0, 0, 0, 0], bench0:[0,0,0,0],bench1:[0,0,0,0],bench2:[0,0,0,0],bench3:[0,0,0,0],lift0:[0,0,0,0],lift1:[0,0,0,0],lift2:[0,0,0,0],lift3:[0,0,0,0] }[frame];
  const R = (c, x, y, w, h, col) => { if (w > 0 && h > 0) { const g = c.getContext('2d'); g.fillStyle = col; g.fillRect(x, y, w, h); } };
  const by = bob;

  // repères (pixels) : tête 20×22, torse 16×17, jambes 15 de haut, chaussures 4
  const HX = 9, HY = 6 + by, HW = 20, HH = 22;
  const muscular = L.build==='sport' || L.physique === 'muscle' || L.physique === 'athletique';
  const bulk=Math.min(3,(L.build==='large'?2:0)+L.mass);
  const gain=L.physique==='muscle'||L.build==='sport'?4:muscular?2:0;
  const TW=Math.min(22,(fem?14:16)+gain+(L.build==='mince'?-2:0)+2*Math.min(2,bulk));
  const TX=19-TW/2, TY=29+by, TH=17;
  const HIP = 46, FOOT = 66;

  const parts = [];
  const add = (fn, ink = true) => { const c = layer(); fn(c); parts.push(ink ? inkEdge(c) : c); };

  // --- jambe ---
  const leg = (x0, step, near) => c => {
    if(bulk) R(c,x0-1,HIP+by,8,5,near?bot:botD);
    const col = near ? bot : botD, cs = near ? sh : shD;
    if (sit) {
      R(c, x0, HIP + by, 7, 5, col); R(c, x0 + 5, HIP + by, 6, 5, col); R(c, x0 + 6, HIP + 5 + by, 5, 8, col);
      R(c, x0 + 6, HIP + 12 + by, 8, 4, cs);
      return;
    }
    const len = FOOT - 4 - HIP, dy = Math.sign(step) * (front ? 1 : -1);
    for (let r = 0; r <= len; r++) {
      const t = r / len, x = x0 + Math.round(step * t), y = HIP + r + Math.round(dy * t);
      const bare = (L.bottom === 'short' && r > 6) || (L.bottom === 'jupe' && r > 5);
      R(c, x, y, 6, 1, bare ? (near ? skin : skinD) : col);
      if (!bare) R(c, x + (front ? 4 : 1), y, 1, 1, shade(col, .88));
    }
    const fx = x0 + step, fy = FOOT - 4 + dy;
    if (L.shoes === 'bottines') R(c, fx, fy - 3, 6, 3, cs);
    R(c, fx + (front ? 0 : -2), fy, 8, 4, cs);
    R(c, fx + (front ? 1 : -1), fy + 1, 3, 1, shade(sh, 1.15));
  };
  // --- bras ---
  const arm = (x0, swing, near) => c => {
    const y0 = TY + 1, len = 14;
    const sleeve = L.top === 'tshirt' ? 5 : L.top === 'debardeur' ? 0 : len - 1, armW = muscular && (!fem || L.physique === 'muscle') ? 6 : 5;
    if (lift) {
      const raised = exercisePhase === 1 || exercisePhase === 2, handY = raised ? TY - 7 : TY + 13;
      const ax = x0 + (near ? 1 : 0);
      R(c, ax, raised ? TY - 2 : TY + 3, armW, raised ? 8 : 10, near ? top : topD);
      R(c, ax - 1, handY, armW + 2, 4, near ? skin : skinD);
      // haltère pixel art tenu dans chaque main
      R(c, ax - 3, handY - 2, armW + 6, 2, '#c7cbd4'); R(c, ax - 4, handY - 4, 2, 6, '#555b69'); R(c, ax + armW + 2, handY - 4, 2, 6, '#555b69');
      return;
    }
    if (bench) {
      const raised = exercisePhase === 1 || exercisePhase === 2, ax = x0 + (near ? 1 : 0);
      R(c, ax, TY + 2, armW, 8, near ? top : topD);
      R(c, ax + (raised ? -2 : 1), raised ? TY - 4 : TY + 8, armW, 5, near ? skin : skinD);
      R(c, ax - 3, raised ? TY - 7 : TY + 11, armW + 6, 2, '#c7cbd4'); R(c, ax - 4, raised ? TY - 9 : TY + 9, 2, 6, '#555b69'); R(c, ax + armW + 2, raised ? TY - 9 : TY + 9, 2, 6, '#555b69');
      return;
    }
    for (let r = 0; r < len; r++) {
      const x = x0 + Math.round(swing * r / len);
      const col = r < sleeve ? (near ? top : topD) : (near ? skin : skinD);
      R(c, x, y0 + r, armW, 1, col);
      if (r < sleeve) R(c, x + (near ? armW - 2 : 1), y0 + r, 1, 1, shade(col, .88));
    }
    R(c, x0 + swing, y0 + len, armW, 3, near ? skin : skinD);   // main
  };
  // --- torse ---
  const torso = c => {
    R(c, TX + 1, TY, TW - 2, 1, top); R(c, TX, TY + 1, TW, TH - 1, top);
    R(c, TX + 1, TY + 1, TW - 2, 1, topL);
    R(c, front ? TX + 1 : TX + TW - 3, TY + 2, 2, TH - 3, topD);
    R(c, TX, HIP - 2 + by, TW, 3, L.bottom === 'jupe' ? bot : botD);   // taille du pantalon
    if (L.bottom === 'jupe') { R(c, TX - 1, HIP + by, TW + 2, 7, bot); R(c, TX - 1, HIP + 6 + by, TW + 2, 1, botD); }
    if (front) {
      const cx = TX + Math.floor(TW / 2);
      if (L.top === 'hoodie') { R(c, cx - 4, TY + 9, 8, 4, topD); R(c, cx - 2, TY + 1, 1, 7, '#f0f0f0'); R(c, cx + 2, TY + 1, 1, 6, '#f0f0f0'); R(c, cx - 4, TY, 9, 2, topD); }
      if (L.top === 'veste') { R(c, cx - 2, TY + 1, 5, TH - 4, '#f0f1f3'); R(c, cx - 3, TY + 1, 1, TH - 4, topD); R(c, cx + 3, TY + 1, 1, TH - 4, topD); }
      if (L.top === 'chemise') { R(c, cx, TY + 2, 1, TH - 5, topD); for (let k = 0; k < 4; k++) R(c, cx + 1, TY + 3 + k * 3, 1, 1, shade(top, 1.35)); R(c, cx - 3, TY, 7, 2, topL); }
      if (L.top === 'pull') { R(c, cx - 3, TY, 7, 2, topD); for (let k = TY + 4; k < HIP - 3; k += 3) R(c, TX + 2, k, TW - 4, 1, shade(top, .9)); }
      if (L.top === 'debardeur') { R(c, TX, TY, 3, 4, skin); R(c, TX + TW - 3, TY, 3, 4, skin); R(c, cx - 3, TY, 6, 2, skin); }
      if (fem) R(c, TX + 2, TY + 6, TW - 4, 1, topD);
    } else if (L.top === 'hoodie') { R(c, TX + 3, TY - 1, TW - 6, 6, topD); }
  };
  // --- tête ---
  const head = c => {
    R(c, HX + 2, HY, HW - 4, HH, skin); R(c, HX, HY + 2, HW, HH - 6, skin); R(c, HX + 1, HY + 1, HW - 2, HH - 3, skin);
    R(c, HX + 4, HY + HH - 1, HW - 8, 1, skin);
    if (front) { R(c, HX - 2, HY + 10, 3, 5, skin); R(c, HX + 1, HY + 4, 2, HH - 9, skinD); R(c, HX + HW - 3, HY + 6, 1, 6, skinL); }
    else { R(c, HX + HW - 1, HY + 10, 3, 5, skin); R(c, HX + HW - 3, HY + 4, 2, HH - 9, skinD); }
  };
  const neck = c => { R(c, 16, 26 + by, 7, 4, skinD); };

  // --- cheveux (deux calques : derrière la tête et devant) ---
  const st = L.hairStyle, capOn = L.hat && L.hat !== 'aucun';
  const hairBack = c => {
    if (front) {
      if (st === 'longs' || st === 'tresses') { R(c, HX - 2, HY + 8, 8, st === 'tresses' ? 26 : 22, hair); R(c, HX - 1, HY + 10, 2, 18, hairD); }
      if (st === 'queue') { R(c, HX - 4, HY + 9, 6, 16, hair); R(c, HX - 3, HY + 11, 2, 12, hairD); }
      if (st === 'carre') { R(c, HX - 2, HY + 6, 6, 16, hair); }
    }
  };
  const hairFront = c => {
    if (!front) {
      const len = st === 'rase' ? 7 : st === 'degrade' ? 10 : (st === 'longs' || st === 'tresses') ? 30 : st === 'carre' ? 19 : st === 'queue' ? 12 : 14;
      const col = st === 'rase' ? shade(hair, 1.12) : hair;
      R(c, HX + 1, HY - 2, HW - 2, Math.min(len, HH), col);
      R(c, HX - 1, HY + 1, HW + 2, Math.min(len, HH - 4), col);
      if (len > HH - 2) { R(c, HX + 1, HY + HH - 4, HW - 2, len - HH + 4, hair); R(c, HX + 4, HY + HH, 1, len - HH - 2, hairD); }
      if (st === 'queue') { R(c, HX + 7, HY + 10, 6, 18, hair); R(c, HX + 9, HY + 12, 1, 14, hairD); }
      if (st === 'chignon') { R(c, HX + 6, HY - 7, 8, 7, hair); }
      if (st === 'boucles') { R(c, HX - 2, HY - 4, HW + 4, 10, hair); for (let k = 0; k < 10; k++) R(c, HX + (k * 7) % HW, HY - 3 + (k * 3) % 10, 2, 2, hairD); }
      if (st === 'crete') R(c, HX + 8, HY - 6, 5, 8, hair);
      if (st === 'meche') { R(c, HX + 10, HY - 4, 10, 5, hair); }
      R(c, HX + 3, HY - 1, HW - 8, 1, hairL);
      return;
    }
    const capTop = (y0, sideL, sideR) => {   // calotte commune
      R(c, HX + 2, y0, HW - 4, HY + 6 - y0, hair); R(c, HX, y0 + 2, HW, HY + 5 - y0, hair); R(c, HX + 1, y0 + 1, HW - 2, 3, hair);
      R(c, HX - 1, HY + 2, 4, sideL, hair); R(c, HX + HW - 2, HY + 2, 2, sideR, hair);
      R(c, HX + 4, y0 + 1, HW - 10, 1, hairL);
    };
    if (st === 'boucles') {
      capTop(HY - 5, 9, 5);
      for (let k = 0; k < 14; k++) { const x = HX - 1 + (k * 5) % (HW + 1), y = HY - 5 + (k % 3) * 3; R(c, x, y, 2, 2, hairD); R(c, x + 1, y - 1, 1, 1, hairL); }
      R(c, HX - 2, HY - 2, 3, 9, hair); R(c, HX + HW - 1, HY - 2, 2, 6, hair);
    } else if (st === 'meche') {   // mèche balayée façon Habbo
      capTop(HY - 3, 10, 6);
      R(c, HX + 6, HY - 4, 12, 3, hair); R(c, HX + 13, HY + 2, 8, 4, hair); R(c, HX + 18, HY + 5, 3, 4, hair);
      R(c, HX + 8, HY - 3, 7, 1, hairL); R(c, HX + 12, HY + 3, 6, 1, hairD);
      R(c, HX - 2, HY + 4, 3, 10, hair);
    } else if (st === 'courts') {
      capTop(HY - 2, 8, 4); R(c, HX + 11, HY + 4, 7, 2, hair);
    } else if (st === 'degrade') {
      capTop(HY - 3, 5, 3); R(c, HX - 1, HY + 5, 3, 4, hairD);
    } else if (st === 'rase') {
      R(c, HX + 2, HY - 1, HW - 4, 5, shade(hair, 1.15)); R(c, HX, HY + 1, HW, 4, shade(hair, 1.15)); R(c, HX - 1, HY + 3, 3, 6, shade(hair, 1.15));
    } else if (st === 'crete') {
      R(c, HX + 8, HY - 7, 6, 10, hair); R(c, HX + 9, HY - 8, 4, 1, hairL); R(c, HX, HY + 1, 3, 6, hairD);
    } else if (st === 'longs' || st === 'tresses') {
      capTop(HY - 3, 18, 16); R(c, HX + HW - 3, HY + 3, 4, 20, hair); R(c, HX + 9, HY + 1, 10, 4, hair);
      if (st === 'tresses') for (let k = 0; k < 6; k++) R(c, HX + HW - 2, HY + 6 + k * 3, 3, 1, hairD);
    } else if (st === 'carre') {
      capTop(HY - 3, 15, 14); R(c, HX + 8, HY + 1, 11, 4, hair); R(c, HX + HW - 2, HY + 13, 3, 3, hair);
    } else if (st === 'queue') {
      capTop(HY - 3, 9, 6); R(c, HX + 9, HY + 1, 9, 3, hair);
    } else if (st === 'chignon') {
      capTop(HY - 3, 8, 5); R(c, HX + 4, HY - 9, 9, 8, hair); R(c, HX + 6, HY - 8, 5, 1, hairL);
    }
  };
  const hat = c => {
    const hc = CLOTH[L.hatColor] || CLOTH.noir, hcD = shade(hc, .74);
    if (L.hat === 'casquette') {
      R(c, HX + 1, HY - 4, HW - 2, 8, hc); R(c, HX - 1, HY - 1, HW + 2, 6, hc); R(c, HX + 6, HY - 3, 3, 1, shade(hc, 1.3));
      if (front) R(c, HX + 9, HY + 4, 14, 3, hcD); else R(c, HX - 5, HY + 4, 9, 3, hcD);
    } else if (L.hat === 'bonnet') {
      R(c, HX + 1, HY - 5, HW - 2, 10, hc); R(c, HX - 1, HY - 1, HW + 2, 7, hc); R(c, HX - 1, HY + 4, HW + 2, 3, hcD);
      for (let x = 2; x < HW - 1; x += 3) R(c, HX + x, HY - 4, 1, 8, hcD);
    } else if (L.hat === 'bob') {
      R(c, HX + 1, HY - 5, HW - 2, 9, hc); R(c, HX - 3, HY + 2, HW + 6, 4, hcD); R(c, HX - 3, HY + 2, HW + 6, 1, hc);
    }
  };

  // ordre de dessin (ce qui est loin d'abord)
  add(hairBack);
  if (front) { add(arm(TX - 3, -sw, false)); add(leg(TX + 2, fStep, false)); add(leg(TX + 7, nStep, true)); }
  else { add(arm(TX + TW - 2, sw, false)); add(leg(TX + 7, fStep, false)); add(leg(TX + 2, nStep, true)); }
  add(neck);
  add(torso);
  if(bulk) add(c=>{
    const x=TX-bulk, y=TY+7;
    R(c,x+1,y,TW+bulk*2-2,8,top);
    R(c,x,y+2,TW+bulk*2,5,top);
    R(c,x+2,y+7,TW+bulk*2-4,2,topD);
    R(c,x+3,y+1,5,1,topL);
    R(c,x+4,y+2,2,1,topL);
  },false);
  if(patrol) add(c=>{
    R(c,TX,TY+13,TW,3,'#151921'); R(c,TX+TW/2,TY+14,3,1,'#e1b572');
    for(const x of [TX+2,TX+TW-6]){
      R(c,x,TY+5,4,5,'#182435');R(c,x,TY+5,4,1,'#526686');
    }
    if(front){R(c,TX+TW-6,TY+4,3,3,'#f9d376');R(c,TX+TW-5,TY+7,1,1,'#bd8847');}
  },false);
  if(L.vest && !bench && !lift) add(c=>{
    const swat=L.protection==='swat',camo=L.protection==='camo';
    const panel={discret:'#414d59',police:'#2f4668',swat:'#292c36',camo:'#69775e',olive:'#616334'}[L.protection];
    const x=TX+1,y=TY+3,w=TW-2;
    if(swat) for(const sx of [TX-2,TX+TW-2]){R(c,sx,TY,5,6,panel);R(c,sx,TY+1,4,1,'#616674');}
    for(const i of [x,x+w-3]) R(c,i,y-4,3,6,'#394450');
    R(c,x,y,w,11,'#232937');
    R(c,x+1,y,w-2,1,'#667281');
    for(let i=0;i<3;i++) {
      R(c,x+1,y+2+i*3,w-2,2,panel);
      R(c,x+2,y+2+i*3,w-4,1,shade(panel,1.3));
    }
    if(camo) for(let i=0;i<8;i++) R(c,x+1+(i*7)%(w-3),y+2+i,2,1,i%2?'#a7ab83':'#3e4c40');
    for(let i=1;i<w-3;i+=4){R(c,x+i,y+8,3,4,panel);R(c,x+i,y+8,3,1,shade(panel,1.45));}
    R(c,x+2,y+2,w-4,3,'#1a2230');
    for(let i=3;i<w-3;i+=2) R(c,x+i,y+3,1,1,L.protection==='police'?'#dceeff':'#f4cb83');
  });
  add(head);
  add(hairFront);
  if (capOn) add(hat);
  if(patrol) add(c=>{
    R(c,HX-2,HY-2,24,4,'#293d5c');R(c,HX,HY-4,20,2,'#435879');
    R(c,HX,HY+2,20,2,'#111824');
    if(front){R(c,HX+10,HY-1,4,4,'#dfad62');R(c,HX+11,HY,2,2,'#fcf2bc');}
  });
  add(front ? arm(TX + TW - 2, sw, true) : arm(TX - 3, -sw, true));

  if(L.weapon && !bench && !lift && !sit) add(c=>{
    const pulse=L.weapon==='pulse', x=front?25:3, y=TY+9;
    R(c,x+1,y+1,3,6,'#333446');
    R(c,x,y,pulse?12:10,3,pulse?'#b75381':'#737f91');
    R(c,x+1,y,8,1,pulse?'#78f3eb':'#e4edf4');
    R(c,x+9,y+1,3,2,'#293244');
    R(c,x+2,y+1,3,1,'#444a58');
    if(pulse) R(c,x+6,y+3,2,4,'#383342');
    R(c,x,y+4,3,2,skin);
  });
  const o = out.getContext('2d');
  for (const p of parts) o.drawImage(p, 0, 0);

  // visage (par-dessus)
  if (front) {
    const ey = HY + 10;
    const eye = x => { R(out, x, ey, 3, 4, '#ffffff'); R(out, x + 2, ey + 1, 1, 2, L.eyes || '#2b1a12'); R(out, x, ey, 3, 1, '#d9d3d0'); };
    eye(HX + 8); eye(HX + 14);
    if (fem) { R(out, HX + 7, ey - 1, 4, 1, '#1a1214'); R(out, HX + 13, ey - 1, 4, 1, '#1a1214'); R(out, HX + 10, ey - 2, 1, 1, '#1a1214'); R(out, HX + 16, ey - 2, 1, 1, '#1a1214'); }
    else { R(out, HX + 8, ey - 2, 3, 1, hairD); R(out, HX + 14, ey - 2, 3, 1, hairD); }
    R(out, HX + 18, ey + 4, 2, 2, skinD);                                   // nez
    R(out, HX + 12, ey + 8, 4, 1, fem ? '#c8506a' : shade(skin, .5));        // bouche
    if (fem) R(out, HX + 12, ey + 9, 3, 1, '#e88aa0');
    if (!fem && L.beard && L.beard !== 'aucune') {
      const bc = hairD;
      if (L.beard === 'pleine') { R(out, HX + 2, HY + 15, HW - 4, 5, bc); R(out, HX + 5, HY + 20, HW - 9, 2, bc); R(out, HX + 12, ey + 8, 4, 1, shade(skin, .45)); R(out, HX + 2, HY + 11, 2, 4, bc); }
      if (L.beard === 'courte') { R(out, HX + 2, HY + 17, 2, 3, bc); R(out, HX + 4, HY + 19, HW - 6, 2, bc); R(out, HX + 11, ey + 7, 6, 1, bc); }
      if (L.beard === 'bouc') { R(out, HX + 11, ey + 7, 6, 1, bc); R(out, HX + 12, ey + 9, 4, 3, bc); }
      if (L.beard === 'moustache') R(out, HX + 11, ey + 6, 7, 2, bc);
    }
    if (L.glasses) { R(out, HX + 7, ey - 1, 5, 5, '#15151a'); R(out, HX + 13, ey - 1, 5, 5, '#15151a'); R(out, HX + 12, ey, 1, 1, '#15151a'); R(out, HX + 8, ey, 1, 1, '#6a7080'); R(out, HX + 14, ey, 1, 1, '#6a7080'); }
    if (L.chain) { const cx = TX + Math.floor(TW / 2); for (let k = -3; k <= 3; k++) R(out, cx + k, Math.round(TY + 3 + (3 - Math.abs(k)) * .7), 1, 1, '#f2c94c'); R(out, cx - 1, TY + 5, 2, 2, '#f2c94c'); }
  }
}

// Planche complète d'un look : (FW·6) × (FH·2) pixels nets.
export function makeSheet(look) {
  const L = { ...DEFAULT_LOOK, ...look };
  const c = document.createElement('canvas'); c.width = FW * FRAMES.length; c.height = FH * VIEWS.length;
  const ctx = c.getContext('2d');
  VIEWS.forEach((v, vi) => FRAMES.forEach((f, fi) => { const t = layer(); drawFrame(t, L, v, f); ctx.drawImage(t, fi * FW, vi * FH); }));
  return c;
}
// Une seule image (aperçu de l'éditeur)
export function makeFrame(look, view = 'front', frame = 'idle') {
  if (frame.startsWith('bench')) {
    const upright = layer(); drawFrame(upright, { ...DEFAULT_LOOK, ...look }, 'front', frame);
    const out = document.createElement('canvas'); out.width = FH; out.height = FW; const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = false; ctx.translate(out.width, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(upright, 0, 0); return out;
  }
  const t = layer(); drawFrame(t, { ...DEFAULT_LOOK, ...look }, view, frame); return t;
}

export function lookKey(look) { const L = { ...DEFAULT_LOOK, ...look }; return Object.keys(DEFAULT_LOOK).map(k => L[k]).join('|')+'|'+(look.weapon||'')+'|'+!!look.vest; }
