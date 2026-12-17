// Définitions des pièces (données pures) + construction dans une scène Phaser.
// Ajouter une pièce = ajouter un objet dans ROOMS ; aucune logique à réécrire.
import { P, poly, shade, wallRect, wallPt, onWall, resetWall, rng, bake } from './paint.js';
import { FURNITURE } from './furniture.js';
import { depthOf, toScreen, TW, TH } from '../core/iso.js';
import { NavGrid } from '../core/pathfinding.js';

export const ROOMS = {
  lobby: {
    name: 'Civora Hotel — Lobby',
    w: 16, h: 14, wallH: 220,
    spawn: { x: 7, y: 11 },
    floor: { a: '#d6d1ce', b: '#c3bdbb', grout: '#a88d55' },
    carpet: { x0: 6.12, x1: 7.88, color: '#8e1525' },
    furniture: [
      { type: 'cafe_counter', x: 1, y: 1 },
      { type: 'shelf', x: 0, y: 4 },
      { type: 'cafe_table', x: 3, y: 4 }, { type: 'cafe_table', x: 2, y: 6 },
      { type: 'sofa', x: 2, y: 0, back: 'north' },
      { type: 'plant', x: 4, y: 0 }, { type: 'plant', x: 0, y: 0 },
      { type: 'stanchions', x: 5, y: 0 }, { type: 'stanchions', x: 8, y: 0 },
      { type: 'plant', x: 10, y: 0, size: 1.15 },
      { type: 'reception', x: 12, y: 2 },
      { type: 'plant', x: 15, y: 1 },
      { type: 'fountain', x: 9, y: 5 },
      { type: 'lamp', x: 5, y: 5 }, { type: 'lamp', x: 9, y: 9 }, { type: 'lamp', x: 3, y: 8 },
      { type: 'sofa', x: 1, y: 9, back: 'west', w: 1, d: 2 },
      { type: 'coffee_table', x: 2, y: 9, w: 1, d: 2 },
      { type: 'sofa', x: 3, y: 9, back: 'east', w: 1, d: 2 },
      { type: 'sofa3', x: 12, y: 9, back: 'north' },
      { type: 'coffee_table', x: 12, y: 10, w: 3, d: 1 },
      { type: 'sofa3', x: 12, y: 11, back: 'south' },
      { type: 'plant', x: 15, y: 8 }, { type: 'plant', x: 0, y: 12 }, { type: 'plant', x: 15, y: 13, size: .9 }
    ],
    npcs: [
      { id: 'yanis', name: 'Yanis', avatar: 'npc-gris-jean', x: 4, y: 2, facing: 'south', role: 'meet' },
      { id: 'lyes', name: 'Lyes', avatar: 'npc-beige', x: 0, y: 2, facing: 'east', role: 'cafe' },
      { id: 'marco', name: 'Marco · Réception', avatar: 'npc-groom', x: 13, y: 1, facing: 'south', role: 'parcel' },
      { id: 'ryan', name: 'Ryan', avatar: 'npc-blanc', x: 9, y: 10, facing: 'west', role: 'wander' }
    ],
    lights: [ // halos lumineux additifs (x, y, z, taille, couleur)
      [5.5, 5.5, 125, 1.2, 0xffd889], [9.5, 9.5, 125, 1.2, 0xffd889], [3.5, 8.5, 125, 1.2, 0xffd889],
      [10, 6, 30, 2.2, 0x58d6ff], [13.5, 0, 150, 2.6, 0xffc861], [1.6, 0, 160, 1.6, 0xff9a3c]
    ]
  }
};

// ---------- Sol et murs ----------
function paintShell(ctx, room) {
  const { w, h, wallH } = room;
  // Mur du fond droit (y = 0) et gauche (x = 0)
  for (const wall of ['R', 'L']) {
    const len = wall === 'R' ? w : h;
    wallRect(ctx, wall, 0, len, 0, wallH, wall === 'R' ? '#2a1f2b' : '#231a25');
    // soubassement en bois sombre + moulure dorée
    wallRect(ctx, wall, 0, len, 0, 46, wall === 'R' ? '#1b1419' : '#161015');
    wallRect(ctx, wall, 0, len, 44, 48, '#b8892f');
    wallRect(ctx, wall, 0, len, wallH - 10, wallH, '#3a2c3a');
    wallRect(ctx, wall, 0, len, wallH - 12, wallH - 9, '#b8892f');
  }
  // Baies vitrées sur la ville de nuit
  const windows = [['R', .5, 5.4], ['R', 8.6, 11.6], ['L', 6.2, 13.6]];
  for (const [wall, u0, u1] of windows) paintCityWindow(ctx, wall, u0, u1, 60, wallH - 22, room);
  // Panneau bois du café sur le mur gauche
  wallRect(ctx, 'L', .2, 5.9, 48, wallH - 14, '#3a2318');
  for (let u = .6; u < 5.9; u += .9) wallRect(ctx, 'L', u, u + .05, 48, wallH - 14, '#2a180f');
  // Ascenseur (aligné sur le tapis rouge)
  paintElevator(ctx, 6.15, 7.85, wallH);
  // Enseigne CIVORA HOTEL au-dessus de la réception
  paintHotelSign(ctx, 12.1, wallH);
  // Néon "Café"
  onWall(ctx, 'L', 4.9, 150);
  ctx.font = 'italic 700 40px Georgia, serif'; ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = '#ff8a2a'; ctx.shadowBlur = 18; ctx.fillStyle = '#ffd59a'; ctx.fillText('Café', 0, 0);
  ctx.shadowBlur = 0; resetWall(ctx);
  // Appliques murales
  for (const [wall, u] of [['R', 5.9], ['R', 8.1], ['R', 11.9], ['L', 6], ['L', 13.8]]) {
    const p = wallPt(wall, u, 132);
    const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 46); g.addColorStop(0, 'rgba(255,214,140,.55)'); g.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, 46, 0, 7); ctx.fill();
    ctx.fillStyle = '#d9a944'; ctx.fillRect(p.x - 3, p.y - 4, 6, 18); ctx.fillStyle = '#fff1c9'; ctx.fillRect(p.x - 5, p.y - 12, 10, 9);
  }
  // Sol en marbre
  const R = rng(42);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = (i + j) % 2 ? room.floor.a : room.floor.b;
    poly(ctx, [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], c, room.floor.grout, 1);
    // veinage
    ctx.strokeStyle = 'rgba(120,110,115,.22)'; ctx.lineWidth = 1;
    for (let k = 0; k < 2; k++) {
      const a = P(i + R(), j + R()), b = P(i + R(), j + R());
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo((a.x + b.x) / 2 + (R() - .5) * 20, (a.y + b.y) / 2, b.x, b.y); ctx.stroke();
    }
  }
  // reflet brillant du sol
  const c0 = P(0, 0), c1 = P(w, h);
  const gl = ctx.createLinearGradient(c0.x, c0.y, c1.x, c1.y);
  gl.addColorStop(0, 'rgba(255,240,220,.18)'); gl.addColorStop(.5, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(10,8,20,.22)');
  poly(ctx, [P(0, 0), P(w, 0), P(w, h), P(0, h)], gl);
  // Tapis rouge vers l'ascenseur
  const { x0, x1, color } = room.carpet;
  poly(ctx, [P(x0, 0), P(x1, 0), P(x1, h), P(x0, h)], color);
  poly(ctx, [P(x0 + .12, 0), P(x1 - .12, 0), P(x1 - .12, h), P(x0 + .12, h)], null, '#d9a944', 2);
  ctx.save(); ctx.globalAlpha = .18;
  for (let j = .5; j < h; j += 1) { const a = P((x0 + x1) / 2, j); ctx.fillStyle = '#ffcf6e'; ctx.beginPath(); ctx.ellipse(a.x, a.y, 10, 5, 0, 0, 7); ctx.fill(); }
  ctx.restore();
  // Tapis ronds sous les salons
  poly(ctx, [P(.8, 8.7), P(4.2, 8.7), P(4.2, 11.3), P(.8, 11.3)], '#5d1420', '#d9a944', 2);
  poly(ctx, [P(11.7, 8.7), P(15.3, 8.7), P(15.3, 12.3), P(11.7, 12.3)], '#5d1420', '#d9a944', 2);
  // Épaisseur du plancher (bord avant)
  poly(ctx, [P(0, h), P(w, h), P(w, h, -14), P(0, h, -14)], '#6e6460');
  poly(ctx, [P(w, 0), P(w, h), P(w, h, -14), P(w, 0, -14)], '#4f4744');
}

function paintCityWindow(ctx, wall, u0, u1, v0, v1, room) {
  // dégradé de ciel crépusculaire, plaqué sur le mur
  const steps = 14;
  const sky = ['#1a1033', '#2a1645', '#42205a', '#62296a', '#8a3570', '#b44a6e', '#d9696a', '#f08f66', '#f6ae6b'];
  for (let s = 0; s < steps; s++) {
    const t = s / steps, c = sky[Math.min(sky.length - 1, Math.floor((1 - t) * sky.length))];
    wallRect(ctx, wall, u0, u1, v0 + (v1 - v0) * t, v0 + (v1 - v0) * (t + 1 / steps) + .5, c);
  }
  // silhouettes d'immeubles avec fenêtres allumées
  const R = rng(Math.round(u0 * 100) + (wall === 'R' ? 1 : 2));
  let u = u0;
  while (u < u1) {
    const bw = .25 + R() * .45, bh = 30 + R() * (v1 - v0 - 40) * .85, ue = Math.min(u1, u + bw);
    wallRect(ctx, wall, u, ue, v0, v0 + bh, R() > .5 ? '#140c22' : '#1c1230');
    for (let k = 0; k < bh / 9; k++) for (let m = 0; m < 3; m++) {
      if (R() > .38) continue;
      const wu = u + (m + .5) * (ue - u) / 3, wv = v0 + 6 + k * 9;
      wallRect(ctx, wall, wu - .03, wu + .03, wv, wv + 4, R() > .3 ? '#ffd27a' : '#ff9ad0');
    }
    u = ue + .02;
  }
  // montants de la baie
  for (let m = u0; m <= u1 + .01; m += (u1 - u0) / Math.max(1, Math.round(u1 - u0))) wallRect(ctx, wall, m - .04, m + .04, v0, v1, '#120d14');
  wallRect(ctx, wall, u0 - .06, u1 + .06, v0 - 4, v0, '#b8892f');
  wallRect(ctx, wall, u0, u1, (v0 + v1) / 2 - 2, (v0 + v1) / 2 + 2, '#120d14');
}

function paintElevator(ctx, u0, u1, wallH) {
  wallRect(ctx, 'R', u0 - .14, u1 + .14, 0, 156, '#b8892f');
  wallRect(ctx, 'R', u0, u1, 0, 146, '#2b2124');
  const mid = (u0 + u1) / 2;
  for (const [a, b] of [[u0 + .04, mid - .02], [mid + .02, u1 - .04]]) {
    for (let s = 0; s < 10; s++) {
      const t = s / 10, c = shade('#d8b46a', .75 + .45 * Math.sin(t * Math.PI));
      wallRect(ctx, 'R', a + (b - a) * t, a + (b - a) * (t + .1) + .005, 2, 140, c);
    }
  }
  wallRect(ctx, 'R', mid - .02, mid + .02, 2, 140, '#6b4a14');
  // signalétique
  wallRect(ctx, 'R', mid - .25, mid + .25, 164, 176, '#0f3b22');
  onWall(ctx, 'R', mid - .2, 174); ctx.fillStyle = '#5dff9a'; ctx.font = '700 9px Inter, sans-serif'; ctx.fillText('▲ ASCENSEUR', 0, 0); resetWall(ctx);
}

function paintHotelSign(ctx, u, wallH) {
  onWall(ctx, 'R', u, 112);
  ctx.shadowColor = '#ffbf47'; ctx.shadowBlur = 20;
  // couronne
  ctx.fillStyle = '#ffd36b';
  ctx.beginPath(); ctx.moveTo(52, -62); ctx.lineTo(60, -86); ctx.lineTo(70, -70); ctx.lineTo(80, -92); ctx.lineTo(90, -70); ctx.lineTo(100, -86); ctx.lineTo(108, -62); ctx.closePath(); ctx.fill();
  ctx.fillRect(52, -60, 56, 6);
  ctx.font = '800 38px Georgia, serif'; ctx.fillText('CIVORA', 8, -12);
  ctx.font = '700 14px Georgia, serif'; ctx.fillText('— H O T E L —', 34, 10);
  ctx.shadowBlur = 0; resetWall(ctx);
}

// ---------- Construction ----------
export function buildRoom(scene, roomId, manifest) {
  const room = ROOMS[roomId];
  const nav = new NavGrid(room.w, room.h);
  const objects = [];

  // Coque : sol + murs dans une seule texture
  const minX = toScreen(0, room.h).x - 10, maxX = toScreen(room.w, 0).x + 10;
  const minY = toScreen(0, 0).y - room.wallH - 10, maxY = toScreen(room.w, room.h).y + 24;
  const shell = bake(scene, 'room:' + roomId + ':shell', { x: minX, y: minY, w: maxX - minX, h: maxY - minY }, ctx => paintShell(ctx, room));
  scene.add.image(shell.x, shell.y, shell.key).setOrigin(0).setDepth(-100000);

  // Mobilier
  room.furniture.forEach((f, idx) => {
    const def = FURNITURE[f.type];
    const w = f.w || def.w, d = f.d || def.d, item = { ...f, w, d };
    const art = manifest.furniture && manifest.furniture[f.type];
    let img;
    if (art && scene.textures.exists('furni:' + f.type)) {
      const a = toScreen(f.x + w, f.y + d);
      img = scene.add.image(a.x, a.y, 'furni:' + f.type).setOrigin(art.originX ?? .5, art.originY ?? 1);
    } else {
      const bx = toScreen(f.x, f.y + d).x - 40, ex = toScreen(f.x + w, f.y).x + 40;
      const by = toScreen(f.x, f.y).y - def.height - 40, ey = toScreen(f.x + w, f.y + d).y + 16;
      const b = bake(scene, 'room:' + roomId + ':f' + idx, { x: bx, y: by, w: ex - bx, h: ey - by }, ctx => def.draw(ctx, item));
      img = scene.add.image(b.x, b.y, b.key).setOrigin(0);
    }
    img.setDepth(depthOf(f.x + w - .5, f.y + d - .5, 5));
    nav.block(f.x, f.y, w, d);
    objects.push({ ...item, def, img });
  });

  // Halos lumineux
  if (!scene.textures.exists('fx:glow')) {
    const t = scene.textures.createCanvas('fx:glow', 128, 128), c = t.getContext();
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(.35, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128); t.refresh();
  }
  for (const [x, y, z, s, col] of room.lights) {
    const p = toScreen(x, y);
    const glow = scene.add.image(p.x, p.y - z, 'fx:glow').setScale(s).setTint(col).setAlpha(.55).setBlendMode(Phaser.BlendModes.ADD).setDepth(900000);
    scene.tweens.add({ targets: glow, alpha: .38, duration: 1800 + Math.random() * 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  // Jets d'eau de la fontaine
  const fountain = room.furniture.find(f => f.type === 'fountain');
  if (fountain) {
    if (!scene.textures.exists('fx:drop')) {
      const t = scene.textures.createCanvas('fx:drop', 8, 8), c = t.getContext();
      const g = c.createRadialGradient(4, 4, 0, 4, 4, 4); g.addColorStop(0, 'rgba(220,250,255,1)'); g.addColorStop(1, 'rgba(120,220,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, 8, 8); t.refresh();
    }
    const p = toScreen(fountain.x + 1, fountain.y + 1);
    const em = scene.add.particles(p.x, p.y - 92, 'fx:drop', {
      speedX: { min: -38, max: 38 }, speedY: { min: -120, max: -70 }, gravityY: 260,
      lifespan: 900, quantity: 2, frequency: 40, scale: { start: 1.1, end: .5 }, alpha: { start: .95, end: 0 }, blendMode: 'ADD'
    });
    em.setDepth(depthOf(fountain.x + 1.5, fountain.y + 1.5, 6));
  }

  return { room, nav, objects };
}
