// Armes et équipements du jeu (fictifs, usage RP).
// Les visuels sont dessinés en code pour l'instant ; une image dans manifest.weapons[id] les remplacera.
export const WEAPONS = {
  knife:   { name: 'Couteau de chasse', cat: 'Mêlée', price: 90, permit: false, desc: 'Arme blanche. Discret.' },
  bat:     { name: 'Batte de baseball', cat: 'Mêlée', price: 120, permit: false, desc: 'Le classique des quartiers chauds.' },
  baton:   { name: 'Matraque télescopique', cat: 'Mêlée', price: 180, permit: false, desc: 'Sécurité privée et police.' },
  taser:   { name: 'Taser', cat: 'Défense', price: 350, permit: true, desc: 'Neutralise sans blesser.' },
  pistol:  { name: 'Pistolet 9 mm', cat: 'Arme de poing', price: 900, permit: true, desc: 'Arme de poing standard.' },
  revolver:{ name: 'Revolver .357', cat: 'Arme de poing', price: 1400, permit: true, desc: 'Six coups, beaucoup de style.' },
  smg:     { name: 'Pistolet-mitrailleur', cat: 'Arme longue', price: 4200, permit: true, level: 5, desc: 'Réservé aux citoyens niveau 5+.' },
  shotgun: { name: 'Fusil à pompe', cat: 'Arme longue', price: 3200, permit: true, level: 4, desc: 'Courte portée, gros impact.' },
  vest:    { name: 'Gilet pare-balles', cat: 'Protection', price: 600, permit: false, equip: false, desc: 'Protection (utile quand le combat arrivera).' }
};
export const PERMIT_PRICE = 500;

const METAL = '#2b2d33', METAL_L = '#5b5f69', GRIP = '#4a2f1f', HI = 'rgba(255,255,255,.35)';

// Dessine l'arme orientée vers la droite, centrée sur (0,0), dans une boîte ~56×24 à l'échelle 1.
export function drawWeapon(ctx, kind, s = 1) {
  ctx.save(); ctx.scale(s, s); ctx.lineJoin = 'round';
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const poly = (pts, c) => { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); };
  ctx.strokeStyle = '#0d0e11'; ctx.lineWidth = 1.5;
  switch (kind) {
    case 'pistol':
      poly([-14, -7, 16, -7, 16, -1, -14, -1], METAL); poly([-12, -1, -2, -1, -5, 11, -14, 11], GRIP); R(-14, -7, 30, 2, METAL_L); R(-3, -1, 5, 4, METAL); break;
    case 'revolver':
      R(-2, -6, 22, 4, METAL_L); poly([-10, -8, 0, -8, 2, 2, -10, 2], METAL); ctx.fillStyle = METAL_L; ctx.beginPath(); ctx.arc(-4, -3, 4.5, 0, 7); ctx.fill(); poly([-12, 0, -3, 0, -7, 12, -15, 10], GRIP); break;
    case 'shotgun':
      R(-26, -5, 52, 4, METAL); R(-6, -1, 24, 4, '#6b4a2c'); poly([-26, -5, -12, -5, -14, 6, -30, 8], '#6b4a2c'); R(-26, -6, 52, 1.5, METAL_L); break;
    case 'smg':
      poly([-14, -7, 18, -7, 18, 0, -14, 0], METAL); R(18, -5, 8, 2, METAL_L); poly([-4, 0, 2, 0, 1, 14, -4, 14], METAL); poly([-14, 0, -8, 0, -12, 9, -18, 8], METAL); R(-24, -5, 10, 3, METAL); break;
    case 'taser':
      poly([-12, -6, 12, -6, 14, 0, -12, 0], '#f2c230'); R(10, -5, 6, 4, '#222'); poly([-10, 0, -2, 0, -4, 11, -12, 11], '#222'); break;
    case 'knife':
      poly([-4, -3, 22, -2, 12, 3, -4, 3], '#d9dde3'); R(-6, -5, 3, 10, METAL); R(-18, -2.5, 12, 5.5, GRIP); poly([-4, -3, 22, -2, 21, -1.5, -4, -2], HI); break;
    case 'bat':
      ctx.save(); ctx.rotate(-0.12); poly([-28, -2, -10, -3, 26, -6, 28, 0, 26, 6, -10, 3, -28, 2], '#c99a5a'); R(-30, -3, 4, 6, '#7a5530'); poly([-10, -3, 26, -6, 26, -4, -10, -2], HI); ctx.restore(); break;
    case 'baton':
      R(-22, -2, 44, 4, METAL); R(-22, -3, 14, 6, '#111'); R(-6, -2, 28, 1.2, METAL_L); break;
    case 'vest':
      poly([-12, -12, -5, -14, 0, -9, 5, -14, 12, -12, 12, 12, -12, 12], '#3b4a3a'); R(-10, -2, 20, 3, '#2a352a'); R(-10, 5, 20, 3, '#2a352a'); break;
  }
  ctx.restore();
}

// Icône PNG (dataURL) pour l'interface.
const iconCache = {};
export function weaponIcon(kind, size = 64) {
  if (iconCache[kind]) return iconCache[kind];
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const x = c.getContext('2d'); x.translate(size / 2, size / 2); drawWeapon(x, kind, size / 64);
  return (iconCache[kind] = c.toDataURL());
}

// Texture Phaser pour l'arme tenue en main (et sa version miroir).
export function ensureWeaponTexture(scene, kind) {
  for (const flip of [false, true]) {
    const key = 'weapon:' + kind + (flip ? ':l' : '');
    if (scene.textures.exists(key)) continue;
    const t = scene.textures.createCanvas(key, 64, 32), c = t.getContext();
    c.translate(32, 16); if (flip) c.scale(-1, 1);
    // liseré clair pour rester lisible sur des vêtements sombres
    c.shadowColor = 'rgba(255,240,210,.95)'; c.shadowBlur = 3; drawWeapon(c, kind, .9); c.shadowBlur = 0; drawWeapon(c, kind, .9); t.refresh();
  }
}
