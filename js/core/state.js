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
  look: saved.look || 'Streetwear'
};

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
