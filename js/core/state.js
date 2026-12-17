// État du joueur, sauvegarde locale et quêtes.
// Clé de sauvegarde conservée depuis la v2 pour ne pas perdre la progression existante.
const SAVE_KEY = 'civora-save-v2';

let saved = {};
try { saved = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); } catch (e) { saved = {}; }

export const state = {
  xp: saved.xp || 0,
  money: saved.money ?? 150,
  gems: saved.gems ?? 10,
  level: saved.level || 1,
  met: !!saved.met,
  parcels: saved.parcels || 0,
  cafe: !!saved.cafe,
  wish: !!saved.wish,
  nickname: (saved.nickname && saved.nickname !== 'TOI') ? saved.nickname : 'SofianM',
  chat: saved.chat || [],
  inventory: saved.inventory || ['Téléphone', 'Tenue de départ'],
  outfit: saved.outfit || 'sofian',
  ownedOutfits: saved.ownedOutfits || ['sofian'],
  // Immobilier : un studio gratuit pour tout le monde, d'autres biens à acheter (plusieurs possibles).
  properties: saved.properties || [{ id: 'p-studio', type: 'studio', floor: 'bois', wall: 'creme', furni: [
    { uid: 'a1', type: 'bed', x: 5, y: 0, rot: 0 },
    { uid: 'a2', type: 'chair', x: 1, y: 4, rot: 3 },
    { uid: 'a3', type: 'dining_table', x: 2, y: 4, rot: 0 },
    { uid: 'a4', type: 'plant', x: 7, y: 7, rot: 0 }
  ] }],
  furniInv: saved.furniInv || [],        // meubles achetés pas encore posés : [{uid,type}]
  weapons: saved.weapons || [],          // armes possédées : ['pistol', 'bat', ...]
  equipped: saved.equipped || null,      // arme en main
  permit: !!saved.permit,                // permis de port d'arme (RP)
  cars: saved.cars || [],                // véhicules possédés : {id, model, color, room, x, y, dir}
  room: saved.room || 'lobby',
  pos: saved.pos || null,                 // position dans le monde ouvert
  created: !!saved.created,              // personnage créé ?
  look: saved.look && typeof saved.look === 'object' ? saved.look : null,
  hp: saved.hp ?? 100,
  zoom: saved.zoom || 1,
  motto: saved.motto || '',
  identity: saved.identity || { first: '', last: '', birth: '' },
  worldV: saved.worldV || (saved.pos ? 1 : 2)
};

// Catalogue immobilier (prix en C$, monnaie du jeu). Le studio est gratuit et non revendable.
export const PROPERTY_TYPES = {
  studio: { name: 'Studio — Résidence Les Lilas', w: 8, h: 8, price: 0, kind: 'Appartement', desc: '8×8 · logement de départ gratuit' },
  appart: { name: 'Appartement — Vue Centre', w: 11, h: 9, price: 2500, kind: 'Appartement', desc: '11×9 · près de l’avenue' },
  loft: { name: 'Loft — Panorama', w: 13, h: 10, price: 8000, kind: 'Appartement', desc: '13×10 · grand volume' },
  maison: { name: 'Maison — Les Pins', w: 12, h: 10, price: 20000, kind: 'Maison', desc: '12×10 · avec jardin' },
  villa: { name: 'Villa — Ocean Side', w: 13, h: 10, price: 60000, kind: 'Maison', desc: '13×10 · avec piscine' }
};

// Les biens sont désormais des parcelles du monde ouvert (une par type) : migration des anciennes sauvegardes.
(function migrate() {
  const seen = new Set(); const keep = [];
  for (const p of state.properties) {
    if (seen.has(p.type)) { for (const f of p.furni) state.furniInv.push({ uid: f.uid || Math.random().toString(36).slice(2, 9), type: f.type }); continue; }
    seen.add(p.type);
    const t = PROPERTY_TYPES[p.type];
    p.furni = p.furni.filter(f => {
      const ok = f.x >= 0 && f.y >= 0 && f.x < t.w && f.y < t.h;
      if (!ok) state.furniInv.push({ uid: f.uid || Math.random().toString(36).slice(2, 9), type: f.type });
      return ok;
    });
    keep.push(p);
  }
  state.properties = keep;
  if (!state.properties.find(p => p.type === 'studio')) state.properties.unshift({ id: 'p-studio', type: 'studio', floor: 'bois', wall: 'creme', furni: [] });
})();

export function uid() { return Math.random().toString(36).slice(2, 9); }

const listeners = new Set();
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { listeners.forEach(fn => fn(state)); }

export function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* stockage indisponible (navigation privée) */ }
  emit();
}

export function xpForLevel(level) { return level * 100; }

export function addXP(n, notify) {
  state.xp += n;
  while (state.xp >= xpForLevel(state.level)) {
    state.xp -= xpForLevel(state.level);
    state.level++;
    state.money += 100;
    notify && notify('NIVEAU ' + state.level + ' DÉBLOQUÉ · +100 C$');
  }
  save();
}

export function addMoney(n) { state.money += n; save(); }

export function rankName(level) {
  return level < 3 ? 'Habitant' : level < 6 ? 'Citoyen' : 'Icône locale';
}

export const quests = [
  { id: 'meet', name: 'Bienvenue au Civora Hotel', desc: 'Parle à Yanis près des grandes fenêtres.', reward: '40 XP · 50 C$', done: () => state.met },
  { id: 'cafe', name: 'Pause café', desc: 'Passe saluer Lyes derrière le comptoir du café.', reward: '50 XP · 60 C$', done: () => state.cafe },
  { id: 'parcel', name: 'Le coursier', desc: 'Récupère trois colis auprès de Marco, à la réception.', reward: '70 XP · 90 C$ (+30 C$ par colis)', done: () => state.parcels >= 3 },
  { id: 'wish', name: 'Un vœu', desc: 'Fais un vœu à la fontaine du lobby.', reward: '20 XP · 10 C$', done: () => state.wish }
];
