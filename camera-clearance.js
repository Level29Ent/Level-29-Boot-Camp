import * as THREE from 'three';

// Course geometry is merged into a few large meshes. Give each original
// primitive its own bounds so an occluding beam or wall can be hidden without
// hiding the ground or the rest of the course.
export function recordCameraParts(parts,merged){
 if(!merged)return merged;
 let offset=0;const ranges=[];
 for(const g of parts){const n=g.attributes.position.count;ranges.push(offset,offset+n);offset+=n;}
 merged.userData.cameraParts=ranges;
 return merged;
}

function prepareGeometry(g){
 if(g.attributes.cutCenter&&g.attributes.cutHalf)return;
 const pos=g.attributes.position;if(!pos)return;
 const n=pos.count,center=new Float32Array(n*3),half=new Float32Array(n*4);
 const ranges=g.userData.cameraParts||[0,n];
 for(let r=0;r<ranges.length;r+=2){
  const a=ranges[r],b=ranges[r+1];
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  for(let i=a;i<b;i++){const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
   if(x<x0)x0=x;if(y<y0)y0=y;if(z<z0)z0=z;if(x>x1)x1=x;if(y>y1)y1=y;if(z>z1)z1=z;}
  for(let i=a;i<b;i++){
   center[i*3]=(x0+x1)/2;center[i*3+1]=(y0+y1)/2;center[i*3+2]=(z0+z1)/2;
   half[i*4]=(x1-x0)/2;half[i*4+1]=(y1-y0)/2;half[i*4+2]=(z1-z0)/2;half[i*4+3]=1;
  }
 }
 g.setAttribute('cutCenter',new THREE.BufferAttribute(center,3));
 g.setAttribute('cutHalf',new THREE.BufferAttribute(half,4));
}

function setEnabled(g,enabled){
 const a=g.attributes.cutHalf;if(!a)return;
 const want=enabled?1:0;
 if(g.userData.cutEnabled===want)return;
 if(g.userData.cutEnabled===undefined&&want===1){g.userData.cutEnabled=1;return;}
 for(let i=0;i<a.count;i++)a.array[i*4+3]=want;
 a.needsUpdate=true;g.userData.cutEnabled=want;
}

export function createCameraClearance(scene,world){
 const uniforms={
  cutMode:{value:0},
  cutCamera:{value:new THREE.Vector3()},
  cutPlayer:{value:new THREE.Vector3()},
  cutGround:{value:0}
 };
 const vertexPars=`
attribute vec3 cutCenter;
attribute vec4 cutHalf;
uniform float cutMode;
uniform vec3 cutCamera;
uniform vec3 cutPlayer;
uniform float cutGround;
varying float vCutHide;
float cutSegment(vec3 a,vec3 b,vec3 lo,vec3 hi){
 vec3 d=b-a;float t0=0.0,t1=1.0;
 for(int i=0;i<3;i++){
  if(abs(d[i])<0.00001){if(a[i]<lo[i]||a[i]>hi[i])return 0.0;}
  else{float u=(lo[i]-a[i])/d[i],v=(hi[i]-a[i])/d[i];
   t0=max(t0,min(u,v));t1=min(t1,max(u,v));if(t0>t1)return 0.0;}
 }
 return 1.0;
}
`;
 const vertexMain=`
vCutHide=0.0;
if(cutMode>0.5&&cutHalf.w>0.5){
 mat4 cm=modelMatrix;
 #ifdef USE_INSTANCING
 cm=modelMatrix*instanceMatrix;
 #endif
 vec3 cc=(cm*vec4(cutCenter,1.0)).xyz;
 vec3 ch=abs(cm[0].xyz)*cutHalf.x+abs(cm[1].xyz)*cutHalf.y+abs(cm[2].xyz)*cutHalf.z;
 vec3 lo=cc-ch,hi=cc+ch;
 if(hi.y>cutGround+0.16){
  vec3 nearest=clamp(cutCamera,lo,hi);
  float cameraDistance=distance(cutCamera,nearest);
  if(cutMode<1.5){
   vec2 axis=cutPlayer.xz-cutCamera.xz;
   float len=max(length(axis),0.001);axis/=len;
   vec2 side=vec2(-axis.y,axis.x);
   vec2 rel=cc.xz-cutCamera.xz;
   float along=dot(rel,axis),alongHalf=dot(abs(axis),ch.xz);
   float lateral=abs(dot(rel,side)),lateralHalf=dot(abs(side),ch.xz);
   bool behindPlayer=along-alongHalf<len-0.15;
   bool inFrontOfCamera=along+alongHalf>-0.3;
   bool elevated=hi.y>max(cutGround,cutPlayer.y)+2.35;
   // Overhead gates and signs cover a wide part of a portrait screen well
   // before the camera reaches them.
   if(behindPlayer&&inFrontOfCamera&&elevated&&lateral-lateralHalf<5.5)vCutHide=1.0;
   // Players also start behind the first gate. In portrait view its crossbeam
   // and sign fill the screen even while the gate is still ahead of the player.
   bool overhead=lo.y>max(cutGround,0.0)+2.6;
   if(overhead&&inFrontOfCamera&&along-alongHalf<len+5.0&&lateral-lateralHalf<5.5)vCutHide=1.0;
   if(cameraDistance<2.4&&behindPlayer)vCutHide=1.0;
   if(behindPlayer&&inFrontOfCamera){
    vec3 pad=vec3(0.28);
    if(cutSegment(cutCamera,cutPlayer+vec3(0.0,0.45,0.0),lo-pad,hi+pad)>0.5||
       cutSegment(cutCamera,cutPlayer+vec3(0.0,1.25,0.0),lo-pad,hi+pad)>0.5||
       cutSegment(cutCamera,cutPlayer+vec3(0.0,2.05,0.0),lo-pad,hi+pad)>0.5)vCutHide=1.0;
   }
  }else if(cameraDistance<0.65){vCutHide=1.0;}
 }
}
`;

 function patch(m){
  if(!m||m.userData.cameraClearance||m.isShaderMaterial)return;
  if(!(m.isMeshStandardMaterial||m.isMeshBasicMaterial||m.isMeshLambertMaterial||m.isMeshPhongMaterial||m.isLineBasicMaterial))return;
  const previous=m.onBeforeCompile;
  const previousKey=m.customProgramCacheKey();
  m.onBeforeCompile=function(shader,renderer){
   if(previous)previous.call(this,shader,renderer);
   Object.assign(shader.uniforms,uniforms);
   shader.vertexShader=vertexPars+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>'+String.fromCharCode(10)+vertexMain);
   shader.fragmentShader='varying float vCutHide;'+String.fromCharCode(10)+shader.fragmentShader.replace('void main() {','void main() { if(vCutHide>0.5)discard; ');
  };
  m.customProgramCacheKey=()=>previousKey+'|camera-clearance-v1';
  m.userData.cameraClearance=true;m.needsUpdate=true;
 }

 return {
  uniforms,
  prepare(camera,player,enabled,aiming=false,ground=0){
   uniforms.cutMode.value=enabled&&player?(aiming?2:1):0;
   if(!uniforms.cutMode.value)return;
   uniforms.cutCamera.value.copy(camera.position);
   uniforms.cutPlayer.value.copy(player.position);
   uniforms.cutGround.value=ground;
   const own=new Set();player.traverse(o=>own.add(o));
   world.traverse(o=>{
    if(!(o.isMesh||o.isLine)||!o.geometry)return;
    const g=o.geometry;
    prepareGeometry(g);
    setEnabled(g,!own.has(o)&&!o.userData.cameraIgnore);
    for(const m of Array.isArray(o.material)?o.material:[o.material])patch(m);
   });
  }
 };
}
