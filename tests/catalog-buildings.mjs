import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildZone, W, H } from '../js3d/zone.js';
const kit=JSON.parse(readFileSync(new URL('../assets/kit/kit.json',import.meta.url)));
const m=buildZone(kit);
assert.equal(W,700); assert.equal(H,700);
const catalog=m.objects.filter(o=>o.key.startsWith('catalog_'));
assert.equal(new Set(catalog.map(o=>o.key)).size,10);
for(const o of catalog) {
  const x=Math.floor(o.fx-o.w/2), z=Math.floor(o.fz+1);
  assert(o.solid,o.key);
  assert(m.nav.isStaticBlocked(x,Math.floor(o.fz-o.d/2)),o.key+' collision');
  assert(!m.nav.isStaticBlocked(x,z),o.key+' parvis');
  assert(m.nav.findPath(m.spawn.x,m.spawn.y,x,z),o.key+' reachable from spawn');
  const bytes=readFileSync(new URL('../assets/kit/'+o.key+'.png',import.meta.url));
  assert.equal(bytes.readUInt32BE(16),kit[o.key].w);
  assert.equal(bytes.readUInt32BE(20),kit[o.key].h);
}
console.log('10 catalogue buildings, collision, spawn access, PNG dimensions OK');
