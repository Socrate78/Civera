import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {styles,frameIndex} from '../js3d/styles.js';
import {ROOMS,roomAt} from '../js3d/rooms-data.js';
for(const line of readFileSync('assets/ref/identity/originals.txt','utf8').trim().split('\n')){
 const [sha,path]=line.split(' ');
 assert.equal(execFileSync('git',['hash-object',path],{encoding:'utf8'}).trim(),sha,path);
}
for(const id of Object.keys(styles))assert.equal(readFileSync('assets/styles/'+id+'.webp').toString('ascii',8,12),'WEBP');
assert.equal(frameIndex('dos4'),8);
assert.equal(roomAt(ROOMS.ward.door.x,ROOMS.ward.door.y),'hospital');
