import * as THREE from 'three';
import * as A from './art.js';
import {URBAN_WALLS,URBAN_ROOMS} from './urban-block.js';
import {buildPbrSet,buildSandbagBunker,buildAmmoCrate,decorateBreachDoor} from './military-pbr.js';

export function buildUrbanBlock(api,registry){
  const {solids,doors}=registry;
  const wall=buildPbrSet('concrete',{color:'#c4bba0',repeatX:3,repeatY:1.5},registry);
  const brick=buildPbrSet('brick',{repeatX:3,repeatY:1.5},registry);
  const floor=buildPbrSet('concrete',{color:'#9e9986',repeatX:4,repeatY:4},registry);
  const metal=buildPbrSet('steel',{color:'#525f5a',repeatX:1,repeatY:2},registry);
  const box=(w,h,d,mat,x,y,z,blocking=false)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=true;
    api.world.add(mesh);if(blocking)solids.push(mesh);return mesh;
  };
  box(16,.1,8,floor,1,-.1,4);
  box(12,.1,12,floor,0,-.06,-6);
  for(let i=0;i<URBAN_WALLS.length;i++){
    const w=URBAN_WALLS[i];
    box(w.w,w.h,w.d,i%4===0?brick:wall,w.x,w.y,w.z,true);
  }
  // Stair treads share the analytical 0.3m run / 0.15m rise of collision rules.
  const trim=new A.Builder();
  for(let i=0;i<20;i++){const y=i*.15;trim.box(2,.12,.3,'#7f877d',8,y-.06,-i*.3-.15);}
  trim.box(3.5,.16,1.7,'#7f877d',7.25,2.92,-6.85);
  for(const x of [7.05,8.95]){
    for(let i=0;i<=20;i+=2)trim.box(.05,1,.05,'#55685e',x,i*.15+.5,-i*.3);
    trim.box(.05,.05,Math.hypot(6,3),'#55685e',x,2,-3,Math.atan(.5));
  }
  for(const z of [-6.05,-7.65])trim.box(3,.05,.05,'#55685e',7.5,4,z);
  // Courtyard barriers and planters sit at the floor boundary, never in doorways.
  for(const x of [-4,0,4]){trim.ico(.5,'#4e6945',x,.65,7.6,0,1.2,.6,.7);}
  for(const x of [-6,6])trim.box(.14,.2,12,'#939483',x,3.02,-6);
  trim.mesh(api.world);

  // Tactical sandbag cover & crates inside U1, U2, and ROOF for OPFOR cover fights (clear of doorways)
  buildSandbagBunker(api.world,registry,-3.4,0,-7.4,0.12,3);
  buildSandbagBunker(api.world,registry,3.4,0,-7.4,-0.12,3);
  buildSandbagBunker(api.world,registry,-2.8,3.0,-7.6,0.2,3);
  buildSandbagBunker(api.world,registry,2.8,3.0,-7.6,-0.2,3);
  buildAmmoCrate(api.world,registry,-4.8,0,-3.2,0.15);
  buildAmmoCrate(api.world,registry,4.8,0,-3.2,-0.15);

  for(const room of URBAN_ROOMS){
    if(room.door){
      const d=room.door;
      const mesh=box(d.w,2.4,.14,metal,d.x,1.2,d.z,true);
      decorateBreachDoor(mesh,'z',registry);
      doors.push({room,mesh,point:{x:d.x,y:0,z:d.z},openProgress:0,hingeSign:1});
      api.label(room.id+' / BREACH',d.x,2.65,.18,'#ffd98a',1.75);
    }
    // Interior lighting so PBR textures & OPFOR silhouettes read crisply
    if(room.id!=='ROOF'){
      const light=new THREE.PointLight('#fff1d4',7.5,9,1.4);
      light.position.set(room.x,2.55,-6);api.world.add(light);
    }
  }
  const extractMaterial=new THREE.MeshBasicMaterial({color:'#8ff0a8'});registry.materials.push(extractMaterial);
  box(2.2,.04,2.2,extractMaterial,0,3.02,-2);
  api.label('ROOF / EXTRACTION',0,4.6,-1.2,'#bff0c5',3);
  api.label('URBAN BLOCK / TWO ROOMS + ROOFTOP',0,3.8,1,'#efdfb0',4.8);
  api.label('STAIRS →',7.8,1.5,1,'#f0d58e',1.8);
  api.label('COURTYARD',-4.5,.5,5,'#efdfb0',1.8);
}
