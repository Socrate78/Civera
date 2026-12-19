import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildZone, T } from '../js3d/zone.js';
import { ROOMS, roomAt, GYM_STATIONS } from '../js3d/rooms-data.js';
import { HEIGHT, LAYOUT } from '../js3d/interior-layouts.js';
import { NavGrid } from '../js/core/pathfinding.js';
const json=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
const kit=json('assets/kit/kit.json'), furniture=json('assets/interieur/meubles.json');
const m=buildZone(kit);
assert(m.themed.length>=70);
assert(new Set(m.themed.map(b=>b.kind)).size>=8);
for(const b of m.themed) {
  const x=Math.floor((b.x+b.right)/2);
  for(let z=b.z+1;z<b.bottom;z++) assert(!m.nav.isStaticBlocked(x,z),b.kind+' walkway');
}
for(const name of ['Marché de Westside','Jardin de Little Havana','Ateliers du Sud','Palms Resort','Place des Arts','Bois des Palmiers']) {
  const l=m.landmarks.find(l=>l.name===name);assert(l,name);
  assert(m.nav.findPath(m.spawn.x,m.spawn.y,l.door.x,l.door.y),name+' accessible');
}
for(const id of ['catalog_police','catalog_garage','catalog_diner']){
  const r=ROOMS[id], l=LAYOUT[id];
  assert(m.nav.findPath(m.spawn.x,m.spawn.y,r.door.x,r.door.y),id+' outdoor entry');
  const nav=new NavGrid(r.w,r.d);
  for(let z=r.oz;z<r.oz+r.d;z++)for(let x=r.ox;x<r.ox+r.w;x++){
    assert.equal(roomAt(x,z),id);assert.equal(m.at(x,z),T.WATER);
  }
  for(const [key,fx,fz,h] of [...l.items.map(a=>[...a,HEIGHT[a[0]]]),...(l.kitItems||[])]){
    const meta=furniture[key]||kit[key];assert(meta && h,key);
    const s=meta.h/h,k=.7071*s,w=meta.fx*meta.w/k,d=(1-meta.fx)*meta.w/k;
    for(let z=Math.floor(fz-d+.25);z<Math.ceil(fz-.25);z++)for(let x=Math.floor(fx-w+.25);x<Math.ceil(fx-.25);x++)nav.block(x,z);
  }
  const ex=r.exit.x-r.ox;nav.blocked[ex]=0;nav.blocked[r.w+ex]=0;
  assert(nav.findPath(ex,1,ex,0),id+' exit');
  assert(nav.findPath(ex,1,Math.floor(r.w/2),Math.floor(r.d/2)),id+' reachable interior center');
}
assert.equal(GYM_STATIONS.length,8);
for(const s of GYM_STATIONS)assert.equal(roomAt(s.x,s.y),'gym');
console.log(m.themed.length+' themed blocks, at least 8 layouts, 6 reachable landmarks, 3 room entries/exits OK');

