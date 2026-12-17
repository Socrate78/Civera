// Interface (DOM au-dessus du canvas) : profil, monnaies, menu latéral, chat, dock et panneaux.
import { state, save, quests, xpForLevel, rankName } from '../core/state.js';
import { FURNITURE } from '../world/furniture.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n).toLocaleString('fr-FR');

export function createHUD() {
  let scene = null, manifest = null, nearby = null;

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
    onSceneReady(s) { scene = s; manifest = s.manifest; ui.refresh(); },
    refresh() {
      $('#pname').textContent = state.nickname;
      $('#plevel').textContent = 'Niv. ' + state.level;
      $('#pxp').style.width = Math.min(100, state.xp / xpForLevel(state.level) * 100) + '%';
      $('#prank').textContent = rankName(state.level) + ' · ' + state.xp + '/' + xpForLevel(state.level) + ' XP';
      $('#coins').textContent = fmt(state.money);
      $('#gems').textContent = fmt(state.gems);
      const pending = quests.filter(q => !q.done()).length;
      const b = $('#questbadge'); b.textContent = pending; b.hidden = !pending;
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
    openPanel(name) { openPanel(name); }
  };

  // ---------- Panneaux ----------
  const panels = {
    quests: () => ['Quêtes', quests.map(q => `<div class="card ${q.done() ? 'done' : ''}"><div class="ct">${q.done() ? '✅' : '📜'} ${esc(q.name)}</div><div class="cd">${esc(q.desc)}</div><div class="cr">${esc(q.reward)}</div></div>`).join('') + '<p class="note">Les quêtes quotidiennes et les missions de métier arriveront avec la sauvegarde en ligne.</p>'],
    shop: () => ['Boutique', '<div class="sub">Tenues</div>' + (manifest.outfits || []).map(o => {
      const owned = state.ownedOutfits.includes(o.id);
      return `<div class="card row"><img class="thumb" src="${manifest.avatars[o.avatar].image}" style="--fw:${manifest.avatars[o.avatar].frameWidth}px"><div class="grow"><div class="ct">${esc(o.name)}</div><div class="cd">${o.price ? '🪙 ' + o.price + ' C$' : 'Gratuit'}</div></div>${owned ? '<span class="tag">Possédé</span>' : `<button class="btn" data-buy-outfit="${o.id}">Acheter</button>`}</div>`;
    }).join('') + '<p class="note">Monnaie du jeu uniquement. Aucun paiement réel dans cette version.</p>'],
    inventory: () => ['Inventaire', '<div class="sub">Objets</div>' + state.inventory.map(i => `<div class="card"><div class="ct">🎒 ${esc(i)}</div></div>`).join('') + '<div class="sub">Tenues</div>' + state.ownedOutfits.map(id => { const o = (manifest.outfits || []).find(x => x.id === id); return o ? `<div class="card row"><div class="grow ct">👕 ${esc(o.name)}</div>${state.outfit === id ? '<span class="tag">Portée</span>' : `<button class="btn" data-wear="${id}">Porter</button>`}</div>` : ''; }).join('')],
    avatar: () => ['Mon avatar', `<div class="avatarprev"><div class="spr" id="prevspr"></div><div class="dirs"><button class="btn ghost" data-dir="-1">⟲</button><button class="btn ghost" data-dir="1">⟳</button></div></div>
      <label class="lbl">Pseudo</label><input id="nick" maxlength="16" value="${esc(state.nickname)}">
      <div class="sub">Tenues possédées</div><div class="grid">${state.ownedOutfits.map(id => { const o = (manifest.outfits || []).find(x => x.id === id); return o ? `<button class="chip ${state.outfit === id ? 'on' : ''}" data-wear="${id}">${esc(o.name)}</button>` : ''; }).join('')}</div>
      <button class="btn wide" id="saveid">Enregistrer</button>
      <p class="note">Coiffure, barbe, teint et accessoires séparés nécessitent des planches par couche (voir docs/ASSETS.md). Le moteur d'avatar les gère déjà.</p>`],
    wardrobe: () => panels.avatar(),
    relations: () => ['Relations', '<div class="card"><div class="ct">👥 Amis</div><div class="cd">Les amis, invitations et profils publics demandent le serveur en ligne. Il n’y a pas de faux joueurs dans le jeu.</div></div><div class="sub">Personnages du lobby (PNJ)</div>' + (scene ? scene.npcs.map(n => `<div class="card"><div class="ct">${esc(n.name)}</div></div>`).join('') : '')],
    jobs: () => ['Métiers', '<div class="card"><div class="ct">📦 Coursier — disponible</div><div class="cd">Va voir Marco à la réception pour livrer des colis.</div></div>' + ['Serveur au café', 'Réceptionniste', 'Agent de sécurité', 'Agent immobilier', 'Journaliste'].map(j => `<div class="card dim"><div class="ct">🔒 ${j}</div><div class="cd">Bientôt</div></div>`).join('')],
    furni: () => ['Mobilier', '<p class="note">Catalogue du lobby. Le placement dans ton appartement arrive avec l’étape « Appartements ».</p>' + Object.values(FURNITURE).map(f => `<div class="card"><div class="ct">🛋️ ${esc(f.label)}</div><div class="cd">${f.w}×${f.d} cases</div></div>`).join('')],
    places: () => ['Lieux', '<div class="card on"><div class="ct">🏨 Civora Hotel — Lobby</div><div class="cd">Tu es ici.</div></div>' + ['☕ Café Mosaïque (étage)', '🎶 Club Velours', '🏠 Ton appartement', '🌃 Centre-ville', '🏦 Banque', '🚓 Commissariat'].map(p => `<div class="card dim"><div class="ct">${p}</div><div class="cd">En construction</div></div>`).join('')],
    profile: () => ['Profil', `<div class="card row"><img class="portrait lg" src="${manifest.portraits?.sofian || ''}"><div class="grow"><div class="ct">♛ ${esc(state.nickname)}</div><div class="cd">${rankName(state.level)} · Niveau ${state.level}</div><div class="cd">🪙 ${fmt(state.money)} C$ · 💎 ${fmt(state.gems)}</div></div></div><div class="sub">Identité RP</div><div class="card"><div class="cd">Prénom, date de naissance fictive, profession, réputation : arrivent avec les comptes joueurs.</div></div>`],
    mail: () => ['Messages', '<div class="card"><div class="ct">✉️ Direction du Civora Hotel</div><div class="cd">Bienvenue ! Parle à Yanis près des fenêtres pour commencer ton séjour.</div></div>'],
    settings: () => ['Paramètres', '<button class="btn wide ghost" id="resetsave">Réinitialiser ma progression locale</button><p class="note">Sauvegarde stockée sur cet appareil (localStorage). La synchronisation multi-appareils viendra avec les comptes.</p>'],
    emotes: () => ['Actions RP', '<div class="grid">' + [['wave', '👋 Saluer'], ['dance', '💃 Danser'], ['jump', '⤴️ Sauter'], ['laugh', '😂 Rire'], ['clap', '👏 Applaudir'], ['point', '👉 Pointer']].map(([k, l]) => `<button class="chip" data-emote="${k}">${l}</button>`).join('') + '</div><p class="note">Commandes du chat : <b>/me</b> action, <b>/do</b> description, <b>/ooc</b> hors RP. Animations provisoires en attendant les frames dessinées.</p>'],
    gems: () => ['Diamants', '<p class="note">Les diamants seront la monnaie premium (cosmétique uniquement, jamais d’avantage en jeu). Aucun achat réel n’est possible dans cette version.</p>']
  };

  let prevDir = 0;
  function openPanel(name) {
    if (!panels[name] || !manifest) return;
    const [title, html] = panels[name]();
    $('#sheettitle').textContent = title;
    $('#sheetbody').innerHTML = html;
    $('#sheet').classList.add('open');
    $('#sheet').dataset.panel = name;
    if (name === 'avatar' || name === 'wardrobe') { prevDir = 0; drawPreview(); }
  }
  function closePanel() { $('#sheet').classList.remove('open'); }
  function drawPreview() {
    const el = $('#prevspr'); if (!el) return;
    const o = (manifest.outfits || []).find(x => x.id === state.outfit) || manifest.outfits[0];
    const a = manifest.avatars[o.avatar];
    el.style.backgroundImage = 'url(' + a.image + ')';
    el.style.backgroundPosition = (-prevDir * 160) + 'px 0';
    el.style.backgroundSize = (a.frameWidth * 4 * 160 / a.frameWidth) + 'px 240px';
  }

  // ---------- Liaisons ----------
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-open],[data-buy-outfit],[data-wear],[data-emote],[data-dir],#saveid,#resetsave,#sheetclose,#ctxaction');
    if (!t) return;
    if (t.dataset.open) { const sheet = $('#sheet'); if (sheet.classList.contains('open') && sheet.dataset.panel === t.dataset.open) closePanel(); else openPanel(t.dataset.open); return; }
    if (t.id === 'sheetclose') return closePanel();
    if (t.id === 'ctxaction') { if (scene && nearby) scene.talkTo(nearby); return; }
    if (t.dataset.buyOutfit) {
      const o = manifest.outfits.find(x => x.id === t.dataset.buyOutfit);
      if (state.money < o.price) return ui.toast('Pas assez de C$.');
      state.money -= o.price; state.ownedOutfits.push(o.id); state.inventory.push('Tenue : ' + o.name); save(); ui.refresh();
      ui.toast(o.name + ' achetée !'); openPanel('shop'); return;
    }
    if (t.dataset.wear) {
      state.outfit = t.dataset.wear; save();
      const o = manifest.outfits.find(x => x.id === state.outfit); scene && scene.setOutfit(o.avatar);
      ui.toast('Tenue équipée'); openPanel($('#sheet').dataset.panel); return;
    }
    if (t.dataset.dir) { prevDir = (prevDir + Number(t.dataset.dir) + 4) % 4; drawPreview(); return; }
    if (t.id === 'saveid') {
      state.nickname = ($('#nick').value || 'Habitant').trim().slice(0, 16); save(); scene && scene.setNickname(state.nickname); ui.refresh(); ui.toast('Identité enregistrée'); closePanel(); return;
    }
    if (t.id === 'resetsave') { if (confirm('Effacer ta progression sur cet appareil ?')) { localStorage.removeItem('civora-save-v2'); location.reload(); } return; }
    if (t.dataset.emote && scene) {
      const p = scene.player, k = t.dataset.emote;
      const map = { wave: ['wave', '👋'], dance: ['dance', '💃🎶'], jump: ['jump', ''], laugh: ['hello', '😂'], clap: ['hello', '👏👏'], point: ['hello', '👉'] };
      const [anim, emo] = map[k]; p.playEmote(anim, anim === 'dance' ? 6 : 1.4); if (emo) scene.say(p, emo, 'emote');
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
    if (e.key === 'Escape') closePanel();
  });

  ui.refresh = ui.refresh.bind(ui);
  return ui;
}
