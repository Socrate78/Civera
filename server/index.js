import {keysFor,buy,atLift} from '../js3d/housing.js';
import {styleKeys,checkOwnedLook,purchaseStyle} from '../js3d/wardrobe.js';
import {nearBed,canFinish} from '../js3d/roleplay.js';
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
import { ROOMS, roomAt, GYM_STATIONS } from '../js3d/rooms-data.js';
import { cleanAvatar } from '../js3d/looks.js';
import { SKIN, HAIR, CLOTH, HAIRSTYLES, TOPS, BOTTOMS, SHOES, HATS, BEARDS, EYES, DEFAULT_LOOK } from '../js3d/habbo.js';

import {buildZone} from '../js3d/zone.js';
import {act,loadout} from '../js3d/duel.js';
import {readFileSync} from 'node:fs';
const city=buildZone(JSON.parse(readFileSync(new URL('../assets/kit/kit.json',import.meta.url))));
const CARE_FEE=50;
function admit(p){
  const exit=ROOMS.hospital.exit;
  p.gear=loadout(p.fitness.health);
  p.room='hospital'; p.car=null; p.pose=null; p.path=[];
  p.x=exit.x+.5; p.y=exit.y+1.5;
  p.last=Date.now();
  persist(p);
}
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
  report: db.prepare('INSERT INTO reports (reporter, target, reason, at) VALUES (?, ?, ?, ?)')
};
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
const MAP = 700, CAR_TYPES = ['citadine', 'berline', 'suv', 'sport', 'taxi', 'cabrio4', 'berline4'];
const POSES = ['normal', 'salut', 'danse', 'chaise', 'terre', 'accroupi', 'saut', 'combat', 'blesse', 'gym_bench', 'gym_lift', 'gym_cardio', 'gym_squat'];
const num = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi;
function cleanPath(p) {
  if (!Array.isArray(p)) return [];
  return p.slice(0, 200).filter(s => Array.isArray(s) && Number.isInteger(s[0]) && Number.isInteger(s[1]) && s[0] >= 0 && s[1] >= 0 && s[0] < MAP && s[1] < MAP);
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
const pub = p => ({ id: p.id, name: p.name, look: p.look, x: ROOMS[p.room]?.private?0:p.x, y: ROOMS[p.room]?.private?0:p.y, path: ROOMS[p.room]?.private?[]:p.path, car: p.car, room:ROOMS[p.room]?.private?'private':p.room, gear:p.gear, pose: p.pose });
function broadcast(m, except) { const s = JSON.stringify(m); for (const p of players.values()) if (p !== except && p.ws.readyState === 1) p.ws.send(s); }
function persist(p) { q.save.run(JSON.stringify({ look: p.look, cash:p.cash, styles:p.styles, homes:p.homes, room:p.room, hp:p.gear.hp, armor:p.gear.armor, birthDate: p.birthDate || '', fitness: p.fitness || { strength: 0, endurance: 0, health: 100 }, x: Math.floor(p.x), y: Math.floor(p.y), car: p.ownCar }), Date.now(), p.name); }

function login(ws, conn, name) {
  const row = q.get.get(name);
  // une seule connexion par compte : l'ancienne est fermée
  for (const p of players.values()) if (p.name.toLowerCase() === row.name.toLowerCase()) { send(p.ws, { t: 'kicked', msg: 'Connecté depuis un autre appareil.' }); p.ws.close(); }
  const prof = JSON.parse(row.profile);
  const p = { id: nextId++, ws, name: row.name, look: cleanLook(prof.look), x: num(prof.x, 0, MAP) ? prof.x + .5 : 42.5, y: num(prof.y, 0, MAP) ? prof.y + .5 : 39.5, path: [], car: null, ownCar: prof.car || null, last: Date.now(), chatAt: 0, chatBurst: 0, hasLook: !!prof.look, birthDate: typeof prof.birthDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(prof.birthDate) ? prof.birthDate : '', fitness: { strength: Math.max(0, Math.min(20, Number(prof.fitness?.strength) || 0)), endurance: Math.max(0, Math.min(20, Number(prof.fitness?.endurance) || 0)), health: Math.max(50, Math.min(120, Number(prof.fitness?.health) || 100)), reps: Math.max(0, Math.min(1000000, Number(prof.fitness?.reps) || 0)) } };
  p.styles=styleKeys(prof.styles,prof.look);
  p.look=checkOwnedLook(p.look,p.styles);
  p.homes=keysFor(prof.homes);
  p.room=prof.room && roomAt(p.x,p.y)===prof.room ? prof.room : null;
  if(ROOMS[p.room]?.private&&!p.homes.includes(p.room))p.room=null;
  if(!prof.look && prof.x==null){p.room='starter';p.x=687.5;p.y=321.5;}
  if(!p.room && city.nav.isStaticBlocked(Math.floor(p.x),Math.floor(p.y))) { p.x=42.5; p.y=39.5; }
  p.gear=loadout(p.fitness.health);
  if(prof.hp>0) p.gear.hp=Math.min(prof.hp,p.fitness.health);
  if(prof.hp>0 && Number.isFinite(prof.armor)) p.gear.armor=prof.armor;
  p.cash=Number.isFinite(prof.cash)?Math.max(0,prof.cash):250;
  if(prof.hp===0) admit(p);
  conn.player = p;
  players.set(p.id, p);
  const token = randomBytes(24).toString('hex');
  q.sess.run(token, row.name, Date.now());
  send(ws, { t: 'auth', ok: true, token, id: p.id, name: p.name, profile: { cash:p.cash, styles:p.styles, homes:p.homes, room:p.room, gear:p.gear, look: prof.look ? p.look : null, birthDate: p.birthDate, fitness: p.fitness, x: Math.floor(p.x), y: Math.floor(p.y), car: p.ownCar } });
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
    case 'look': p.look = cleanLook(checkOwnedLook(cleanLook(m.look),p.styles)); p.hasLook = true; broadcast({ t: 'look', id: p.id, look: p.look }); persist(p); break;
    case 'profile':
      if (typeof m.birthDate==='string' && /^\d{4}-\d{2}-\d{2}$/.test(m.birthDate) && Date.parse(m.birthDate)<=now) p.birthDate=m.birthDate;
      persist(p);
      break;
    case 'purchase': {
      const error=purchaseStyle(p,m.id,p.room);
      if(!error)persist(p);
      send(ws,{t:'stylePurchase',rid:m.rid,id:m.id,ok:!error,error,cash:p.cash,styles:p.styles});break;
    }
    case 'buyHome': {
      const r=Object.hasOwn(ROOMS,m.id)&&ROOMS[m.id];
      if(r?.private&&p.gear.hp&&atLift(p.room,p.x,p.y,r)&&buy(p,m.id))persist(p);
      send(ws,{t:'home',cash:p.cash,homes:p.homes});break;
    }
    case 'care': {
      const start=p.care;p.care=null;
      if(!p.gear.hp||!nearBed(p.room,p.x,p.y,ROOMS.ward))break;
      if(m.step==='begin')p.care={time:now,x:p.x,y:p.y};
      if(m.step==='finish'){
        if(!canFinish(start,now,p.x,p.y))return send(ws,{t:'sys',text:'Soins interrompus. Recommence près du lit.'});
        p.gear.hp=p.fitness.health;persist(p);
        broadcast({t:'gear',id:p.id,gear:p.gear});
        send(ws,{t:'sys',text:'Bilan terminé · Santé '+p.gear.hp});
      }
      break;
    }
    case 'service':
      if(!p.room && p.gear.hp && now-(p.lastService||0)>10000 &&
        [[8,27],[50,34],[17,27],[3,27]].some(([x,y])=>Math.hypot(p.x-x-.5,p.y-y-.5)<4)){
        p.cash+=75; p.lastService=now; persist(p);
      }
      send(ws,{t:'wallet',cash:p.cash}); break;
    case 'rep': {
      if(p.room!=='gym' || now-(p.lastRep||0)<1000 || !p.gear.hp) return;
      const station=GYM_STATIONS.find(s=>Math.hypot(p.x-s.x,p.y-s.y)<.8 && p.pose==='gym_'+s.mode);
      if(!station) return;
      p.lastRep=now;
      const f=p.fitness;
      f.reps=Math.min(1000000,f.reps+1);
      if(!(f.reps%5) && station.mode!=='cardio') f.strength=Math.min(20,f.strength+1);
      if(!(f.reps%5) && (station.mode==='cardio' || !(f.reps%10))) f.endurance=Math.min(20,f.endurance+1);
      if(!(f.reps%15) && f.health<120) { f.health++; p.gear.hp++; }
      send(ws,{t:'fitness',fitness:f,gear:p.gear});
      persist(p);
      break;
    }
    case 'duel': {
      const victim=players.get(m.target);
      const result=act(p,m,victim,city.nav,now);
      if(!result) return;
      broadcast({t:'gear',id:p.id,gear:p.gear,shot:m.action==='fire',motion:m.action==='equip'&&!m.weapon?'holster':m.action,hit:result==='hit'?victim.id:null});
      if(result==='hit'){
        broadcast({t:'gear',id:victim.id,gear:victim.gear});
        if(!victim.gear.hp){
          const fee=Math.min(CARE_FEE,victim.cash);
          victim.cash-=fee;
          // Le débit et les PV nuls sont sauvegardés ensemble avant le délai.
          persist(victim);
          send(victim.ws,{t:'wallet',cash:victim.cash,fee});
          setTimeout(()=>{
          if(!players.has(victim.id)) return;
          admit(victim);
          send(victim.ws,{t:'correct',x:victim.x,y:victim.y,room:victim.room});
          broadcast({t:'pos',...pub(victim)},victim);
          broadcast({t:'gear',id:victim.id,gear:victim.gear});
          },4000);
        }
      }
      break;
    }
    case 'pos': {
      if (!num(m.x, 0, MAP) || !num(m.y, 0, MAP)) return;
      // anti-téléportation : vitesse max (à pied 2,4 c/s, en voiture 6 c/s) avec marge
      const dt = Math.max(.05, (now - p.last) / 1000), maxD = (m.car ? 7 : 3.2) * dt + 2;
      // passage par une porte : de la rue devant la porte vers l'entrée de la pièce, ou l'inverse
      const target = Object.hasOwn(ROOMS,m.warp) && ROOMS[m.warp], out = m.warp === 'out';
      const R = target && (!target.private||p.homes.includes(m.warp)) && (target.parent||null)===(p.room||null) && target;
      const near = (a, b, c, d, r) => Math.hypot(a - c, b - d) < r;
      const warped = (R && near(p.x, p.y, R.door.x + .5, R.door.y + .5, 3) && near(m.x, m.y, R.exit.x + .5, R.exit.y + 1.5, 1.5)) ||
        (out && Object.values(ROOMS).some(Q => Q===ROOMS[p.room] && near(p.x, p.y, Q.exit.x + .5, Q.exit.y + .5, 3) && near(m.x, m.y, Q.door.x + .5, Q.door.y + .5, 1.5)));
      if (!p.gear.hp || (!warped && (m.warp || Math.hypot(m.x-p.x,m.y-p.y)>maxD ||
          (p.room ? roomAt(m.x,m.y)!==p.room : city.nav.isStaticBlocked(Math.floor(m.x),Math.floor(m.y)))))) { send(ws, { t: 'correct', room:p.room, x: p.x, y: p.y }); p.last = now; return; }
      if(warped){ p.room=out?(ROOMS[p.room]?.parent||null):m.warp; p.gear.weapon=null; }
      if(p.care && (warped || Math.hypot(m.x-p.care.x,m.y-p.care.y)>=.2))p.care=null;
      p.x = m.x; p.y = m.y; p.last = now; p.posInit = true;
      p.path = cleanPath(m.path);
      p.car = m.car && CAR_TYPES.includes(m.car.type) ? { type: m.car.type, color: String(m.car.color || 'blanc').slice(0, 12), rot: num(m.car.rot, -20, 20) ? m.car.rot : 0 } : null;
      if (m.ownCar && CAR_TYPES.includes(m.ownCar.type) && num(m.ownCar.x, 0, MAP) && num(m.ownCar.y, 0, MAP)) p.ownCar = { type: m.ownCar.type, color: String(m.ownCar.color).slice(0, 12), x: Math.floor(m.ownCar.x), y: Math.floor(m.ownCar.y), rot: num(m.ownCar.rot, -20, 20) ? m.ownCar.rot : 0 };
      p.pose = POSES.includes(m.pose) ? m.pose : null;
      broadcast({ t: 'pos', id: p.id, x: ROOMS[p.room]?.private?0:p.x, y: ROOMS[p.room]?.private?0:p.y, path: ROOMS[p.room]?.private?[]:p.path, car: p.car, room:ROOMS[p.room]?.private?'private':p.room, gear:p.gear, pose: p.pose }, p);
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
      else for (const o of players.values()) if ((!ROOMS[p.room]?.private||o===p) && o.room===p.room && Math.hypot(o.x - p.x, o.y - p.y) < 16) send(o.ws, msg);
      break;
    }
    case 'pm': {
      const text = cleanText(m.text); if (!text) return;
      const to = [...players.values()].find(o => o.name.toLowerCase() === String(m.to || '').toLowerCase());
      if (!to) return send(ws, { t: 'sys', text: `${m.to} n’est pas connecté.` });
      send(to.ws, { t: 'pm', from: p.name, text }); send(ws, { t: 'pm', to: to.name, text, mine: true });
      break;
    }
    case 'report': {
      q.report.run(p.name, String(m.target || '').slice(0, 16), cleanText(m.reason), now);
      send(ws, { t: 'sys', text: 'Signalement envoyé à la modération. Merci.' });
      break;
    }
  }
}

// ---------- réseau ----------
const http = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); res.end(`CIVORA serveur — ${players.size} joueur(s) en ligne\n`); });
const wss = new WebSocketServer({ server: http, maxPayload: 16 * 1024 });
wss.on('connection', ws => {
  const conn = { player: null, tries: 0, msgs: 0, since: Date.now() };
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
setInterval(() => { for (const p of players.values()) persist(p); }, 30000);
http.listen(PORT, () => console.log(`CIVORA serveur sur le port ${PORT}`));

