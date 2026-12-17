// Avatar pixel art façon Habbo, dessiné entièrement par code (aucune image externe).
// Grosse tête, visage net, contour sombre, marche image par image (4 images), assis.
// Deux vues dessinées (3/4 face vers la droite, 3/4 dos vers la droite) ; les deux autres directions
// sont obtenues en miroir, exactement comme Habbo.
// Planche produite : 2 vues × 6 images (repos, marche ×4, assis), chaque image FW×FH pixels.

export const FW = 32, FH = 58;
export const FRAMES = ['idle', 'w0', 'w1', 'w2', 'w3', 'sit'];
export const VIEWS = ['front', 'back'];

export const SKIN = { porcelaine: '#f6d7c3', clair: '#eebd9c', mat: '#d39b72', cuivre: '#b47a52', brun: '#8a5838', ebene: '#5e3a26' };
export const HAIR = { noir: '#231c1c', brun: '#56331f', chatain: '#8a5631', blond: '#e2bc6c', roux: '#b5502c', gris: '#a3a3a3', platine: '#f0e8d8', rose: '#e58ab0', bleu: '#4a7fd0' };
export const CLOTH = {
  noir: '#2a2b31', blanc: '#eef0f2', gris: '#8d939b', beige: '#d8c3a0', kaki: '#7a7b4a', marine: '#27375e', bleu: '#3c6fc4',
  ciel: '#8cc4ee', rouge: '#c62f3a', bordeaux: '#7c1f32', rose: '#ee93b4', violet: '#7b4fb6', vert: '#3f8f4f', menthe: '#8fdcc0',
  jaune: '#f2c94c', orange: '#ee8a3a', jean: '#4a6a9a'
};
export const HAIRSTYLES = {
  m: { courts: 'Courts', boucles: 'Boucles', degrade: 'Dégradé', rase: 'Rasé', crete: 'Crête', longs: 'Mi-longs' },
  f: { longs: 'Longs', queue: 'Queue de cheval', chignon: 'Chignon', carre: 'Carré', boucles: 'Boucles', tresses: 'Tresses' }
};
export const TOPS = { hoodie: 'Sweat à capuche', tshirt: 'T-shirt', veste: 'Veste ouverte', chemise: 'Chemise', debardeur: 'Débardeur' };
export const BOTTOMS = { jogging: 'Jogging', jean: 'Jean', short: 'Short', jupe: 'Jupe' };
export const HATS = { aucun: 'Aucun', casquette: 'Casquette', bonnet: 'Bonnet', bob: 'Bob' };
export const BEARDS = { aucune: 'Aucune', courte: 'Courte', pleine: 'Pleine', bouc: 'Bouc' };

export const DEFAULT_LOOK = {
  gender: 'm', skin: 'mat', hair: 'noir', hairStyle: 'boucles', beard: 'courte', eyes: '#2b1a12',
  top: 'hoodie', topColor: 'noir', bottom: 'jogging', bottomColor: 'noir', shoes: 'blanc', hat: 'aucun', hatColor: 'noir', glasses: false, chain: false
};

// ---------- utilitaires couleur ----------
function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
export function shade(h, f) {
  const [r, g, b] = hex2rgb(h);
  const k = v => Math.max(0, Math.min(255, Math.round(f >= 1 ? v + (255 - v) * (f - 1) : v * f)));
  return '#' + [k(r), k(g), k(b)].map(v => v.toString(16).padStart(2, '0')).join('');
}

// ---------- dessin d'une image ----------
function drawFrame(ctx, ox, oy, look, view, frame) {
  const R = (x, y, w, h, c) => { if (w > 0 && h > 0) { ctx.fillStyle = c; ctx.fillRect(ox + x, oy + y, w, h); } };
  const fem = look.gender === 'f';
  const skin = SKIN[look.skin] || SKIN.mat, skinD = shade(skin, .82), skinL = shade(skin, 1.12);
  const hair = HAIR[look.hair] || HAIR.noir, hairD = shade(hair, .72), hairL = shade(hair, 1.25);
  const top = CLOTH[look.topColor] || CLOTH.noir, topD = shade(top, .78), topL = shade(top, 1.15);
  const bot = CLOTH[look.bottomColor] || CLOTH.noir, botD = shade(bot, .78);
  const shoe = CLOTH[look.shoes] || CLOTH.blanc, shoeD = shade(shoe, .75);
  const front = view === 'front';
  const sit = frame === 'sit';
  // cycle de marche : décalage du pied proche / lointain, balancement des bras, petit rebond
  const W = { idle: [0, 0, 0, 0], w0: [3, -3, -2, 0], w1: [1, -1, 0, -1], w2: [-3, 3, 2, 0], w3: [-1, 1, 0, -1], sit: [0, 0, 0, 0] }[frame];
  const [nearDx, farDx, armSw, bob] = W;
  const dir = front ? 1 : -1;           // vue de face : le pas avance vers le bas ; de dos, vers le haut
  const by = bob;                         // rebond du haut du corps
  const hipY = 40, footY = 55;
  const narrow = fem ? 1 : 0;

  // --- jambes (une rangée de pixels à la fois : la jambe s'incline de la hanche au pied) ---
  const leg = (hx, dx, near) => {
    const col = near ? bot : botD;
    if (sit) {
      // assis : cuisse vers l'avant, tibia vertical
      R(hx, hipY + by, 4, 4, col); R(hx + 4, hipY + by, 5, 4, col); R(hx + 5, hipY + 4 + by, 4, 6, col);
      R(hx + 5, hipY + 10 + by, 6, 3, near ? shoe : shoeD); R(hx + 5, hipY + 12 + by, 6, 1, shoeD);
      return;
    }
    const len = footY - 3 - hipY;
    for (let r = 0; r < len; r++) {
      const t = r / len, x = hx + Math.round(dx * t), y = hipY + r + Math.round(Math.sign(dx) * (front ? 1 : -1) * t);
      const short = look.bottom === 'short' && r > 6, skirt = look.bottom === 'jupe' && r > 7;
      R(x, y + (r < 3 ? by : 0), 4, 1, short || skirt ? (near ? skin : skinD) : col);
      if (!short && !skirt) R(x + (front ? 3 : 0), y, 1, 1, shade(col, .85));
    }
    const fx = hx + dx, fy = footY - 3 + Math.sign(dx) * (front ? 1 : -1);
    // basket : dépasse vers l'avant du personnage
    const ext = front ? 0 : -1;
    R(fx - 1 + ext, fy, 6, 2, near ? shoe : shoeD); R(fx - 1 + ext, fy + 2, 6, 1, near ? shoeD : shade(shoeD, .8));
    if (front) R(fx + 3, fy, 2, 1, shade(shoe, 1.1));
  };
  // --- bras (s'incline de l'épaule à la main) ---
  const arm = (sx, sw, near) => {
    const y0 = 27 + by, len = 11;
    const sleeveLen = look.top === 'tshirt' ? 4 : look.top === 'debardeur' ? 0 : len;
    for (let r = 0; r < len; r++) {
      const x = sx + Math.round(sw * r / len);
      const c = r < sleeveLen ? (near ? top : topD) : (near ? skin : skinD);
      R(x, y0 + r, 3, 1, c);
      if (r < sleeveLen) R(x + (front ? 0 : 2), y0 + r, 1, 1, shade(c, .85));
    }
    const hx = sx + sw;
    R(hx, y0 + len, 3, 2, near ? skin : skinD); // main
  };

  // ordre de dessin : ce qui est loin d'abord
  const bodyX = 10 + narrow;
  const torsoW = 12 - narrow * 2;
  // cheveux longs : partie qui tombe derrière le dos
  if (front && (look.hairStyle === 'longs' || look.hairStyle === 'tresses' || look.hairStyle === 'queue')) {
    if (look.hairStyle === 'queue') { R(5, 12 + by, 4, 12, hair); R(5, 12 + by, 1, 12, hairD); }
    else { R(7, 16 + by, 5, look.hairStyle === 'tresses' ? 18 : 14, hair); R(7, 16 + by, 1, 14, hairD); }
  }
  // jambes : lointaine puis proche
  if (front) { leg(12, farDx, false); } else { leg(16, farDx, false); }
  // bras lointain (derrière le torse)
  if (front) arm(bodyX - 2, -armSw, false); else arm(bodyX + torsoW - 1, armSw, false);
  if (front) leg(15, nearDx, true); else leg(12, nearDx, true);

  // --- torse ---
  const ty = 25 + by, th = hipY - 25 + 1;
  R(bodyX, ty, torsoW, th, top);
  R(bodyX, ty, torsoW, 1, topL);                       // épaules éclairées
  R(front ? bodyX : bodyX + torsoW - 2, ty + 1, 2, th - 1, topD); // ombre latérale
  if (fem) { R(bodyX + 1, ty + th - 6, torsoW - 2, 1, topD); }   // taille marquée
  R(bodyX, hipY - 1 + by, torsoW, 2, look.bottom === 'jupe' ? bot : botD); // ceinture
  if (look.bottom === 'jupe') { R(bodyX - 1, hipY + 1 + by, torsoW + 2, 6, bot); R(bodyX - 1, hipY + 6 + by, torsoW + 2, 1, botD); }
  if (front) {
    if (look.top === 'hoodie') {
      R(bodyX + 3, ty + 9, 6, 4, topD); R(bodyX + 3, ty + 9, 6, 1, shade(top, .65));      // poche kangourou
      R(bodyX + 5, ty + 1, 1, 6, CLOTH.blanc); R(bodyX + 8, ty + 1, 1, 5, CLOTH.blanc);   // cordons
      R(bodyX + 2, ty - 1, 8, 2, topD);                                                   // capuche autour du cou
    } else if (look.top === 'veste') {
      R(bodyX + 4, ty, 4, th - 2, CLOTH.blanc); R(bodyX + 4, ty, 1, th - 2, shade(CLOTH.blanc, .85));
      R(bodyX + 3, ty, 1, th - 2, topD); R(bodyX + 8, ty, 1, th - 2, topD);
    } else if (look.top === 'chemise') {
      R(bodyX + 6, ty + 1, 1, th - 3, topD); for (let k = 0; k < 4; k++) R(bodyX + 7, ty + 3 + k * 3, 1, 1, shade(top, 1.3));
      R(bodyX + 4, ty, 5, 2, topL);
    } else if (look.top === 'debardeur') {
      R(bodyX + 1, ty, 2, 3, skin); R(bodyX + torsoW - 3, ty, 2, 3, skin);
    }
    if (look.chain) { for (let k = 0; k < 6; k++) R(bodyX + 3 + k, ty + 2 + (k === 0 || k === 5 ? 0 : k === 1 || k === 4 ? 1 : 2), 1, 1, '#f2c94c'); R(bodyX + 5, ty + 5, 2, 2, '#f2c94c'); }
  } else {
    if (look.top === 'hoodie') { R(bodyX + 2, ty - 1, 8, 5, topD); R(bodyX + 3, ty + 3, 6, 2, shade(top, .7)); } // capuche dans le dos
  }

  // --- cou et tête ---
  R(14, 22 + by, 4, 4, skinD);
  const hx = 7, hy = 5 + by, hw = 18, hh = 19;
  // tête arrondie : coins coupés
  R(hx + 2, hy, hw - 4, hh, skin); R(hx, hy + 2, hw, hh - 5, skin); R(hx + 1, hy + 1, hw - 2, hh - 2, skin);
  R(hx + 3, hy + hh - 1, hw - 6, 1, skin);
  if (front) {
    R(hx + 1, hy + 3, 2, hh - 7, skinD);                          // côté de la tête dans l'ombre
    R(hx + hw - 3, hy + 3, 1, 6, skinL);                          // joue éclairée
    // oreille côté lointain (gauche)
    R(hx - 1, hy + 9, 2, 4, skin); R(hx - 1, hy + 10, 1, 2, skinD);
    // yeux (style Habbo : petits, verticaux, blanc à gauche)
    const ey = hy + 9;
    const eye = (x) => { R(x, ey, 1, 3, '#ffffff'); R(x + 1, ey, 2, 3, look.eyes || '#2b1a12'); R(x + 1, ey, 1, 1, '#ffffff'); };
    eye(hx + 7); eye(hx + 12);
    if (fem) { R(hx + 7, ey - 1, 4, 1, '#1d1414'); R(hx + 12, ey - 1, 4, 1, '#1d1414'); R(hx + 10, ey - 1, 1, 1, '#1d1414'); R(hx + 15, ey - 1, 1, 1, '#1d1414'); }
    else { R(hx + 7, ey - 2, 3, 1, hairD); R(hx + 12, ey - 2, 3, 1, hairD); } // sourcils
    R(hx + 15, ey + 4, 2, 2, skinD);                                // nez
    R(hx + 11, ey + 7, 4, 1, fem ? '#c4506a' : shade(skin, .55));    // bouche
    if (fem) R(hx + 11, ey + 8, 3, 1, '#e07a90');
    // barbe
    if (!fem && look.beard && look.beard !== 'aucune') {
      if (look.beard === 'pleine') { R(hx + 2, hy + 12, hw - 4, 6, hair); R(hx + 4, hy + 17, hw - 8, 2, hair); R(hx + 11, ey + 7, 4, 1, shade(skin, .5)); R(hx + 10, ey + 6, 6, 1, hair); }
      if (look.beard === 'courte') { R(hx + 2, hy + 13, 2, 3, hairD); R(hx + 4, hy + 15, hw - 6, 3, hairD); R(hx + 6, hy + 17, hw - 9, 1, hairD); R(hx + 10, ey + 6, 6, 1, hairD); R(hx + 11, ey + 7, 4, 1, shade(skin, .5)); }
      if (look.beard === 'bouc') { R(hx + 10, ey + 6, 6, 1, hairD); R(hx + 11, ey + 8, 4, 3, hairD); }
    }
    if (look.glasses) { R(hx + 6, ey - 1, 5, 4, '#15151a'); R(hx + 12, ey - 1, 5, 4, '#15151a'); R(hx + 11, ey, 1, 1, '#15151a'); R(hx + 7, ey, 1, 1, '#5a6070'); R(hx + 13, ey, 1, 1, '#5a6070'); }
  } else {
    R(hx + hw - 3, hy + 3, 2, hh - 7, skinD);
    R(hx + hw - 1, hy + 9, 2, 4, skin); R(hx + hw, hy + 10, 1, 2, skinD); // oreille
  }

  // --- cheveux ---
  const st = look.hairStyle;
  const capOn = look.hat && look.hat !== 'aucun';
  const hairTop = (y0, sideL, sideR) => {
    R(hx + 2, y0, hw - 4, hy + 6 - y0, hair); R(hx, y0 + 2, hw, hy + 4 - y0, hair); R(hx + 1, y0 + 1, hw - 2, 2, hair);
    R(hx, hy + 2, 3, sideL, hair); R(hx + hw - 2, hy + 2, 2, sideR, hair);
    R(hx + 3, y0, hw - 7, 1, hairL);
  };
  if (!front) { // de dos : les cheveux couvrent l'arrière de la tête
    const len = st === 'rase' ? 6 : st === 'degrade' ? 9 : (st === 'longs' || st === 'tresses') ? 24 : st === 'carre' ? 15 : 12;
    R(hx + 1, hy - 1, hw - 2, Math.min(len, hh), st === 'rase' ? shade(hair, 1.1) : hair); R(hx, hy + 1, hw, Math.min(len, hh - 3), st === 'rase' ? shade(hair, 1.1) : hair);
    if (len > hh) { R(hx + 2, hy + hh - 2, hw - 4, len - hh + 2, hair); R(hx + 2, hy + hh - 2, 1, len - hh + 2, hairD); }
    if (st === 'queue') { R(hx + 6, hy + 8, 5, 16, hair); R(hx + 6, hy + 8, 1, 16, hairD); }
    if (st === 'chignon') { R(hx + 6, hy - 4, 6, 5, hair); R(hx + 7, hy - 5, 4, 1, hairL); }
    if (st === 'boucles') for (let k = 0; k < 8; k++) R(hx + 1 + (k * 5) % 16, hy - 2 + (k * 3) % 9, 2, 2, hairD);
    if (st === 'crete') R(hx + 7, hy - 4, 4, 6, hair);
    if (st === 'degrade') R(hx, hy + 6, hw, 3, hairD);
  } else if (st === 'boucles') {
    hairTop(hy - 4, 7, 4);
    for (let k = 0; k < 9; k++) { const x = hx + (k * 2) % hw, y = hy - 4 + (k % 3) * 2; R(x, y, 2, 2, hairD); R(x + 1, y - 1, 1, 1, hairL); }
    R(hx - 1, hy - 1, 2, 6, hair); R(hx + hw - 1, hy - 1, 2, 4, hair);
  } else if (st === 'courts') {
    hairTop(hy - 2, 7, 4); R(hx + 10, hy + 4, 6, 2, hair);
  } else if (st === 'degrade') {
    hairTop(hy - 2, 5, 3); R(hx, hy + 4, 3, 3, hairD); R(hx + hw - 2, hy + 3, 2, 2, hairD);
  } else if (st === 'rase') {
    R(hx + 2, hy - 1, hw - 4, 4, shade(hair, 1.15)); R(hx, hy + 1, hw, 3, shade(hair, 1.15)); R(hx, hy + 2, 2, 5, shade(hair, 1.15));
  } else if (st === 'crete') {
    R(hx + 7, hy - 5, 5, 8, hair); R(hx + 8, hy - 6, 3, 1, hairL); R(hx, hy + 1, 3, 5, hairD); R(hx + hw - 2, hy + 1, 2, 3, hairD);
  } else if (st === 'longs' || st === 'tresses') {
    hairTop(hy - 2, 16, 14); R(hx + hw - 2, hy + 3, 3, 16, hair); R(hx + hw, hy + 6, 1, 13, hairD); R(hx + 9, hy + 3, 7, 3, hair);
    if (st === 'tresses') for (let k = 0; k < 5; k++) R(hx + hw - 1, hy + 6 + k * 3, 2, 1, hairD);
  } else if (st === 'carre') {
    hairTop(hy - 2, 13, 12); R(hx + 8, hy + 3, 9, 3, hair); R(hx + hw - 2, hy + 14, 3, 2, hairD);
  } else if (st === 'queue') {
    hairTop(hy - 2, 8, 6); R(hx + 9, hy + 3, 6, 2, hair);
  } else if (st === 'chignon') {
    hairTop(hy - 2, 7, 5); R(hx + 4, hy - 7, 7, 6, hair); R(hx + 5, hy - 8, 5, 1, hairL); R(hx + 5, hy - 2, 5, 1, hairD);
  }

  // --- couvre-chef ---
  if (capOn) {
    const hc = CLOTH[look.hatColor] || CLOTH.noir, hcD = shade(hc, .72);
    if (look.hat === 'casquette') {
      R(hx + 1, hy - 3, hw - 2, 7, hc); R(hx, hy - 1, hw, 5, hc); R(hx + 3, hy - 4, hw - 6, 1, hc);
      R(hx + 7, hy - 3, 2, 1, shade(hc, 1.3));
      if (front) { R(hx + 9, hy + 4, 12, 2, hcD); R(hx + 9, hy + 4, 12, 1, hc); } else { R(hx - 4, hy + 4, 8, 2, hcD); }
    } else if (look.hat === 'bonnet') {
      R(hx + 1, hy - 4, hw - 2, 8, hc); R(hx, hy - 1, hw, 6, hc); R(hx, hy + 3, hw, 2, hcD);
      for (let x = 2; x < hw - 1; x += 3) R(hx + x, hy - 3, 1, 6, hcD);
    } else if (look.hat === 'bob') {
      R(hx + 1, hy - 4, hw - 2, 7, hc); R(hx - 2, hy + 2, hw + 4, 3, hcD); R(hx - 2, hy + 2, hw + 4, 1, hc);
    }
  }

  // bras proche, devant le corps
  if (front) arm(bodyX + torsoW - 1, armSw, true); else arm(bodyX - 2, -armSw, true);
}

// Contour sombre autour de la silhouette (signature visuelle Habbo)
function outline(ctx, x0, y0, w, h) {
  const img = ctx.getImageData(x0, y0, w, h), d = img.data, out = new Uint8ClampedArray(d);
  const A = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : d[(y * w + x) * 4 + 3];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (A(x, y) > 0) continue;
    if (A(x - 1, y) || A(x + 1, y) || A(x, y - 1) || A(x, y + 1)) { const i = (y * w + x) * 4; out[i] = 24; out[i + 1] = 18; out[i + 2] = 22; out[i + 3] = 255; }
  }
  img.data.set(out); ctx.putImageData(img, x0, y0);
}

// Planche complète d'un look : canvas (FW·6) × (FH·2), pixels nets.
export function makeSheet(look) {
  const L = { ...DEFAULT_LOOK, ...look };
  const c = document.createElement('canvas'); c.width = FW * FRAMES.length; c.height = FH * VIEWS.length;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  VIEWS.forEach((v, vi) => FRAMES.forEach((f, fi) => {
    const x0 = fi * FW, y0 = vi * FH;
    // dessin sur une image vierge puis contour
    const tmp = document.createElement('canvas'); tmp.width = FW; tmp.height = FH;
    const t = tmp.getContext('2d', { willReadFrequently: true });
    drawFrame(t, 0, 1, L, v, f);
    outline(t, 0, 0, FW, FH);
    ctx.drawImage(tmp, x0, y0);
  }));
  return c;
}

export function lookKey(look) { const L = { ...DEFAULT_LOOK, ...look }; return Object.keys(DEFAULT_LOOK).map(k => L[k]).join('|'); }
