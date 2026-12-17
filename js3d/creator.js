// Éditeur de personnage façon Habbo : une ligne par partie, icône + flèches ◀ ▶ à gauche,
// couleur + flèches ◀ ▶ à droite, aperçu au centre (rotation, marche), pseudo.
import { makeFrame, DEFAULT_LOOK, SKIN, HAIR, CLOTH, HAIRSTYLES, TOPS, BOTTOMS, SHOES, HATS, BEARDS, FW, FH, FRAMES } from './habbo.js';

const $ = s => document.querySelector(s);
const cycle = (arr, cur, d) => arr[(arr.indexOf(cur) + d + arr.length) % arr.length];

// Lignes de l'éditeur : [titre, clé de la forme, options de forme, clé de couleur, palette, zone d'icône y0..y1]
function rowsFor(look) {
  const g = look.gender;
  return [
    ['Cheveux', 'hairStyle', Object.keys(HAIRSTYLES[g]), 'hair', HAIR, [0, 24]],
    [g === 'm' ? 'Barbe' : 'Visage', g === 'm' ? 'beard' : null, Object.keys(BEARDS), 'skin', SKIN, [8, 32]],
    ['Haut', 'top', Object.keys(TOPS), 'topColor', CLOTH, [28, 48]],
    ['Bas', 'bottom', g === 'm' ? ['jogging', 'jean', 'short'] : Object.keys(BOTTOMS), 'bottomColor', CLOTH, [44, 64]],
    ['Chaussures', 'shoes', Object.keys(SHOES), 'shoesColor', CLOTH, [58, 72]],
    ['Chapeau', 'hat', Object.keys(HATS), 'hatColor', CLOTH, [0, 20]]
  ];
}
const LABELS = { ...HAIRSTYLES.m, ...HAIRSTYLES.f, ...TOPS, ...BOTTOMS, ...SHOES, ...HATS, ...BEARDS };

export function openCreator({ look, name, first, onDone }) {
  const L = { ...DEFAULT_LOOK, ...look };
  let dir = 0, walk = false, t = 0, raf = 0;
  const root = $('#creator');
  root.hidden = false;
  $('#crname').value = name || '';
  $('#crclose').hidden = !!first;

  const prev = $('#crprev'), px = prev.getContext('2d');
  function drawPreview() {
    const view = dir < 2 ? 'front' : 'back', flip = dir === 1 || dir === 2;
    const fr = walk ? FRAMES[1 + Math.floor(t * 8) % 4] : 'idle';
    const f = makeFrame(L, view, fr);
    px.imageSmoothingEnabled = false; px.clearRect(0, 0, prev.width, prev.height);
    // ombre
    px.fillStyle = 'rgba(0,0,0,.18)'; px.beginPath(); px.ellipse(prev.width / 2, prev.height - 18, 46, 13, 0, 0, 7); px.fill();
    const s = Math.floor(Math.min(prev.width / FW, (prev.height - 10) / FH));
    px.save(); px.translate(prev.width / 2, prev.height - 10 - FH * s);
    if (flip) px.scale(-1, 1);
    px.drawImage(f, -FW * s / 2, 0, FW * s, FH * s); px.restore();
  }
  function icon(cv, y0, y1) {
    const f = makeFrame(L, 'front', 'idle'), x = cv.getContext('2d'), h = y1 - y0, s = Math.min(cv.width / FW, cv.height / h);
    x.imageSmoothingEnabled = false; x.clearRect(0, 0, cv.width, cv.height);
    x.drawImage(f, 0, y0, FW, h, (cv.width - FW * s) / 2, (cv.height - h * s) / 2, FW * s, h * s);
  }
  function build() {
    const box = $('#crrows'); box.innerHTML = '';
    for (const [title, shapeKey, shapes, colKey, pal, zone] of rowsFor(L)) {
      const row = document.createElement('div'); row.className = 'crrow';
      const shapeName = shapeKey ? (LABELS[L[shapeKey]] || L[shapeKey]) : '';
      row.innerHTML = `
        <div class="crpart">${shapeKey ? '<button class="tri l" data-s="-1">◀</button>' : '<span class="tri ghost"></span>'}<div class="cricon"><canvas width="64" height="64"></canvas><small>${title}${shapeName ? ' · ' + shapeName : ''}</small></div>${shapeKey ? '<button class="tri r" data-s="1">▶</button>' : '<span class="tri ghost"></span>'}</div>
        <div class="crcol"><button class="tri l" data-c="-1">◀</button><span class="sw" style="background:${pal[L[colKey]] || '#888'}"></span><button class="tri r" data-c="1">▶</button></div>`;
      icon(row.querySelector('canvas'), zone[0], zone[1]);
      row.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { L[shapeKey] = cycle(shapes, L[shapeKey], +b.dataset.s); if (shapeKey === 'hat' && L.hat !== 'aucun') { /* rien */ } build(); });
      row.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { L[colKey] = cycle(Object.keys(pal), L[colKey], +b.dataset.c); build(); });
      box.appendChild(row);
    }
    document.querySelectorAll('[data-gender]').forEach(b => b.classList.toggle('on', b.dataset.gender === L.gender));
    $('#crglasses').classList.toggle('on', !!L.glasses); $('#crchain').classList.toggle('on', !!L.chain);
    drawPreview();
  }
  document.querySelectorAll('[data-gender]').forEach(b => b.onclick = () => {
    if (L.gender === b.dataset.gender) return;
    L.gender = b.dataset.gender;
    if (!HAIRSTYLES[L.gender][L.hairStyle]) L.hairStyle = Object.keys(HAIRSTYLES[L.gender])[0];
    if (L.gender === 'f') L.beard = 'aucune';
    if (L.gender === 'm' && L.bottom === 'jupe') L.bottom = 'jean';
    build();
  });
  $('#crglasses').onclick = () => { L.glasses = !L.glasses; build(); };
  $('#crchain').onclick = () => { L.chain = !L.chain; build(); };
  $('#crrotl').onclick = () => { dir = (dir + 3) % 4; drawPreview(); };
  $('#crrotr').onclick = () => { dir = (dir + 1) % 4; drawPreview(); };
  $('#crwalk').onclick = () => { walk = !walk; $('#crwalk').classList.toggle('on', walk); };
  $('#crrandom').onclick = () => {
    const pick = o => { const k = Object.keys(o); return k[Math.floor(Math.random() * k.length)]; };
    Object.assign(L, { hairStyle: pick(HAIRSTYLES[L.gender]), hair: pick(HAIR), skin: pick(SKIN), top: pick(TOPS), topColor: pick(CLOTH), bottomColor: pick(CLOTH), shoesColor: pick(CLOTH) });
    build();
  };
  const loop = now => { t = now / 1000; if (walk) drawPreview(); raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);

  const close = () => { root.hidden = true; cancelAnimationFrame(raf); };
  $('#crclose').onclick = close;
  $('#crgo').onclick = () => {
    const n = $('#crname').value.trim();
    if (!/^[A-Za-z0-9._-]{3,16}$/.test(n)) { $('#crerr').textContent = 'Pseudo : 3 à 16 caractères (lettres, chiffres, . _ -)'; return; }
    $('#crerr').textContent = '';
    close();
    onDone({ ...L }, n);
  };
  build();
}
