// Interface (DOM au-dessus du canvas) : profil, monnaies, menu latéral, chat, dock et panneaux.
import { state, save, quests, xpForLevel, rankName, PROPERTY_TYPES, uid } from '../core/state.js';
import { FURNITURE } from '../world/furniture.js';
import { FLOORS, WALLS } from '../world/rooms.js';
import { WEAPONS, PERMIT_PRICE, weaponIcon } from '../world/weapons.js';
import { VEHICLES, CAR_COLORS, drawVehicle } from '../world/vehicles.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n).toLocaleString('fr-FR');
const priceTag = d => d.gems ? '💎 ' + d.gems : (d.price ? '🪙 ' + fmt(d.price) + ' C$' : 'Gratuit');

// Meubles offerts avec certains biens.
const STARTER = {
  appart: [{ type: 'sofa', x: 2, y: 1, rot: 0 }, { type: 'coffee_table', x: 2, y: 3, rot: 0 }, { type: 'bed', x: 8, y: 1, rot: 0 }, { type: 'kitchen', x: 1, y: 7, rot: 0 }],
  loft: [{ type: 'sofa3', x: 3, y: 2, rot: 0 }, { type: 'rug', x: 3, y: 3, rot: 1 }, { type: 'tv', x: 3, y: 6, rot: 2 }, { type: 'bed', x: 10, y: 1, rot: 0 }, { type: 'kitchen', x: 1, y: 9, rot: 0 }, { type: 'plant', x: 13, y: 11, rot: 0 }],
  maison: [{ type: 'grass', x: 10, y: 8, rot: 0 }, { type: 'grass', x: 13, y: 8, rot: 0 }, { type: 'grass', x: 10, y: 11, rot: 0 }, { type: 'grass', x: 13, y: 11, rot: 0 }, { type: 'plant', x: 15, y: 13, rot: 0 }, { type: 'sofa3', x: 2, y: 2, rot: 0 }, { type: 'bed', x: 7, y: 1, rot: 0 }, { type: 'kitchen', x: 1, y: 11, rot: 0 }],
  villa: [{ type: 'pool', x: 11, y: 9, rot: 0 }, { type: 'grass', x: 10, y: 13, rot: 0 }, { type: 'grass', x: 13, y: 13, rot: 0 }, { type: 'plant', x: 16, y: 8, rot: 0 }, { type: 'sofa3', x: 2, y: 2, rot: 0 }, { type: 'tv', x: 2, y: 5, rot: 2 }, { type: 'bed', x: 9, y: 1, rot: 0 }, { type: 'kitchen', x: 1, y: 13, rot: 0 }]
};

export function createHUD() {
  let scene = null, manifest = null, nearby = null, furniSel = null;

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
      $('#furnimenu').hidden = true; $('#placebar').hidden = true; $('#ctxaction').hidden = true; $('#drivebar').hidden = true;
      $('#roomname').textContent = s.room.name + (s.room.safe ? ' · zone sécurisée' : '');
      $('#homebtn').hidden = !s.room.editable;
      ui.refresh();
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
      const sheet = $('#sheet');
      if (sheet.classList.contains('open') && ['catalog', 'inventory', 'gunshop', 'realty', 'home'].includes(sheet.dataset.panel)) {
        const top = $('#sheetbody').scrollTop; openPanel(sheet.dataset.panel); $('#sheetbody').scrollTop = top;
      }
    },
    setNearby(npc) {
      if (npc === nearby) return; nearby = npc;
      const btn = $('#ctxaction');
      if (npc) { btn.textContent = '💬 Parler à ' + npc.name.replace(/ ·.*/, ''); btn.hidden = false; }
      else btn.hidden = true;
    },
    logChat(name, text, kind, mine) {
      const log = $('#chatfeed');
      const line = document.createElement('div');
      line.className = 'chatline ' + kind + (mine ? ' mine' : '');
      line.innerHTML = kind === 'say' ? '<b>' + esc(name) + '</b> : ' + esc(text) : esc(text);
      log.appendChild(line);
      while (log.children.length > 4) log.firstChild.remove();
      setTimeout(() => line.classList.add('fade'), 9000);
      setTimeout(() => line.remove(), 9600);
      if (mine) { state.chat.push({ name, msg: text }); state.chat = state.chat.slice(-30); save(); }
    },
    openPanel(name) { openPanel(name); },
    closePanel() { closePanel(); },
    // Menu d'un meuble posé (dans ses logements) : comme le menu contextuel de Habbo.
    furniMenu(o) {
      furniSel = o;
      const m = $('#furnimenu');
      $('#fmname').textContent = o.def.label;
      $('#fmsit').hidden = !o.def.seat;
      m.hidden = false;
    },
    driveBar(v, def) {
      const bar = $('#drivebar');
      if (!v) { bar.hidden = true; return; }
      $('#dbname').textContent = def.name; bar.hidden = false; closePanel();
    },
    placingBar(pl, def) {
      const bar = $('#placebar');
      if (!pl) { bar.hidden = true; return; }
      $('#furnimenu').hidden = true;
      $('#pbname').textContent = def.label;
      $('#pbok').disabled = !pl.valid;
      bar.hidden = false;
      closePanel();
    }
  };

  // ---------- Panneaux ----------
  const ownedProps = () => state.properties.map(p => ({ ...p, t: PROPERTY_TYPES[p.type] }));
  const inRoom = id => scene && scene.roomId === id;

  const panels = {
    quests: () => ['Quêtes', quests.map(q => `<div class="card ${q.done() ? 'done' : ''}"><div class="ct">${q.done() ? '✅' : '📜'} ${esc(q.name)}</div><div class="cd">${esc(q.desc)}</div><div class="cr">${esc(q.reward)}</div></div>`).join('') + '<p class="note">Les quêtes quotidiennes et les missions de métier arriveront avec la sauvegarde en ligne.</p>'],

    shop: () => ['Boutique', `<div class="tabs"><button class="chip on">👕 Tenues</button><button class="chip" data-open="catalog">🛋️ Mobilier</button><button class="chip" data-open="realty">🏠 Immobilier</button></div>` + (manifest.outfits || []).map(o => {
      const owned = state.ownedOutfits.includes(o.id);
      return `<div class="card row"><img class="thumb" src="${manifest.avatars[o.avatar].image}"><div class="grow"><div class="ct">${esc(o.name)}</div><div class="cd">${o.price ? '🪙 ' + o.price + ' C$' : 'Gratuit'}</div></div>${owned ? '<span class="tag">Possédé</span>' : `<button class="btn" data-buy-outfit="${o.id}">Acheter</button>`}</div>`;
    }).join('') + '<p class="note">Armes : à l’armurerie Le Calibre (ascenseur). Monnaie du jeu uniquement, aucun paiement réel.</p>'],

    catalog: () => {
      const cats = {};
      for (const [k, d] of Object.entries(FURNITURE)) if (d.cat) (cats[d.cat] = cats[d.cat] || []).push([k, d]);
      return ['Catalogue de mobilier', `<p class="note">Achète, puis pose depuis ton inventaire dans un de tes logements. ${scene?.room.editable ? '' : '<b>Tu n’es pas chez toi</b> : les meubles iront dans ton inventaire.'}</p>` +
        Object.entries(cats).map(([c, list]) => `<div class="sub">${esc(c)}</div>` + list.map(([k, d]) => `<div class="card row"><div class="fico">${furniIcon(d)}</div><div class="grow"><div class="ct">${esc(d.label)}</div><div class="cd">${d.w}×${d.d} · ${priceTag(d)}${d.seat ? ' · on peut s’asseoir' : ''}</div></div><button class="btn" data-buy-furni="${k}">${d.price || d.gems ? 'Acheter' : 'Prendre'}</button></div>`).join('')).join('')];
    },

    inventory: () => {
      const counts = {};
      for (const f of state.furniInv) (counts[f.type] = counts[f.type] || []).push(f);
      const editable = scene?.room.editable;
      return ['Inventaire',
        '<div class="sub">Meubles à poser</div>' + (Object.keys(counts).length ? Object.entries(counts).map(([t, list]) => `<div class="card row"><div class="fico">${furniIcon(FURNITURE[t])}</div><div class="grow"><div class="ct">${esc(FURNITURE[t].label)} <span class="qty">×${list.length}</span></div></div>${editable ? `<button class="btn" data-place="${list[0].uid}">Poser</button>` : ''}</div>`).join('') + (editable ? '' : '<p class="note">Va dans un de tes logements pour poser tes meubles.</p>') : '<p class="note">Aucun meuble en attente. Achète-en au catalogue.</p>') +
        '<div class="sub">Armes</div>' + (state.weapons.length ? state.weapons.map(k => { const w = WEAPONS[k]; const on = state.equipped === k; return `<div class="card row"><img class="wico" src="${weaponIcon(k)}"><div class="grow"><div class="ct">${esc(w.name)}</div><div class="cd">${esc(w.cat)}</div></div>${w.equip === false ? '<span class="tag">Équipé</span>' : `<button class="btn ${on ? 'ghost' : ''}" data-equip="${k}">${on ? 'Ranger' : 'Équiper'}</button>`}</div>`; }).join('') : '<p class="note">Aucune arme. L’armurerie Le Calibre est accessible depuis l’ascenseur.</p>') +
        (state.permit ? '<div class="card row"><div class="grow"><div class="ct">🪪 Permis de port d’arme</div><div class="cd">Valide</div></div></div>' : '') +
        '<div class="sub">Objets</div>' + state.inventory.map(i => `<div class="card"><div class="ct">🎒 ${esc(i)}</div></div>`).join('')];
    },

    gunshop: () => ['Armurerie — Le Calibre',
      (state.permit ? '<div class="card done"><div class="ct">🪪 Permis de port d’arme : valide</div></div>' : `<div class="card row"><div class="grow"><div class="ct">🪪 Permis de port d’arme</div><div class="cd">Obligatoire pour les armes à feu et le taser · 🪙 ${PERMIT_PRICE} C$</div></div><button class="btn" data-buy-permit="1">Obtenir</button></div>`) +
      ['Mêlée', 'Défense', 'Arme de poing', 'Arme longue', 'Protection'].map(cat => `<div class="sub">${cat}</div>` + Object.entries(WEAPONS).filter(([, w]) => w.cat === cat).map(([k, w]) => {
        const owned = state.weapons.includes(k);
        const lock = (w.permit && !state.permit) ? 'Permis requis' : (w.level && state.level < w.level ? 'Niveau ' + w.level + ' requis' : '');
        return `<div class="card row"><img class="wico" src="${weaponIcon(k)}"><div class="grow"><div class="ct">${esc(w.name)}</div><div class="cd">${esc(w.desc)} · 🪙 ${fmt(w.price)} C$</div>${lock ? `<div class="cr warn">${lock}</div>` : ''}</div>${owned ? '<span class="tag">Possédé</span>' : `<button class="btn" data-buy-weapon="${k}" ${lock ? 'disabled' : ''}>Acheter</button>`}</div>`;
      }).join('')).join('') +
      '<p class="note">Armes fictives pour le RP. Dans les zones sécurisées (hôtel), elles restent rangées. Le combat, la police et la justice arriveront avec le multijoueur, pour que toute action soit validée par le serveur.</p>'],

    realty: () => ['Agence immobilière', '<p class="note">Chaque joueur a un studio gratuit. Tu peux acheter autant de biens que tu veux et les décorer.</p>' +
      Object.entries(PROPERTY_TYPES).filter(([k]) => k !== 'studio').map(([k, t]) => {
        const n = state.properties.filter(p => p.type === k).length;
        return `<div class="card row"><div class="fico">${t.kind === 'Maison' ? '🏡' : '🏢'}</div><div class="grow"><div class="ct">${esc(t.name)}</div><div class="cd">${esc(t.desc)}</div><div class="cr">🪙 ${fmt(t.price)} C$${n ? ' · tu en possèdes ' + n : ''}</div></div><button class="btn" data-buy-prop="${k}">Acheter</button></div>`;
      }).join('') + '<div class="sub">Mes biens</div>' + ownedProps().map(p => `<div class="card row"><div class="grow"><div class="ct">${esc(p.name || p.t.name)}</div><div class="cd">${p.furni.length} meubles posés</div></div><button class="btn ghost" data-goto="prop:${p.id}">Y aller</button></div>`).join('')],

    home: () => {
      const r = scene?.room; if (!r || !r.editable) return ['Mon logement', '<p class="note">Tu n’es pas dans un de tes logements.</p>'];
      const p = r.prop;
      return ['Décorer — ' + (p.name || r.name),
        '<div class="sub">Sol</div><div class="grid">' + Object.entries(FLOORS).filter(([, f]) => !f.hidden).map(([k, f]) => `<button class="chip ${p.floor === k ? 'on' : ''}" data-style="floor:${k}"><i class="sw" style="background:${f.a}"></i>${esc(f.name)}</button>`).join('') + '</div>' +
        '<div class="sub">Murs</div><div class="grid">' + Object.entries(WALLS).map(([k, w]) => `<button class="chip ${p.wall === k ? 'on' : ''}" data-style="wall:${k}"><i class="sw" style="background:${w.R}"></i>${esc(w.name)}</button>`).join('') + '</div>' +
        '<div class="sub">Mobilier</div><button class="btn wide" data-open="inventory">Poser un meuble de mon inventaire</button><button class="btn wide ghost" data-open="catalog">Ouvrir le catalogue</button>' +
        '<p class="note">Touche un meuble posé pour le pivoter, le déplacer ou le ranger. Sur ordinateur : R pour pivoter pendant le placement, Échap pour annuler.</p>'];
    },

    cars: () => ['Civora Motors — Concession', '<div class="sub">Couleur</div><div class="grid">' + Object.entries(CAR_COLORS).map(([k, c]) => `<button class="chip ${carColor === k ? 'on' : ''}" data-carcolor="${k}"><i class="sw" style="background:${c}"></i>${k}</button>`).join('') + '</div>' +
      Object.entries(VEHICLES).map(([k, v]) => `<div class="card row">${carIcon(k, carColor)}<div class="grow"><div class="ct">${esc(v.name)}</div><div class="cd">${esc(v.desc)} · ${v.seats} place${v.seats > 1 ? 's' : ''}</div><div class="cr">🪙 ${fmt(v.price)} C$</div></div><button class="btn" data-buy-car="${k}">Acheter</button></div>`).join('') +
      '<p class="note">Ton véhicule est livré sur la route la plus proche. Touche-le pour monter, puis touche une rue pour rouler.</p>'],
    garage: () => ['Mon garage', state.cars.length ? state.cars.map(c => `<div class="card row">${carIcon(c.model, c.color)}<div class="grow"><div class="ct">${esc(VEHICLES[c.model].name)}</div><div class="cd">${c.room === 'city' ? 'Garé au centre-ville' : 'Au garage'}</div></div><button class="btn ghost" data-summon="${c.id}">Faire venir</button></div>`).join('') + '<p class="note">« Faire venir » le gare sur la route la plus proche de toi (uniquement dehors).</p>' : '<p class="note">Aucun véhicule. Passe à la concession Civora Motors, au centre-ville.</p><button class="btn wide" data-goto="city">Aller au centre-ville</button>'],
    homes: () => ['Résidence — mes logements', ownedProps().map(p => `<div class="card row"><div class="fico">${p.t.kind === 'Maison' ? '🏡' : '🏢'}</div><div class="grow"><div class="ct">${esc(p.t.name)}</div><div class="cd">${p.furni.length} meubles</div></div><button class="btn" data-goto="prop:${p.id}">Entrer</button></div>`).join('') + '<button class="btn wide ghost" data-open="realty">🏠 Acheter un autre bien</button>'],
    avatar: () => ['Mon avatar', `<div class="avatarprev"><div class="spr" id="prevspr"></div><div class="dirs"><button class="btn ghost" data-dir="-1">⟲</button><button class="btn ghost" data-dir="1">⟳</button></div></div>
      <label class="lbl">Pseudo</label><input id="nick" maxlength="16" value="${esc(state.nickname)}">
      <div class="sub">Tenues possédées</div><div class="grid">${state.ownedOutfits.map(id => { const o = (manifest.outfits || []).find(x => x.id === id); return o ? `<button class="chip ${state.outfit === id ? 'on' : ''}" data-wear="${id}">${esc(o.name)}</button>` : ''; }).join('')}</div>
      <button class="btn wide" id="saveid">Enregistrer</button>
      <p class="note">Coiffure, barbe, teint et accessoires séparés nécessitent des planches par couche (voir docs/ASSETS.md). Le moteur d'avatar les gère déjà.</p>`],
    wardrobe: () => panels.avatar(),
    relations: () => ['Relations', '<div class="card"><div class="ct">👥 Amis</div><div class="cd">Les amis, invitations et profils publics demandent le serveur en ligne. Il n’y a pas de faux joueurs dans le jeu.</div></div><div class="sub">Personnages ici (PNJ)</div>' + (scene ? scene.npcs.map(n => `<div class="card"><div class="ct">${esc(n.name)}</div></div>`).join('') || '<p class="note">Personne.</p>' : '')],
    jobs: () => ['Métiers', '<div class="card"><div class="ct">📦 Coursier — disponible</div><div class="cd">Va voir Marco à la réception pour livrer des colis.</div></div>' + ['Serveur au café', 'Réceptionniste', 'Agent de sécurité', 'Policier', 'Médecin', 'Agent immobilier', 'Mécanicien', 'Chauffeur de taxi'].map(j => `<div class="card dim"><div class="ct">🔒 ${j}</div><div class="cd">Bientôt</div></div>`).join('')],
    furni: () => panels.catalog(),
    places: () => ['Lieux', `<div class="card row ${inRoom('city') ? 'on' : ''}"><div class="grow"><div class="ct">🌃 Centre-ville</div><div class="cd">Rues, véhicules, concession, armurerie, agence</div></div>${inRoom('city') ? '<span class="tag">Ici</span>' : '<button class="btn ghost" data-goto="city">Y aller</button>'}</div><div class="card row ${inRoom('lobby') ? 'on' : ''}"><div class="grow"><div class="ct">🏨 Civora Hotel — Lobby</div><div class="cd">Zone sécurisée</div></div>${inRoom('lobby') ? '<span class="tag">Ici</span>' : '<button class="btn ghost" data-goto="lobby">Y aller</button>'}</div>` +
      `<div class="card row ${inRoom('gunshop') ? 'on' : ''}"><div class="grow"><div class="ct">🔫 Armurerie — Le Calibre</div><div class="cd">Armes, permis</div></div>${inRoom('gunshop') ? '<span class="tag">Ici</span>' : '<button class="btn ghost" data-goto="gunshop">Y aller</button>'}</div>` +
      '<div class="sub">Mes logements</div>' + ownedProps().map(p => `<div class="card row ${inRoom('prop:' + p.id) ? 'on' : ''}"><div class="grow"><div class="ct">${p.t.kind === 'Maison' ? '🏡' : '🏢'} ${esc(p.t.name)}</div><div class="cd">${p.furni.length} meubles</div></div>${inRoom('prop:' + p.id) ? '<span class="tag">Ici</span>' : `<button class="btn ghost" data-goto="prop:${p.id}">Y aller</button>`}</div>`).join('') +
      '<button class="btn wide ghost" data-open="realty">🏠 Agence immobilière</button>' +
      '<div class="sub">Bientôt</div>' + ['🏙️ Autres quartiers', '🎶 Club Velours', '🏦 Banque', '🚓 Commissariat', '🏥 Hôpital'].map(p => `<div class="card dim"><div class="ct">${p}</div><div class="cd">En construction</div></div>`).join('')],
    profile: () => ['Profil', `<div class="card row"><img class="portrait lg" src="${manifest.portraits?.sofian || ''}"><div class="grow"><div class="ct">♛ ${esc(state.nickname)}</div><div class="cd">${rankName(state.level)} · Niveau ${state.level}</div><div class="cd">🪙 ${fmt(state.money)} C$ · 💎 ${fmt(state.gems)}</div></div></div><div class="sub">Identité RP</div><div class="card"><div class="cd">🪪 Permis de port d’arme : ${state.permit ? 'oui' : 'non'}<br>🏠 Biens : ${state.properties.length}<br>🔫 Armes : ${state.weapons.length}</div></div><p class="note">Prénom, date de naissance fictive, profession et réputation arrivent avec les comptes joueurs.</p>`],
    mail: () => ['Messages', '<div class="card"><div class="ct">✉️ Direction du Civora Hotel</div><div class="cd">Bienvenue ! Ton studio gratuit t’attend : prends l’ascenseur du lobby.</div></div>'],
    settings: () => ['Paramètres', '<button class="btn wide ghost" id="resetsave">Réinitialiser ma progression locale</button><p class="note">Sauvegarde stockée sur cet appareil. La synchronisation multi-appareils viendra avec les comptes.</p>'],
    emotes: () => ['Actions RP', '<div class="grid">' + [['wave', '👋 Saluer'], ['dance', '💃 Danser'], ['jump', '⤴️ Sauter'], ['laugh', '😂 Rire'], ['clap', '👏 Applaudir'], ['point', '👉 Pointer']].map(([k, l]) => `<button class="chip" data-emote="${k}">${l}</button>`).join('') + '</div><p class="note">Commandes du chat : <b>/me</b> action, <b>/do</b> description, <b>/ooc</b> hors RP. Pour t’asseoir, touche un canapé, une chaise ou un lit.</p>'],
    gems: () => ['Diamants', '<p class="note">Les diamants seront la monnaie premium, uniquement cosmétique (jamais d’avantage en jeu). Aucun achat réel n’est possible dans cette version.</p>']
  };

  // Petite vignette de meuble (cuite une fois via le même dessin que dans le jeu)
  const iconCache = {};
  function furniIcon(def) {
    const k = def.label;
    if (!iconCache[k]) {
      const c = document.createElement('canvas'); c.width = 96; c.height = 96;
      const x = c.getContext('2d');
      const w = def.w, d = def.d, span = (w + d) * 48, hgt = (w + d) * 24 + def.height;
      const s = Math.min(88 / span, 88 / hgt);
      x.translate(48, 50); x.scale(s, s);
      x.translate(-(w - d) * 24, -((w + d) * 24 - def.height) / 2);
      try { def.draw(x, { x: 0, y: 0, w, d, back: 'north', type: '' }); } catch (e) { /* icône indisponible */ }
      iconCache[k] = c.toDataURL();
    }
    return `<img src="${iconCache[k]}" alt="">`;
  }

  const carIcons = {};
  function carIcon(model, color) {
    const k = model + color;
    if (!carIcons[k]) {
      const c = document.createElement('canvas'); c.width = 120; c.height = 90; const x = c.getContext('2d');
      x.translate(60, 52); x.scale(.8, .8); drawVehicle(x, model, CAR_COLORS[color] || color, 'xp'); carIcons[k] = c.toDataURL();
    }
    return `<img class="carimg" src="${carIcons[k]}" alt="">`;
  }
  let carColor = 'noir';

  let prevDir = 0;
  function openPanel(name) {
    if (!panels[name] || !manifest) return;
    const [title, html] = panels[name]();
    $('#sheettitle').textContent = title;
    $('#sheetbody').innerHTML = html;
    $('#sheet').classList.add('open');
    $('#sheet').dataset.panel = name;
    $('#furnimenu').hidden = true;
    if (name === 'avatar' || name === 'wardrobe') { prevDir = 0; drawPreview(); }
  }
  function closePanel() { $('#sheet').classList.remove('open'); }
  function drawPreview() {
    const el = $('#prevspr'); if (!el) return;
    const o = (manifest.outfits || []).find(x => x.id === state.outfit) || manifest.outfits[0];
    const a = manifest.avatars[o.avatar];
    el.style.backgroundImage = 'url(' + a.image + ')';
    el.style.backgroundPosition = (-prevDir * 160) + 'px 0';
    el.style.backgroundSize = '640px 240px';
  }

  function pay(price, gems) {
    if (gems) { if (state.gems < gems) { ui.toast('Pas assez de diamants.'); return false; } state.gems -= gems; return true; }
    if (state.money < price) { ui.toast('Pas assez de C$.'); return false; }
    state.money -= price; return true;
  }

  // ---------- Liaisons ----------
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-open],[data-buy-outfit],[data-wear],[data-emote],[data-dir],[data-goto],[data-buy-furni],[data-place],[data-buy-weapon],[data-buy-permit],[data-equip],[data-buy-prop],[data-style],[data-fm],[data-pb],[data-carcolor],[data-buy-car],[data-summon],[data-drive],#saveid,#resetsave,#sheetclose,#ctxaction');
    if (!t) return;
    if (t.disabled) return;
    const d = t.dataset;
    if (d.open) { const sheet = $('#sheet'); if (sheet.classList.contains('open') && sheet.dataset.panel === d.open) closePanel(); else openPanel(d.open); return; }
    if (t.id === 'sheetclose') return closePanel();
    if (t.id === 'ctxaction') { if (scene && nearby) scene.talkTo(nearby); return; }
    if (d.goto) { closePanel(); scene && scene.changeRoom(d.goto); return; }

    if (d.buyOutfit) {
      const o = manifest.outfits.find(x => x.id === d.buyOutfit);
      if (!pay(o.price)) return;
      state.ownedOutfits.push(o.id); save(); ui.refresh(); ui.toast(o.name + ' achetée !'); openPanel('shop'); return;
    }
    if (d.wear) {
      state.outfit = d.wear; save();
      const o = manifest.outfits.find(x => x.id === state.outfit); scene && scene.setOutfit(o.avatar);
      ui.toast('Tenue équipée'); openPanel($('#sheet').dataset.panel); return;
    }
    if (d.buyFurni) {
      const def = FURNITURE[d.buyFurni];
      if (!pay(def.price || 0, def.gems)) return;
      const rec = { uid: uid(), type: d.buyFurni };
      state.furniInv.push(rec); save(); ui.refresh();
      if (scene?.room.editable) { closePanel(); scene.startPlacing({ type: rec.type, fromInv: rec.uid }); ui.toast(def.label + ' acheté — choisis où le poser'); }
      else ui.toast(def.label + ' ajouté à ton inventaire');
      return;
    }
    if (d.place) {
      const rec = state.furniInv.find(f => f.uid === d.place); if (!rec || !scene) return;
      closePanel(); scene.startPlacing({ type: rec.type, fromInv: rec.uid }); return;
    }
    if (d.buyPermit) {
      if (!pay(PERMIT_PRICE)) return;
      state.permit = true; state.inventory.push('Permis de port d’arme'); save(); ui.refresh(); ui.toast('Permis de port d’arme obtenu 🪪'); return;
    }
    if (d.buyWeapon) {
      const w = WEAPONS[d.buyWeapon];
      if (w.permit && !state.permit) return ui.toast('Il te faut le permis de port d’arme.');
      if (w.level && state.level < w.level) return ui.toast('Niveau ' + w.level + ' requis.');
      if (!pay(w.price)) return;
      state.weapons.push(d.buyWeapon); save(); ui.refresh();
      ui.toast(w.name + ' acheté. Équipe-le depuis ton inventaire.'); return;
    }
    if (d.equip) {
      state.equipped = state.equipped === d.equip ? null : d.equip; save();
      scene && scene.applyWeapon(true);
      ui.toast(state.equipped ? WEAPONS[d.equip].name + ' en main' : 'Arme rangée');
      ui.refresh(); return;
    }
    if (d.buyProp) {
      const t2 = PROPERTY_TYPES[d.buyProp];
      if (!pay(t2.price)) return;
      const id = 'p-' + uid();
      state.properties.push({ id, type: d.buyProp, floor: d.buyProp === 'villa' ? 'marbre' : 'bois', wall: d.buyProp === 'loft' ? 'brique' : 'creme', furni: (STARTER[d.buyProp] || []).map(f => ({ ...f, uid: uid() })) });
      save(); ui.refresh(); ui.toast(t2.name + ' acheté ! 🔑');
      openPanel('realty'); return;
    }
    if (d.carcolor) { carColor = d.carcolor; openPanel('cars'); return; }
    if (d.buyCar) {
      const v = VEHICLES[d.buyCar]; if (!pay(v.price)) return;
      const rec = { id: 'c-' + uid(), model: d.buyCar, color: carColor, room: 'city', x: 13, y: 19, dir: 'yn' };
      state.cars.push(rec); save(); ui.refresh();
      if (scene && scene.room.outdoor) scene.summonCar(rec);
      ui.toast(v.name + ' achetée ! 🔑'); closePanel(); return;
    }
    if (d.summon) { const rec = state.cars.find(c => c.id === d.summon); if (rec && scene) { closePanel(); scene.summonCar(rec); } return; }
    if (d.drive && scene) { if (d.drive === 'leave') scene.leaveCar(); return; }
    if (d.style) { const [kind, key] = d.style.split(':'); scene && scene.setRoomStyle(kind, key); return; }

    if (d.fm && furniSel && scene) {
      const o = furniSel; $('#furnimenu').hidden = true; furniSel = null;
      if (d.fm === 'sit') scene.sitOn(o);
      if (d.fm === 'rotate') { const n = scene.rotateFurniture(o); ui.furniMenu(n); }
      if (d.fm === 'move') scene.startPlacing({ type: o.type, rot: o.src.rot || 0, moving: o });
      if (d.fm === 'pickup') scene.pickupFurniture(o);
      if (d.fm === 'close') {}
      return;
    }
    if (d.pb && scene) {
      if (d.pb === 'rotate') scene.rotateGhost();
      if (d.pb === 'ok' && scene.placing) scene.tryPlace({ x: scene.placing.x, y: scene.placing.y }, true);
      if (d.pb === 'cancel') scene.cancelPlacing();
      return;
    }
    if (d.dir) { prevDir = (prevDir + Number(d.dir) + 4) % 4; drawPreview(); return; }
    if (t.id === 'saveid') {
      state.nickname = ($('#nick').value || 'Habitant').trim().slice(0, 16); save(); scene && scene.setNickname(state.nickname); ui.refresh(); ui.toast('Identité enregistrée'); closePanel(); return;
    }
    if (t.id === 'resetsave') { if (confirm('Effacer ta progression sur cet appareil ?')) { localStorage.removeItem('civora-save-v2'); location.reload(); } return; }
    if (d.emote && scene) {
      const p = scene.player, k = d.emote;
      const map = { wave: ['wave', '👋'], dance: ['dance', '💃🎶'], jump: ['jump', ''], laugh: ['hello', '😂'], clap: ['hello', '👏👏'], point: ['hello', '👉'] };
      const [anim, emo] = map[k]; if (!p.seated) p.playEmote(anim, anim === 'dance' ? 6 : 1.4); if (emo) scene.say(p, emo, 'emote');
      closePanel();
    }
  });

  // Chat
  const input = $('#chatinput');
  function send() {
    const raw = input.value.trim(); if (!raw || !scene) return;
    input.value = '';
    const name = state.nickname;
    let m;
    if ((m = raw.match(/^\/me\s+(.+)/i))) scene.say(scene.player, '* ' + name + ' ' + m[1] + ' *', 'me');
    else if ((m = raw.match(/^\/do\s+(.+)/i))) scene.say(scene.player, '* ' + m[1] + ' (' + name + ') *', 'do');
    else if ((m = raw.match(/^\/ooc\s+(.+)/i))) scene.say(scene.player, '(( ' + name + ' : ' + m[1] + ' ))', 'ooc');
    else if (raw.startsWith('/')) ui.toast('Commandes : /me, /do, /ooc');
    else scene.say(scene.player, raw, 'say');
    input.blur();
  }
  $('#chatsend').onclick = send;
  input.addEventListener('keydown', e => { if (e.key === 'Enter') send(); e.stopPropagation(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && document.activeElement !== input) { input.focus(); e.preventDefault(); }
    if (e.key === 'Escape') { closePanel(); $('#furnimenu').hidden = true; }
  });

  return ui;
}
