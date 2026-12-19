import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildZone,T} from '../js3d/zone.js';
import {ROOMS,roomAt} from '../js3d/rooms-data.js';
import {LAYOUT} from '../js3d/interior-layouts.js';
const kit=JSON.parse(readFileSync(new URL('../assets/kit/kit.json',import.meta.url)));
const m=buildZone(kit);
const reach=({x,y})=>assert(m.nav.findPath(42,39,x,y),[x,y].join(','));
for(const [id,key] of Object.entries({coral_suite:'villa_deco',coral_bungalow:'bungalow',coral_tiki:'bar_tiki2'})){
 const r=ROOMS[id];
 assert(m.objects.some(o=>o.key===key&&Math.floor(o.fx-o.w/2)===r.door.x&&Math.floor(o.fz+1)===r.door.y));
 reach(r.door);
 assert.equal(roomAt(r.exit.x,r.exit.y+1),id);
 for(const [k] of LAYOUT[id].kitItems)assert(kit[k]);
}
for(const [x,y] of [[83,37],[140,32]]){assert.equal(m.at(x,y),T.DECK);reach({x,y});}
console.log('Coraux OK');
