import assert from 'node:assert/strict';
import {keysFor,buy,properties,atLift} from '../js3d/housing.js';
import {ROOMS,roomAt} from '../js3d/rooms-data.js';
import {LAYOUT} from '../js3d/interior-layouts.js';
const p={cash:250,homes:keysFor()};
assert.deepEqual(p.homes,['starter']);
assert(!buy(p,'loft'));assert(!buy(p,'unknown'));
p.cash=4250;
for(const id of ['loft','sky']){
 assert(buy(p,id));assert(!buy(p,id));
}
assert.equal(p.cash,0);
assert.deepEqual(keysFor(JSON.parse(JSON.stringify(p)).homes),['starter','loft','sky']);
for(const id of Object.keys(properties)){
 const r=ROOMS[id];
 assert(r.private&&LAYOUT[id]);
 assert.equal(roomAt(r.door.x,r.door.y),r.parent);
 assert(atLift(r.parent,r.door.x+.5,r.door.y+.5,r));
 assert(!atLift(null,r.door.x,r.door.y,r));
 assert.equal(roomAt(r.exit.x,r.exit.y+1),id);
}
