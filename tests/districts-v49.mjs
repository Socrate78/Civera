import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildZone, T } from '../js3d/zone.js';
import { ROOMS, roomAt } from '../js3d/rooms-data.js';
import { HEIGHT, LAYOUT } from '../js3d/interior-layouts.js';
import { NavGrid } from '../js/core/pathfinding.js';
const json=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
const kit=json('assets/kit/kit.json'), furniture=json('assets/interieur/meubles.json');
const m=buildZone(kit);
assert(m.themed.length>=80);
assert.equal(new Set(m.themed.map(b=>b.kind)).size,12);
for(const b of m.themed) {
  const x=Math.floor((b.x+b.right)/2);
  for(let z=b.z+1;z<b.bottom;z++) assert(!m.nav.isStaticBlocked(x,z),b.kind+' walkway');
}
for(const name of ['Île des Coraux · Resort','Cour résidentielle de Westside','Calle Notte · Quartier de nuit','Boulevard des Hôtels','Dépôt industriel de Vice']) {
  const l=m.landmarks.find(l=>l.name===name);assert(l,name);
  assert(m.nav.findPath(m.spawn.x,m.spawn.y,l.door.x,l.door.y),name+' accessible');
}
function roomGrid(id){
  const r=ROOMS[id],l=LAYOUT[id],nav=new NavGrid(r.w,r.d);
  for(const [key,fx,fz,h] of [...l.items.filter(a=>a[0]!=='tapis_salon').map(a=>[...a,HEIGHT[a[0]]]),...(l.kitItems||[])]){
    const meta=furniture[key]||kit[key];assert(meta && h,key);
    const s=meta.h/h,k=.7071*s,w=meta.fx*meta.w/k,d=(1-meta.fx)*meta.w/k;
    for(let z=Math.floor(fz-d+.25);z<Math.ceil(fz-.25);z++)for(let x=Math.floor(fx-w+.25);x<Math.ceil(fx-.25);x++)nav.block(x,z);
  }
  const ex=r.exit.x-r.ox;nav.blocked[ex]=0;nav.blocked[r.w+ex]=0;
  assert(nav.findPath(ex,1,ex,0),id+' exit');
  return nav;
}
const catalog=Object.keys(ROOMS).filter(id=>id.startsWith('catalog_'));assert.equal(catalog.length,10);
for(const id of [...catalog,'miami_rooftop']){
  const r=ROOMS[id],nav=roomGrid(id);
  for(let z=r.oz;z<r.oz+r.d;z++)for(let x=r.ox;x<r.ox+r.w;x++){
    assert.equal(roomAt(x,z),id);assert.equal(m.at(x,z),T.WATER);
  }
  if(!r.parent){
    assert(m.objects.some(o=>o.key===id&&Math.floor(o.fx-o.w/2)===r.door.x&&Math.floor(o.fz+1)===r.door.y),id+' physical exterior');
    assert(m.nav.findPath(m.spawn.x,m.spawn.y,r.door.x,r.door.y),id+' outdoor entry');
  } else {
    assert.equal(roomAt(r.door.x,r.door.y),r.parent);
    const pr=ROOMS[r.parent],pn=roomGrid(r.parent);
    assert(pn.findPath(pr.exit.x-pr.ox,1,r.door.x-pr.ox,r.door.y-pr.oz),id+' access from parent');
  }
  const ex=r.exit.x-r.ox;
  let reachable=0,free=0;
  for(let z=0;z<r.d;z++)for(let x=0;x<r.w;x++)if(!nav.isStaticBlocked(x,z)){
    free++;if(nav.findPath(ex,1,x,z))reachable++;
  }
  assert(reachable/free>.9,id+' furniture accessibility '+reachable+'/'+free);
}
console.log(m.themed.length+' themed blocks, 12 layouts, island, 10 catalogue interiors and rooftop access OK');
