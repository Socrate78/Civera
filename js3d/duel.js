// Le serveur possède les PV, les chargeurs et la durabilité du gilet.
export const guns = {
  chrome: { name:'Chrome', capacity:12, damage:24, delay:380, range:11 },
  pulse: { name:'Pulse', capacity:20, damage:15, delay:170, range:8 }
};
export function loadout(max=100) {
  return {hp:max, weapon:null, vest:false, armor:50, ammo:{chrome:12,pulse:20}, ready:0};
}
export function lineClear(nav,a,b) {
  const n=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)*8);
  for(let i=0;i<=n;i++){
    const t=i/(n||1);
    if(nav.isStaticBlocked(Math.floor(a.x+(b.x-a.x)*t),Math.floor(a.y+(b.y-a.y)*t))) return false;
  }
  return true;
}
export function act(p,m,target,nav,now) {
  const f=p.gear;
  if(p.room || p.car || !f.hp) return false;
  if(m.action==='vest'){ f.vest=!f.vest && f.armor>0; return true; }
  if(m.action==='equip' && (m.weapon===null || Object.hasOwn(guns,m.weapon))){
    f.weapon=m.weapon;
    return true;
  }
  const g=guns[f.weapon];
  if(!g || now<f.ready) return false;
  if(m.action==='reload'){
    if(f.ammo[f.weapon]>=g.capacity) return false;
    f.ammo[f.weapon]=g.capacity;
    f.ready=now+1250;
    return true;
  }
  if(m.action!=='fire' || !f.ammo[f.weapon]) return false;
  f.ready=now+g.delay;
  f.ammo[f.weapon]--;
  const hit=target?.gear;
  if(!hit || target===p || !hit.weapon || !hit.hp || target.room || target.car ||
     Math.hypot(p.x-target.x,p.y-target.y)>g.range || !lineClear(nav,p,target)) return true;
  const absorbed=hit.vest?Math.min(hit.armor,g.damage):0;
  hit.armor-=absorbed;
  if(!hit.armor) hit.vest=false;
  hit.hp=Math.max(0,hit.hp-g.damage+absorbed);
  if(!hit.hp) hit.weapon=null;
  return 'hit';
}
