import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { frameIndex } from '../js3d/styles.js';

const source=readFileSync(new URL('../js3d/game3d.js', import.meta.url),'utf8');
// Test the actual geometry initialization without starting WebGL or the city.
const start=source.indexOf('const sheetPlanes=');
const end=source.indexOf('\n\nclass Avatar',start);
assert(start>=0&&end>start);
const original=[0,1,0,1];
const unitPlane={clone(){
  const values=[...original];
  return {values,attributes:{uv:{count:values.length,getX:n=>values[n],setX:(n,v)=>{values[n]=v;}}}};
}};
const planes=runInNewContext(source.slice(start,end)+';sheetPlanes',{unitPlane});
assert.equal(planes.length,10);
for(let i=0;i<10;i++){
  assert.equal(planes[i].values[0],i/10);
  assert.equal(planes[i].values[1],(i+1)/10);
}
assert.deepEqual(original,[0,1,0,1]);
for(let i=1;i<=4;i++){
  assert.equal(frameIndex('face'+i),i);
  assert.equal(frameIndex('dos'+i),i+4);
}
assert.equal(frameIndex('normal'),0);
assert.equal(frameIndex('chaise'),9);
assert(source.includes('this.mesh.geometry=unitPlane;'));
console.log('10 atlas frames and legacy geometry: OK');
