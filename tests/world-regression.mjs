import assert from 'node:assert/strict';
import fs from 'node:fs';
import {buildZone,T,W,H} from '../js3d/zone.js';
import {ROOMS} from '../js3d/rooms-data.js';
const map=buildZone(JSON.parse(fs.readFileSync(new URL('../assets/kit/kit.json',import.meta.url))));
assert.equal(W,700); assert.equal(H,700);
const {x:sx,y:sy}=map.spawn;
for (const {name,door:{x,y}} of [...Object.values(ROOMS),...map.landmarks,{name:'Sud-est',door:{x:650,y:650}}]){
  const p=map.nav.findPath(sx,sy,x,y);
  assert.ok(p,name+' inaccessible'); assert.deepEqual(p.at(-1),{x,y});
  let prev={x:sx,y:sy};
  for(const curr of p){ assert.ok(map.nav.canStep(prev.x,prev.y,curr.x-prev.x,curr.y-prev.y),name+' : collision'); prev=curr; }
}
assert.equal(map.at(325,166),T.WATER); assert.ok(map.nav.isStaticBlocked(325,166));
assert.equal(map.at(325,219),T.ROAD); assert.ok(!map.nav.isStaticBlocked(325,219));
assert.equal(map.at(690,245),T.WATER); assert.ok(map.nav.isStaticBlocked(690,245));
assert.ok(new Set(map.objects.filter(o=>o.key.startsWith('catalog')).map(o=>o.key)).size>=10);
console.log('OK: 17 trajets, collisions, rivière, pont, océan, 10 façades catalogue.');
