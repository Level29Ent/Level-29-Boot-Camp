import * as THREE from 'three';
import * as A from './art.js';
import {VILLAGE_BUILDINGS,facadeSections} from './mout-architecture.js';
import {buildPbrSet,buildSandbagBunker,buildAmmoCrate} from './military-pbr.js';

export function villageTexture(kind){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const g=canvas.getContext('2d');
  const gravel=kind==='gravel';g.fillStyle=gravel?'#a89f87':'#b4aa8c';g.fillRect(0,0,256,256);
  for(let i=0;i<(gravel?7000:3200);i++){
    const x=(i*73+Math.floor(i/128)*11)%256,y=(i*37+Math.floor(i/53)*19)%256;
    g.fillStyle=gravel?(i%3?'#bdb6a2':'#747264'):(i%3?'#c6bca0':'#948b74');g.fillRect(x,y,gravel?2:1,gravel?2:2);
  }
  if(!gravel){g.fillStyle='#858070';for(let i=0;i<14;i++)g.fillRect((i*23)%250,(i*47)%246,3,4);}
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(gravel?28:2,gravel?28:1);return texture;
}

export function buildMoutVillage(api,registry){
  A.reseed(2916);
  const groundMaterial=buildPbrSet('gravel',{color:'#b2a990',repeatX:28,repeatY:32},registry);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(125,145),groundMaterial);
  ground.rotation.x=-Math.PI/2;ground.position.set(0,-.12,-25);ground.receiveShadow=true;api.world.add(ground);

  const asphaltMat=buildPbrSet('asphalt',{color:'#4f534f',repeatX:2,repeatY:18},registry);
  const crossAsphaltMat=buildPbrSet('asphalt',{color:'#4f534f',repeatX:18,repeatY:2},registry);
  for(const x of [-9.5,9.5]){
    const road=new THREE.Mesh(new THREE.BoxGeometry(3.3,.04,67),asphaltMat);
    road.position.set(x,-.075,-17);road.receiveShadow=true;api.world.add(road);
  }
  for(const z of [8,-36]){
    const road=new THREE.Mesh(new THREE.BoxGeometry(79,.04,4.2),crossAsphaltMat);
    road.position.set(0,-.07,z);road.receiveShadow=true;api.world.add(road);
  }

  const b=new A.Builder();
  // Road center markings & verges
  for(const x of [-9.5,9.5])for(let z=10;z>-48;z-=5)b.box(.08,.015,2,'#d3cdb1',x,-.047,z);
  for(const z of [8,-36])for(let x=-35;x<=35;x+=6)b.box(2,.015,.08,'#d3cdb1',x,-.04,z);
  for(const side of [-1,1]){
    b.box(24,.04,4,'#6e7a4c',side*26,-.065,15);
    for(const z of [4,-15,-34]){b.box(1,.5,.55,'#a3a18d',side*10.9,.2,z);b.box(.12,1,.12,'#d5c382',side*10.9,.5,z+.8);}
  }
  // Tactical sandbag bunkers & supply crates along the outer approach (clear of live lanes)
  buildSandbagBunker(api.world,registry,-3.4,-0.06,6.8,0.18,4);
  buildSandbagBunker(api.world,registry,3.4,-0.06,6.8,-0.18,4);
  buildAmmoCrate(api.world,registry,-4.6,-0.06,5.8,0.22);
  buildAmmoCrate(api.world,registry,4.6,-0.06,5.6,-0.3);

  // Perimeter compound buildings with weathered concrete/brick facades
  for(const [index,house] of VILLAGE_BUILDINGS.entries()){
    const {x,z,w,d,floors,color,roof}=house,height=floors*3;
    b.box(w,.18,d,'#7c7666',x,-.02,z);
    for(let floor=0;floor<floors;floor++){
      const y=floor*3;
      b.box(w,.12,d,'#afa997',x,y-.02,z);
      for(const face of ['front','back','left','right']){
        const span=face==='front'||face==='back'?w:d,openings=[];
        const count=Math.max(2,Math.floor(span/3));
        for(let i=0;i<count;i++){const u=-span/2+span*(i+1)/(count+1);openings.push({u,y:floor===0&&face==='front'&&i===0?0:1.1,w:1.1,h:floor===0&&face==='front'&&i===0?2.25:1.15});}
        for(const piece of facadeSections(span,2.92,openings)){
          if(face==='front'||face==='back')b.box(piece.w,piece.h,.25,color,x+piece.u,y+piece.y,z+(face==='front'?1:-1)*d/2);
          else b.box(.25,piece.h,piece.w,color,x+(face==='right'?1:-1)*w/2,y+piece.y,z+piece.u);
        }
        for(const opening of openings){
          const u=opening.u;
          if(face==='front'||face==='back'){
            b.box(1.35,.1,.42,'#9c9682',x+u,y+opening.y,z+(face==='front'?1:-1)*(d/2+.04));
            b.box(1.1,opening.h,.025,'#2a2f2b',x+u,y+opening.y+opening.h/2,z+(face==='front'?1:-1)*(d/2-.42));
          }else{
            b.box(.42,.1,1.35,'#9c9682',x+(face==='right'?1:-1)*(w/2+.04),y+opening.y,z+u);
            b.box(.025,opening.h,1.1,'#2a2f2b',x+(face==='right'?1:-1)*(w/2-.42),y+opening.y+opening.h/2,z+u);
          }
        }
      }
      b.cyl(.045,.045,2.8,'#7c827b',x+w/2-.6,y+1.4,z+d/2+.18,6);
      if(floor===0)b.box(.6,.65,.23,'#858f86',x+w/2-1.2,1.2,z+d/2+.25);
    }
    b.box(w+.35,.18,d+.35,roof,x,height,z);
    for(const side of [-1,1]){b.box(w+.35,.25,.15,'#c5bda5',x,height+.15,z+side*(d/2+.1));b.box(.15,.25,d+.35,'#c5bda5',x+side*(w/2+.1),height+.15,z);}
    b.box(1.3,.6,.9,'#959f98',x-w*.22,height+.36,z);b.cyl(.1,.1,.8,'#6c7875',x+w*.2,height+.45,z-.8,8);
    if(house.stairs){const stairX=x+(x<0?1:-1)*(w/2+1.2),n=14;
      for(let i=0;i<n;i++)b.box(1.8,.12,.38,'#87918c',stairX,.12+i*.21,z+d/2-i*.38);
      for(const side of [-1,1])for(let i=0;i<n;i+=3)b.box(.06,1.1,.06,'#627069',stairX+side*.85,.7+i*.21,z+d/2-i*.38);
      for(const side of [-1,1])b.box(.06,.06,6.1,'#627069',stairX+side*.85,2.05,z+d/2-2.5,Math.atan(.21/.38));
      b.box(2.2,.16,2,'#7f8982',stairX,3,z-d/2+1);
    }
    if(index%3===0){for(let u=-w/2+.5;u<w/2;u+=1.4)b.box(.035,1,.035,'#647670',x+u,height+.6,z+d/2+.15);b.box(w,.045,.045,'#647670',x,height+1.08,z+d/2+.15);}
  }
  // Facility treeline
  for(const side of [-1,1])for(let i=0;i<23;i++){
    const x=side*(45+(i%4)*3),z=18-i*3.8,h=8+i%5;
    b.cyl(.3,.5,h*.7,'#5a5843',x,h*.35,z,7);
    b.ico(3.8,i%2?'#2d4a36':'#405b3f',x,h,z,1,1,1.25,1);b.ico(2.8,'#3a573c',x+1.8,h+2,z-.7,1);
  }
  for(let i=0;i<23;i++){const x=-43+i*4,z=-61-i%3*2,h=9+i%4;b.cyl(.3,.45,7,'#5b5641',x,3.5,z,7);b.ico(4,'#324f38',x,h,z,1,1,1.25,1);}
  for(const side of [-1,1])for(let z=0;z>-30;z-=8){b.box(1.4,.6,.6,'#b3a787',side*11.4,.3,z);for(let i=0;i<5;i++)b.box(.12,.25,.03,'#525746',side*11.4-.5+i*.24,.53,z+.32);}
  b.mesh(api.world);
}
