// Apparence des personnages : recoloration à la volée d'une planche de base grâce à un masque
// (peau, cheveux/barbe, haut, bas). Une même planche donne des dizaines de personnages différents.
// Masque : niveaux de gris opaques — 60 = peau, 120 = cheveux, 180 = haut, 240 = bas.

export const SKIN = { porcelaine: '#f3d2bd', clair: '#e6b596', mat: '#c98e66', cuivre: '#a96c48', brun: '#7d4b31', ebene: '#53301f' };
export const HAIR = { noir: '#1a1414', brun: '#4a2c1c', chatain: '#7a4a2a', blond: '#d8b064', roux: '#a8452a', gris: '#9a9a9a', platine: '#e8e2d6' };
export const CLOTH = {
  noir: '#1e1e24', blanc: '#e8e6e2', gris: '#8a8d94', beige: '#c8b08a', kaki: '#6b6a45', marine: '#22345a',
  bleu: '#2f6fd0', ciel: '#7ec0ee', rouge: '#b3172a', bordeaux: '#6e1626', rose: '#ee7fb0', violet: '#6a3fa0',
  vert: '#2f7a4a', menthe: '#7fd6b4', jaune: '#f2c230', orange: '#e0762a', jean: '#3e5682'
};
export const BODIES = {
  'm-curly': { label: 'Homme — boucles dégradé', gender: 'homme', image: 'assets/avatars/base/m-curly.png', mask: 'assets/avatars/base/m-curly-mask.png' }
};
export const DEFAULT_LOOK = { body: 'm-curly', skin: 'mat', hair: 'noir', top: 'noir', bottom: 'noir' };

const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const base = {};

function pixels(scene, key) {
  const img = scene.textures.get(key).getSourceImage();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
  return x.getImageData(0, 0, img.width, img.height);
}

function prepare(scene, body) {
  if (base[body]) return base[body];
  const img = pixels(scene, 'body:' + body), mask = pixels(scene, 'mask:' + body);
  // luminance moyenne de la peau d'origine (référence pour changer le teint)
  let sum = 0, n = 0;
  for (let i = 0; i < mask.data.length; i += 4) if (Math.abs(mask.data[i] - 60) < 20 && img.data[i + 3] > 40) { sum += .3 * img.data[i] + .59 * img.data[i + 1] + .11 * img.data[i + 2]; n++; }
  return (base[body] = { img, mask, skinL: n ? sum / n : 150, w: img.width, h: img.height });
}

export function lookKey(look, res = 1) { return 'look:' + [look.body, look.skin, look.hair, look.top, look.bottom].join('-') + (res < 1 ? ':' + res : ''); }

// Crée (une fois) la texture recolorée et ses images, et renvoie sa clé.
// res < 1 : texture réduite (PNJ), pour économiser la mémoire sur mobile.
export function makeLook(scene, look, frameW, frameH, res = 1) {
  look = { ...DEFAULT_LOOK, ...look };
  const key = lookKey(look, res);
  if (scene.textures.exists(key)) return key;
  const B = prepare(scene, look.body);
  const out = new ImageData(new Uint8ClampedArray(B.img.data), B.w, B.h), d = out.data, m = B.mask.data;
  const skin = hex(SKIN[look.skin] || SKIN.mat), hair = hex(HAIR[look.hair] || HAIR.noir);
  const top = hex(CLOTH[look.top] || CLOTH.noir), bot = hex(CLOTH[look.bottom] || CLOTH.noir);
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) continue;
    const t = m[i];
    if (t < 30) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    if (t < 90) { // peau : on conserve le modelé (rapport de luminance)
      const f = (.3 * r + .59 * g + .11 * b) / B.skinL;
      d[i] = Math.min(255, skin[0] * f); d[i + 1] = Math.min(255, skin[1] * f); d[i + 2] = Math.min(255, skin[2] * f);
    } else { // cheveux, haut, bas : teinte + modelé d'origine
      const col = t < 150 ? hair : t < 210 ? top : bot;
      const v = Math.max(r, g, b) / 100;
      const f = v < .14 ? .2 : .3 + 1.05 * v;
      d[i] = Math.min(255, col[0] * f); d[i + 1] = Math.min(255, col[1] * f); d[i + 2] = Math.min(255, col[2] * f);
    }
  }
  const tw = Math.round(B.w * res), th = Math.round(B.h * res), fw = frameW * res, fh = frameH * res;
  const tex = scene.textures.createCanvas(key, tw, th);
  if (res < 1) {
    const tmp = document.createElement('canvas'); tmp.width = B.w; tmp.height = B.h; tmp.getContext('2d').putImageData(out, 0, 0);
    const c = tex.getContext(); c.imageSmoothingQuality = 'high'; c.drawImage(tmp, 0, 0, tw, th);
  } else tex.getContext().putImageData(out, 0, 0);
  // découpe en images numérotées (comme une spritesheet)
  const cols = Math.floor(B.w / frameW), rows = Math.floor(B.h / frameH);
  for (let r = 0, k = 0; r < rows; r++) for (let c = 0; c < cols; c++, k++) tex.add(k, 0, c * fw, r * fh, fw, fh);
  tex.refresh();
  return key;
}

// Petite image d'aperçu (dataURL) pour l'interface.
export function lookPreview(scene, look, frame, frameW, frameH, scale = .6) {
  const key = makeLook(scene, look, frameW, frameH);
  const src = scene.textures.get(key).getSourceImage();
  const cols = Math.floor(src.width / frameW);
  const c = document.createElement('canvas'); c.width = frameW * scale; c.height = frameH * scale;
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  x.drawImage(src, (frame % cols) * frameW, Math.floor(frame / cols) * frameH, frameW, frameH, 0, 0, c.width, c.height);
  return c.toDataURL();
}

// Visage (pour les bulles de chat et le profil)
const heads = {};
export function headIcon(scene, look, frameW, frameH, res = 1) {
  const key = makeLook(scene, look, frameW, frameH, res);
  if (heads[key]) return heads[key];
  const src = scene.textures.get(key).getSourceImage();
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  // tête : haut de l'image de face (cadre 180×270)
  const s = frameW / 180 * res;
  x.drawImage(src, 40 * s, 4 * s, 100 * s, 100 * s, 0, 0, 64, 64);
  return (heads[key] = c.toDataURL());
}
