// Interface (DOM au-dessus du jeu) : profil, monnaies, menu, chat façon Habbo, minimap façon GTA, carte,
// création de personnage, panneaux (boutique, inventaire, immobilier, armurerie, concession, garage…).
import { state, save, quests, xpForLevel, rankName, PROPERTY_TYPES, uid } from '../core/state.js';
import { FURNITURE } from '../world/furniture.js';
import { FLOORS, WALLS } from '../world/rooms.js';
import { WEAPONS, PERMIT_PRICE, weaponIcon } from '../world/weapons.js';
import { VEHICLES, CAR_COLORS, drawVehicle } from '../world/vehicles.js';
import { SKIN, HAIR, CLOTH, DEFAULT_LOOK, lookPreview, headIcon, lookKey } from '../world/looks.js';
import { W, H, BUILDINGS, MINI, isRoadTile, DISTRICT_LABELS } from '../world/world.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n).toLocaleString('fr-FR');
const priceTag = d => d.gems ? '💎 ' + d.gems : (d.price ? '🪙 ' + fmt(d.price) + ' C$' : 'Gratuit');

// Meubles offerts à l'achat d'un bien (coordonnées relatives au logement)
const STARTER = {
  appart: [{ type: 'sofa', x: 2, y: 1, rot: 0 }, { type: 'coffee_table', x: 2, y: 3, rot: 0 }, { type: 'bed', x: 8, y: 1, rot: 0 }, { type: 'kitchen', x: 1, y: 7, rot: 0 }],
  loft: [{ type: 'sofa3', x: 3, y: 2, rot: 0 }, { type: 'rug', x: 3, y: 3, rot: 1 }, { type: 'tv', x: 3, y: 6, rot: 2 }, { type: 'bed', x: 10, y: 1, rot: 0 }, { type: 'kitchen', x: 1, y: 8, rot: 0 }],
  maison: [{ type: 'grass', x: 8, y: 6, rot: 0 }, { type: 'palm', x: 10, y: 8, rot: 0 }, { type: 'sofa3', x: 2, y: 2, rot: 0 }, { type: 'bed', x: 7, y: 1, rot: 0 }, { type: 'kitchen', x: 1, y: 8, rot: 0 }],
  villa: [{ type: 'pool', x: 8, y: 6, rot: 0 }, { type: 'lounger', x: 7, y: 6, rot: 0 }, { type: 'palm', x: 12, y: 9, rot: 0 }, { type: 'sofa3', x: 2, y: 2, rot: 0 }, { type: 'tv', x: 2, y: 5, rot: 2 }, { type: 'bed', x: 9, y: 1, rot: 0 }]
};
// Points d'intérêt (minimap + carte)
const POI = [
  { id: 'hotel', icon: '🏨', label: 'Civora Hotel', color: '#ffbf47' },
  { id: 'gunshop', icon: '🔫', label: 'Armurerie Le Calibre', color: '#ff4a5a' },
  { id: 'dealer', icon: '🚗', label: 'Civora Motors', color: '#4a8aff' },
  { id: 'realty', icon: '🏠', label: 'Agence immobilière', color: '#ffd34a' },
  { id: 'club', icon: '🎶', label: 'Club Velours', color: '#ff5fa8' }
];
const STYLE_COL = { hotel: '#3a2a3a', gun: '#7a3b2e', realty: '#7fb6d6', dealer: '#dfe6ee', rose: '#f3a9c4', menthe: '#9fe3c9', lilas: '#c9b6f2', peche: '#ffc9a3', blanc: '#f4f1ea', ciel: '#9fd3f2', corail: '#ff9a8a', residence: '#d8c7a8', shop: '#5a6b7a', jaune: '#ffe08a', entrepot: '#8a929c', entrepot2: '#4f6f8f', verre: '#3f7fb8', verre2: '#2f9a9a', verre3: '#2a3140', villa: '#f7f5f0' };

export function createHUD() {
  let scene = null, manifest = null, nearby = null, furniSel = null, panelArg = null, selActor = null;
  const bubbles = [];
  let bubbleClock = 0, mapClock = 0, gpsClock = 0, gpsPath = null;

  const ui = {
    toast(msg) {
      const el = $('#toast'); el.textContent = msg; el.classList.add('show');
      clearTimeout(ui._t); ui._t = setTimeout(() => el.classList.remove('show'), 2600);
    },
    loading(v) {
      const el = $('#loader'); if (!el) return;
      $('#loaderbar').style.width = Math.round(v * 100) + '%';
      if (v >= 1) setTimeout(() => el.classList.add('done'), 250);
    },
    onSceneReady(s) {
      scene = s; manifest = s.manifest; nearby = null; furniSel = null;
      for (const id of ['#furnimenu', '#placebar', '#ctxaction', '#drivebar', '#actorcard']) $(id).hidden = true;
      buildMapImage();
      ui.refresh();
      if (!state.created) openCreator(true);
    },
    locationChanged(info) {
      $('#roomname').textContent = info.name + (info.safe ? ' · zone sécurisée' : '');
      $('#homebtn').hidden = !info.editable;
      if (!info.editable && $('#sheet').dataset.panel === 'home') closePanel();
    },
    refresh() {
      $('#pname').textContent = state.nickname;
      $('#plevel').textContent = 'Niv. ' + state.level;
      $('#pxp').style.width = Math.min(100, state.xp / xpForLevel(state.level) * 100) + '%';
      $('#prank').textContent = rankName(state.level) + ' · ' + state.xp + '/' + xpForLevel(state.level) + ' XP';
      $('#coins').textContent = fmt(state.money);
      $('#gems').textContent = fmt(state.gems);
      const pending = quests.filter(q => !q.done()).length;
      const b = $('#questbadge'); b.textContent = pending; b.hidden = !pending;
      $('#hpbar').style.width = Math.max(0, state.hp) + '%';
      $('#armorbar').style.width = state.weapons.includes('vest') ? '100%' : '0%';
      if (scene) $('#portrait').src = headIcon(scene, state.look || DEFAULT_LOOK, scene.humanDef.frameWidth, scene.humanDef.frameHeight);
      const sheet = $('#sheet');
      if (sheet.classList.contains('open') && ['catalog', 'inventory', 'gunshop', 'realty', 'home', 'cars', 'garage', 'plot'].includes(sheet.dataset.panel)) {
        const top = $('#sheetbody').scrollTop; openPanel(sheet.dataset.panel, panelArg); $('#sheetbody').scrollTop = top;
      }
    },
    setNearby(npc) {
      if (npc === nearby) return; nearby = npc;
      const btn = $('#ctxaction');
      if (npc) { btn.textContent = '💬 Parler à ' + npc.name.replace(/ ·.*/, ''); btn.hidden = false; } else btn.hidden = true;
    },
    // ---------- Chat façon Habbo : les bulles s'empilent en haut et remontent ----------
    chatBubble(actor, text, kind = 'say') {
      if (!scene) return;
      const layer = $('#chatlayer');
      const el = document.createElement('div');
      el.className = 'hb ' + kind + (actor === scene.player ? ' mine' : '');
      const head = headIcon(scene, actor.look, scene.humanDef.frameWidth, scene.humanDef.frameHeight, actor.res || 1);
      const name = actor.name.replace(/ ·.*/, '');
      el.innerHTML = `<img src="${head}" alt=""><span>${kind === 'say' || kind === 'emote' ? '<b>' + esc(name) + ' :</b> ' : ''}${esc(text)}</span>`;
      layer.appendChild(el);
      const pos = scene.worldToCss(actor.x, actor.y);
      const bw = el.offsetWidth;
      const x = Math.max(8, Math.min(innerWidth - bw - 8, pos.x - bw / 2));
      const line = el.offsetHeight + 5;
      for (const b of bubbles) { b.y -= line; b.el.style.transform = `translate(${b.x}px, ${b.y}px)`; }
      const y = Math.max(110, Math.min(innerHeight * .34, pos.y - actor.height * scene.cameras.main.zoom / scene.dpr - 34));
      const b = { el, x, y, line };
      el.style.transform = `translate(${x}px, ${y + 14}px)`; el.style.opacity = '0';
      requestAnimationFrame(() => { el.style.transform = `translate(${x}px, ${y}px)`; el.style.opacity = '1'; });
      bubbles.push(b); bubbleClock = 0;
      if (actor === scene.player) { state.chat.push({ name, msg: text }); state.chat = state.chat.slice(-30); save(); }
    },
    tick(dt) {
      bubbleClock += dt;
      if (bubbleClock > 3.6 && bubbles.length) {
        bubbleClock = 0;
        for (const b of bubbles) { b.y -= b.line; b.el.style.transform = `translate(${b.x}px, ${b.y}px)`; }
      }
      while (bubbles.length && bubbles[0].y < 64) { const b = bubbles.shift(); b.el.style.opacity = '0'; setTimeout(() => b.el.remove(), 300); }
      mapClock += dt; if (mapClock > .1) { mapClock = 0; drawMinimap(); }
      gpsClock += dt; if (gpsClock > 1.2) { gpsClock = 0; updateGps(); }
    },
    // Fiche d'un personnage touché (nom, devise ou rôle, actions)
    actorCard(a) {
      selActor = a;
      const isMe = a === scene.player;
      $('#acimg').src = headIcon(scene, a.look, scene.humanDef.frameWidth, scene.humanDef.frameHeight, a.res || 1);
      $('#acname').textContent = (isMe ? '♛ ' : '') + a.name.replace(/ ·.*/, '');
      const role = a.name.includes('·') ? a.name.split('·')[1].trim() : '';
      $('#acsub').textContent = isMe ? (state.motto ? '« ' + state.motto + ' »' : (state.identity.first + ' ' + state.identity.last)) : (role || 'Habitant de Civora Beach');
      $('#acbtns').innerHTML = isMe ? '<button data-ac="me">👕 Personnage</button><button data-ac="emotes">🎭 Actions</button>' : '<button data-ac="talk">💬 Parler</button>';
      $('#actorcard').hidden = false;
      clearTimeout(ui._ac); ui._ac = setTimeout(() => { $('#actorcard').hidden = true; }, 7000);
    },
    openPanel(name, arg) { openPanel(name, arg); },
    closePanel() { closePanel(); },
    furniMenu(o) { furniSel = o; $('#fmname').textContent = o.def.label; $('#fmsit').hidden = !o.def.seat; $('#furnimenu').hidden = false; },
    placingBar(pl, def) {
      const bar = $('#placebar');
      if (!pl) { bar.hidden = true; return; }
      $('#furnimenu').hidden = true; $('#pbname').textContent = def.label; $('#pbok').disabled = !pl.valid; bar.hidden = false; closePanel();
    },
    driveBar(v, def) {
      const bar = $('#drivebar');
      if (!v) { bar.hidden = true; return; }
      $('#dbname').textContent = def.name; bar.hidden = false; closePanel();
    }
  };

  // ---------- Minimap façon GTA ----------
  const MS = 4;
  let mapImg = null;
  const mapPt = (x, y) => ({ x: (x - y) * MS + H * MS, y: (x + y) * MS / 2 });
  function buildMapImage() {
    const c = document.createElement('canvas'); c.width = (W + H) * MS; c.height = (W + H) * MS / 2;
    const x = c.getContext('2d'), g = scene.world.ground;
    const dia = (i, j, col) => { const a = mapPt(i, j), b = mapPt(i + 1, j), d = mapPt(i + 1, j + 1), e = mapPt(i, j + 1); x.fillStyle = col; x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.lineTo(d.x, d.y); x.lineTo(e.x, e.y); x.closePath(); x.fill(); };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) dia(i, j, MINI[g[j * W + i]] || '#d9d2c4');
    for (const b of scene.world.buildings) {
      const pts = [mapPt(b.x, b.y), mapPt(b.x + b.w, b.y), mapPt(b.x + b.w, b.y + b.d), mapPt(b.x, b.y + b.d)];
      x.fillStyle = STYLE_COL[b.style] || '#cfc8c0'; x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 1;
      x.beginPath(); x.moveTo(pts[0].x, pts[0].y); for (const p of pts.slice(1)) x.lineTo(p.x, p.y); x.closePath(); x.fill(); x.stroke();
    }
    mapImg = c;
  }
  const doorOut = b => b.door ? (b.door.side === 'south' ? { x: b.door.at, y: b.y + b.d } : { x: b.x + b.w, y: b.door.at }) : (b.trigger || { x: (b.x + b.w / 2) | 0, y: b.y + b.d });
  function poiList() {
    const list = [];
    for (const p of POI) { const b = BUILDINGS.find(x => x.id === p.id); if (b) list.push({ ...p, x: b.x + b.w / 2, y: b.y + b.d / 2, target: doorOut(b) }); }
    for (const pr of state.properties) { const b = BUILDINGS.find(x => x.plot === pr.type); if (b) list.push({ id: b.id, icon: '🏡', label: PROPERTY_TYPES[pr.type].name, color: '#4ccb7a', x: b.x + b.w / 2, y: b.y + b.d / 2, target: doorOut(b) }); }
    for (const b of BUILDINGS) if (b.poi === 'bank') list.push({ id: 'bank', icon: '🏦', label: 'Civora Bank (bientôt)', color: '#7fd3ff', x: b.x + b.w / 2, y: b.y + b.d / 2, target: { x: (b.x + b.w / 2) | 0, y: b.y + b.d } });
    list.push({ id: 'beach', icon: '⛱️', label: 'Plage', color: '#3fe0e8', x: 106, y: 30, target: { x: 105, y: 31 } });
    list.push({ id: 'port', icon: '⚓', label: 'Port de Civora', color: '#8a929c', x: 14, y: 100, target: { x: 12, y: 100 } });
    list.push({ id: 'havane', icon: '🎺', label: 'Petite Havane', color: '#ff7a3c', x: 19, y: 33, target: { x: 19, y: 33 } });
    return list;
  }
  function drawMinimap() {
    if (!scene || !mapImg) return;
    const cv = $('#minimap'), ctx = cv.getContext('2d'), S = cv.width, dpr = S / (cv.clientWidth || S / 2);
    const pl = scene.player, pc = mapPt(pl.x, pl.y), z = 1.9 * dpr;
    ctx.save(); ctx.fillStyle = '#1b7fa3'; ctx.fillRect(0, 0, S, S);
    ctx.translate(S / 2, S / 2); ctx.scale(z, z); ctx.translate(-pc.x, -pc.y);
    ctx.drawImage(mapImg, 0, 0);
    if (gpsPath && gpsPath.length) {
      ctx.strokeStyle = '#b04cff'; ctx.lineWidth = 3.4 / z * dpr; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.beginPath(); const p0 = mapPt(pl.x, pl.y); ctx.moveTo(p0.x, p0.y);
      for (const t of gpsPath) { const p = mapPt(t.x + .5, t.y + .5); ctx.lineTo(p.x, p.y); } ctx.stroke();
    }
    for (const v of scene.traffic) { const p = mapPt(v.x, v.y); ctx.fillStyle = '#ffffff'; ctx.fillRect(p.x - 1.5, p.y - 1, 3, 2); }
    for (const v of scene.vehicles) { const p = mapPt(v.x, v.y); ctx.fillStyle = '#4ccb7a'; ctx.fillRect(p.x - 2, p.y - 1.5, 4, 3); }
    ctx.restore();
    const toMini = (x, y) => { const p = mapPt(x, y); return { x: S / 2 + (p.x - pc.x) * z, y: S / 2 + (p.y - pc.y) * z }; };
    ctx.font = `${12 * dpr}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const p of poiList()) {
      let m = toMini(p.x, p.y);
      const r = S / 2 - 12 * dpr, dx = m.x - S / 2, dy = m.y - S / 2, d = Math.hypot(dx, dy);
      if (d > r) m = { x: S / 2 + dx / d * r, y: S / 2 + dy / d * r };
      ctx.fillStyle = 'rgba(10,12,18,.78)'; ctx.beginPath(); ctx.arc(m.x, m.y, 9 * dpr, 0, 7); ctx.fill();
      ctx.strokeStyle = p.color; ctx.lineWidth = 1.5 * dpr; ctx.stroke();
      ctx.fillText(p.icon, m.x, m.y + dpr);
    }
    if (scene.waypoint) { const m = toMini(scene.waypoint.x + .5, scene.waypoint.y + .5); ctx.fillStyle = '#b04cff'; ctx.beginPath(); ctx.arc(m.x, m.y, 5 * dpr, 0, 7); ctx.fill(); }
    const car = scene.driving;
    const ang = car ? { xp: Math.atan2(1, 2), xn: Math.atan2(-1, -2), yp: Math.atan2(1, -2), yn: Math.atan2(-1, 2) }[car.dir] : ({ south: Math.PI / 2, north: -Math.PI / 2, east: 0, west: Math.PI }[pl.facing] ?? 0);
    ctx.save(); ctx.translate(S / 2, S / 2); ctx.rotate(ang);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 2 * dpr;
    ctx.beginPath(); ctx.moveTo(9 * dpr, 0); ctx.lineTo(-6 * dpr, -6 * dpr); ctx.lineTo(-3 * dpr, 0); ctx.lineTo(-6 * dpr, 6 * dpr); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();
  }
  function updateGps() {
    if (!scene || !scene.waypoint) { gpsPath = null; return; }
    const pl = scene.player, wp = scene.waypoint;
    if (Math.hypot(pl.tileX - wp.x, pl.tileY - wp.y) < 1.5) { scene.waypoint = null; gpsPath = null; ui.toast('Destination atteinte 📍'); return; }
    if (scene.driving) {
      let best = null, bd = 1e9;
      for (let j = wp.y - 6; j <= wp.y + 6; j++) for (let i = wp.x - 6; i <= wp.x + 6; i++) if (isRoadTile(i, j)) { const d = Math.hypot(i - wp.x, j - wp.y); if (d < bd) { bd = d; best = { x: i, y: j }; } }
      gpsPath = best && scene.roadNav.findPath(scene.driving.tileX, scene.driving.tileY, best.x, best.y, 'car:' + scene.driving.id, true);
    } else gpsPath = scene.nav.findPath(pl.tileX, pl.tileY, wp.x, wp.y, 'player');
  }
  function setWaypoint(t, label) { if (!scene) return; scene.waypoint = { x: t.x, y: t.y }; gpsClock = 99; ui.toast('📍 Itinéraire : ' + label); }

  function openBigMap() {
    if (!mapImg || !scene) return;
    const ov = $('#bigmap'), cv = $('#bigmapcv'), ctx = cv.getContext('2d');
    const s = Math.min(innerWidth * .94 / mapImg.width, innerHeight * .72 / mapImg.height);
    cv.width = mapImg.width * s * 2; cv.height = mapImg.height * s * 2; cv.style.width = mapImg.width * s + 'px'; cv.style.height = mapImg.height * s + 'px';
    ctx.setTransform(s * 2, 0, 0, s * 2, 0, 0); ctx.drawImage(mapImg, 0, 0);
    const pins = $('#bigmappins'); pins.innerHTML = ''; pins.style.width = cv.style.width; pins.style.height = cv.style.height;
    const add = (x, y, html, cls, cb) => { const p = mapPt(x, y), el = document.createElement('button'); el.className = 'pin ' + (cls || ''); el.style.left = p.x * s + 'px'; el.style.top = p.y * s + 'px'; el.innerHTML = html; if (cb) el.onclick = cb; pins.appendChild(el); };
    for (const p of poiList()) add(p.x, p.y, `<i>${p.icon}</i><span>${esc(p.label)}</span>`, '', () => { setWaypoint(p.target, p.label); ov.hidden = true; });
    for (const d of DISTRICT_LABELS) { const p = mapPt(d.x, d.y), el = document.createElement('div'); el.className = 'dlabel'; el.style.left = p.x * s + 'px'; el.style.top = p.y * s + 'px'; el.textContent = d.name; pins.appendChild(el); }
    add(scene.player.x, scene.player.y, '<i>📍</i><span>Toi</span>', 'me');
    ov.hidden = false;
  }

  // ---------- Création de personnage ----------
  let draft = null, prevTimer = null, prevDir = 0, prevFrame = 0;
  function openCreator(first) {
    if (!scene) return;
    draft = { ...DEFAULT_LOOK, ...(state.look || {}) };
    $('#crtitle').textContent = first ? 'Crée ton personnage' : 'Mon personnage';
    $('#crgo').textContent = first ? 'Entrer dans Civora Beach' : 'Enregistrer';
    $('#crclose').hidden = first;
    $('#crname').value = state.created ? state.nickname : '';
    $('#crmotto').value = state.motto || '';
    $('#crfirst').value = state.identity.first || ''; $('#crlast').value = state.identity.last || ''; $('#crbirth').value = state.identity.birth || '';
    $('#crerr').textContent = '';
    const sw = (group, pal, cur) => Object.entries(pal).map(([k, c]) => `<button class="swb ${cur === k ? 'on' : ''}" data-cr="${group}:${k}" title="${k}" style="background:${c}"></button>`).join('');
    $('#crskin').innerHTML = sw('skin', SKIN, draft.skin);
    $('#crhair').innerHTML = sw('hair', HAIR, draft.hair);
    $('#crtop').innerHTML = sw('top', CLOTH, draft.top);
    $('#crbottom').innerHTML = sw('bottom', CLOTH, draft.bottom);
    $('#creator').hidden = false;
    prevDir = 0; drawCreator();
    clearInterval(prevTimer); prevTimer = setInterval(() => { prevFrame = (prevFrame + 1) % 8; if ($('#crwalk').checked) drawCreator(); }, 95);
  }
  function drawCreator() {
    if (!scene || !draft) return;
    const def = scene.humanDef, dirs = ['south', 'east', 'north', 'west'];
    const anim = def.animations['walk_' + dirs[prevDir]];
    const frame = $('#crwalk').checked && anim ? anim.frames[prevFrame] : def.directions[dirs[prevDir]];
    $('#crprev').src = lookPreview(scene, draft, frame, def.frameWidth, def.frameHeight, 1);
    // une seule texture d'essai à la fois (sinon chaque couleur testée restait en mémoire)
    const k = lookKey({ ...DEFAULT_LOOK, ...draft });
    if (lastDraft && lastDraft !== k && lastDraft !== scene.player.texKey && scene.textures.exists(lastDraft)) scene.textures.remove(lastDraft);
    lastDraft = k;
  }
  let lastDraft = null;
  function closeCreator(saveIt) {
    clearInterval(prevTimer);
    if (saveIt) {
      // validation façon Habbo : pseudo 3-16 caractères (lettres, chiffres, . _ -), identité RP complète
      const nick = $('#crname').value.trim(), first = $('#crfirst').value.trim(), last = $('#crlast').value.trim(), birth = $('#crbirth').value;
      const err = !/^[A-Za-z0-9._\-]{3,16}$/.test(nick) ? 'Pseudo : 3 à 16 caractères (lettres, chiffres, . _ -), sans espace.'
        : !/^[\p{L} '\-]{2,20}$/u.test(first) ? 'Prénom RP : 2 à 20 lettres.'
        : !/^[\p{L} '\-]{2,20}$/u.test(last) ? 'Nom RP : 2 à 20 lettres.'
        : !birth ? 'Choisis une date de naissance RP.' : '';
      if (err) { $('#crerr').textContent = err; prevTimer = setInterval(() => { prevFrame = (prevFrame + 1) % 8; if ($('#crwalk').checked) drawCreator(); }, 95); return; }
      state.identity = { first, last, birth }; state.motto = $('#crmotto').value.trim().slice(0, 40);
      state.look = { ...draft }; state.created = true;
      state.nickname = nick;
      save(); scene.setLook(state.look); scene.setNickname(state.nickname); ui.refresh();
      ui.toast('Bienvenue à Civora Beach, ' + state.nickname + ' !');
    }
    $('#creator').hidden = true;
  }

  // ---------- Panneaux ----------
  const ownedPlot = type => state.properties.find(p => p.type === type);
  const panels = {
    quests: () => ['Quêtes', quests.map(q => `<div class="card ${q.done() ? 'done' : ''}"><div class="ct">${q.done() ? '✅' : '📜'} ${esc(q.name)}</div><div class="cd">${esc(q.desc)}</div><div class="cr">${esc(q.reward)}</div></div>`).join('')],
    shop: () => ['Boutique', `<div class="tabs"><button class="chip" data-open="catalog">🛋️ Mobilier</button><button class="chip" data-open="realty">🏠 Immobilier</button><button class="chip" data-open="cars">🚗 Véhicules</button></div><p class="note">Vêtements : gratuits et modifiables à tout moment dans « Mon personnage ». Armes : à l’armurerie Le Calibre (🔫 sur la carte). Monnaie du jeu uniquement, aucun paiement réel.</p><button class="btn wide" data-creator="1">👕 Mon personnage</button>`],
    catalog: () => {
      const cats = {};
      for (const [k, d] of Object.entries(FURNITURE)) if (d.cat) (cats[d.cat] = cats[d.cat] || []).push([k, d]);
      return ['Catalogue de mobilier', `<p class="note">${scene?.plotB ? 'Tu es chez toi : le meuble acheté se pose tout de suite.' : 'Les meubles achetés vont dans ton inventaire. Entre dans un de tes logements pour les poser.'}</p>` +
        Object.entries(cats).map(([c, list]) => `<div class="sub">${esc(c)}</div>` + list.map(([k, d]) => `<div class="card row"><div class="fico">${furniIcon(d)}</div><div class="grow"><div class="ct">${esc(d.label)}</div><div class="cd">${d.w}×${d.d} · ${priceTag(d)}${d.seat ? ' · on peut s’asseoir' : ''}</div></div><button class="btn" data-buy-furni="${k}">${d.price || d.gems ? 'Acheter' : 'Prendre'}</button></div>`).join('')).join('')];
    },
    inventory: () => {
      const counts = {};
      for (const f of state.furniInv) (counts[f.type] = counts[f.type] || []).push(f);
      const editable = !!scene?.plotB;
      return ['Inventaire',
        '<div class="sub">Meubles à poser</div>' + (Object.keys(counts).length ? Object.entries(counts).map(([t, list]) => `<div class="card row"><div class="fico">${furniIcon(FURNITURE[t])}</div><div class="grow"><div class="ct">${esc(FURNITURE[t].label)} <span class="qty">×${list.length}</span></div></div>${editable ? `<button class="btn" data-place="${list[0].uid}">Poser</button>` : ''}</div>`).join('') + (editable ? '' : '<p class="note">Entre dans un de tes logements pour poser tes meubles.</p>') : '<p class="note">Aucun meuble en attente.</p>') +
        '<div class="sub">Armes</div>' + (state.weapons.length ? state.weapons.map(k => { const w = WEAPONS[k], on = state.equipped === k; return `<div class="card row"><img class="wico" src="${weaponIcon(k)}"><div class="grow"><div class="ct">${esc(w.name)}</div><div class="cd">${esc(w.cat)}</div></div>${w.equip === false ? '<span class="tag">Porté</span>' : `<button class="btn ${on ? 'ghost' : ''}" data-equip="${k}">${on ? 'Ranger' : 'Équiper'}</button>`}</div>`; }).join('') : '<p class="note">Aucune arme.</p>') +
        (state.permit ? '<div class="card"><div class="ct">🪪 Permis de port d’arme</div><div class="cd">Valide</div></div>' : '') +
        '<div class="sub">Objets</div>' + state.inventory.map(i => `<div class="card"><div class="ct">🎒 ${esc(i)}</div></div>`).join('')];
    },
    gunshop: () => ['Armurerie — Le Calibre',
      (state.permit ? '<div class="card done"><div class="ct">🪪 Permis de port d’arme : valide</div></div>' : `<div class="card row"><div class="grow"><div class="ct">🪪 Permis de port d’arme</div><div class="cd">Obligatoire pour les armes à feu et le taser · 🪙 ${PERMIT_PRICE} C$</div></div><button class="btn" data-buy-permit="1">Obtenir</button></div>`) +
      ['Mêlée', 'Défense', 'Arme de poing', 'Arme longue', 'Protection'].map(cat => `<div class="sub">${cat}</div>` + Object.entries(WEAPONS).filter(([, w]) => w.cat === cat).map(([k, w]) => {
        const owned = state.weapons.includes(k), lock = (w.permit && !state.permit) ? 'Permis requis' : (w.level && state.level < w.level ? 'Niveau ' + w.level + ' requis' : '');
        return `<div class="card row"><img class="wico" src="${weaponIcon(k)}"><div class="grow"><div class="ct">${esc(w.name)}</div><div class="cd">${esc(w.desc)} · 🪙 ${fmt(w.price)} C$</div>${lock ? `<div class="cr warn">${lock}</div>` : ''}</div>${owned ? '<span class="tag">Possédé</span>' : `<button class="btn" data-buy-weapon="${k}" ${lock ? 'disabled' : ''}>Acheter</button>`}</div>`;
      }).join('')).join('') + '<p class="note">Armes fictives pour le RP. Elles restent rangées dans les zones sécurisées (hôtel, concession). Le combat, la police et la justice arriveront avec le multijoueur, pour que tout soit validé par le serveur.</p>'],
    realty: () => ['Agence immobilière', '<p class="note">Tous les logements sont dans la ville : achète, puis entre directement par la porte. Le studio des Lilas est offert.</p>' +
      Object.entries(PROPERTY_TYPES).map(([k, t]) => {
        const own = ownedPlot(k);
        return `<div class="card row"><div class="fico">${t.kind === 'Maison' ? '🏡' : '🏢'}</div><div class="grow"><div class="ct">${esc(t.name)}</div><div class="cd">${esc(t.desc)}</div><div class="cr">${own ? 'Tu es propriétaire' : t.price ? '🪙 ' + fmt(t.price) + ' C$' : 'Offert'}</div></div><div class="col">${own ? '' : `<button class="btn" data-buy-prop="${k}">Acheter</button>`}<button class="btn ghost" data-gps="plot:${k}">📍 Y aller</button></div></div>`;
      }).join('')],
    plot: (type) => {
      const t = PROPERTY_TYPES[type], own = ownedPlot(type);
      return [t.name, own ? '<p class="note">C’est chez toi : la porte est ouverte.</p>' : `<div class="card"><div class="ct">🔒 À vendre</div><div class="cd">${esc(t.desc)}</div><div class="cr">🪙 ${fmt(t.price)} C$</div></div><button class="btn wide" data-buy-prop="${type}">Acheter et entrer</button>`];
    },
    home: () => {
      const b = scene?.plotB; if (!b) return ['Mon logement', '<p class="note">Entre dans un de tes logements pour le décorer.</p>'];
      const p = b.plotRec;
      return ['Décorer — ' + PROPERTY_TYPES[p.type].name,
        '<div class="sub">Sol</div><div class="grid">' + Object.entries(FLOORS).filter(([, f]) => !f.hidden).map(([k, f]) => `<button class="chip ${p.floor === k ? 'on' : ''}" data-style="floor:${k}"><i class="sw" style="background:${f.a}"></i>${esc(f.name)}</button>`).join('') + '</div>' +
        '<div class="sub">Murs</div><div class="grid">' + Object.entries(WALLS).map(([k, w]) => `<button class="chip ${p.wall === k ? 'on' : ''}" data-style="wall:${k}"><i class="sw" style="background:${w.R}"></i>${esc(w.name)}</button>`).join('') + '</div>' +
        '<div class="sub">Mobilier</div><button class="btn wide" data-open="inventory">Poser un meuble de mon inventaire</button><button class="btn wide ghost" data-open="catalog">Ouvrir le catalogue</button>' +
        '<p class="note">Touche un meuble posé pour le pivoter, le déplacer ou le ranger. Sur ordinateur : R pour pivoter, Échap pour annuler.</p>'];
    },
    cars: () => ['Civora Motors', '<div class="sub">Couleur</div><div class="grid">' + Object.entries(CAR_COLORS).map(([k, c]) => `<button class="chip ${carColor === k ? 'on' : ''}" data-carcolor="${k}"><i class="sw" style="background:${c}"></i>${k}</button>`).join('') + '</div>' +
      Object.entries(VEHICLES).map(([k, v]) => `<div class="card row">${carIcon(k, carColor)}<div class="grow"><div class="ct">${esc(v.name)}</div><div class="cd">${esc(v.desc)}</div><div class="cr">🪙 ${fmt(v.price)} C$</div></div><button class="btn" data-buy-car="${k}">Acheter</button></div>`).join('') +
      '<p class="note">Ton véhicule est livré sur la route la plus proche. Touche-le pour monter, puis touche une rue pour rouler.</p>'],
    garage: () => ['Mon garage', state.cars.length ? state.cars.map(c => `<div class="card row">${carIcon(c.model, c.color)}<div class="grow"><div class="ct">${esc(VEHICLES[c.model].name)}</div><div class="cd">${c.x != null ? 'Garé en ville' : 'Au garage'}</div></div><button class="btn ghost" data-summon="${c.id}">Faire venir</button></div>`).join('') : '<p class="note">Aucun véhicule. Va chez Civora Motors (🚗 sur la carte).</p><button class="btn wide" data-gps="poi:dealer">📍 Itinéraire vers Civora Motors</button>'],
    relations: () => ['Relations', '<div class="card"><div class="ct">👥 Amis</div><div class="cd">Les amis, invitations et profils publics arriveront avec le serveur en ligne. Il n’y a pas de faux joueurs : les personnes que tu croises sont des PNJ.</div></div>'],
    jobs: () => ['Métiers', '<div class="card"><div class="ct">📦 Coursier — disponible</div><div class="cd">Marco, à la réception du Civora Hotel.</div></div>' + ['Chauffeur de taxi', 'Serveur au café', 'Agent de sécurité', 'Policier', 'Médecin', 'Agent immobilier', 'Mécanicien', 'Sauveteur (plage)'].map(j => `<div class="card dim"><div class="ct">🔒 ${j}</div><div class="cd">Bientôt</div></div>`).join('')],
    furni: () => panels.catalog(),
    profile: () => ['Profil', `<div class="idcard"><img src="${$('#portrait').src}"><div><span>CARTE D’IDENTITÉ · CIVORA BEACH</span><b>${esc(state.identity.first)} ${esc((state.identity.last || '').toUpperCase())}</b><span>Né(e) le ${state.identity.birth ? new Date(state.identity.birth).toLocaleDateString('fr-FR') : '—'}</span><span>Pseudo : ${esc(state.nickname)}</span></div></div>${state.motto ? `<p class="note">« ${esc(state.motto)} »</p>` : ''}<div class="card row"><div class="grow"><div class="ct">♛ ${esc(state.nickname)}</div><div class="cd">${rankName(state.level)} · Niveau ${state.level}</div><div class="cd">🪙 ${fmt(state.money)} C$ · 💎 ${fmt(state.gems)}</div></div></div><div class="card"><div class="cd">🪪 Permis : ${state.permit ? 'oui' : 'non'}<br>🏠 Biens : ${state.properties.length}<br>🚗 Véhicules : ${state.cars.length}<br>🔫 Armes : ${state.weapons.length}</div></div><button class="btn wide" data-creator="1">👕 Modifier mon personnage</button>`],
    mail: () => ['Messages', '<div class="card"><div class="ct">✉️ Civora Beach</div><div class="cd">Bienvenue ! Ton studio gratuit t’attend à la Résidence Les Lilas (🏡 sur la carte).</div></div>'],
    settings: () => ['Paramètres', '<button class="btn wide ghost" id="resetsave">Réinitialiser ma progression locale</button><p class="note">Sauvegarde stockée sur cet appareil. La synchronisation multi-appareils viendra avec les comptes.</p>'],
    emotes: () => ['Actions RP', '<div class="grid">' + [['wave', '👋 Saluer'], ['dance', '💃 Danser'], ['jump', '⤴️ Sauter'], ['laugh', '😂 Rire'], ['clap', '👏 Applaudir'], ['point', '👉 Pointer']].map(([k, l]) => `<button class="chip" data-emote="${k}">${l}</button>`).join('') + '</div><p class="note">Chat : <b>/me</b> action, <b>/do</b> description, <b>/ooc</b> hors RP. Pour t’asseoir, touche un canapé, une chaise, un banc ou un transat.</p>'],
    gems: () => ['Diamants', '<p class="note">Monnaie premium, uniquement cosmétique (jamais d’avantage en jeu). Aucun achat réel dans cette version.</p>']
  };

  const iconCache = {};
  function furniIcon(def) {
    const k = def.label;
    if (!iconCache[k]) {
      const c = document.createElement('canvas'); c.width = 96; c.height = 96;
      const x = c.getContext('2d');
      const w = def.w, d = def.d, span = (w + d) * 48, hgt = (w + d) * 24 + def.height;
      const s = Math.min(88 / span, 88 / hgt);
      x.translate(48, 50); x.scale(s, s); x.translate(-(w - d) * 24, -((w + d) * 24 - def.height) / 2);
      try { def.draw(x, { x: 0, y: 0, w, d, back: 'north', type: '' }); } catch (e) { /* aperçu indisponible */ }
      iconCache[k] = c.toDataURL();
    }
    return `<img src="${iconCache[k]}" alt="">`;
  }
  const carIcons = {};
  function carIcon(model, color) {
    const k = model + color;
    if (!carIcons[k]) { const c = document.createElement('canvas'); c.width = 120; c.height = 90; const x = c.getContext('2d'); x.translate(60, 52); x.scale(.8, .8); drawVehicle(x, model, CAR_COLORS[color] || color, 'xp'); carIcons[k] = c.toDataURL(); }
    return `<img class="carimg" src="${carIcons[k]}" alt="">`;
  }
  let carColor = 'noir';

  function openPanel(name, arg) {
    if (!panels[name] || !manifest) return;
    panelArg = arg;
    const [title, html] = panels[name](arg);
    $('#sheettitle').textContent = title; $('#sheetbody').innerHTML = html;
    $('#sheet').classList.add('open'); $('#sheet').dataset.panel = name; $('#furnimenu').hidden = true;
  }
  function closePanel() { $('#sheet').classList.remove('open'); }
  function pay(price, gems) {
    if (gems) { if (state.gems < gems) { ui.toast('Pas assez de diamants.'); return false; } state.gems -= gems; return true; }
    if (state.money < price) { ui.toast('Pas assez de C$.'); return false; }
    state.money -= price; return true;
  }

  // ---------- Événements ----------
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-ac],[data-zoom],[data-open],[data-cr],[data-creator],[data-emote],[data-buy-furni],[data-place],[data-buy-weapon],[data-buy-permit],[data-equip],[data-buy-prop],[data-style],[data-fm],[data-pb],[data-carcolor],[data-buy-car],[data-summon],[data-drive],[data-gps],#crgo,#crclose,#crrotl,#crrotr,#minimapwrap,#bigmapclose,#resetsave,#sheetclose,#ctxaction');
    if (!t || t.disabled) return;
    const d = t.dataset;
    if (d.ac) {
      $('#actorcard').hidden = true;
      if (d.ac === 'talk' && selActor && scene) scene.goInteract(selActor);
      if (d.ac === 'me') openCreator(false);
      if (d.ac === 'emotes') openPanel('emotes');
      return;
    }
    if (d.zoom && scene) return scene.zoomBy(d.zoom === 'in' ? 1.2 : 1 / 1.2);
    if (t.id === 'minimapwrap' || d.open === 'map') return openBigMap();
    if (t.id === 'bigmapclose') { $('#bigmap').hidden = true; return; }
    if (d.open) { const sheet = $('#sheet'); if (sheet.classList.contains('open') && sheet.dataset.panel === d.open) closePanel(); else openPanel(d.open); return; }
    if (t.id === 'sheetclose') return closePanel();
    if (t.id === 'ctxaction') { if (scene && nearby) scene.talkTo(nearby); return; }
    if (d.creator) { closePanel(); return openCreator(false); }
    if (d.cr) { const [g, k] = d.cr.split(':'); draft[g] = k; t.parentElement.querySelectorAll('.swb').forEach(b => b.classList.toggle('on', b === t)); drawCreator(); return; }
    if (t.id === 'crrotl') { prevDir = (prevDir + 3) % 4; return drawCreator(); }
    if (t.id === 'crrotr') { prevDir = (prevDir + 1) % 4; return drawCreator(); }
    if (t.id === 'crgo') return closeCreator(true);
    if (t.id === 'crclose') return closeCreator(false);
    if (d.gps) {
      const [kind, id] = d.gps.split(':');
      if (kind === 'plot') { const b = BUILDINGS.find(x => x.plot === id); setWaypoint(doorOut(b), PROPERTY_TYPES[id].name); }
      if (kind === 'poi') { const p = poiList().find(x => x.id === id); if (p) setWaypoint(p.target, p.label); }
      closePanel(); return;
    }
    if (d.buyFurni) {
      const def = FURNITURE[d.buyFurni];
      if (!pay(def.price || 0, def.gems)) return;
      const rec = { uid: uid(), type: d.buyFurni };
      state.furniInv.push(rec); save(); ui.refresh();
      if (scene?.plotB) { closePanel(); scene.startPlacing({ type: rec.type, fromInv: rec.uid }); ui.toast(def.label + ' acheté — choisis où le poser'); }
      else ui.toast(def.label + ' ajouté à ton inventaire');
      return;
    }
    if (d.place) { const rec = state.furniInv.find(f => f.uid === d.place); if (rec && scene) { closePanel(); scene.startPlacing({ type: rec.type, fromInv: rec.uid }); } return; }
    if (d.buyPermit) { if (!pay(PERMIT_PRICE)) return; state.permit = true; state.inventory.push('Permis de port d’arme'); save(); ui.refresh(); ui.toast('Permis de port d’arme obtenu 🪪'); return; }
    if (d.buyWeapon) {
      const w = WEAPONS[d.buyWeapon];
      if (w.permit && !state.permit) return ui.toast('Il te faut le permis de port d’arme.');
      if (w.level && state.level < w.level) return ui.toast('Niveau ' + w.level + ' requis.');
      if (!pay(w.price)) return;
      state.weapons.push(d.buyWeapon); save(); ui.refresh(); ui.toast(w.name + ' acheté. Équipe-le depuis ton inventaire.'); return;
    }
    if (d.equip) {
      state.equipped = state.equipped === d.equip ? null : d.equip; save();
      scene && scene.applyWeapon(true);
      ui.toast(state.equipped ? WEAPONS[d.equip].name + ' en main' : 'Arme rangée'); ui.refresh(); return;
    }
    if (d.buyProp) {
      const k = d.buyProp, t2 = PROPERTY_TYPES[k];
      if (ownedPlot(k)) return ui.toast('Tu possèdes déjà ce bien.');
      if (!pay(t2.price)) return;
      state.properties.push({ id: 'p-' + uid(), type: k, floor: k === 'villa' ? 'marbre' : 'bois', wall: k === 'loft' ? 'brique' : 'creme', furni: (STARTER[k] || []).map(f => ({ ...f, uid: uid() })) });
      save(); ui.toast(t2.name + ' acheté ! 🔑 La porte est ouverte.'); closePanel();
      scene && scene.refreshWorld(); return;
    }
    if (d.style) { const [kind, key] = d.style.split(':'); scene && scene.setRoomStyle(kind, key); return; }
    if (d.fm && furniSel && scene) {
      const o = furniSel; $('#furnimenu').hidden = true; furniSel = null;
      if (d.fm === 'sit') scene.sitOn(o);
      if (d.fm === 'rotate') ui.furniMenu(scene.rotateFurniture(o));
      if (d.fm === 'move') scene.startPlacing({ type: o.type, rot: o.src.rot || 0, moving: o });
      if (d.fm === 'pickup') scene.pickupFurniture(o);
      return;
    }
    if (d.pb && scene) {
      if (d.pb === 'rotate') scene.rotateGhost();
      if (d.pb === 'ok' && scene.placing) scene.tryPlace({ x: scene.placing.x, y: scene.placing.y }, true);
      if (d.pb === 'cancel') scene.cancelPlacing();
      return;
    }
    if (d.carcolor) { carColor = d.carcolor; openPanel('cars'); return; }
    if (d.buyCar) {
      const v = VEHICLES[d.buyCar]; if (!pay(v.price)) return;
      const rec = { id: 'c-' + uid(), model: d.buyCar, color: carColor, world: 1, x: null, y: null, dir: 'yn' };
      state.cars.push(rec); save(); ui.refresh();
      scene && scene.summonCar(rec);
      ui.toast(v.name + ' achetée ! 🔑'); closePanel(); return;
    }
    if (d.summon) { const rec = state.cars.find(c => c.id === d.summon); if (rec && scene) { closePanel(); scene.summonCar(rec); } return; }
    if (d.drive && scene) { if (d.drive === 'leave') scene.leaveCar(); return; }
    if (t.id === 'resetsave') { if (confirm('Effacer ta progression sur cet appareil ?')) { localStorage.removeItem('civora-save-v2'); location.reload(); } return; }
    if (d.emote && scene) {
      const p = scene.player, k = d.emote;
      const map = { wave: ['wave', '👋'], dance: ['dance', '💃🎶'], jump: ['jump', ''], laugh: ['hello', '😂'], clap: ['hello', '👏👏'], point: ['hello', '👉'] };
      const [anim, emo] = map[k]; p.playEmote(anim, anim === 'dance' ? 6 : 1.4); if (emo) scene.say(p, emo, 'emote');
      closePanel();
    }
  });
  $('#crwalk').addEventListener('change', drawCreator);

  // Chat
  const input = $('#chatinput');
  function send() {
    const raw = input.value.trim(); if (!raw || !scene) return;
    input.value = '';
    const name = state.nickname; let m;
    if ((m = raw.match(/^\/me\s+(.+)/i))) scene.say(scene.player, '* ' + name + ' ' + m[1] + ' *', 'me');
    else if ((m = raw.match(/^\/do\s+(.+)/i))) scene.say(scene.player, '* ' + m[1] + ' *', 'do');
    else if ((m = raw.match(/^\/ooc\s+(.+)/i))) scene.say(scene.player, '(( ' + m[1] + ' ))', 'ooc');
    else if (raw.startsWith('/')) ui.toast('Commandes : /me, /do, /ooc');
    else scene.say(scene.player, raw, 'say');
    input.blur();
  }
  $('#chatsend').onclick = send;
  input.addEventListener('keydown', e => { if (e.key === 'Enter') send(); e.stopPropagation(); });
  document.addEventListener('keydown', e => {
    if (!$('#creator').hidden) return;
    if (e.key === 'Enter' && document.activeElement !== input) { input.focus(); e.preventDefault(); }
    if (e.key === 'Escape') { closePanel(); $('#furnimenu').hidden = true; $('#bigmap').hidden = true; }
    if ((e.key === 'm' || e.key === 'M') && document.activeElement !== input) { const ov = $('#bigmap'); if (ov.hidden) openBigMap(); else ov.hidden = true; }
  });
  return ui;
}
