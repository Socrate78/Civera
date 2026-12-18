// Serveur multijoueur de CIVORA.
// - Comptes : pseudo unique + mot de passe (haché avec scrypt), jeton de session.
// - Monde : positions, trajets, véhicules et looks des joueurs connectés, diffusés aux autres.
// - Chat : local (joueurs proches), global, messages privés ; limites anti-abus.
// - Sauvegarde : personnage (look, position, voiture) dans SQLite, côté serveur.
// Le client n'est jamais cru sur parole : tout ce qu'il envoie est vérifié ici.
import { WebSocketServer } from 'ws';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { ROOMS } from '../js3d/rooms-data.js';
import { cleanAvatar } from '../js3d/looks.js';
import { MAP_SIZE, isMapCoordinate, isMovementWithinLimit, consumeWindowLimit } from './validation.js';
import { SKIN, HAIR, CLOTH, HAIRSTYLES, TOPS, BOTTOMS, SHOES, HATS, BEARDS, EYES, DEFAULT_LOOK } from '../js3d/habbo.js';

const PORT = +process.env.PORT || 8790;
const DATA = process.env.DATA_DIR || new URL('./data/', import.meta.url).pathname;
mkdirSync(DATA, { recursive: true });

// ---------- base de données ----------
const db = new DatabaseSync(DATA + 'civora.sqlite');
db.exec(`CREATE TABLE IF NOT EXISTS accounts (
  name TEXT PRIMARY KEY COLLATE NOCASE, salt TEXT NOT NULL, hash TEXT NOT NULL,
  profile TEXT NOT NULL, created INTEGER NOT NULL, last INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, name TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY, reporter TEXT, target TEXT, reason TEXT, at INTEGER);`);
const q = {
  get: db.prepare('SELECT * FROM accounts WHERE name = ?'),
  add: db.prepare('INSERT INTO accounts (name, salt, hash, profile, created, last) VALUES (?, ?, ?, ?, ?, ?)'),
  save: db.prepare('UPDATE accounts SET profile = ?, last = ? WHERE name = ?'),
  sess: db.prepare('INSERT INTO sessions (token, name, created) VALUES (?, ?, ?)'),
  sessGet: db.prepare('SELECT * FROM sessions WHERE token = ?'),
  sessDelName: db.prepare('DELETE FROM sessions WHERE name = ?'),
  sessDelExpired: db.prepare('DELETE FROM sessions WHERE created < ?'),
  report: db.prepare('INSERT INTO reports (reporter, target, reason, at) VALUES (?, ?, ?, ?)')
};
// Les sessions expirées ne doivent pas s'accumuler dans la base.
q.sessDelExpired.run(Date.now() - 30 * 86400e3);
const hashPass = (pass, salt) => scryptSync(pass, salt, 32).toString('hex');

// ---------- validation ----------
const NAME_RE = /^[A-Za-z0-9._-]{3,16}$/;
const ALLOWED = {
  gender: ['m', 'f'], skin: Object.keys(SKIN), hair: Object.keys(HAIR), hairStyle: [...new Set([...Object.keys(HAIRSTYLES.m), ...Object.keys(HAIRSTYLES.f)])],
  beard: Object.keys(BEARDS), eyes: Object.keys(EYES), top: Object.keys(TOPS), topColor: Object.keys(CLOTH), bottom: Object.keys(BOTTOMS), bottomColor: Object.keys(CLOTH),
  shoes: Object.keys(SHOES), shoesColor: Object.keys(CLOTH), hat: Object.keys(HATS), hatColor: Object.keys(CLOTH)
};
function cleanLook(l) {
  const out = { ...DEFAULT_LOOK };
  if (!l || typeof l !== 'object') return out;
  for (const k of Object.keys(ALLOWED)) if (ALLOWED[k].includes(l[k])) out[k] = l[k];
  out.glasses = !!l.glasses; out.chain = !!l.chain;
  Object.assign(out, cleanAvatar(l));   // sexe, tenue et coupe de la version 3D
  return out;
}
const CAR_TYPES = ['citadine', 'berline', 'suv', 'sport', 'taxi', 'cabrio4', 'berline4'];
const POSES = ['salut', 'danse', 'chaise', 'terre', 'accroupi', 'saut', 'combat', 'blesse'];
const num = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi;
function cleanPath(p) {
  if (!Array.isArray(p)) return [];
  return p.slice(0, 200).filter(s => Array.isArray(s) && Number.isInteger(s[0]) && Number.isInteger(s[1]) && s[0] >= 0 && s[1] >= 0 && s[0] < MAP_SIZE && s[1] < MAP_SIZE);
}
// filtre simple des insultes (modération de base, à compléter)
const BAD = ['connard', 'connasse', 'salope', 'pute', 'enculé', 'encule', 'nique', 'fdp', 'pd ', 'negro', 'bougnoule'];
function cleanText(t) {
  let s = String(t || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 120);
  for (const w of BAD) s = s.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), m => '*'.repeat(m.length));
  return s;
}

// ---------- monde ----------
const players = new Map();    // id -> joueur connecté
let nextId = 1;
const send = (ws, m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
const pub = p => ({ id: p.id, name: p.name, look: p.look, x: p.x, y: p.y, path: p.path, car: p.car, pose: p.pose });
function broadcast(m, except) { const s = JSON.stringify(m); for (const p of players.values()) if (p !== except && p.ws.readyState === 1) p.ws.send(s); }
function persist(p) { q.save.run(JSON.stringify({ look: p.look, x: Math.floor(p.x), y: Math.floor(p.y), car: p.ownCar }), Date.now(), p.name); }

function login(ws, conn, name) {
  const row = q.get.get(name);
  // une seule connexion par compte : l'ancienne est fermée
  for (const p of players.values()) if (p.name.toLowerCase() === row.name.toLowerCase()) { send(p.ws, { t: 'kicked', msg: 'Connecté depuis un autre appareil.' }); p.ws.close(); }
  const prof = JSON.parse(row.profile);
  const p = { id: nextId++, ws, name: row.name, look: cleanLook(prof.look), x: isMapCoordinate(prof.x) ? prof.x + .5 : 158.5, y: isMapCoordinate(prof.y) ? prof.y + .5 : 89.5, path: [], car: null, ownCar: prof.car || null, last: Date.now(), posInit: true, chatAt: 0, chatBurst: 0, hasLook: !!prof.look };
  conn.player = p;
  players.set(p.id, p);
  // Un seul appareil/session par compte : invalide aussi les anciens jetons
  // avant d'en émettre un nouveau, y compris lors d'une reprise de session.
  q.sessDelName.run(row.name);
  const token = randomBytes(24).toString('hex');
  q.sess.run(token, row.name, Date.now());
  send(ws, { t: 'auth', ok: true, token, id: p.id, name: p.name, profile: { look: prof.look ? p.look : null, x: Math.floor(p.x), y: Math.floor(p.y), car: p.ownCar } });
  send(ws, { t: 'snap', players: [...players.values()].filter(o => o !== p).map(pub) });
  broadcast({ t: 'join', p: pub(p) }, p);
  console.log(`+ ${p.name} (${players.size} en ligne)`);
}

function handle(ws, conn, m) {
  const p = conn.player;
  if (!p) {
    if (m.t === 'register' || m.t === 'login') {
      if (conn.tries++ > 8) return send(ws, { t: 'auth', ok: false, err: 'Trop de tentatives, réessaie plus tard.' });
      const name = String(m.name || ''), pass = String(m.pass || '');
      if (!NAME_RE.test(name)) return send(ws, { t: 'auth', ok: false, err: 'Pseudo : 3 à 16 caractères (lettres, chiffres, . _ -).' });
      if (pass.length < 6 || pass.length > 64) return send(ws, { t: 'auth', ok: false, err: 'Mot de passe : 6 caractères minimum.' });
      const row = q.get.get(name);
      if (m.t === 'register') {
        if (row) return send(ws, { t: 'auth', ok: false, err: 'Ce pseudo est déjà pris.' });
        const salt = randomBytes(16).toString('hex');
        q.add.run(name, salt, hashPass(pass, salt), JSON.stringify({}), Date.now(), Date.now());
        return login(ws, conn, name);
      }
      if (!row) return send(ws, { t: 'auth', ok: false, err: 'Pseudo ou mot de passe incorrect.' });
      const ok = timingSafeEqual(Buffer.from(hashPass(pass, row.salt), 'hex'), Buffer.from(row.hash, 'hex'));
      if (!ok) return send(ws, { t: 'auth', ok: false, err: 'Pseudo ou mot de passe incorrect.' });
      return login(ws, conn, row.name);
    }
    if (m.t === 'resume') {
      const s = q.sessGet.get(String(m.token || ''));
      if (!s || Date.now() - s.created > 30 * 86400e3) return send(ws, { t: 'auth', ok: false, err: '', expired: true });
      return login(ws, conn, s.name);
    }
    return;
  }
  const now = Date.now();
  switch (m.t) {
    case 'look': p.look = cleanLook(m.look); p.hasLook = true; broadcast({ t: 'look', id: p.id, look: p.look }, p); persist(p); break;
    case 'pos': {
      if (!isMapCoordinate(m.x) || !isMapCoordinate(m.y)) return;
      // Anti-téléportation : plafond contrôlé côté serveur, avec marge pour le réseau.
      // Le client ne décide pas lui-même s'il mérite le plafond voiture : cela éviterait de
      // transformer un simple champ m.car en autorisation de téléportation.
      // La marge absorbe les à-coups réseau ; les paquets voiture arrivent toutes les 200 ms.
      const dt = Math.max(.05, (now - p.last) / 1000), maxSpeed = 3.2;
      // passage par une porte : de la rue devant la porte vers l'entrée de la pièce, ou l'inverse
      const R = typeof m.warp === 'string' && ROOMS[m.warp], out = m.warp === 'out';
      const near = (a, b, c, d, r) => Math.hypot(a - c, b - d) < r;
      const warped = (R && near(p.x, p.y, R.door.x + .5, R.door.y + .5, 3) && near(m.x, m.y, R.exit.x + .5, R.exit.y + 1.5, 1.5)) ||
        (out && Object.values(ROOMS).some(Q => near(p.x, p.y, Q.exit.x + .5, Q.exit.y + .5, 3) && near(m.x, m.y, Q.door.x + .5, Q.door.y + .5, 1.5)));
      if (!warped && !isMovementWithinLimit(p.x, p.y, m.x, m.y, dt, maxSpeed) && p.posInit) { send(ws, { t: 'correct', x: p.x, y: p.y }); p.last = now; return; }
      p.x = m.x; p.y = m.y; p.last = now; p.posInit = true;
      p.path = cleanPath(m.path);
      p.car = m.car && CAR_TYPES.includes(m.car.type) ? { type: m.car.type, color: String(m.car.color || 'blanc').slice(0, 12), rot: num(m.car.rot, -20, 20) ? m.car.rot : 0 } : null;
      if (m.ownCar && CAR_TYPES.includes(m.ownCar.type) && isMapCoordinate(m.ownCar.x) && isMapCoordinate(m.ownCar.y)) p.ownCar = { type: m.ownCar.type, color: String(m.ownCar.color).slice(0, 12), x: Math.floor(m.ownCar.x), y: Math.floor(m.ownCar.y), rot: num(m.ownCar.rot, -20, 20) ? m.ownCar.rot : 0 };
      p.pose = POSES.includes(m.pose) ? m.pose : null;
      broadcast({ t: 'pos', id: p.id, x: p.x, y: p.y, path: p.path, car: p.car, pose: p.pose }, p);
      break;
    }
    case 'chat': {
      // limite : 5 messages en rafale puis 1 toutes les 1,2 s
      p.chatBurst = Math.max(0, p.chatBurst - (now - p.chatAt) / 1200); p.chatAt = now;
      if (p.chatBurst > 5) return send(ws, { t: 'sys', text: 'Doucement ! Attends un peu avant d’écrire.' });
      p.chatBurst++;
      const text = cleanText(m.text); if (!text) return;
      const scope = m.scope === 'global' ? 'global' : 'local';
      const msg = { t: 'chat', id: p.id, name: p.name, text, scope };
      if (scope === 'global') broadcast(msg);
      else for (const o of players.values()) if (Math.hypot(o.x - p.x, o.y - p.y) < 16) send(o.ws, msg);
      break;
    }
    case 'pm': {
      if (!consumeWindowLimit(conn.pmLimit, now, 8, 10000)) return send(ws, { t: 'sys', text: 'Trop de messages privés. Attends quelques secondes.' });
      const text = cleanText(m.text); if (!text) return;
      const to = [...players.values()].find(o => o.name.toLowerCase() === String(m.to || '').toLowerCase());
      if (!to) return send(ws, { t: 'sys', text: `${m.to} n’est pas connecté.` });
      send(to.ws, { t: 'pm', from: p.name, text }); send(ws, { t: 'pm', to: to.name, text, mine: true });
      break;
    }
    case 'report': {
      if (!consumeWindowLimit(conn.reportLimit, now, 3, 60 * 60 * 1000)) return send(ws, { t: 'sys', text: 'Limite de signalements atteinte. Réessaie plus tard.' });
      const target = String(m.target || '').trim().slice(0, 16);
      const reason = cleanText(m.reason);
      if (!target || !reason) return;
      q.report.run(p.name, target, reason, now);
      send(ws, { t: 'sys', text: 'Signalement envoyé à la modération. Merci.' });
      break;
    }
  }
}

// ---------- réseau ----------
const startedAt = Date.now();
const http = createServer((req, res) => {
  if (req.url === '/health') {
    try {
      db.prepare('SELECT 1').get();
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ status: 'ok', players: players.size, uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000) }));
    } catch {
      res.writeHead(503, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ status: 'error' }));
    }
    return;
  }
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
  res.end(`CIVORA serveur — ${players.size} joueur(s) en ligne\\n`);
});
const wss = new WebSocketServer({ server: http, maxPayload: 16 * 1024 });
wss.on('connection', ws => {
  const conn = { player: null, tries: 0, msgs: 0, since: Date.now(), pmLimit: {}, reportLimit: {} };
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', raw => {
    // limite globale : 40 messages / seconde
    if (Date.now() - conn.since > 1000) { conn.since = Date.now(); conn.msgs = 0; }
    if (++conn.msgs > 40) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m && typeof m.t === 'string') { try { handle(ws, conn, m); } catch (e) { console.error(e); } }
  });
  ws.on('close', () => {
    const p = conn.player; if (!p || players.get(p.id) !== p) return;
    persist(p); players.delete(p.id);
    broadcast({ t: 'leave', id: p.id });
    console.log(`- ${p.name} (${players.size} en ligne)`);
  });
});
const saveTimer = setInterval(() => { for (const p of players.values()) persist(p); }, 30000);
// Détecte les connexions WebSocket mortes (perte réseau / téléphone en veille).
const heartbeatTimer = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
}, 30000);

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`CIVORA arrêt demandé (${signal}) : sauvegarde des joueurs...`);
  clearInterval(saveTimer);
  clearInterval(heartbeatTimer);
  for (const p of players.values()) persist(p);
  for (const ws of wss.clients) ws.terminate();
  // Le serveur HTTP est fourni de l'extérieur à WebSocketServer :
  // fermer le WSS avec un callback avant http.close créerait une attente circulaire.
  wss.close();
  http.close(() => {
    db.close();
    console.log('CIVORA arrêté proprement.');
    process.exit(0);
  });
}
process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));

http.listen(PORT, () => console.log(`CIVORA serveur sur le port ${PORT}`));
