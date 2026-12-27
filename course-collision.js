// Circle-vs-box movement for campaign and race obstacles.
export const PLAYER_RADIUS=.3;
const HALF_DEPTH=.35,EPS=.001;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export function obstacleContact(p,o,radius=PLAYER_RADIUS){
 const hx=o.w/2,lx=p.x-o.x,lz=p.z-o.z;
 const cx=clamp(lx,-hx,hx),cz=clamp(lz,-HALF_DEPTH,HALF_DEPTH);
 const dx=lx-cx,dz=lz-cz,d=Math.hypot(dx,dz);
 if(d>0){
  if(d>=radius)return null;
  const nx=dx/d,nz=dz/d;
  return {nx,nz,x:o.x+cx+nx*(radius+EPS),z:o.z+cz+nz*(radius+EPS)};
 }
 // Center is inside the box: leave through the nearest face.
 const faces=[
  {depth:hx-lx,nx:1,nz:0},{depth:hx+lx,nx:-1,nz:0},
  {depth:HALF_DEPTH-lz,nx:0,nz:1},{depth:HALF_DEPTH+lz,nx:0,nz:-1}
 ];
 faces.sort((a,b)=>a.depth-b.depth);
 const f=faces[0];
 return {nx:f.nx,nz:f.nz,
  x:f.nx?o.x+f.nx*(hx+radius+EPS):p.x,
  z:f.nz?o.z+f.nz*(HALF_DEPTH+radius+EPS):p.z};
}

function insideFootprint(p,o,radius=PLAYER_RADIUS){
 return obstacleContact(p,o,radius)!==null;
}

function exitDirection(p,o,mx,bounds){
 if(Math.abs(mx)>.00001)return Math.sign(mx);
 const left=o.x-o.w/2-PLAYER_RADIUS,right=o.x+o.w/2+PLAYER_RADIUS;
 const min=bounds?.minX??-Infinity,max=bounds?.maxX??Infinity;
 const canLeft=left>=min,canRight=right<=max;
 if(canLeft&&!canRight)return -1;
 if(canRight&&!canLeft)return 1;
 const dl=p.x-left,dr=right-p.x;
 if(Math.abs(dl-dr)<.0001)return o.x>0?-1:1;
 return dl<dr?-1:1;
}

export function resolveCourseMovement(p,old,obstacles,{velY=0,bounds=null}={}){
 const solid=obstacles.filter(o=>o.type!=='crawl');
 const clampBounds=q=>{if(bounds){q.x=clamp(q.x,bounds.minX,bounds.maxX);q.z=clamp(q.z,bounds.minZ,bounds.maxZ);}};
 const totalX=p.x-old.x,totalZ=p.z-old.z;
 const steps=Math.max(1,Math.ceil(Math.hypot(totalX,totalZ)/.12));
 const q={x:old.x,y:p.y,z:old.z};
 let landed=false;

 // A player already above an obstacle can land or remain on its top.
 const supported=o=>o.type!=='block'&&old.y>=o.h-.001&&p.y<=o.h;
 const active=o=>p.y<o.h&&!supported(o);

 function depenetrate(){
  let contact=null;
  for(let i=0;i<4;i++){
   let hit=false;
   for(const o of solid){
    if(!active(o))continue;
    const c=obstacleContact(q,o);
    if(c){q.x=c.x;q.z=c.z;clampBounds(q);contact={...c,o};hit=true;}
   }
   if(!hit)break;
  }
  return contact;
 }
 depenetrate();

 for(let s=0;s<steps;s++){
  let mx=totalX/steps,mz=totalZ/steps;
  const beforeX=q.x,beforeZ=q.z;
  q.x+=mx;q.z+=mz;clampBounds(q);
  for(let i=0;i<4;i++){
   let hit=false;
   for(const o of solid){
    if(!active(o))continue;
    const c=obstacleContact(q,o);
    if(!c)continue;
    hit=true;
    q.x=c.x;q.z=c.z;
    const into=mx*c.nx+mz*c.nz;
    if(into<0){
     mx-=into*c.nx;mz-=into*c.nz;
     // Pressing into a weave barrier, or a wall near its end, guides the
     // player around the reachable end instead of leaving them running in place.
     if(Math.abs(c.nz)>.8){
      const endDistance=o.w/2+PLAYER_RADIUS-Math.abs(beforeX-o.x);
      if(o.type==='block'||endDistance<1.1){
       const dir=exitDirection({x:beforeX,z:beforeZ},o,totalX/steps,bounds);
       const assist=-into*(o.type==='block'?.85:.65);
       if(Math.abs(mx)<assist){
        const extra=dir*assist-mx;
        q.x+=extra;mx+=extra;
       }
      }
     }
    }
    clampBounds(q);
   }
   if(!hit)break;
  }
  depenetrate();
 }

 // If an unusual boundary combination remains, keep the last safe position.
 for(const o of solid){
  if(active(o)&&obstacleContact(q,o)){
   const c=obstacleContact(q,o);
   q.x=c.x;q.z=c.z;
  }
 }

 for(const o of solid){
  if(supported(o)&&velY<=0&&insideFootprint(q,o)){
   p.y=o.h;landed=true;
  }
 }
 p.x=q.x;p.z=q.z;
 return {landed};
}
