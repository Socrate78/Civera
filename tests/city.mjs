import assert from 'node:assert/strict';
import {buildZone,T} from '../js3d/zone.js';
import {ROOMS} from '../js3d/rooms-data.js';
import kit from '../assets/kit/kit.json' with {type:'json'};
const m=buildZone(kit);
for(const [id,{door:{x,y}}] of Object.entries(ROOMS)){
  const path=m.nav.findPath(m.spawn.x,m.spawn.y,x,y,'test');
  console.log(id,path?.length,m.objects.find(o=>o.solid && x+.5>=o.fx-o.w && x+.5<=o.fx && Math.floor(o.fz)===y)?.key);
  assert.deepEqual(path?.at(-1),{x,y});
}
for(let z=0;z<m.H;z++)for(let x=0;x<m.W;x++)
  assert.equal(m.at(x,z)===T.ROAD,m.roadX(x,z)!=null||m.roadZ(x,z)!=null);
console.log(m.objects.length);
