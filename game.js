import * as THREE from 'three';
import {DualTouchController,applyJoystickCurve,isTouchCapableDevice} from './mobile-touch.js';
import {createInputSources} from './input-sources.js';
import {initHudLayout} from './hud-layout.js';
import {beginMantle,stepMantle} from './traversal.js';
import {initMissionBoard} from './mission-board.js';
import {dailyTraining,readCareer,recordCareer,afterAction} from './career.js';
import {GUIDED_LESSON,modifierLabel} from './training-briefs.js';
import {initPresentation,dressField,feedback,dressAtmosphere,updateAtmosphere,resetAtmosphere} from './presentation.js';
import {trainingBest,createJumpAssist} from './game-feel.js';
import * as A from './art.js';
import {AVAILABLE_VOICE} from './voice-assets.js';
import {createCameraClearance} from './camera-clearance.js';
import {resolveCourseMovement} from './course-collision.js';
import {buildCampaign,OBSTACLES,STATIONS} from './campaign.js';
import {initRace} from './race.js';
import {initWar} from './war.js';
import {initMout} from './mout.js';
import {initCommand} from './command.js';
import {cloud} from './cloud.js';
import {selectedStyle} from './avatar-styles.js';
import {initWardrobeView} from './wardrobe-view.js';
import {loadTraining,saveTraining} from './player-save.js';
const $=id=>document.getElementById(id);
const levels=buildCampaign();
let race=null,war=null,mout=null,commandCenter=null;
let trainingContext={daily:null,tutorial:false},runStats={shots:0,hits:0,penalties:0,falls:0};
const activeLevel=()=>trainingContext.tutorial?GUIDED_LESSON:levels[idx];
const inputSources=createInputSources();
let mantle=null;
let presentation=null,renderDirty=true;const jumpAssist=createJumpAssist();
let renderer;
try {renderer=new THREE.WebGLRenderer({canvas:$('c'),antialias:true});} catch(e){$('title').innerHTML='<div class="sheet"><h2>WebGL required</h2><p>This 3D game needs a browser with hardware acceleration enabled.</p></div>';throw e;}
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,.1,350);const world=new THREE.Group();scene.add(world);
const lights=A.initLights(scene);const sun=lights.sun;
let courseGround=null,followCameraReady=false;
const cameraClearance=createCameraClearance(scene,world);
const CAMERA_CLEARANCE=1.25;
function groundHeight(x,z){
 const h=courseGround?courseGround(x,z):0;
 return activeLevel().kind==='swim'?Math.max(h,-1.45):Math.max(0,h);
}
function renderMainScene(){
 const enabled=!!player&&!war?.active&&!mout?.active&&mode!=='title';
 cameraClearance.prepare(camera,player,enabled,enabled&&aiming(),player&&activeLevel().kind==='swim'?-1.45:0);
 try{renderer.render(scene,camera);}finally{cameraClearance.uniforms.cutMode.value=0;}
}
function updateFollowCamera(dt){
 const p=player.position;
 if(!Number.isFinite(yaw))yaw=0;
 pitch=Number.isFinite(pitch)?THREE.MathUtils.clamp(pitch,-.06,.6):.18;
 const floor=groundHeight(p.x,p.z);
 const py=Number.isFinite(p.y)?p.y:floor;
 const target=new THREE.Vector3(p.x,Math.max(py,floor-.9)+1.35,p.z);
 const desired=new THREE.Vector3(p.x+Math.sin(yaw)*7.5,target.y+3.4+pitch*5,p.z+Math.cos(yaw)*7.5);
 desired.y=Math.max(desired.y,groundHeight(desired.x,desired.z)+CAMERA_CLEARANCE);
 if(!followCameraReady||![camera.position.x,camera.position.y,camera.position.z].every(Number.isFinite)||camera.position.distanceTo(desired)>24){
  camera.position.copy(desired);followCameraReady=true;
 }else{
  const horizontal=1-Math.exp(-dt*8);
  const vertical=1-Math.exp(-dt*(desired.y>camera.position.y?10:6));
  camera.position.x+=(desired.x-camera.position.x)*horizontal;
  camera.position.z+=(desired.z-camera.position.z)*horizontal;
  camera.position.y+=(desired.y-camera.position.y)*vertical;
 }
 camera.position.y=Math.max(camera.position.y,groundHeight(camera.position.x,camera.position.z)+CAMERA_CLEARANCE);
 camera.up.set(0,1,0);
 const look=target.clone().add(new THREE.Vector3(-Math.sin(yaw)*3,.4,-Math.cos(yaw)*3));
 look.y=Math.max(look.y,groundHeight(look.x,look.z)+.35);
 camera.lookAt(look);
}
let player,enemy,di,teammate;let yaw=0,pitch=.2,keys={},edges={},mode='title',idx=0,time=0,score=0,stage=0,stamina=100,breath=100,hp=100,ehp=100,velY=0,grounded=true,walk=0,shoutUntil=0,attackCd=0,enemyClock=0,attackAnim=0,stepClock=0;
let platoon=[],climbing=false,checkpoints=[],obstacles=[],targets=[],marks=[],shots=12,hits=0,rangeX=0,rangeY=0,drillCount=0,drillCorrect=0,drillClock=0,drillCommand=null,drillWait=.9,holdProgress=0,carrying=false,helped=false;const records=loadTraining();let trainingSaved=true;function saveRecords(){trainingSaved=saveTraining(records);}let sound=null,muted=false,musicClock=0;let fps=60,frameTime=0;
const mats={};function mat(color){return mats[color]||(mats[color]=new THREE.MeshStandardMaterial({color,roughness:.85,flatShading:true}));}
function box(w,h,d,color,x=0,y=0,z=0,parent=world){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(color));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function cylinder(r1,r2,h,color,x,y,z,parent=world,n=10){const m=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,n),mat(color));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function mesh(geometry,color,x,y,z,parent=world){const m=new THREE.Mesh(geometry,mat(color));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function line(a,b,color){const geo=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a),new THREE.Vector3(...b)]);const m=new THREE.Line(geo,new THREE.LineBasicMaterial({color}));world.add(m);return m;}
function label(text,x,y,z,color='#fff4cf',size=3){const cv=document.createElement('canvas');cv.width=512;cv.height=128;const ctx=cv.getContext('2d');ctx.fillStyle='rgba(24,22,15,.88)';ctx.fillRect(0,0,512,128);ctx.font='bold 54px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(text,256,64);const tex=new THREE.CanvasTexture(cv);const m=new THREE.Mesh(new THREE.PlaneGeometry(size,size/4),new THREE.MeshBasicMaterial({map:tex,transparent:true,side:THREE.DoubleSide}));m.position.set(x,y,z);world.add(m);return m;}
function person(x,z,variant='recruit',opts={}){return A.makePerson(world,x,z,variant,opts);}
const animatePerson=A.animatePerson;
function flag(x,z,which='us'){A.flagPole(world,x,z,which);}
function ring(x,z){const m=mesh(new THREE.TorusGeometry(1.35,.085,8,40),'#ffc72c',x,.1,z);m.rotation.x=-Math.PI/2;const arrow=mesh(new THREE.ConeGeometry(.38,.65,4),'#ffc72c',x,3.5,z);marks.push({ring:m,arrow});return {ring:m,arrow};}
function checkpoint(x,z,text){const m=ring(x,z);const obj={x,z,text,...m,vo:VOMAP[text]||(text.startsWith('Swim to buoy')?'s_buoy':undefined)};checkpoints.push(obj);return obj;}
function wall(z,height=1.1,x=0,width=8){const b=new A.Builder();if(height>2)A.plankWall(b,x,z,width,height);else A.logWall(b,x,z,width,height);b.mesh(world);obstacles.push({type:height>2?'climb':'wall',x,z,w:width,h:height});}
function wire(z,x=0){const b=new A.Builder();A.wireField(b,world,x,z,8,6);b.mesh(world);obstacles.push({type:'crawl',x,z,w:8,h:1});}
function setActiveMarker(){checkpoints.forEach((c,i)=>{c.arrow.visible=i===stage;c.ring.visible=i>=stage;c.ring.material=mat(i===stage?'#ffc72c':'#8b937c');});}
function clearWorld(){resetAtmosphere();world.traverse(o=>{if(o.isLight)o.dispose?.();if(o.geometry)o.geometry.dispose();if(o.userData.ownedPresentation){o.material?.map?.dispose();o.material?.dispose();}else if(o.material?.map&&!o.material.userData.keep&&!o.material.map.userData?.keep){o.material.map.dispose();o.material.dispose();}});world.clear();A.resetAnimated();checkpoints=[];obstacles=[];targets=[];marks=[];platoon=[];enemy=di=teammate=null;}
function buildLevel(n){courseGround=null;followCameraReady=false;mantle=null;runStats={shots:0,hits:0,penalties:0,falls:0};jumpAssist.reset();clearWorld();renderDirty=true;idx=n;time=score=stage=walk=0;stamina=breath=hp=ehp=100;velY=0;grounded=true;yaw=0;pitch=.18;shots=12;hits=rangeX=rangeY=0;drillCount=drillCorrect=drillClock=0;drillCommand=null;drillWait=1;attackCd=enemyClock=attackAnim=holdProgress=0;carrying=helped=false;const kind=activeLevel().kind;
A.reseed(29+n*7);zones=[];gTargets=[];station=null;rifleMesh=null;canMesh=null;laneEnd=-88;A.applyEnv(kind==='gauntlet'?activeLevel().env:kind,scene,lights,renderer);const env=A.ENV[kind];
if(kind==='gauntlet')buildGauntlet(activeLevel());else dressLevel(kind);dressField(world,kind,Math.abs(laneEnd));if(kind!=='swim')dressAtmosphere({world,scene,lights,renderer},presentation?.settings.environment,Math.abs(laneEnd));
player=person(0,7,kind==='receive'?'civ':'recruit',{skin:0,cover:!(selectedStyle()??cloud.profile?.style)&&!['receive','swim','combat','range'].includes(kind)});player.rotation.y=0;A.applyLoadout(player,cloud.profile?.equipped,cloud.profile?.xp,selectedStyle()??cloud.profile?.style);
if(kind==='receive'){checkpoint(0,2,'Stand on the yellow footprints');checkpoint(-5,-8,'Collect your utilities');checkpoint(5,-18,'Collect your pack');checkpoint(0,-30,'Report to your drill instructor');di=person(0,-32,'di',{skin:1});di.rotation.y=Math.PI;label('THROUGH THESE PORTALS',0,8.6,-38.6,'#ffc72c',9);label('GEAR ISSUE',-5,2.6,-8);label('PACK ISSUE',5,2.6,-18);}
if(kind==='drill'){player.position.set(0,0,0);ring(0,0).arrow.visible=false;di=person(0,-5,'di',{skin:3});for(let x=-2;x<=2;x++)for(let z=0;z<3;z++)if(x!==0||z!==0)platoon.push(person(x*2,z*3,'recruit',{cover:true}));di.rotation.y=Math.PI;}
if(kind==='course'){wall(-5);checkpoint(0,-9,'Jump the low wall');wire(-20);checkpoint(0,-25,'Crawl under the wire');wall(-37,3);checkpoint(0,-42,'Climb the high wall');wall(-53);checkpoint(0,-57,'Clear the final wall');checkpoint(0,-65,'Reach the finish');label('CONFIDENCE',0,5.4,-65,'#ffc72c',7);}
if(kind==='swim'){for(let i=0;i<5;i++){const x=i%2?-3:3,z=-i*11;const c=checkpoint(x,z,'Swim to buoy '+(i+1));c.ring.position.y=.2;const b=new A.Builder();b.cyl(.55,.42,.5,'#ef7f2a',x,.25,z,12).torus(.5,.07,'#f4f1ea',x,.32,z,Math.PI/2).cyl(.06,.06,1.1,'#d9d9d0',x,.9,z,6).ico(.13,'#ffc72c',x,1.5,z);b.mesh(world);label(String(i+1),x,2.3,z,'#ffc72c',1.5);}checkpoint(0,-58,'Reach the ladder');}
if(kind==='combat'){player.position.set(0,0,2);yaw=.55;pitch=.5;enemy=person(0,-2,'recruit',{skin:2});enemy.rotation.y=Math.PI;for(const p of [player,enemy]){const red=p===player;A.makePugil(p.userData.fore[1],red?A.C.RED:A.C.BLUE);p.userData.helmet=A.makeHelmet(p.userData.body,red?'#ae2232':'#3286ad');}}
if(kind==='range'){player.position.set(0,0,4);A.makeRifle(player.userData.body);player.userData.pose='aim';animatePerson(player,false,0);for(const x of [-4.5,4.5,-9,9]){const s=person(x,4,'recruit',{pose:'aim'});A.makeRifle(s.userData.body);animatePerson(s,false,0);}
 for(let i=0;i<6;i++){const x=(i-2.5)*4.5,z=-34-(i%2)*7;const b=new A.Builder();b.box(.14,2.2,.14,'#6c614d',x-1.1,1.1,z-.1).box(.14,2.2,.14,'#6c614d',x+1.1,1.1,z-.1).box(2.7,2.9,.08,'#5b4d39',x,2.65,z-.04);b.mesh(world);box(2.5,2.7,.08,'#e8dec6',x,2.65,z);const bull=mesh(new THREE.CircleGeometry(.78,32),'#343b32',x,2.65,z+.05);const inner=mesh(new THREE.CircleGeometry(.33,32),'#dfbc42',x,2.65,z+.06);targets.push({x,y:2.65,z:z+.07,bull,inner,done:false});label(String(i+1),x,4.5,z,'#ffc72c',1.5);}rangeX=0;rangeY=.012;}
if(kind==='crucible'){checkpoint(-3,-3,'Collect the supply crate');wall(-15);checkpoint(0,-20,'Carry supplies over the wall');wire(-31);checkpoint(0,-37,'Carry supplies under the wire');checkpoint(3,-47,'Help your teammate');teammate=person(3,-47,'recruit',{cover:true,pack:true,skin:1,pose:'kneel'});teammate.rotation.y=Math.PI*.8;animatePerson(teammate,false,0);checkpoint(0,-63,'March together to the summit');wall(-56);checkpoint(0,-77,'Reach the emblem ceremony');di=person(0,-79,'di',{skin:3});flag(-5,-78,'usmc');label('HONOR · COURAGE · COMMITMENT',0,5,-80,'#ffc72c',10);}
if(kind==='grad'){checkpoint(0,-10,'Join your platoon');for(let x=-3;x<=3;x++)for(let z=0;z<3;z++)if(x!==0||z!==0)person(x*2,-10+z*3,'recruit',{cover:true});checkpoint(0,-26,'Receive your Eagle, Globe, and Anchor');di=person(0,-28,'di',{skin:1});di.rotation.y=Math.PI;label('LEVEL 29',0,7.2,-36,'#ffc72c',8);}
setActiveMarker();camera.position.copy(player.position).add(new THREE.Vector3(0,5,10));camera.lookAt(player.position.clone().add(new THREE.Vector3(0,1.2,-2)));setupHud();}
function swapPlayer(variant,opts){const old=player;player=person(old.position.x,old.position.z,variant,{skin:0,...opts,cover:(selectedStyle()??cloud.profile?.style)?false:opts.cover});player.position.copy(old.position);player.rotation.y=old.rotation.y;A.applyLoadout(player,cloud.profile?.equipped,cloud.profile?.xp,selectedStyle()??cloud.profile?.style);world.remove(old);}
const R=(a,b)=>a+A.rand()*(b-a);
/* ===== 100-level campaign: gauntlets, firing stations, drill instructor voice ===== */
let zones=[],station=null,laneEnd=-88,rifleMesh=null,lastMissVo=-9,canMesh=null,gTargets=[],lastBreathVo=-9,windCount=0;
function aiming(){return !mout?.active&&!war?.active&&(activeLevel().kind==='range'||!!station);}
const VOMAP={'Stand on the yellow footprints':'r_foot','Collect your utilities':'r_util','Collect your pack':'r_pack','Report to your drill instructor':'r_report','Jump the low wall':'low_wall','Crawl under the wire':'wire','Climb the high wall':'high_wall','Clear the final wall':'low_wall','Reach the finish':'finish','Reach the finish line':'finish','Reach the ladder':'s_ladder','Collect the supply crate':'x_crate','Carry supplies over the wall':'low_wall','Carry supplies under the wire':'wire','Help your teammate':'x_help','March together to the summit':'x_summit','Reach the emblem ceremony':'x_ceremony','Join your platoon':'g_join','Receive your Eagle, Globe, and Anchor':'g_ega'};
const VO_KEYS=['start1','start2','start3','start4','complete1','complete2','complete3','fail1','fail2','fell','mine','tooslow','finish','low_wall','high_wall','wire','hurdles','logs','tunnel','mud','water','trench','beam','bars','mines','carry_pick','carry_drop','cargo_net','rope','weave','sprint','smoke','shoot_static','shoot_popup','shoot_moving','shoot_far','shoot_timed','shoot_noshoot','shoot_plates','shoot_cover','station_clear','reload','friendly','miss','timed_fail','r_intro','r_foot','r_util','r_pack','r_report','d_intro','d_left','d_right','d_about','d_att','c_intro','s_intro','s_buoy','s_ladder','s_breathe','p_intro','p_guard','p_counter','m_intro','x_intro','x_crate','x_help','x_summit','x_ceremony','g_intro','g_join','g_ega','g_congrats'];
const VO={};let voCur=null,voQ=[],voPreloaded=false;
function voPreload(){if(voPreloaded)return;voPreloaded=true;for(const k of VO_KEYS){if(!AVAILABLE_VOICE.has(k))continue;const a=new Audio();a.preload='auto';a.src='vo/'+k+'.mp3';VO[k]=a;}}
function playVo(key){if(!AVAILABLE_VOICE.has(key)){voCur=null;return;}const a=VO[key]||(VO[key]=new Audio('vo/'+key+'.mp3'));try{a.currentTime=0;}catch{}a.volume=1;voCur=a;a.onended=()=>{voCur=null;const n=voQ.shift();if(n)playVo(n);};const p=a.play();if(p)p.catch(()=>{voCur=null;});}
function voBusy(){return voCur&&!voCur.paused&&!voCur.ended;}
function vo(key,mode2='interrupt'){if(!key||muted||!AVAILABLE_VOICE.has(key))return;if(mode2==='ifIdle'){if(!voBusy())playVo(key);return;}if(mode2==='queue'){if(voBusy())voQ.push(key);else playVo(key);return;}voQ=[];if(voCur){try{voCur.pause();}catch{}}playVo(key);}
function voStop(){voQ=[];if(voCur){try{voCur.pause();}catch{}voCur=null;}}
window.__vo={get current(){return voCur?voCur.src:null},get queue(){return voQ.slice()}};

function respawn(z,x=0,key='fell',msg='BACK TO THE START OF THE OBSTACLE'){runStats.falls++;const p=player.position;p.set(x,0,z);velY=0;grounded=true;player.rotation.y=0;vo(key);say(msg,'bad',1.4);tone(120,.25,'sawtooth',.06);score=Math.max(0,score-25);mantle=null;followCameraReady=false;feedback('penalty');jumpAssist.reset();}
function laneAt(o,dz){const i=Math.min(o.lanes.length-1,Math.floor(dz/o.band)),f=THREE.MathUtils.clamp((dz-i*o.band)/2.2,0,1);return i===0?o.lanes[0]:THREE.MathUtils.lerp(o.lanes[i-1],o.lanes[i],f);}
function inZone(o,p){return p.z<=o.z0&&p.z>=o.z1;}
function zoneSpeed(p){let f=1;for(const o of zones)if(o.slow&&inZone(o,p))f=Math.min(f,o.slow);return f;}
function gauntletZones(p,moving){let hang=false;
 for(const o of zones){if(!inZone(o,p))continue;
  if(o.type==='pit'&&p.y<=.001){respawn(o.z0+2.2,0,'fell','YOU FELL IN THE TRENCH');return;}
  if(o.type==='beam'&&p.y<=.001&&Math.abs(p.x-o.bx)>o.hw){respawn(o.z0+1.6,o.bx,'fell','YOU FELL OFF THE BEAM');return;}
  if(o.type==='bars'){if(keys[' ']&&Math.abs(p.x)<1.3){hang=true;p.y=.55;velY=0;grounded=false;}else{respawn(o.z0+1.8,0,'fell','YOU LET GO OF THE BARS');return;}}
  if(o.type==='mines'){if(Math.abs(p.x-laneAt(o,o.z0-p.z))>o.hw){respawn(o.z0+1.6,o.lanes[0],'mine','SIMULATED MINE · STAY IN THE LANE');tone(60,.5,'sawtooth',.12);return;}}
 }
 player.userData.pose=hang?'hang':'stand';
}
function gauntletPrompt(p){for(const o of zones){if(p.z>o.z0+4.5||p.z<o.z1)continue;const t={pit:'Sprint, then Space to jump the trench',beam:'Stay on the beam',bars:'Hold Space · hang on the monkey bars',mines:'Stay between the white tape',slow:''}[o.type];if(t){$('prompt').textContent=t;$('prompt').classList.remove('hidden');}}}

function cp(x,z,text,key,extra={}){const c=checkpoint(x,z,text);c.vo=key;Object.assign(c,extra);return c;}
function makeTarget(x,z,kind,size,friendly){const g=new THREE.Group();g.position.set(x,0,z);world.add(g);const h=kind==='plates'?1.3:1.9;
 const post=box(.1,h,.1,'#5b4d39',0,h/2,0,g);post.castShadow=true;let face,inner;
 if(kind==='plates'){face=mesh(new THREE.CircleGeometry(.5*size,24),'#9aa0a3',0,h+.4*size,.06,g);box(.12,.5*size,.06,'#5b4d39',0,h+.15,0,g);inner=mesh(new THREE.CircleGeometry(.18*size,16),'#c9ced1',0,h+.4*size,.07,g);}
 else{const card=box(1.3*size,1.7*size,.06,friendly?'#cfe0f2':'#e8dec6',0,h+.8*size,0,g);face=mesh(new THREE.CircleGeometry(.6*size,28),friendly?'#2f6fae':'#a6192e',0,h+.85*size,.04,g);inner=mesh(new THREE.CircleGeometry(.24*size,20),friendly?'#e9f1fa':'#ffc72c',0,h+.85*size,.05,g);}
 const t={g,face,inner,kind,friendly,done:false,baseX:x,phase:Math.random()*6,fall:0};gTargets.push(t);return t;}
function stationTargets(spec,sz){const d=activeLevel().diff,list=[];const dist=spec.s==='far'?46:20+((idx*7)%9);const n=spec.req;const size=(spec.s==='far'?1.15:1)*spec.size;
 const fr=spec.s==='noshoot'?2+Math.round(d*2):0;const total=n+fr;const order=[];for(let i=0;i<total;i++)order.push(i<n?0:1);for(let i=total-1;i>0;i--){const j=(i*7+idx)%(i+1);[order[i],order[j]]=[order[j],order[i]];}
 for(let i=0;i<total;i++){const x=total===1?0:-7+14*i/(total-1);const z=sz-dist-(i%2)*4-(spec.s==='plates'?(i%3)*3:0);list.push(makeTarget(x,z,spec.s==='plates'?'plates':spec.s,size,order[i]===1));}
 return list;}
function buildStation(b,spec,z0,len){const sz=z0-3;const c=cp(0,sz,STATIONS[spec.s].label,'shoot_'+spec.s,{station:spec});
 b.box(4,.1,3,'#b7b0a0',0,.05,sz);A.sandbags(b,-3.4,sz,4,Math.PI/2,2);A.sandbags(b,3.4,sz,4,Math.PI/2,2);
 if(spec.s==='cover')A.sandbags(b,0,sz-1.3,6,0,3);
 b.cyl(.05,.05,5,'#c9ccd0',4.4,2.5,sz,6).box(1.2,.75,.03,'#c8102e',5.05,4.5,sz);
 c.targets=stationTargets(spec,sz);c.sz=sz;
 const back=Math.min(...c.targets.map(t=>t.g.position.z))-3;for(const s of [-1,1])b.box(9,2.2,2.5,'#8d7a5c',s*7.2,1.1,back).box(9,.5,2.6,'#6f7a48',s*7.2,2.3,back);b.box(5.4,.6,2.5,'#8d7a5c',0,.3,back);
 label({static:'FIRING LINE',cover:'COVER FIRE',popup:'POP-UPS',plates:'STEEL PLATES',moving:'MOVERS',timed:'TIMED FIRE',far:'LONG RANGE',noshoot:'NO-SHOOT LANE'}[spec.s],0,6.4,sz-3,'#ffc72c',4);b.box(.3,6,.3,'#56595c',-4.4,3,sz-3).box(.3,6,.3,'#56595c',4.4,3,sz-3).box(9,.25,.3,'#56595c',0,5.9,sz-3);return z0-back+5;}
function buildObstacle(b,t,z0,len,d){const zc=z0-len/2,z1=z0-len,O=OBSTACLES[t];const end=()=>cp(0,z1+1,O.label,t);
 if(t==='low_wall'){wall(zc,1.1);end();}
 else if(t==='high_wall'){wall(zc,3);end();}
 else if(t==='wire'){wire(zc);end();}
 else if(t==='hurdles'){for(const dz of [-4,0,4]){obstacles.push({type:'wall',x:0,z:zc+dz,w:8,h:.8});b.box(8,.1,.1,'#a6192e',0,.8,zc+dz).box(8,.08,.08,'#e9e6dc',0,.42,zc+dz).box(.12,.85,.12,'#56595c',-4,.42,zc+dz).box(.12,.85,.12,'#56595c',4,.42,zc+dz);}end();}
 else if(t==='logs'){for(const dz of [-4.5,-1.5,1.5,4.5]){obstacles.push({type:'wall',x:0,z:zc+dz,w:8,h:.45});b.cyl(.24,.24,8.2,'#7d6247',0,.24,zc+dz,8,0,0,Math.PI/2);}end();}
 else if(t==='mud'){zones.push({type:'slow',slow:.45,z0:z0-1,z1:z1+1});b.box(8.6,.04,len-2,'#4a3a28',0,.03,zc).box(8.6,.05,len-2.4,'#5a4733',0,.035,zc);for(let i=0;i<10;i++)b.ico(R(.3,.7),'#3d3022',R(-3.6,3.6),.02,R(z1+1.5,z0-1.5),0,1,.15,1);for(const s of [-1,1])b.cyl(.16,.16,len-2,'#5c4632',s*4.4,.16,zc,6,Math.PI/2);end();}
 else if(t==='water'){zones.push({type:'slow',slow:.55,z0:z0-1,z1:z1+1});b.box(8.8,.03,len-2,'#2c5f6e',0,.025,zc);const w=box(8.6,.05,len-2.2,'#3f8fa6',0,.07,zc);w.material=new THREE.MeshStandardMaterial({color:'#3f8fa6',transparent:true,opacity:.7,roughness:.2});w.castShadow=false;for(const s of [-1,1])A.sandbags(b,s*4.6,zc,Math.round(len/0.7),Math.PI/2,1);end();}
 else if(t==='weave'){[-1,1,-1].forEach((s,i)=>{const z=zc+5-i*5;obstacles.push({type:'block',x:s*1.8,z,w:5.6,h:2.2});b.box(5.6,1.1,.7,'#a9a7a0',s*1.8,.55,z).box(5.3,.7,.45,'#b8b6ae',s*1.8,1.45,z).box(5.6,.12,.75,'#ffc72c',s*1.8,1.85,z);});end();}
 else if(t==='tunnel'){obstacles.push({type:'crawl',x:0,z:zc,w:8,h:1});for(let k=-3;k<=3;k+=1.5){b.add(new THREE.TorusGeometry(1.15,.06,5,14,Math.PI),'#6d7175',0,0,zc+k);}for(let k=-3;k<=3;k+=.5)b.box(.04,.04,.6,'#4f5636',Math.cos(k*3)*1.1,Math.abs(Math.sin(k*3))*1.1,zc+k);b.box(2.6,.02,6.4,'#3d3a33',0,.015,zc);for(const s of [-1,1])A.sandbags(b,s*2.6,zc,10,Math.PI/2,3);end();}
 else if(t==='trench'){zones.push({type:'pit',z0:zc+1.3,z1:zc-1.3});b.box(9,.02,2.6,'#1f1a14',0,.02,zc).box(8.6,.02,2.2,'#2e4b52',0,.03,zc);for(const e of [1.5,-1.5])A.sandbags(b,0,zc+e,13,0,1);end();}
 else if(t==='beam'){const hw=.55-d*.22;zones.push({type:'beam',z0:z0-1,z1:z1+1,bx:0,hw});b.box(8.8,.02,len-2,'#3d3022',0,.02,zc).box(8.4,.02,len-2.6,'#4a3a28',0,.025,zc);b.cyl(.2,.2,len-1.6,'#8b6e4c',0,.14,zc,8,Math.PI/2);for(let k=z0-1;k>=z1+1;k-=3)b.box(.5,.12,.2,'#5c4632',0,.06,k);end();}
 else if(t==='bars'){zones.push({type:'bars',z0:z0-1,z1:z1+1});for(const s of [-1,1]){b.box(.12,2.8,.12,'#56595c',s*1.2,1.4,z0-1).box(.12,2.8,.12,'#56595c',s*1.2,1.4,z1+1).cyl(.05,.05,len-2,'#77797c',s*1.1,2.7,zc,6,Math.PI/2);}for(let k=z0-1.2;k>=z1+1.2;k-=.55)b.cyl(.03,.03,2.2,'#b8babc',0,2.7,k,6,0,0,Math.PI/2);b.box(8.6,.03,len-2,'#2e4b52',0,.02,zc);end();}
 else if(t==='mines'){const bands=4,band=(len-2)/bands,hw=1.25-d*.4,lanes=[];let lx=0;for(let i=0;i<bands;i++){lx=THREE.MathUtils.clamp(lx+((i*5+idx)%3-1)*2.2,-2.6,2.6);lanes.push(i===0?0:lx);}
  zones.push({type:'mines',z0:z0-1,z1:z1+1,band,lanes,hw});b.box(8.8,.02,len-2,'#776a4e',0,.02,zc);
  const zo={z0:z0-1,band,lanes,hw};for(let dz=0;dz<=len-2;dz+=.5){const cx=laneAt(zo,dz),z=z0-1-dz;for(const s of [-1,1]){b.box(.05,.04,.52,'#f4f1ea',cx+s*hw,.35,z-.25);if(Math.round(dz*2)%4===0)b.box(.06,.45,.06,'#f4f1ea',cx+s*hw,.22,z);}if(Math.round(dz*2)%2===0)for(let m=0;m<2;m++){const mx=R(-4.2,4.2);if(Math.abs(mx-cx)<hw+.5)continue;b.cyl(.17,.2,.07,m?'#5b6042':'#a6192e',mx,.04,z+R(-.2,.2),8);}}
  label('MINEFIELD',-5.6,2.4,z0-1,'#ffc72c',2.4);end();}
 else if(t==='carry'){const pick=cp(-2.5,z0-2.5,'Pick up the ammo can','carry_pick',{needE:true,onE:()=>{carrying=true;const cb=new A.Builder();cb.box(.6,.42,.3,'#58613f',0,1.1,-.42).box(.62,.05,.32,'#3f4630',0,1.33,-.42).box(.24,.04,.04,'#b8a77a',0,1.38,-.42);canMesh=cb.mesh(player.userData.body);}});
  for(let i=0;i<3;i++)b.box(.6,.42,.3,'#58613f',-2.5+(i-1)*.7,.21,z0-3.8);b.box(1.6,.12,1.2,'#8b6e4c',2.5,.06,z1+1.5);
  obstacles.push({type:'wall',x:0,z:zc,w:8,h:.45});b.cyl(.24,.24,8.2,'#7d6247',0,.24,zc,8,0,0,Math.PI/2);
  cp(2.5,z1+1.5,'Deliver the ammo can','carry_drop',{needE:true,onE:()=>{carrying=false;if(canMesh){canMesh.parent?.remove(canMesh);canMesh=null;}}});}
 else if(t==='cargo_net'){obstacles.push({type:'climb',x:0,z:zc,w:8,h:3.2});for(const s of [-1,1])b.box(.25,3.8,.25,'#5c4632',s*4.1,1.9,zc);b.box(8.6,.25,.3,'#5c4632',0,3.3,zc);for(let x=-3.8;x<=3.8;x+=.5)b.cyl(.025,.025,3.2,'#b9a77a',x,1.6,zc+.1,4);for(let y=.3;y<=3.2;y+=.45)b.cyl(.025,.025,8,'#b9a77a',0,y,zc+.1,4,0,0,Math.PI/2);b.box(8,3.1,.12,'#6b533b',0,1.55,zc-.15);end();}
 else if(t==='rope'){obstacles.push({type:'climb',x:0,z:zc,w:8,h:3});b.box(8,3,.35,'#6d5a40',0,1.5,zc);for(const s of [-1,1])b.box(.3,3.6,.3,'#4f3d2b',s*4.15,1.8,zc);for(let x=-3.5;x<=3.5;x+=.7)b.cyl(.04,.04,3.2,'#d1bf8f',x,1.6,zc+.22,5);b.box(8.4,.18,.5,'#4f3d2b',0,3.05,zc);end();}
 else if(t==='sprint'){const lim=+(20/(6.4+d*1.6)+1.3).toFixed(1);for(const s of [-1,1]){A.sandbags(b,s*4.6,zc,Math.round(len/0.7),Math.PI/2,2);for(let k=z0-1;k>=z1+1;k-=4)b.box(.15,1.2,.15,'#c8102e',s*4.4,.6,k).box(.17,.15,.17,'#f4f1ea',s*4.4,.9,k);}b.box(8.6,.02,.3,'#f4f1ea',0,.03,z0-1);
  cp(0,z1+1,O.label,'sprint',{timed:{z0:z0-1,limit:lim},t0:0});}
 else if(t==='smoke'){zones.push({type:'slow',slow:.85,z0:z0-1,z1:z1+1});const sb=new A.Builder();for(let i=0;i<22;i++)sb.ico(R(.9,1.8),i%2?'#d9d9d4':'#bfbfba',R(-4,4),R(.4,1.8),R(z1+1,z0-1),1,1.4,.8,1.4);const sm=sb.mesh(world,false);sm.material=new THREE.MeshStandardMaterial({vertexColors:true,transparent:true,opacity:.55,depthWrite:false,roughness:1});sm.receiveShadow=false;sm.userData.smoke=true;
  const glow=new THREE.MeshBasicMaterial({color:'#7dff6a'});for(let k=z0-2;k>=z1+1;k-=3){const g=new THREE.Mesh(new THREE.CylinderGeometry(.05,.05,.3,6),glow);g.position.set(((k|0)%2?1:-1)*1.2,.15,k);world.add(g);}end();}
}
function buildGauntlet(L){zones=[];gTargets=[];station=null;const d=L.diff;let z=2;const b=new A.Builder();
 for(const s of L.segs){if(s.t==='shoot'){z-=buildStation(b,s,z);}else{const len=OBSTACLES[s.t].len;buildObstacle(b,s.t,z,len,d);z-=len;}}
 const fz=z-4;const finishPoint=cp(0,fz,trainingContext.tutorial?'Press E to rally with your squad':'Reach the finish line','finish');
 if(trainingContext.tutorial){finishPoint.needE=true;person(-2,fz,'recruit',{cover:true});person(2,fz,'recruit',{cover:true});}
 laneEnd=fz-6;
 b.box(.45,5.2,.45,'#a6192e',-5,2.6,fz-1.5).box(.45,5.2,.45,'#a6192e',5,2.6,fz-1.5).box(10.6,.7,.45,'#a6192e',0,5,fz-1.5);label('FINISH',0,6,fz-1.5,'#ffc72c',5);
 b.box(.45,5.2,.45,'#2e3a2a',-5,2.6,4.5).box(.45,5.2,.45,'#2e3a2a',5,2.6,4.5).box(10.6,.7,.45,'#2e3a2a',0,5,4.5);label('LEVEL '+L.num,0,6.1,4.5,'#ffc72c',5);
 dressGauntlet(L,b,laneEnd);b.mesh(world);
 const d1=person(6,5.5,'di',{skin:L.num%4});d1.rotation.y=Math.PI*.5+.4;const d2=person(6.2,fz+1,'di',{skin:(L.num+1)%4});d2.rotation.y=Math.PI*.5;}
function dressGauntlet(L,b,end){const e=L.env;const pal={course:['#c9b07f','#b59d6c','#a08b6a'],forest:['#5f7a3d','#6e8645','#7a7a5c'],range:['#a69a6d','#8f9160','#9b9480'],combat:['#b39b6e','#a28d61','#8f8670'],coast:['#cdbf97','#b9ae84','#8c9a60'],crucible:['#7f7550','#6f6a48','#6d6556'],night:['#3c4430','#46503a','#4a4a44'],mountain:['#8e9883','#a3ab9a','#eef2f4']}[e];
 const laneC={course:'#c2a77a',forest:'#7d6a4c',range:'#a69676',combat:'#b49a6c',coast:'#d3c39b',crucible:'#8f7c5c',night:'#4d4535',mountain:'#9a9384'}[e];
 courseGround=A.terrain(world,pal,7,{size:470,center:-95,zMin:end-8});A.mountains(world,e==='mountain'?['#cfd6db','#aab3b8']:e==='night'?['#2a3040','#353b4c']:e==='crucible'?['#6f6458','#857766']:['#8e8a7c','#a9a18e'],-95,1.2);if(!A.ENV[e].night)A.clouds(world);
 const len=12-end;b.box(9.8,.04,len,laneC,0,.015,(12+end)/2,0,0,0,.02);for(const s of [-1,1])for(let z=12;z>end;z-=4)b.cyl(.13,.13,4,'#6b533b',s*5,.13,z-2,6,Math.PI/2);
 const out=(minX,maxX)=>()=>[(A.rand()<.5?-1:1)*R(minX,maxX),0,R(end-10,16)];
 const veg={course:[['rock',90,[.4,1.3]],['shrub',90,[.5,1.1]],['grass',260,[.8,1.4]]],forest:[['pine',120,[.9,1.5]],['oak',60,[.8,1.3]],['shrub',90,[.6,1.2]],['grass',220,[.8,1.4]]],range:[['shrub',90,[.6,1.2]],['grass',280,[.6,1.1]],['rock',40,[.5,1.2]]],combat:[['shrub',100,[.6,1.2]],['rock',60,[.4,1]],['palm',24,[.9,1.2]]],coast:[['palm',70,[.9,1.3]],['grass',240,[.8,1.3]],['shrub',60,[.6,1]]],crucible:[['rock',130,[.5,1.8]],['shrub',110,[.6,1.4]],['grass',260,[.8,1.5]]],night:[['pine',110,[.9,1.5]],['shrub',80,[.6,1.2]],['rock',60,[.5,1.4]]],mountain:[['snowpine',140,[.9,1.6]],['rock',110,[.6,2]]]}[e];
 for(const [k,n,sc] of veg)A.scatter(world,k,n,k==='grass'?out(5.6,22):out(7.5,46),sc,k!=='grass');
 if(A.ENV[e].night){const glow=new THREE.MeshBasicMaterial({color:'#9dff7a'});for(let z=10;z>end;z-=6)for(const s of [-1,1]){const g=new THREE.Mesh(new THREE.BoxGeometry(.06,.25,.06),glow);g.position.set(s*5,.4,z);world.add(g);}}
 A.tower(b,-9,-20,5);flag(-7.5,8,'us');flag(7.5,8,'usmc');}
function stationCamera(){const st=station,zoom=keys.k;camera.fov=zoom?(st.spec.s==='far'?20:30):55;camera.updateProjectionMatrix();const cover=st.spec.s==='cover';camera.position.set(1.2,cover?1.75:2.3,st.c.sz+3.4);const sway=keys.shift||presentation?.settings.reducedMotion?0:(Math.sin(time*1.7)*.006+Math.sin(time*3.1)*.002);const swayY=keys.shift||presentation?.settings.reducedMotion?0:Math.cos(time*1.3)*.004;const dir=new THREE.Vector3(Math.sin(rangeX+sway),Math.sin(rangeY+swayY),-Math.cos(rangeX)).normalize();camera.lookAt(camera.position.clone().addScaledVector(dir,40));}
function startStation(c){const spec=c.station;station={c,spec,hits:0,rounds:spec.req+spec.spare,t0:time,reloadAt:0};player.position.set(0,0,c.sz);player.rotation.y=0;velY=0;rifleMesh=A.makeRifle(player.userData.body);player.userData.pose=spec.s==='cover'?'kneelaim':'aim';rangeX=0;rangeY=.03;$('crosshair').classList.remove('hidden');$('c').style.cursor='none';c.ring.visible=c.arrow.visible=false;vo('shoot_'+spec.s);}
function endStation(){followCameraReady=false;if(rifleMesh){rifleMesh.parent?.remove(rifleMesh);rifleMesh=null;}player.userData.pose='stand';$('crosshair').classList.add('hidden');$('c').style.cursor='grab';camera.fov=55;camera.updateProjectionMatrix();for(const t of station.c.targets)t.g.visible=false;station=null;yaw=0;}
function animateTargets(dt){for(const t of gTargets){if(!t.g.visible)continue;if(t.done){t.fall=Math.min(1,t.fall+dt*4);t.g.rotation.x=-t.fall*1.45;continue;}
 if(t.kind==='moving'){const sp=station?.spec.speed??1;t.g.position.x=t.baseX*.6+Math.sin(time*sp*.7+t.phase)*3.2;}
 if(t.kind==='popup'){const up=station?.spec.up??2.4,cyc=up+1.5,ph=(time+t.phase*cyc/6)%cyc;const target=ph<up?0:-1.5;t.g.rotation.x+= (target-t.g.rotation.x)*Math.min(1,dt*10);}}}
function updateStation(dt){const st=station;if(keys.arrowleft)rangeX+=dt*.18*lookGain();if(keys.arrowright)rangeX-=dt*.18*lookGain();if(keys.arrowup)rangeY+=dt*.15*lookGain();if(keys.arrowdown)rangeY-=dt*.15*lookGain();rangeX=THREE.MathUtils.clamp(rangeX,-.42,.42);rangeY=THREE.MathUtils.clamp(rangeY,-.22,.22);
 animatePerson(player,false,time);stationCamera();camera.updateMatrixWorld(true);world.updateMatrixWorld(true);const hostiles=st.c.targets.filter(t=>!t.friendly);
 if(st.reloadAt&&time>=st.reloadAt){st.reloadAt=0;st.rounds=hostiles.filter(t=>!t.done).length+st.spec.spare;say('RELOADED','good',.6);tone(420,.05,'square',.04);}
 if(edges.j&&!st.reloadAt){if(st.rounds>0){st.rounds--;runStats.shots++;tone(65,.12,'sawtooth',.17);player.userData.body.position.z=.09;const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(0,0),camera);const live=st.c.targets.filter(t=>!t.done&&!(t.kind==='popup'&&t.g.rotation.x<-.35));const hit=ray.intersectObjects(live.flatMap(t=>[t.face,t.inner]),false)[0];
  if(hit){const t=live.find(t=>t.face===hit.object||t.inner===hit.object);t.done=true;if(t.friendly){runStats.penalties++;if(trainingContext.daily?.enabled&&trainingContext.daily.modifier==='precision')score=Math.max(0,score-50);score=Math.max(0,score-150);feedback('penalty');say('FRIENDLY · CHECK YOUR TARGET','bad',1.1);vo('friendly');tone(110,.3,'sawtooth',.08);}else{st.hits++;runStats.hits++;score+=150;feedback('hit');say(t.kind==='plates'?'DING · PLATE DOWN':'TARGET HIT','good',.5);tone(t.kind==='plates'?1200:350,.08);}}
  else{if(trainingContext.daily?.enabled&&trainingContext.daily.modifier==='precision')score=Math.max(0,score-50);say('MISS','bad',.4);if(time-lastMissVo>7){lastMissVo=time;vo('miss','ifIdle');}}
  if(st.rounds===0&&hostiles.some(t=>!t.done)){st.reloadAt=time+1.3;score=Math.max(0,score-50);say('RELOAD','bad',1);vo('reload','ifIdle');}}}
 if(st.spec.s==='timed'&&time-st.t0>st.spec.tlimit&&hostiles.some(t=>!t.done)){for(const t of st.c.targets){t.done=false;t.fall=0;t.g.rotation.x=0;}st.hits=0;st.t0=time;st.rounds=st.spec.req+st.spec.spare;st.reloadAt=0;say('TIME · TARGETS RESET','bad',1.2);vo('timed_fail');}
 const left=hostiles.filter(t=>!t.done).length;
 $('hudObjective').textContent=STATIONS[st.spec.s].label+' · '+(hostiles.length-left)+' / '+hostiles.length+' hits · '+(st.reloadAt?'reloading':st.rounds+' rounds')+(st.spec.s==='timed'?' · '+Math.max(0,st.spec.tlimit-(time-st.t0)).toFixed(1)+'s':'');
 if(left===0){score+=200;say('STATION CLEAR','good',1);vo('station_clear');endStation();completeCheckpoint(true);}}

function dressLevel(kind){
 const pal={receive:['#56613f','#6b6f47','#7d7562'],drill:['#7c8a4f','#94975c','#a69c80'],grad:['#7c8a4f','#94975c','#a69c80'],course:['#b9a679','#a89a6c','#9c9378'],swim:['#8d9a5c','#a3a270','#a69c80'],combat:['#b39b6e','#a28d61','#8f8670'],range:['#a69a6d','#8f9160','#9b9480'],crucible:['#7f7550','#6f6a48','#6d6556']}[kind];
 const depotK=['receive','drill','grad'].includes(kind);const flatW=depotK?42:kind==='swim'?26:kind==='range'?24:16;
 courseGround=A.terrain(world,pal,flatW,kind==='swim'?{hole:(x,z)=>Math.abs(x)<9&&z<12&&z>-62}:{});A.mountains(world,kind==='crucible'?['#6f6458','#857766']:['#8e8a7c','#a9a18e']);if(!A.ENV[kind].night)A.clouds(world);
 const b=new A.Builder();
 const outside=(minX,maxX=flatW+8,z0=18,z1=-100)=>()=>{const x=(A.rand()<.5?-1:1)*R(minX,maxX),z=R(z1,z0);return [x,0,z];};
 if(depotK){
  b.box(22,.06,118,'#55585a',0,.01,-40,0,0,0,.01);b.box(.25,.18,118,'#c9c4b8',-11.1,.06,-40).box(.25,.18,118,'#c9c4b8',11.1,.06,-40);b.box(2.4,.08,118,'#bdb6a6',-12.4,.04,-40).box(2.4,.08,118,'#bdb6a6',12.4,.04,-40);
  for(let i=0;i<12;i++){b.box(.18,.02,3,'#e9d27e',-.12,.045,10-i*9.5).box(.18,.02,3,'#e9d27e',.12,.045,10-i*9.5);}
  for(const side of [-1,1])for(const z of [0,-34,-68])A.depotBuilding(b,side*25,z,26,12,side,2);
  for(let z=8;z>-95;z-=9){for(const side of [-1,1])A.lampPost(b,world,side*12.2,z+4.5,side,A.ENV[kind].night&&z>-30&&Math.abs(z+14)<22&&side===(z%2?1:-1));}
  A.scatter(world,'palm',26,()=>{const side=A.rand()<.5?-1:1,z=8-Math.floor(A.rand()*12)*9;return [side*R(14.3,14.8),0,z];},[.9,1.15]);
  A.scatter(world,'shrub',60,()=>{const side=A.rand()<.5?-1:1;return [side*R(15.2,17.5),0,R(-95,14)];},[.6,1]);
  A.scatter(world,'palm',30,outside(32,60),[.9,1.3]);
  flag(-13.5,-22,'us');flag(13.5,-22,'usmc');
 }
 if(kind==='receive'){
  A.placeBuilt(world,bb=>{A.depotBuilding(bb,0,0,30,10,1,2);},0,-44,Math.PI/2);
  b.box(6,5.4,.6,'#f3eadb',0,2.7,-38.9).box(4.6,4.2,.7,'#2d2a26',0,2.1,-38.9).box(6.4,.4,.8,'#d8c69f',0,5.5,-38.9);
  A.bus(b,-6.5,11,0);A.footprints(world,0,3.6,4,6,1.1);
  for(const [x,z] of [[-2.2,3.6],[1.1,3.6],[-1.1,2.5],[2.2,1.4],[-3.3,.3],[3.3,2.5]])person(x,z,'civ').rotation.y=0;
  b.box(3,.08,1.2,'#7b6a52',-5,.9,-8).box(.08,.9,.08,'#55483a',-6.4,.45,-8.5).box(.08,.9,.08,'#55483a',-3.6,.45,-8.5).box(.08,.9,.08,'#55483a',-6.4,.45,-7.5).box(.08,.9,.08,'#55483a',-3.6,.45,-7.5);
  for(let i=0;i<4;i++)for(let h=0;h<3;h++)b.box(.55,.12,.45,h%2?'#5f6446':'#6d6a50',-6.1+i*.72,1+h*.12,-8);b.box(.3,.25,.5,'#9b7d55',-3.9,1.07,-7.75);
  b.box(3,.08,1.2,'#7b6a52',5,.9,-18).box(.08,.9,.08,'#55483a',3.6,.45,-18.5).box(.08,.9,.08,'#55483a',6.4,.45,-18.5).box(.08,.9,.08,'#55483a',3.6,.45,-17.5).box(.08,.9,.08,'#55483a',6.4,.45,-17.5);
  for(let i=0;i<3;i++)b.box(.6,.7,.4,'#4f5636',4.1+i*.85,1.29,-18).box(.5,.08,.42,'#a5976c',4.1+i*.85,1.5,-18);
 }
 if(kind==='drill'){b.box(34,.05,30,'#a3a39b',0,.03,1,0,0,0,.01);for(let x=-16;x<=16;x+=4)b.box(.06,.02,30,'#e9e6dc',x,.06,1);for(let z=-14;z<=16;z+=4)b.box(34,.02,.06,'#e9e6dc',0,.06,z);b.box(4,.4,2.4,'#b5ad9c',0,.2,-5.4);A.bleachers(b,-17,4,16,-1,4);}
 if(kind==='grad'){b.box(34,.05,40,'#a3a39b',0,.03,-16,0,0,0,.01);for(let x=-16;x<=16;x+=4)b.box(.06,.02,40,'#e9e6dc',x,.06,-16);A.bleachers(b,-12.5,-16,26,-1,6);A.bleachers(b,12.5,-16,26,1,6);A.crowd(world,-12.5,-16,26,-1,6);A.crowd(world,12.5,-16,26,1,6);
  b.box(10,.5,4,'#c9bfa8',0,.25,-32).box(10.6,.25,4.6,'#a6192e',0,4.2,-32).box(.25,4,.25,'#f3eadb',-4.8,2.2,-30.4).box(.25,4,.25,'#f3eadb',4.8,2.2,-30.4).box(10,2.6,.15,'#a6192e',0,1.8,-34).box(10,.18,.17,'#ffc72c',0,3.1,-33.95);flag(-7,-27,'us');flag(7,-27,'usmc');}
 if(kind==='course'){b.box(13,.05,84,'#c8b48a',0,.02,-28,0,0,0,.02);for(const side of [-1,1])for(let z=12;z>-70;z-=4)b.cyl(.14,.14,4,'#6b533b',side*6.6,.14,z-2,6,Math.PI/2);A.bleachers(b,-10,-24,14,-1,4);A.tower(b,12,-30,5);
  for(let i=0;i<7;i++)b.torus(.42,.16,'#232323',9.2+(i%2)*1,.16,-8-i*1.1,Math.PI/2);for(let z=-44;z>-52;z-=2.5){b.box(.1,2.4,.1,'#56595c',8.5,1.2,z).box(.1,2.4,.1,'#56595c',10,1.2,z).cyl(.03,.03,1.6,'#9ea2a5',9.25,2.35,z,6,0,0,Math.PI/2);}
  b.box(.4,5,.4,'#a6192e',-5,2.5,-65).box(.4,5,.4,'#a6192e',5,2.5,-65).box(10.4,.6,.4,'#a6192e',0,4.9,-65);
  A.scatter(world,'rock',60,outside(9),[.4,1.2]);A.scatter(world,'shrub',70,outside(9.5),[.6,1.2]);A.scatter(world,'grass',220,outside(7.5,30),[.8,1.4],false);A.scatter(world,'palm',14,outside(20,40),[.9,1.2]);}
 if(kind==='swim'){for(const x of [-12,12])b.box(8,.4,92,'#d8d2c3',x,-.2,-25,0,0,0,.01);b.box(16,.4,10,'#d8d2c3',0,-.2,16.2).box(16,.4,10,'#d8d2c3',0,-.2,-66.2);b.box(16,.2,74,'#7cc3da',0,-1.6,-25);
  b.box(15.9,.1,71.9,'#7cc3da',0,-1.45,-25);for(let x=-5;x<=5;x+=2.5)b.box(.25,.02,68,'#1d4f73',x,-1.39,-25);b.box(.3,1.5,72,'#cde7ee',-8,-.75,-25).box(.3,1.5,72,'#cde7ee',8,-.75,-25).box(16,1.5,.3,'#cde7ee',0,-.75,11).box(16,1.5,.3,'#cde7ee',0,-.75,-61);
  for(const x of [-8.6,8.6])for(let z=11;z>-61;z-=1.2)b.box(.9,.06,1.1,(Math.round(z/1.2)%2)?'#e6e1d4':'#cfc9ba',x,.02,z-.6,0,0,0,0);
  for(const x of [-6.3,6.3])for(let z=10.5;z>-60.5;z-=.5)b.cyl(.1,.1,.42,Math.floor(z/2)%2?'#c8102e':'#f4f1ea',x,.07,z,8,Math.PI/2);
  for(const x of [-10.5,10.5]){b.box(.12,2.4,.12,'#e4e1d9',x-.5,1.2,-25).box(.12,2.4,.12,'#e4e1d9',x+.5,1.2,-25).box(1.2,.1,1.2,'#e4e1d9',x,2.4,-25).box(.9,.9,.1,'#e4e1d9',x,2.95,-25.5).box(1.6,.06,1.6,'#c8102e',x,3.6,-25).cyl(.04,.04,1.2,'#e4e1d9',x,3,-25,5);b.torus(.35,.08,'#ef7f2a',x+(x>0?1:-1)*1.6,1.2,-12,0,Math.PI/2).box(.08,1.6,.08,'#e4e1d9',x+(x>0?1:-1)*1.6,.8,-12.15);}
  for(let x=-5;x<=5;x+=2.5)b.box(.7,.5,.7,'#e9e6dc',x,.25,11.8).box(.7,.05,.5,'#c8102e',x,.52,11.7);
  A.placeBuilt(world,bb=>A.depotBuilding(bb,0,0,40,10,1,1),-22,-25,0);
  A.scatter(world,'palm',26,()=>{const side=A.rand()<.5?-1:1;return [side*R(15,26),0,R(-70,14)];},[.9,1.25]);A.scatter(world,'shrub',40,outside(15,30),[.6,1]);A.water(world,16,72,0,.06,-25);}
 if(kind==='combat'){b.cyl(7.3,7.3,.12,'#d2bd8f',0,.03,0,32);for(let i=0;i<30;i++){const a=i/30*Math.PI*2;b.torus(.42,.16,'#202020',Math.sin(a)*7.5,.16,Math.cos(a)*7.5,Math.PI/2);}
  for(let i=0;i<8;i++){const a=i/8*Math.PI*2;b.box(.5,1.3,.5,i%2?'#a6192e':'#2f6fae',Math.sin(a)*8.3,.65,Math.cos(a)*8.3);}
  A.bleachers(b,-12,0,14,-1,4);A.bleachers(b,12,0,14,1,4);for(let i=0;i<9;i++){const a=-1+i*.25+(i>4?2.1:0);const s=person(Math.sin(a)*9.6,Math.cos(a)*9.6,'recruit',{cover:true});s.rotation.y=a;}
  const d=person(7,-6,'di',{skin:3});d.rotation.y=Math.atan2(7,-6);
  A.scatter(world,'rock',40,outside(16),[.4,1]);A.scatter(world,'shrub',60,outside(16),[.6,1.2]);A.scatter(world,'palm',16,outside(20,40),[.9,1.2]);}
 if(kind==='range'){b.box(30,.12,5,'#b7b0a0',0,.06,4);for(let i=-3;i<=3;i++){b.box(.6,.02,.3,'#a6192e',i*4.5+2.25,.13,2.2);}A.sandbags(b,-14,2.2,10,0,2);A.sandbags(b,8.5,2.2,10,0,2);
  b.box(40,4.5,5,'#8d7a5c',0,2.25,-49).box(42,2,7,'#7d6d52',0,1,-49).box(40,.4,.4,'#5c4632',0,.2,-31).box(40,.4,.4,'#5c4632',0,.2,-38);
  for(let i=0;i<40;i++)b.ico(R(.8,2),'#6f7a48',R(-20,20),4.4+R(0,.4),-49+R(-2,2),0,1,.5,1);
  A.tower(b,-17,4,4.5,'#e9e6dc');b.cyl(.05,.05,8,'#c9ccd0',15,4,2,6);const rf=new A.Builder();rf.box(1.8,1.1,.03,'#c8102e',15.95,7.3,2);rf.mesh(world);
  b.cyl(.04,.04,5,'#c9ccd0',-12,2.5,-15,6).cone(.32,1.6,'#ef7f2a',-11.2,4.7,-15,8,0,0,Math.PI/2+.25);
  A.scatter(world,'shrub',60,outside(22,40),[.6,1.2]);A.scatter(world,'rock',30,outside(22),[.5,1.2]);A.scatter(world,'grass',200,()=>[R(-20,20),0,R(-30,1)],[.6,1.1],false);}
 if(kind==='crucible'){b.box(9,.04,94,'#8f7c5c',0,.02,-37,0,0,0,.03);for(let i=0;i<60;i++)b.ico(R(.1,.3),'#776a52',R(-4,4),0,R(10,-84),0,1,.4,1);
  b.box(1,.7,.8,'#58613f',-3,.35,-3).box(1.04,.08,.84,'#3f4630',-3,.7,-3).box(.3,.05,.05,'#b8a77a',-3,.55,-3.42);
  A.sandbags(b,-7,-26,8,Math.PI/2,3);A.sandbags(b,7.5,-44,8,Math.PI/2,3);for(let i=0;i<5;i++)b.box(.5,.32,.25,'#4f5636',6.5+R(-.4,.4),.16+(i%2)*.32,-10-i*.3);
  b.box(6,.06,4,'#59603f',-8,2.2,-50,.08).box(.1,2.2,.1,'#5c4632',-10.8,1.1,-48.2).box(.1,2.2,.1,'#5c4632',-5.2,1.1,-48.2).box(.1,2.2,.1,'#5c4632',-10.8,1.1,-51.8).box(.1,2.2,.1,'#5c4632',-5.2,1.1,-51.8);
  b.ico(1,'#6f6458',0,-2,-150,2,60,52,30);b.box(5,.4,5,'#7f7a6a',0,.2,-79);
  for(let z=-5;z>-80;z-=12){b.cyl(.06,.06,1.2,'#5c4632',4.8,.6,z,5).box(.25,.12,.05,'#ffc72c',4.8,1.15,z);b.cyl(.06,.06,1.2,'#5c4632',-4.8,.6,z-6,5).box(.25,.12,.05,'#ffc72c',-4.8,1.15,z-6);}
  A.scatter(world,'rock',120,outside(6.5),[.5,1.8]);A.scatter(world,'shrub',110,outside(6),[.6,1.4]);A.scatter(world,'grass',300,outside(4.7,24),[.8,1.5],false);}
 b.mesh(world);
}
function clearInput(){window.dispatchEvent(new Event('b29:clear-touch'));inputSources.clear();keys={};edges={};joy={x:0,y:0,on:false,src:''};joyDir='';padKeys={};dragging=false;keys.k=false;const knob=$('joyKnob');if(knob)knob.style.transform='';}
function showScreen(name){renderDirty=true;document.querySelectorAll('.screen').forEach(el=>el.classList.toggle('hidden',el.id!==name));$('hud').classList.toggle('hidden',name!==null);$('touchControls').classList.toggle('playing',name===null);$('hold').classList.add('hidden');$('prompt').classList.add('hidden');}
function title(){mout?.exit();war?.exit();race?.exit();trainingContext={daily:null,tutorial:false};mode='title';clearInput();showScreen('title');populateSelect();}
function brief(n,context={daily:null,tutorial:false}){trainingContext=context;buildLevel(n);mode='brief';showScreen('brief');const l=activeLevel();$('briefPhase').textContent='LEVEL '+l.num+' · '+l.phase+' · '+l.week;$('briefTitle').textContent=l.name;$('briefText').textContent=l.desc+(trainingContext.daily?' · DAILY TRAINING · '+modifierLabel(trainingContext.daily.enabled?trainingContext.daily.modifier:'standard'):'');$('briefList').innerHTML=l.tasks.map(x=>'<li>'+x+'</li>').join('');}
function begin(){mode='playing';showScreen(null);clearInput();startAudio();const intro={receive:'r_intro',drill:'d_intro',course:'c_intro',swim:'s_intro',combat:'p_intro',range:'m_intro',crucible:'x_intro',grad:'g_intro'}[activeLevel().kind]||('start'+(1+idx%4));say(activeLevel().name,'',1.8);vo(intro);if(checkpoints[0]?.vo)vo(checkpoints[0].vo,'queue');}
function populateSelect(){const groups=[['FOUNDATION','Levels 1–25'],['IMMERSION','Levels 26–55'],['TRANSFORMATION','Levels 56–99'],['TRANSITION','Level 100']];$('levelGrid').innerHTML=groups.map(([ph,r])=>`<div class="phase-head"><b>${ph}</b><span>${r}</span></div>`+levels.map((l,n)=>l.phase!==ph?'':`<button class="lvl${l.milestone?' milestone':''}${records.has(n)?' cleared':''}" data-level="${n}" title="${l.name}"><span class="n">${String(n+1).padStart(2,'0')}</span><span class="t">${l.name}</span><span class="d">${l.milestone?'BOOT CAMP · '+l.week:(l.segs.filter(s=>s.t!=='shoot').length+' obstacles · '+l.segs.filter(s=>s.t==='shoot').length+' firing')}</span>${records.has(n)?'<span class="done">CLEARED</span>':''}</button>`).join('')).join('');document.querySelectorAll('[data-level]').forEach(b=>b.onclick=()=>brief(+b.dataset.level));$('selectCount').textContent=records.size+' / 100 cleared';}
function say(text,cls='',duration=2){$('shout').innerHTML=text;$('shout').className='shout on '+cls;shoutUntil=time+duration;}
function finish(pass=true){if(mode!=='playing')return;if(race?.active){if(pass)race.complete();return;}mode='result';clearInput();$('shout').classList.remove('on');$('hold').classList.add('hidden');if(station)endStation();if(activeLevel().kind!=='grad')vo(pass?'complete'+(1+idx%3):'fail'+(1+idx%2));if(pass){if(!trainingContext.daily&&!trainingContext.tutorial){records.set(idx,trainingBest(records.get(idx),{score,time}));saveRecords();}tone(660,.18);setTimeout(()=>tone(880,.3),150);}else tone(140,.4);
const career=recordCareer({mode:'campaign',success:pass,completed:records.size,tutorial:trainingContext.tutorial,daily:trainingContext.daily});
$('resAnalysis').textContent=afterAction({mode:'campaign',...runStats,success:pass})+(career.fresh.length?' · Veteran cosmetic earned'+(career.saved?' locally.':' (not saved).'):'')+(trainingContext.daily?(career.saved?' · Daily progress saved locally.':' · Daily progress not saved: storage unavailable.'):'');
if(pass&&activeLevel().kind==='grad'){showScreen('grad');$('gradStats').innerHTML=stat('LEVELS CLEARED',records.size+'/100')+stat('TOTAL SCORE',[...records.values()].reduce((a,r)=>a+r.score,0))+stat('CEREMONY TIME',fmt(time));return;}
showScreen('result');$('resPhase').textContent=activeLevel().phase;$('resTitle').textContent=pass?(trainingContext.tutorial?'FIRST DEPLOYMENT COMPLETE':'TRAINING COMPLETE'):'TRY AGAIN, RECRUIT';$('resTitle').className='sheet-title '+(pass?'pass':'fail');$('resText').textContent=pass?'You met the objective. '+(trainingContext.daily||trainingContext.tutorial?(career.saved?'Practice completion saved locally; normal campaign scores unchanged.':'Completion not saved; storage unavailable.') :trainingSaved?'Training progress saved on this device.':'Device storage unavailable: training progress is only saved for this session.'):'You can retry this challenge. Pace yourself, watch the instructions, and keep going.';$('resStats').innerHTML=stat('TIME',fmt(time))+stat('SCORE',score)+(activeLevel().kind==='gauntlet'?stat(trainingContext.tutorial?'LESSON':'LEVEL',trainingContext.tutorial?'COMPLETE':activeLevel().num+' / 100'):activeLevel().kind==='range'?stat('HITS',hits+'/6'):activeLevel().kind==='drill'?stat('COMMANDS',drillCorrect+'/8'):'');$('btnNext').classList.toggle('hidden',!pass||idx>=levels.length-1||trainingContext.tutorial||!!trainingContext.daily);}
function stat(k,v){return `<div class="stat"><b>${v}</b><span>${k}</span></div>`;}function fmt(t){return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');}
window.addEventListener('b29:options-open',()=>{if(mode==='playing')pause();clearInput();});
function pause(){if(mout?.active){mout.pause();return;}if(war?.active){war.pause();return;}if(mode==='playing'&&race?.isOnline()){say('LIVE RACE · CLOCK KEEPS RUNNING','',1.2);return;}if(mode==='playing'){race?.setPaused(true);mode='paused';showScreen('pause');clearInput();}else if(mode==='paused'){race?.setPaused(false);mode='playing';showScreen(null);clearInput();}}
$('btnGuided').onclick=()=>{mout?.exit();war?.exit();race?.exit();brief(1,{daily:null,tutorial:true});};
$('btnDailyTraining').onclick=()=>{mout?.exit();war?.exit();race?.exit();mode='dailyTraining';showScreen('dailyTraining');const completed=readCareer().daily;const orders=dailyTraining();$('dailyTrainingDate').textContent=orders[0].date+' UTC · local practice only · no cash or XP';$('dailyTrainingList').innerHTML=orders.map(order=>`<article class="order-card"><h3>${order.name}</h3><p>Level ${order.level+1} · ${levels[order.level].name}</p><p>${modifierLabel(order.modifier)}</p><strong>${completed[order.date]?.includes(order.id)?'COMPLETED':'READY'}</strong><button class="btn" data-daily="${order.id}">Start challenge</button></article>`).join('');};
$('dailyTrainingList').onclick=e=>{const button=e.target.closest('[data-daily]');if(!button)return;const order=dailyTraining().find(o=>o.id===button.dataset.daily);if(order)brief(order.level,{tutorial:false,daily:{...order,enabled:$('dailyModifiers').checked}});};
$('dailyTrainingBack').onclick=title;
$('btnStart').onclick=()=>{let n=0;while(n<levels.length-1&&records.has(n))n++;brief(n);};$('btnGo').onclick=begin;$('btnSelect').onclick=()=>{populateSelect();mode='select';showScreen('select');};$('btnControls').onclick=()=>{mode='controls';showScreen('controls');};document.querySelectorAll('[data-back],[data-back-title]').forEach(b=>b.onclick=title);$('btnResume').onclick=pause;$('btnRestart').onclick=()=>race?.active?race.retry():brief(idx,trainingContext);$('btnRetry').onclick=()=>brief(idx,trainingContext);$('btnNext').onclick=()=>brief(idx+1);
function setupHud(){const l=activeLevel(),k=l.kind;$('hudPhase').textContent=l.phase;$('hudLevel').textContent=l.num+' · '+l.name;$('barHealth').classList.toggle('hidden',k!=='combat');$('barEnemy').classList.toggle('hidden',k!=='combat');$('barBreath').classList.toggle('hidden',k!=='swim');$('barStamina').classList.toggle('hidden',k==='drill'||k==='range');$('crosshair').classList.toggle('hidden',k!=='range');$('c').style.cursor=k==='range'?'none':'grab';$('wind').classList.add('hidden');$('compass').classList.add('hidden');$('hudScoreLabel').textContent=k==='range'?'HITS / ROUNDS':'SCORE';const hints={receive:'<kbd>WASD</kbd> Move · <kbd>E</kbd> Interact',drill:'<kbd>A</kbd> Left · <kbd>D</kbd> Right<br><kbd>S</kbd> About · <kbd>E</kbd> Attention',course:'<kbd>Space</kbd> Jump / climb<br><kbd>C</kbd> Crawl · <kbd>Shift</kbd> Sprint',swim:'<kbd>WASD</kbd> Swim · <kbd>Space</kbd> Tread',combat:'<kbd>J</kbd> Strike · <kbd>K</kbd> Block',range:'Mouse / arrows: aim<br><kbd>J</kbd> Fire · <kbd>K</kbd> Zoom',crucible:'<kbd>Space</kbd> Jump · <kbd>C</kbd> Crawl<br><kbd>E</kbd> Collect / help',gauntlet:'<kbd>Space</kbd> Jump / climb / hang · <kbd>C</kbd> Crawl<br><kbd>E</kbd> Use · <kbd>J</kbd> Fire · <kbd>K</kbd> Zoom',grad:'<kbd>WASD</kbd> March · <kbd>E</kbd> Interact'};$('hudKeys').innerHTML=hints[k]+'<br><kbd>P</kbd> Pause · <kbd>M</kbd> Mute';}
function startAudio(){voPreload();try{if(!sound){const AC=window.AudioContext||window.webkitAudioContext;if(AC)sound=new AC();}if(sound&&sound.state!=='running'){const resumed=sound.resume();resumed?.catch?.(()=>{});}}catch{}}
function speak(t){if(muted||!window.speechSynthesis)return;try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.rate=1.15;u.pitch=.55;u.volume=.9;speechSynthesis.speak(u);}catch{}}
function tone(f,d=.08,type='triangle',volume=.08){if(!sound||muted)return;const o=sound.createOscillator(),g=sound.createGain();o.type=type;o.frequency.value=f;g.gain.setValueAtTime(volume,sound.currentTime);g.gain.exponentialRampToValueAtTime(.001,sound.currentTime+d);o.connect(g).connect(sound.destination);o.start();o.stop(sound.currentTime+d);}
function audioStep(dt){if(race?.active)return;musicClock+=dt;if(musicClock>.45){musicClock=0;const notes=[110,110,146.83,130.81,110,164.81,146.83,130.81];tone(notes[Math.floor(time/.45)%notes.length],.38,'sine',.025);if(Math.floor(time/.45)%2===0)tone(55,.09,'triangle',.045);}}
const lookGain=()=>presentation?.settings.sensitivity||1;
function keyDown(k,source='keyboard'){k=k.toLowerCase();if(inputSources.press(k,source))edges[k]=true;keys[k]=true;}
function keyUp(k,source='keyboard'){keys[k]=inputSources.release(k.toLowerCase(),source);}
function releaseSource(source){for(const k of inputSources.releaseSource(source))keys[k]=inputSources.held(k);}
window.addEventListener('keydown',e=>{if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;const k=e.key.toLowerCase();if(presentation?.isOpen())return;if([' ','arrowup','arrowdown','arrowleft','arrowright','tab'].includes(k)&&mode==='playing')e.preventDefault();if((k==='p'||k==='escape')&&!e.repeat)pause();if(k==='m'&&!e.repeat){muted=!muted;if(muted)voStop();$('audioBtn').textContent=muted?'SOUND OFF':'SOUND ON';}keyDown(k);});window.addEventListener('keyup',e=>keyUp(e.key.toLowerCase()));window.addEventListener('blur',()=>{clearInput();if(mode==='playing'&&!race?.isOnline())pause();});
$('c').addEventListener('contextmenu',e=>e.preventDefault());let dragging=false,dragPointerId=null,dragStart=null,dragTravel=0;
const courseTouchLook=new DualTouchController({lookSensitivity:.0055,pitchSensitivity:.0032});
$('c').addEventListener('pointerdown',e=>{if(mode!=='playing')return;if(e.pointerType!=='mouse'){if(mout?.active)return;if(!courseTouchLook.startLook(e.pointerId,e.clientX,e.clientY))return;try{$('c').setPointerCapture?.(e.pointerId);}catch{}return;}dragging=true;dragPointerId=e.pointerId;dragTravel=0;dragStart={x:e.clientX,y:e.clientY};if(document.pointerLockElement!==$('c'))try{$('c').setPointerCapture?.(e.pointerId);}catch{}if(e.button===2)keyDown('k','mouse');});
$('c').addEventListener('mousedown',e=>{if(mode!=='playing')return;if(e.button===2)keyDown('k','mouse');if(e.button===0&&!war?.active&&!mout?.active&&(aiming()||activeLevel().kind==='combat'))edges.j=true;});
window.addEventListener('mouseup',e=>{if(e.button===2)keyUp('k','mouse');if(!e.buttons){dragging=false;dragPointerId=null;}});
$('c').addEventListener('pointermove',e=>{if(mode!=='playing')return;if(mout?.active&&mout.pointerMove(e))return;if(war?.active&&war.pointerMove(e))return;if(e.pointerType!=='mouse'){const delta=courseTouchLook.moveLook(e.pointerId,e.clientX,e.clientY,presentation?.settings.sensitivity||1);if(!delta)return;if(aiming()){rangeX=THREE.MathUtils.clamp(rangeX-delta.rawDx*.0019*lookGain(),-.42,.42);rangeY=THREE.MathUtils.clamp(rangeY-delta.rawDy*.0016*lookGain(),-.22,.22);}else{yaw+=delta.dYaw;pitch=THREE.MathUtils.clamp(pitch-delta.dPitch,-.06,.6);}return;}if(aiming()){rangeX=-(e.clientX/innerWidth-.5)*.8*lookGain();rangeY=.012-(e.clientY/innerHeight-.5)*.36*lookGain();}else if(dragging&&e.pointerId===dragPointerId){yaw-=(e.clientX-dragStart.x)*.007*(presentation?.settings.sensitivity||1);pitch=THREE.MathUtils.clamp(pitch+(e.clientY-dragStart.y)*.003*(presentation?.settings.sensitivity||1),-.06,.6);}if(dragging&&e.pointerId===dragPointerId){dragTravel+=Math.abs(e.clientX-dragStart.x)+Math.abs(e.clientY-dragStart.y);dragStart={x:e.clientX,y:e.clientY};}});
$('c').addEventListener('pointercancel',e=>{if(e.pointerType!=='mouse'){courseTouchLook.endLook(e.pointerId);return;}dragging=false;dragPointerId=null;releaseSource('mouse');});
$('c').addEventListener('pointerup',e=>{if(e.pointerType!=='mouse'){const res=courseTouchLook.endLook(e.pointerId);if(mode==='playing'&&res?.wasTap&&!war?.active&&!mout?.active&&(aiming()||activeLevel().kind==='combat'))edges.j=true;return;}if(e.button===2)keyUp('k','mouse');if(e.pointerId===dragPointerId&&!e.buttons){dragging=false;dragPointerId=null;}});
let joy={x:0,y:0,on:false,src:''},joyDir='',padKeys={},padPrev=[],padNav=0,padSeen=false;
function setJoy(x,y,src){const m=Math.hypot(x,y);if(m<.14&&joy.on&&joy.src!==src)return;if(m<.14){if(joy.src===src||!joy.on)joy={x:0,y:0,on:false,src:''};}else{const k=m>1?1/m:1;joy={x:x*k,y:y*k,on:true,src};}
 const dir=m<.55?'':Math.abs(x)>Math.abs(y)?(x>0?'d':'a'):(y>0?'s':'w');if(dir!==joyDir){if(joyDir)keyUp(joyDir,'joystick');if(dir)keyDown(dir,'joystick');joyDir=dir;}}
const PADMAP={0:' ',1:'c',2:'e',3:'shift',4:'shift',10:'shift',5:'k',6:'k',7:'j',12:'w',13:'s',14:'a',15:'d'};
function visibleButtons(){const sc=[...document.querySelectorAll('.screen:not(.hidden)')].pop();return sc?[...sc.querySelectorAll('button:not(.hidden)')].filter(b=>b.offsetParent):[];}
function pollGamepad(dt){const gp=[...(navigator.getGamepads?.()||[])].find(g=>g&&g.connected);if(!gp){releaseSource('pad');padKeys={};padPrev=[];if(joy.src==='pad')setJoy(0,0,'pad');return;}
 if(!padSeen){padSeen=true;if(mode==='playing')say('CONTROLLER CONNECTED','good',1.2);}
 const b=gp.buttons.map(x=>x.pressed||x.value>.4),ax=gp.axes,dz=v=>Math.abs(v)<.18?0:v,press=i=>b[i]&&!padPrev[i];
 if(mode!=='playing'){padNav-=dt;const btns=visibleButtons();let cur=btns.indexOf(document.activeElement);const vy=dz(ax[1]||0),vx=dz(ax[0]||0);
  let step=0;if(press(13)||press(15))step=1;if(press(12)||press(14))step=-1;if(!step&&padNav<=0&&(Math.abs(vy)>.5||Math.abs(vx)>.5)){step=(Math.abs(vy)>Math.abs(vx)?vy:vx)>0?1:-1;padNav=.22;}
  if(step&&btns.length){cur=cur<0?0:(cur+step+btns.length)%btns.length;btns[cur].focus();btns[cur].scrollIntoView({block:'nearest'});}
  if(press(0)||press(9)){const t=cur>=0?btns[cur]:btns.find(x=>x.classList.contains('primary'))||btns[0];if(t){startAudio?.();t.click();}}
  if(press(1)){const back=btns.find(x=>x.hasAttribute('data-back'))||btns.find(x=>/back|title|resume/i.test(x.textContent));back?.click();}
  padPrev=b;padKeys={};if(joy.src==='pad')setJoy(0,0,'pad');return;}
 if(press(9)){padPrev=b;pause();return;}
 const want={};for(const [i,k] of Object.entries(PADMAP))want[k]=want[k]||!!b[i];
 for(const k in want){if(want[k]&&!padKeys[k])keyDown(k,'pad');else if(!want[k]&&padKeys[k])keyUp(k,'pad');padKeys[k]=want[k];}
 setJoy(dz(ax[0]||0),dz(ax[1]||0),'pad');
 const rx=dz(ax[2]||0),ry=dz(ax[3]||0);if(mout?.active){padPrev=b;return;}if(aiming()){rangeX-=rx*dt*.42*lookGain();rangeY-=ry*dt*.32*lookGain();}else{yaw-=rx*dt*2.6*lookGain();pitch=THREE.MathUtils.clamp(pitch+ry*dt*1.3*lookGain(),-.06,.6);}
 padPrev=b;}
window.addEventListener('gamepadconnected',()=>{padSeen=false;});
window.addEventListener('gamepaddisconnected',()=>{releaseSource('pad');padKeys={};padPrev=[];if(joy.src==='pad')setJoy(0,0,'pad');});
window.__joy={get state(){return joy},setJoy};

function mobileUI(){const tc=document.createElement('div');tc.id='touchControls';tc.innerHTML='<div class="joy" id="joyBase" aria-label="Movement joystick"><div class="joy-ring"></div><div class="joy-knob" id="joyKnob"></div></div><div class="actions"><button data-key="e">E<br><small>USE</small></button><button data-key=" ">↑<br><small>JUMP</small></button><button data-key="c">C<br><small>CRAWL</small></button><button data-key="j">J<br><small>FIRE</small></button><button data-key="k">K<br><small>AIM</small></button><button data-key="shift">⇧<br><small>SPRINT</small></button></div><button class="touchPause" id="touchPause">PAUSE</button>';$('app').appendChild(tc);tc.querySelectorAll('[data-key]').forEach(b=>{const held=new Set();
 const release=e=>{if(!held.delete(e.pointerId))return;if(!held.size)keyUp(b.dataset.key,'touch');b.classList.toggle('active',held.size>0);};
 b.onpointerdown=e=>{e.preventDefault();e.stopPropagation();if(mode!=='playing')return;held.add(e.pointerId);try{b.setPointerCapture(e.pointerId);}catch{}b.classList.add('active');keyDown(b.dataset.key,'touch');};
 b.onpointerup=b.onpointercancel=b.onlostpointercapture=release;
 window.addEventListener('b29:clear-touch',()=>{held.clear();b.classList.remove('active');});
 b.addEventListener('contextmenu',e=>e.preventDefault());});$('touchPause').onclick=pause;
 const jb=$('joyBase'),kn=$('joyKnob');let jid=null;const JR=56;
 const jmove=e=>{const r=jb.getBoundingClientRect();let x=e.clientX-(r.left+r.width/2),y=e.clientY-(r.top+r.height/2);const m=Math.hypot(x,y);if(m>JR){x*=JR/m;y*=JR/m;}kn.style.transform=`translate(${x}px,${y}px)`;const c=applyJoystickCurve(x/JR,y/JR,0.12);setJoy(c.x,c.y,'touch');};
 window.addEventListener('b29:clear-touch',()=>{jid=null;jb.classList.remove('active');kn.style.transform='';});
 jb.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(jid!==null&&jid!==e.pointerId)return;jid=e.pointerId;try{jb.setPointerCapture(jid);}catch{}jb.classList.add('active');jmove(e);});
 jb.addEventListener('pointermove',e=>{if(e.pointerId===jid)jmove(e);});
 const jend=e=>{if(e.pointerId!==jid)return;jid=null;jb.classList.remove('active');kn.style.transform='';setJoy(0,0,'touch');};
 jb.addEventListener('pointerup',jend);jb.addEventListener('pointercancel',jend);jb.addEventListener('lostpointercapture',jend);
 if(isTouchCapableDevice())tc.classList.add('enabled');
 const jt=document.createElement('button');jt.id='joyBtn';jt.className='global-button';const jl=()=>jt.textContent=tc.classList.contains('enabled')?'STICK ON':'STICK OFF';jl();jt.onclick=()=>{tc.classList.toggle('enabled');if(!tc.classList.contains('enabled')){releaseSource('touch');window.dispatchEvent(new Event('b29:clear-touch'));if(joy.src==='touch')setJoy(0,0,'touch');jb.classList.remove('active');kn.style.transform='';jid=null;}jl();jt.blur();};$('app').appendChild(jt);
const a=document.createElement('button');a.id='audioBtn';a.textContent='SOUND ON';a.className='global-button';a.onclick=()=>{muted=!muted;if(muted)voStop();a.textContent=muted?'SOUND OFF':'SOUND ON';};$('app').appendChild(a);}
mobileUI();
function completeCheckpoint(){feedback('checkpoint');const c=checkpoints[stage];if(c){c.ring.visible=c.arrow.visible=false;stage++;score+=100;if(activeLevel().kind==='receive'&&stage===2){swapPlayer('recruit',{cover:true});say('UTILITIES ISSUED','good',1);}if(activeLevel().kind==='receive'&&stage===3)swapPlayer('recruit',{cover:true,pack:true});tone(600,.1);setActiveMarker();if(stage>=checkpoints.length){if(idx===7)vo('g_congrats');score+=Math.max(0,Math.floor((activeLevel().limit-time)*3));finish(true);}else{say('CHECKPOINT '+stage+' COMPLETE','good',1);const nx=checkpoints[stage];if(nx?.vo){voQ=[];vo(nx.vo,'queue');}if(nx?.timed)nx.t0=0;}}}
function distance(x,z){return Math.hypot(player.position.x-x,player.position.z-z);}
function updateDrill(dt){drillClock+=dt;if(!drillCommand){drillWait-=dt;if(drillWait<=0){const cmds=[['LEFT FACE','a',Math.PI/2],['RIGHT FACE','d',-Math.PI/2],['ABOUT FACE','s',Math.PI],['ATTENTION','e',0],['RIGHT FACE','d',-Math.PI/2],['LEFT FACE','a',Math.PI/2],['ATTENTION','e',0],['ABOUT FACE','s',Math.PI]];drillCommand=cmds[drillCount];drillClock=0;say('<small>DRILL INSTRUCTOR</small>'+drillCommand[0],'',3.1);vo({'LEFT FACE':'d_left','RIGHT FACE':'d_right','ABOUT FACE':'d_about','ATTENTION':'d_att'}[drillCommand[0]]);tone(220,.12,'square',.03);}}
else{const pressed=['a','d','s','e'].find(k=>edges[k]);if(pressed||drillClock>3){for(const m of platoon)m.rotation.y+=drillCommand[2];const correct=pressed===drillCommand[1];if(correct){drillCorrect++;score+=150;player.rotation.y+=drillCommand[2];say('AYE, DRILL INSTRUCTOR','good',.65);tone(650);}else{say(pressed?'WRONG COMMAND':'TOO SLOW','bad',.65);tone(150,.15);}drillCount++;drillCommand=null;drillWait=.9;if(drillCount>=8)finish(drillCorrect>=6);}}
$('hudObjective').textContent=drillCommand?drillCommand[0]+' · '+Math.max(0,3-drillClock).toFixed(1)+'s':'Listen for the next command';$('hudScore').textContent=drillCorrect+' / '+drillCount;}
function updateCombat(dt){enemyClock+=dt;attackCd=Math.max(0,attackCd-dt);attackAnim=Math.max(0,attackAnim-dt);const d=distance(enemy.position.x,enemy.position.z);enemy.rotation.y=Math.atan2(player.position.x-enemy.position.x,player.position.z-enemy.position.z)+Math.PI;if(d>2.4){const dir=player.position.clone().sub(enemy.position).normalize();enemy.position.addScaledVector(dir,dt*2);}const guarding=enemyClock>.8&&enemyClock<1.4,winding=enemyClock>1.4&&enemyClock<2.1;if(winding&&enemyClock-dt<=1.4&&(windCount++)%3===0)vo('p_guard','ifIdle');animatePerson(enemy,d>2.4,time*8);enemy.userData.limbs[0].rotation.x=enemy.userData.limbs[2].rotation.x=winding?2.6:guarding?1.1:.7;enemy.userData.fore[0].rotation.x=enemy.userData.fore[1].rotation.x=guarding?1.2:.6;enemy.userData.helmet.material=mat(winding?'#ffc72c':'#3286ad');if(!keys.w&&!keys.a&&!keys.s&&!keys.d)player.rotation.y=Math.atan2(-(enemy.position.x-player.position.x),-(enemy.position.z-player.position.z));if(enemyClock>=2.1){enemyClock=0;if(d<3.3){if(keys.k&&stamina>10){stamina-=7;say('BLOCKED · COUNTER NOW','good',.7);tone(280,.08,'triangle');}else{hp-=20;feedback('damage');say('GUARD UP','bad',.6);tone(100,.14,'sawtooth');}}}
if(edges.j&&attackCd===0&&stamina>10){attackCd=.65;attackAnim=.3;stamina-=9;if(d<3.3){if(guarding){tone(220,.06);say('OPPONENT BLOCKED','bad',.5);}else{ehp-=enemyClock<.8?18:10;score+=50;feedback('hit');tone(350,.08);say(enemyClock<.8?'COUNTER STRIKE':'HIT','good',.5);}}else{tone(190,.06);say('MOVE CLOSER','',.6);}}
{const L=player.userData.limbs,F=player.userData.fore;L[0].rotation.x=L[2].rotation.x=attackAnim>0?1.6:keys.k?1.1:.7;F[0].rotation.x=F[1].rotation.x=attackAnim>0?.1:keys.k?1.2:.6;}
$('healthFill').style.width=Math.max(0,hp)+'%';$('enemyFill').style.width=Math.max(0,ehp)+'%';$('hudObjective').textContent=winding?'Incoming strike · hold K to block':guarding?'Opponent is guarding · wait':'Opening · counter with J now';if(ehp<=0){score+=500;finish(true);}if(hp<=0)finish(false);}
function rangeCamera(){const zoom=keys.k;camera.fov=zoom?32:55;camera.updateProjectionMatrix();camera.position.set(1.3,2.4,7.6);const sway=keys.shift||presentation?.settings.reducedMotion?0:(Math.sin(time*1.7)*.006+Math.sin(time*3.1)*.002);const swayY=keys.shift||presentation?.settings.reducedMotion?0:Math.cos(time*1.3)*.004;const direction=new THREE.Vector3(Math.sin(rangeX+sway),Math.sin(rangeY+swayY),-Math.cos(rangeX)).normalize();camera.lookAt(camera.position.clone().addScaledVector(direction,40));}
function updateRange(dt){if(keys.arrowleft)rangeX+=dt*.18*lookGain();if(keys.arrowright)rangeX-=dt*.18*lookGain();if(keys.arrowup)rangeY+=dt*.15*lookGain();if(keys.arrowdown)rangeY-=dt*.15*lookGain();rangeX=THREE.MathUtils.clamp(rangeX,-.42,.42);rangeY=THREE.MathUtils.clamp(rangeY,-.22,.22);player.userData.pose='aim';animatePerson(player,false,time);rangeCamera();camera.updateMatrixWorld(true);world.updateMatrixWorld(true);if(edges.j&&shots>0){shots--;runStats.shots++;tone(65,.12,'sawtooth',.17);const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(0,0),camera);const picked=ray.intersectObjects(targets.filter(t=>!t.done).map(t=>t.bull),false);if(picked.length){const target=targets.find(t=>t.bull===picked[0].object);target.done=true;target.bull.material=mat('#6db257');target.inner.material=mat('#b4e382');hits++;runStats.hits++;score+=200;feedback('hit');say('TARGET HIT','good',.6);}else{if(trainingContext.daily?.enabled&&trainingContext.daily.modifier==='precision')score=Math.max(0,score-50);say('MISS · STEADY YOUR AIM','bad',.6);}attackAnim=.13;player.userData.body.position.z=.09;if(hits>=6)finish(true);else if(shots===0)finish(false);}
$('hudObjective').textContent='Qualify: '+hits+' / 6 targets · '+shots+' rounds remaining';$('hudScore').textContent=hits+' / '+shots;}
function updateMovement(dt){const k=activeLevel().kind;if(['drill','range'].includes(k)||station||race?.active&&race.finished)return;const p=player.position;
if(mantle){if(!keys[' ']){mantle=null;velY=0;}else{const next=stepMantle(mantle,dt);p.set(next.x,next.y,next.z);velY=0;grounded=false;animatePerson(player,true,time*5);$('prompt').textContent='Hold Space · climbing';$('prompt').classList.remove('hidden');if(next.done){mantle=null;velY=0;}return;}}
const crouch=keys.c;let dx=(keys.d?1:0)-(keys.a?1:0),dz=(keys.s?1:0)-(keys.w?1:0);let jm=1;if(joy.on){dx=joy.x;dz=joy.y;jm=Math.min(1,Math.hypot(dx,dz));}const moving=!!(dx||dz);const sprint=keys.shift&&stamina>2&&moving&&!crouch;stamina=THREE.MathUtils.clamp(stamina+(sprint?-22*(trainingContext.daily?.enabled&&trainingContext.daily.modifier==='endurance'?1.3:1):13)*dt,0,100);let speed=k==='swim'?(sprint?6:3.7):crouch?2.3:sprint?8.7:4.5;if(carrying)speed*=.83;if(joy.on)speed*=.4+.6*jm;if(k==='gauntlet')speed*=zoneSpeed(p);const old=p.clone();if(moving){const v=new THREE.Vector3(dx,0,dz).normalize().applyAxisAngle(new THREE.Vector3(0,1,0),yaw);p.addScaledVector(v,speed*dt);player.rotation.y=Math.atan2(-v.x,-v.z);walk+=dt*(sprint?13:8);stepClock+=dt;if(stepClock>.33&&grounded){stepClock=0;tone(k==='swim'?130:85,.035,'triangle',.02);}}
if(keys.arrowleft)yaw+=dt*1.8;if(keys.arrowright)yaw-=dt*1.8;
if(k==='swim'){p.x=THREE.MathUtils.clamp(p.x,-6.8,6.8);p.z=THREE.MathUtils.clamp(p.z,-60,8);p.y=-.9+Math.sin(time*3)*.06;player.userData.pose=keys[' ']?'tread':'swim';breath=THREE.MathUtils.clamp(breath+(keys[' ']?24:-3.4)*dt,0,100);$('breathFill').style.width=breath+'%';if(breath<=0)finish(false);if(breath<35&&time-lastBreathVo>9){lastBreathVo=time;vo('s_breathe','ifIdle');}if(breath<35){$('prompt').textContent='Hold Space · tread water and breathe';$('prompt').classList.remove('hidden');}}else{if(jumpAssist.step(dt,{grounded,pressed:!!edges[' ']})){velY=7;grounded=false;tone(300,.07);}velY-=17*dt;p.y+=velY*dt;if(p.y<=0){p.y=0;velY=0;grounded=true;}
let forcedCrouch=false;
const movementBounds=k==='gauntlet'?{minX:race?.active?-3.9:-4.5,maxX:race?.active?3.9:4.5,minZ:laneEnd,maxZ:12}:k==='combat'?null:{minX:-10,maxX:10,minZ:-88,maxZ:12};
for(const o of obstacles){if(o.type!=='climb'||!keys[' '])continue;const dz=p.z-o.z;if(Math.abs(p.x-o.x)<o.w/2+.3&&dz>0&&dz<1.4&&p.y<o.h){mantle=beginMantle(p,o);velY=0;grounded=false;player.rotation.y=0;return;}}
const resolved=resolveCourseMovement(p,old,obstacles,{velY,bounds:movementBounds});
if(resolved.landed){velY=0;grounded=true;}
for(const o of obstacles){
 const dz=p.z-o.z,odz=old.z-o.z;
 if(o.type==='crawl'){
  if(Math.abs(p.x-o.x)>=o.w/2+.3)continue;
  if(Math.abs(dz)<3){
   if(Math.abs(odz)>=3&&!crouch){
    const oldInsideX=Math.abs(old.x-o.x)<o.w/2+.3;
    if(oldInsideX)p.z=o.z+(odz<0?-3:3);
    else{p.x=o.x+(old.x<o.x?-1:1)*(o.w/2+.3);}
   }else forcedCrouch=true;
  }
  continue;
 }
 if(Math.abs(p.x-o.x)<o.w/2+.3&&dz<-.7&&!o.cleared&&p.y<.1){o.cleared=true;score+=50;say(o.type==='climb'?'WALL CLEARED':'OBSTACLE CLEARED','good',.8);tone(520,.1);}
}
if(k==='gauntlet'){if(race?.active)p.x=THREE.MathUtils.clamp(p.x,-3.9,3.9);gauntletZones(p,moving);}
if(k==='combat'){const r=Math.hypot(p.x,p.z);if(r>6.5){p.x*=6.5/r;p.z*=6.5/r;}}else if(k==='gauntlet'){p.x=THREE.MathUtils.clamp(p.x,-4.5,4.5);p.z=THREE.MathUtils.clamp(p.z,laneEnd,12);}else{p.x=THREE.MathUtils.clamp(p.x,-10,10);p.z=THREE.MathUtils.clamp(p.z,-88,12);}}
animatePerson(player,moving,k==='swim'?time*2.4:walk,crouch||obstacles.some(o=>o.type==='crawl'&&Math.abs(p.z-o.z)<3&&Math.abs(p.x-o.x)<o.w/2+.3));if(k==='gauntlet')gauntletPrompt(p);if(k==='course'||k==='crucible'||k==='gauntlet')for(const o of obstacles){if(o.type!=='block'&&Math.abs(p.x-o.x)<5&&p.z-o.z>-1&&p.z-o.z<4.5){$('prompt').textContent=o.type==='crawl'?'Hold C · crawl under the wire':o.type==='climb'?'Hold Space · climb the wall':'Space · jump the wall';$('prompt').classList.remove('hidden');}}
if(helped&&teammate){const target=p.clone().add(new THREE.Vector3(2,0,2));teammate.position.lerp(target,dt*3);teammate.userData.pose='stand';animatePerson(teammate,moving,walk);}
}
function updateGauntletCps(dt){const c=checkpoints[stage];if(!c)return;const p=player.position;const dist=distance(c.x,c.z);let extra='';
 if(c.timed){if(!c.t0&&p.z<=c.timed.z0)c.t0=time;if(c.t0){const left=c.timed.limit-(time-c.t0);extra=' · '+Math.max(0,left).toFixed(1)+'s';if(left<=0){c.t0=0;respawn(c.timed.z0+2,0,'tooslow','TOO SLOW · SPRINT IT AGAIN');}}else extra=' · '+c.timed.limit+'s once you cross the line';}
 $('hudObjective').textContent=c.text+' · '+Math.round(dist)+'m'+extra;
 if(dist<2.2){if(c.station){startStation(c);return;}if(c.needE){$('prompt').textContent='E · '+c.text;$('prompt').classList.remove('hidden');if(edges.e){c.onE?.();completeCheckpoint();}}else completeCheckpoint();}}
function updateCheckpoints(dt){if(!checkpoints.length)return;const c=checkpoints[stage];if(!c)return;const k=activeLevel().kind;const dist=distance(c.x,c.z);$('hudObjective').textContent=c.text+' · '+Math.round(dist)+'m';if(dist<2){if(['receive','grad'].includes(k)||k==='crucible'&&[0,3,5].includes(stage)){$('prompt').textContent=k==='crucible'&&stage===3?'Hold E · help your teammate':'E · '+c.text;$('prompt').classList.remove('hidden');if(k==='crucible'&&stage===3){$('hold').classList.remove('hidden');holdProgress=keys.e?holdProgress+dt:Math.max(0,holdProgress-dt);$('holdFill').style.width=Math.min(100,holdProgress/2*100)+'%';if(holdProgress>=2){helped=true;$('hold').classList.add('hidden');completeCheckpoint();}}else if(edges.e){if(k==='crucible'&&stage===0){carrying=true;const cb=new A.Builder();cb.box(.75,.5,.55,'#58613f',0,1.15,-.5).box(.78,.06,.58,'#3f4630',0,1.4,-.5).box(.3,.05,.05,'#b8a77a',0,1.25,-.79);cb.mesh(player.userData.body);player.userData.limbs[0].rotation.x=player.userData.limbs[2].rotation.x=1;}completeCheckpoint();}}else completeCheckpoint();}else{holdProgress=0;$('hold').classList.add('hidden');}}
function update(dt){if(presentation?.isOpen()){clearInput();if(war?.active)war.update(dt);else if(race?.isOnline()){race.beforeUpdate(dt);race.afterUpdate(dt);}return;}pollGamepad(dt);if(mout?.active){mout.update(dt);edges={};return;}if(war?.active){war.update(dt);edges={};return;}if(mode!=='playing'){edges={};return;}if(race?.active&&!race.beforeUpdate(dt)){edges={};return;}if(aiming()&&joy.on){rangeX-=joy.x*dt*.38*lookGain();rangeY-=joy.y*dt*.3*lookGain();}if(race?.active)time=race.elapsed;else time+=dt;audioStep(dt);$('prompt').classList.add('hidden');if(time>shoutUntil)$('shout').classList.remove('on');const k=activeLevel().kind;updateMovement(dt);if(k==='drill')updateDrill(dt);else if(k==='range')updateRange(dt);else if(k==='combat')updateCombat(dt);else if(k==='gauntlet'){animateTargets(dt);if(station)updateStation(dt);else updateGauntletCps(dt);}else updateCheckpoints(dt);if(!race?.active&&time>=activeLevel().limit)finish(false);$('hudTimer').textContent=fmt(Math.max(0,activeLevel().limit-time));$('hudTimer').classList.toggle('urgent',activeLevel().limit-time<15);if(k!=='drill'&&k!=='range'&&!race?.active)$('hudScore').textContent=score;$('staminaFill').style.width=stamina+'%';$('barStamina').classList.toggle('exhausted',stamina<15);$('barStamina').setAttribute('aria-label','Stamina '+Math.round(stamina)+' percent'+(stamina<15?' · release sprint to recover':''));for(const m of marks){m.arrow.position.y=3.35+(presentation?.settings.reducedMotion?0:Math.sin(time*3)*.18);if(!presentation?.settings.reducedMotion)m.arrow.rotation.y+=dt;}if(!aiming()){camera.fov=55;camera.updateProjectionMatrix();updateFollowCamera(dt);}if(race?.active)race.afterUpdate(dt);edges={};}
let last=performance.now(),lastRenderMode='';function loop(now){requestAnimationFrame(loop);const rawDt=(now-last)/1000,dt=Math.min(.25,rawDt),steps=Math.max(1,Math.ceil(dt/.025));last=now;frameTime=rawDt*1000;fps=fps*.96+(1/Math.max(.001,rawDt))*.04;for(let i=0;i<steps;i++)update(dt/steps);if(mode==='playing'||lastRenderMode!==mode||renderDirty){if(!mout?.active)A.updateArt(time,camera,player?player.position:camera.position,lights);updateAtmosphere(dt,war?.active?camera.position:player?player.position:camera.position,presentation.settings);renderMainScene();lastRenderMode=mode;renderDirty=false;}$('debug').textContent=Math.round(fps)+' FPS · '+frameTime.toFixed(1)+' MS · '+renderer.info.render.calls+' DRAWS · '+Math.round(renderer.info.render.triangles/1000)+'K TRI';}requestAnimationFrame(loop);
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){
  clearInput();
  if(mode==='playing'&&!mout?.active&&!war?.active){
   if(race?.isOnline()){voStop();}
   else pause();
  }
  voStop();
  if(sound&&sound.state==='running')sound.suspend().catch(()=>{});
 }else{
  last=performance.now();renderDirty=true;
  if(sound&&sound.state!=='running')sound.resume().catch(()=>{});
 }
});
$('c').addEventListener('webglcontextlost',e=>{e.preventDefault();clearInput();if(mode==='playing')pause();});
$('c').addEventListener('webglcontextrestored',()=>{renderDirty=true;});
document.addEventListener('gesturestart',e=>e.preventDefault());
document.addEventListener('dblclick',e=>{if(e.target.closest?.('#c,#touchControls'))e.preventDefault();},{passive:false});

// Show touch-control names instead of keyboard keys on phones and tablets.
const promptEl=$('prompt');
function localizeTouchPrompt(){
 if(!$('touchControls')?.classList.contains('enabled'))return;
 const before=promptEl.textContent;
 const after=before.replace(/^Space · jump the wall$/,'JUMP over the wall').replace(/\bSpace\b/g,'JUMP').replace(/\bHold C\b/g,'Hold CRAWL').replace(/\bE\b/g,'USE');
 if(after!==before)promptEl.textContent=after;
}
new MutationObserver(localizeTouchPrompt).observe(promptEl,{childList:true,characterData:true,subtree:true});

window.addEventListener('resize',()=>{if(!innerWidth||!innerHeight)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderDirty=true;});
window.advanceTime=(ms,draw=true)=>{if(race?.active)race.advance(ms,update);else for(let n=0;n<Math.ceil(ms/(1000/60));n++)update(1/60);if(draw)(A.updateArt(time,camera,player?player.position:camera.position,lights),renderMainScene());};window.simulateInput=(k,pressed=true)=>{if(pressed)keyDown(k);else keyUp(k);};window.render_game_to_text=()=>JSON.stringify({mode,level:idx+1,name:activeLevel().name,kind:activeLevel().kind,coordinate_system:'x right, y up, forward -z; world meters',player:player?{x:+player.position.x.toFixed(2),y:+player.position.y.toFixed(2),z:+player.position.z.toFixed(2)}:null,time:+time.toFixed(1),stage,objective:checkpoints[stage]?{x:checkpoints[stage].x,z:checkpoints[stage].z,text:checkpoints[stage].text}:null,stamina:Math.round(stamina),breath:Math.round(breath),health:hp,opponentHealth:ehp,enemyClock:+enemyClock.toFixed(2),enemy:enemy?{x:enemy.position.x,z:enemy.position.z}:null,score,shots,hits,targets:targets.map(t=>({x:t.x,y:t.y,z:t.z,hit:t.done})),command:drillCommand?.[0],drillCorrect,drillCount,carrying,helped,completed:[...records.keys()].map(n=>n+1)});
// Build an atmospheric depot before training starts.
window.__qa={get player(){return player},brief,begin,get idx(){return idx},get checkpoints(){return checkpoints},get stage(){return stage},get station(){return station},get laneEnd(){return laneEnd},get zones(){return zones},get mode(){return mode},get score(){return score},levels,aimAt(t){const v=new THREE.Vector3();t.face.getWorldPosition(v);const d=v.sub(camera.position).normalize();rangeX=Math.atan2(d.x,-d.z);rangeY=Math.asin(d.y);}};
presentation=initPresentation({renderer,lights,refresh:()=>{renderDirty=true;}});
race=initRace({levels,brief,begin,title,show:showScreen,setMode:m=>{mode=m},state:()=>({player,checkpoints,stage,zones,obstacles,runStats}),
  clearKeys:clearInput,person,label,world,animate:animatePerson,applyLoadout:A.applyLoadout,
  vector:(x,y,z)=>new THREE.Vector3(x,y,z),laneAt,say,vo,startAudio,audioContext:()=>sound,muted:()=>muted,
  raceGraphics:enabled=>presentation.setDense(enabled)});
war=initWar({world,scene,camera,lights,renderer,canvas:$('c'),box,label,clearWorld,title,tone,
  stopRace:()=>race.exit(),show:showScreen,setMode:m=>{mode=m},mode:()=>mode,
  input:()=>({keys,edges,joy}),look:()=>({yaw,pitch}),setLook:(y,p)=>{yaw=y;pitch=p;},
  clearKeys:clearInput,
  graphics:enabled=>presentation.setDense(enabled),settings:()=>presentation.settings,
  startAudio,audioContext:()=>sound,muted:()=>muted,openCommand:()=>commandCenter.open()});
mout=initMout({world,scene,camera,lights,renderer,canvas:$('c'),clearWorld,label,title,tone,
  settings:()=>presentation.settings,applyQuality:()=>presentation.apply(),stopModes:()=>{mout?.exit();war.exit();race.exit();},show:showScreen,setMode:m=>{mode=m},mode:()=>mode,
  input:()=>({keys,edges,joy}),clearKeys:clearInput,startAudio,
  gamepadLook:()=>{const gp=[...(navigator.getGamepads?.()||[])].find(g=>g&&g.connected);return gp?{x:Math.abs(gp.axes[2]||0)>.18?gp.axes[2]:0,y:Math.abs(gp.axes[3]||0)>.18?gp.axes[3]:0}:null;}});
commandCenter=initCommand({stopModes:()=>{mout.exit();war.exit();race.exit();},show:showScreen,setMode:m=>{mode=m},title,playRace:()=>{$('raceSolo').click();},playWar:()=>{$('warBots').click();},playTraining:()=>{$('btnStart').click();}});
const baseText=window.render_game_to_text;
window.render_game_to_text=()=>{const detail=war.active?war.text():null;return JSON.stringify({...JSON.parse(baseText()),
  ...(detail?{kind:'war',name:'ALPHA vs BRAVO',player:{x:+detail.me.x.toFixed(2),y:+detail.me.y.toFixed(2),z:+detail.me.z.toFixed(2)},time:detail.elapsed}:{}),
  race:race.active?race.text():null,war:detail,mout:mout.active?mout.text():null});};
window.__race=race;
window.__war=war;
window.__mout=mout;
initMissionBoard({stopModes:()=>{mout.exit();war.exit();race.exit();},setMode:m=>{mode=m;},show:showScreen,title,playTraining:id=>brief(id)});
initHudLayout();buildLevel(0);title();initWardrobeView();window.appReady=true;
