import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveCourseMovement,obstacleContact} from '../course-collision.js';

const bounds={minX:-4.5,maxX:4.5,minZ:-100,maxZ:12};
function run(p,obstacles,dx,dz,frames=180){
 for(let i=0;i<frames;i++){
  const old={...p};p.x+=dx;p.z+=dz;
  resolveCourseMovement(p,old,obstacles,{bounds});
  for(const o of obstacles)if(o.type!=='crawl'&&p.y<o.h)
   assert.equal(obstacleContact(p,o),null,'player remains outside '+JSON.stringify({p,o}));
 }
 return p;
}

test('slow mud movement slides around both ends of every weave barrier',()=>{
 for(const side of [-1,1]){
  const o={type:'block',x:side*1.8,z:0,w:5.6,h:2.2};
  for(const x of [-4.4,-3,-1.8,-1.1,-.9,0,.9,1.1,1.8,3,4.4]){
   const p=run({x,y:0,z:1},[o],0,-4.5*.45/60,300);
   assert.ok(p.z<-.65,JSON.stringify({side,x,p}));
  }
 }
});

test('diagonal contact preserves tangential movement and penetration is corrected',()=>{
 const o={type:'wall',x:0,z:0,w:8,h:1.1};
 const p=run({x:-1,y:0,z:.651},[o],.03,-.03,30);
 assert.ok(p.x>-.2);assert.ok(p.z>=.65);
 const inside=run({x:0,y:0,z:.1},[{...o,type:'block'}],0,0,1);
 assert.equal(inside.y,0);
 const back=run({x:0,y:0,z:-1},[{...o,type:'block'}],0,.1,1);
 assert.ok(back.z<-.65);
});

test('large movement steps cannot tunnel through a barrier',()=>{
 const o={type:'block',x:0,z:0,w:5.6,h:2.2};
 const p={x:0,y:0,z:2},old={...p};p.z=-2;
 resolveCourseMovement(p,old,[o],{bounds});
 assert.ok(p.z>0);assert.equal(obstacleContact(p,o),null);
});

test('jumping clears low walls and landing on top remains supported',()=>{
 const o={type:'wall',x:0,z:0,w:8,h:1.1};
 const over=run({x:0,y:1.3,z:1},[o],0,-.1,20);
 assert.ok(over.z<-.9);
 const old={x:0,y:1.2,z:0},p={x:0,y:1.05,z:0};
 assert.equal(resolveCourseMovement(p,old,[o],{velY:-2,bounds}).landed,true);
 assert.equal(p.y,1.1);
 const next={...p};next.y-=.01;
 assert.equal(resolveCourseMovement(next,p,[o],{velY:-.3,bounds}).landed,true);
 assert.equal(next.y,1.1);
});
