import * as THREE from 'three';
import {URBAN_ROOMS,urbanFloorAt,urbanCanMove,urbanEntered,urbanExtract,sweepMove,URBAN_VIEW} from './urban-block.js';
import {buildUrbanBlock} from './urban-view.js';
import {moutNavigation,drawMoutMap} from './mout-navigation.js';
import {buildMoutVillage} from './mout-village.js';
import {MOUT_SURVEY_VIEWS,MOUT_WINDOW} from './mout-architecture.js';
import {buildPbrSet,buildSandbagBunker,buildAmmoCrate,decorateBreachDoor} from './military-pbr.js';
import {createMoutCombat,stepMoutCombat,hitOpforBot} from './mout-combat.js';
import {spawnMoutCombatActors,spawnVisualTracer,syncMoutCombatActors} from './mout-combat-view.js';
import {DualTouchController} from './mobile-touch.js';
import {afterAction,recordCareer} from './career.js';
import {bestDrill,saveDrillRecord} from './field-records.js';
import {feedback} from './presentation.js';
import * as A from './art.js';
import {MOUT_LIMIT,MOUT_MAGAZINE,MOUT_ROOMS,wallsFor,floorAt as classicFloor,canMove as classicMove,createDrill,tickDrill as classicTick,recordShot,clearedRooms as classicCleared,accuracyFor,extractDrill as classicExtract,drillScore as classicScore} from './mout-rules.js';
import {saveUrbanRecord,readUrbanRecord} from './urban-records.js';

const $=id=>document.getElementById(id);
const stamp=seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
const BREACH_RANGE=2.85;

export function initMout(api){
  let course='classic',ROOMS=MOUT_ROOMS;
  const limit=()=>course==='urban'?240:MOUT_LIMIT;
  const floorAt=(x,z,y)=>course==='urban'?urbanFloorAt(x,z,y):classicFloor(x,z);
  const canMove=(x,z,y,opened)=>course==='urban'?urbanCanMove(x,z,y,opened):classicMove(x,z,y,opened);
  const clearedRooms=state=>course==='urban'?ROOMS.filter(r=>state.entered.has(r.id)&&(state.hitsByRoom.get(r.id)||0)>=2):classicCleared(state);
  const extractDrill=(state,x,y,z)=>course==='urban'?urbanExtract(state,{x,y,z}):classicExtract(state,x,y,z);
  const drillScore=state=>course==='urban'?Math.max(0,state.hits*100+accuracyFor(state)*10+Math.floor(240-state.elapsed)*5-state.penalties*250):classicScore(state);
  const tickDrill=(state,dt)=>{
    if(course==='classic')return classicTick(state,dt);
    if(state.ended)return;
    state.elapsed=Math.min(240,state.elapsed+dt);
    if(state.reload>0){state.reload=Math.max(0,state.reload-dt);if(!state.reload)state.ammo=MOUT_MAGAZINE;}
    if(state.elapsed>=240){state.ended=true;state.success=false;}
  };

  const m={active:false};
  let state=createDrill(),position=new THREE.Vector3(0,0,5),doors=[],solids=[],ownedMaterials=[],ownedTextures=[],weapon=null;
  let combat=null,actorMap=null,kia=false;
  let heldFire=false,cooldown=0,notice='',noticeUntil=0,look={yaw:0,pitch:.05},saved=null,flash=0,survey=false,surveyView='village';
  const raycaster=new THREE.Raycaster(),center=new THREE.Vector2();
  const touchLook=new DualTouchController({lookSensitivity:.0048,pitchSensitivity:.0038});
  const clock=()=>api.now?api.now():performance.now();
  let lastClock=clock();

  function setNotice(text,duration=2.2){notice=text;noticeUntil=state.elapsed+duration;}
  function controls(enabled){
    const labels=enabled?{'e':'E<br><small>BREACH</small>',' ':'R<br><small>RELOAD</small>','c':'C<br><small>CROUCH</small>','shift':'RUN<br><small>SPRINT</small>'}:
      {'e':'E<br><small>USE</small>',' ':'↑<br><small>JUMP</small>','c':'C<br><small>CRAWL</small>','shift':'⇧<br><small>SPRINT</small>'};
    for(const [key,label] of Object.entries(labels)){
      const button=$('touchControls')?.querySelector(`[data-key="${key}"]`);
      if(button){button.innerHTML=label;button.classList.remove('breach-ready');}
    }
  }
  function unlock(){if(document.pointerLockElement===api.canvas)document.exitPointerLock();heldFire=false;}
  function nearestClosedDoor(){
    return doors.find(d=>
      !state.opened.has(d.room.id)&&
      Math.hypot(position.x-(d.point?.x??d.room.side*1.5),position.z-(d.point?.z??d.room.z))<BREACH_RANGE&&
      Math.abs(position.y-d.room.y)<.75
    );
  }
  function tryBreach(){
    const door=nearestClosedDoor();
    if(!door){setNotice('MOVE CLOSER TO A SEALED BREACH DOOR');return false;}
    state.opened.add(door.room.id);
    door.breached=true;
    api.tone(110,.09,'sawtooth',.06);
    api.tone(240,.06,'triangle',.04);
    setNotice(door.room.id+' BREACHED · ENGAGE OPFOR · WATCH NO-SHOOTS',2.8);
    return true;
  }

  m.exit=()=>{
    if(!m.active)return;
    m.active=false;survey=false;touchLook.reset();unlock();api.clearKeys();
    document.body.classList.remove('mout-active');
    $('moutHud').classList.add('hidden');
    $('moutBreachBtn')?.classList.add('hidden');
    const dmgEl=$('moutDamageFlash');if(dmgEl)dmgEl.style.opacity='0';
    controls(false);
    if(weapon){weapon.parent?.remove(weapon);weapon=null;}
    api.world.traverse(object=>{if(object.isLight)object.dispose?.();});
    api.clearWorld();
    for(const material of ownedMaterials)material.dispose();
    for(const texture of ownedTextures)texture.dispose();
    ownedMaterials=[];ownedTextures=[];doors=[];solids=[];combat=null;actorMap=null;kia=false;
    if(saved){
      api.lights.hemi.color.copy(saved.hemiColor);api.lights.hemi.groundColor.copy(saved.groundColor);api.lights.hemi.intensity=saved.hemiIntensity;
      api.lights.sun.position.copy(saved.sunPosition);api.lights.sun.target.position.copy(saved.sunTarget);api.lights.sun.color.copy(saved.sunColor);api.lights.sun.intensity=saved.sunIntensity;api.lights.sun.castShadow=saved.castShadow;
      api.scene.background=saved.background;api.scene.fog=saved.fog;api.renderer.toneMappingExposure=saved.exposure;
      api.renderer.shadowMap.enabled=saved.shadows;api.camera.fov=saved.fov;api.camera.updateProjectionMatrix();saved=null;
    }
  };

  m.open=()=>{api.stopModes();api.setMode('moutBrief');api.show('moutBrief');updateBrief();};
  const updateBrief=()=>{
    const urban=$('moutCourse').value==='urban',best=urban?readUrbanRecord():bestDrill();
    $('moutBest').textContent=best?(urban?'URBAN BLOCK BEST · ':'CONTAINER COURSE BEST · ')+best.score+' points · '+(best.time??0).toFixed(2)+'s':'Complete this route to save a separate personal best on this device.';
    $('moutBriefDescription').textContent=urban
      ?'Deploy with Alpha Fireteam into the PBR Urban Block: breach U1 & U2, engage moving OPFOR bots using cover, protect non-combatants, climb the exterior stairs to clear the rooftop, and extract.'
      :'Deploy with Alpha Fireteam into the six-room MOUT shoot house: breach A1/B1/A2/B2, engage moving OPFOR bots with your Marine squad, climb the central ramp, clear A3/B3 and extract on the upper catwalk.';
    $('moutRouteGoal').textContent=urban
      ?'240 seconds · Team vs. OPFOR · Enter courtyard, breach U1/U2, neutralize all 6 OPFOR bots & extract on roof.'
      :'180 seconds · Team vs. OPFOR · Breach all 6 rooms, neutralize all 12 OPFOR bots with Alpha Squad & extract.';
  };
  $('moutCourse').onchange=updateBrief;updateBrief();
  $('btnMout').onclick=m.open;$('moutBack').onclick=api.title;
  $('moutSurvey').onclick=()=>start(true);
  $('moutSurveyDeploy').onclick=()=>start();$('moutSurveyBack').onclick=()=>{m.exit();m.open();};
  for(const id of ['village','containers','upper'])$('moutView'+id).onclick=()=>setSurveyView(id);
  function setSurveyView(id){
    const view=course==='urban'?URBAN_VIEW:MOUT_SURVEY_VIEWS[id];if(!survey||!view)return;
    surveyView=id;api.camera.position.set(...view.position);api.camera.fov=52;
    api.camera.lookAt(new THREE.Vector3(...view.target));api.camera.updateProjectionMatrix();api.camera.updateMatrixWorld(true);
    A.updateArt(0,api.camera,new THREE.Vector3(0,0,-12),api.lights);
    $('moutSurveyDescription').textContent=view.label;
    for(const name of ['village','containers','upper'])$('moutView'+name).setAttribute('aria-pressed',String(id===name));
    api.show('moutSurveyScreen');
  }
  $('moutDeploy').onclick=()=>start();$('moutRetry').onclick=()=>start();$('moutResultBack').onclick=api.title;
  $('moutPauseButton').onclick=()=>m.pause();$('moutResume').onclick=()=>m.pause();$('moutAbort').onclick=api.title;
  const breachBtn=$('moutBreachBtn');
  if(breachBtn){
    breachBtn.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(m.active&&api.mode()==='playing')tryBreach();});
    breachBtn.addEventListener('click',e=>{e.preventDefault();if(m.active&&api.mode()==='playing')tryBreach();});
  }

  m.pause=()=>{
    if(!m.active||state.ended||survey)return;
    if(api.mode()==='playing'){unlock();touchLook.reset();api.clearKeys();api.setMode('moutPause');api.show('moutPause');}
    else if(api.mode()==='moutPause'){lastClock=clock();api.clearKeys();api.setMode('playing');api.show(null);}
  };

  api.canvas.addEventListener('mousedown',e=>{
    if(!m.active||state.ended||api.mode()!=='playing'||e.button!==0)return;
    heldFire=true;
    if(document.pointerLockElement!==api.canvas)try{api.canvas.requestPointerLock?.()?.catch?.(()=>{});}catch{}
  });
  window.addEventListener('mouseup',e=>{if(e.button===0)heldFire=false;});
  window.addEventListener('pointercancel',()=>{heldFire=false;});
  window.addEventListener('blur',()=>{heldFire=false;touchLook.reset();});
  document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement!==api.canvas){heldFire=false;if(m.active)api.clearKeys();}});

  m.pointerMove=e=>{
    if(!m.active)return false;
    if(api.mode()!=='playing')return true;
    const gain=(api.input().keys.k ? .0012 : .0025)*(api.settings?.().sensitivity||1);
    if(document.pointerLockElement===api.canvas){look.yaw-=e.movementX*gain;look.pitch-=e.movementY*gain;}
    else if(e.pointerType==='mouse'&&e.buttons){
      look.yaw-=(e.movementX||0)*gain;look.pitch-=(e.movementY||0)*gain;
    }
    look.pitch=THREE.MathUtils.clamp(look.pitch,-1.05,1.05);return true;
  };

  document.addEventListener('visibilitychange',()=>{if(document.hidden&&m.active&&api.mode()==='playing')m.pause();});
  // Strict multi-touch pointer ID separation for smooth right-side camera look on iPhone
  api.canvas.addEventListener('pointerdown',e=>{
    if(!m.active||e.pointerType==='mouse'||api.mode()!=='playing')return;
    if(touchLook.startLook(e.pointerId,e.clientX,e.clientY)){
      try{api.canvas.setPointerCapture?.(e.pointerId);}catch{}
    }
  });
  api.canvas.addEventListener('pointermove',e=>{
    if(!m.active||e.pointerType==='mouse'||api.mode()!=='playing')return;
    const sens=(api.input().keys.k ? 0.55 : 1)*(api.settings?.().sensitivity||1);
    const delta=touchLook.moveLook(e.pointerId,e.clientX,e.clientY,sens);
    if(!delta)return;
    look.yaw+=delta.dYaw;
    look.pitch=THREE.MathUtils.clamp(look.pitch+delta.dPitch,-1.05,1.05);
  });
  const endTouchLook=e=>{if(e.pointerType!=='mouse')touchLook.endLook(e.pointerId);};
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])api.canvas.addEventListener(ev,endTouchLook);

  function build(){
    const registry={materials:ownedMaterials,textures:ownedTextures,solids,doors};
    buildMoutVillage(api,registry);
    const containerA=buildPbrSet('corrugated',{color:'#b8ae90',repeatX:3,repeatY:1.5},registry);
    const containerB=buildPbrSet('corrugated',{color:'#c4b898',repeatX:3,repeatY:1.5},registry);
    const doorSteel=buildPbrSet('steel',{color:'#4e5854',repeatX:1,repeatY:2},registry);
    const deckSteel=buildPbrSet('steel',{color:'#58605b',repeatX:2,repeatY:4},registry);
    const roofConcrete=buildPbrSet('concrete',{color:'#aba490',repeatX:2,repeatY:3},registry);
    const gold=new THREE.MeshStandardMaterial({color:'#ffc95b',emissive:'#8a5a10',emissiveIntensity:.35,roughness:.55,metalness:.3});
    const lamp=new THREE.MeshBasicMaterial({color:'#fff5d6'});
    ownedMaterials.push(gold,lamp);

    function box(w,h,d,material,x,y,z,blocking=false){
      const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
      mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=true;
      api.world.add(mesh);if(blocking)solids.push(mesh);return mesh;
    }

    if(course==='urban'){
      buildUrbanBlock(api,registry);
    }else{
      const detail=new A.Builder();
      for(const r of MOUT_ROOMS){
        const mat=r.side===-1?containerA:containerB;
        box(5.5,.12,8,deckSteel,r.side*4.25,r.y-.08,r.z);
        box(5.7,.14,8.15,roofConcrete,r.side*4.25,r.y+2.86,r.z,true);
        for(const w of wallsFor(r))box(w.w,w.h,w.d,mat,w.x,w.y,w.z,true);
        const ribs=new A.Builder();
        for(const x of [r.side*1.5,r.side*7])for(const z of [r.z-4,r.z+4])ribs.box(.2,2.92,.2,'#a79f85',x,r.y+1.4,z);
        for(const z of [r.z-4,r.z+4]){
          const x=r.side*4.25;
          for(const edge of [-1,1])ribs.box(.07,1.17,.16,'#b3ab92',x+edge*.59,r.y+1.64,z);
          ribs.box(1.32,.08,.16,'#bcb59e',x,r.y+2.2,z);
        }
        // High-visibility brass/amber door jambs
        for(const side of [-1,1])ribs.box(.08,2.45,.09,'#dfb54c',r.side*1.37,r.y+1.22,r.z+side*1.03);
        ribs.mesh(api.world);

        const door=box(.14,2.4,1.9,doorSteel,r.side*1.5,r.y+1.2,r.z,true);
        decorateBreachDoor(door,'x',registry);
        doors.push({room:r,mesh:door,point:{x:r.side*1.5,y:r.y,z:r.z},openProgress:0,hingeSign:r.side});
        api.label(r.id,r.side*4.25,r.y+2.45,r.z+4.15,'#e7dab5',2.1);
        const sign=api.label(r.id+' / BREACH',r.side*1.34,r.y+2.58,r.z,'#ffd98a',1.55);
        sign.rotation.y=r.side===1?-Math.PI/2:Math.PI/2;

        // Interior tactical sandbag cover & ammo crates for OPFOR bots (clear of door threshold)
        buildSandbagBunker(api.world,registry,r.side*4.8,r.y,r.z-1.6,Math.PI/2,3);
        buildSandbagBunker(api.world,registry,r.side*4.8,r.y,r.z+1.6,Math.PI/2,3);
        buildAmmoCrate(api.world,registry,r.side*6.1,r.y,r.z-3.1,0.1);
      }

      // Stacked rear ISO shells support upper breach rooms
      for(const side of [-1,1]){
        box(5.5,2.8,.16,containerB,side*4.25,1.4,-30,true);
        box(.16,2.8,8,containerB,side*7,1.4,-26,true);
        box(5.5,2.8,.16,containerB,side*4.25,1.4,-22,true);
        api.label('STACK 02 / TRAINING',side*4.25,1.7,-21.89,'#ded2af',1.8);
      }
      box(2.8,.12,8,deckSteel,0,2.92,-26);
      const ramp=box(2.8,.12,Math.hypot(6,3),deckSteel,0,1.43,-19);ramp.rotation.x=Math.atan(.5);
      const rails=new A.Builder();
      for(const side of [-1,1]){
        for(let z=-16;z>=-22;z-=1){const y=(-16-z)/2;rails.box(.055,1.1,.055,'#9da59c',side*1.36,y+.5,z);}
        for(let z=-22;z>=-30;z-=1.5)if(Math.abs(z+26)>1.3)rails.box(.055,1.1,.055,'#9da59c',side*1.37,3.5,z);
        for(const z of [-28.65,-23.35])rails.box(.06,.06,2.7,'#9da59c',side*1.37,4.02,z);
        const handrail=box(.055,.055,Math.hypot(6,3),deckSteel,side*1.36,2.48,-19);handrail.rotation.x=Math.atan(.5);
      }
      for(const r of MOUT_ROOMS){
        const x=r.side*4.25,y=r.y+3.03;
        for(const side of [-1,1])detail.box(5.72,.22,.12,'#bdb59b',x,y,r.z+side*4.02);
        detail.box(.12,.22,8.1,'#bdb59b',r.side*7.08,y,r.z);
        detail.box(.65,.35,.5,'#959e94',r.side*6.1,y+.16,r.z+2.6);
        detail.cyl(.075,.075,.55,'#727f77',r.side*6.4,y+.25,r.z-2.5,7);
      }
      for(const side of [-1,1]){
        for(let z=-22;z>=-30;z-=1.2)detail.box(.045,1,.045,'#748078',side*7.08,6.42,z);
        detail.box(.05,.05,8.1,'#748078',side*7.08,6.92,-26);
      }
      rails.mesh(api.world);detail.mesh(api.world);
      box(2.8,.06,.35,gold,0,3.02,-28.5);
      const extract=api.label('EXTRACTION / CLEAR ALL 6 ROOMS',0,4.7,-29.8,'#8fffb6',3);extract.name='mout-extraction';
      api.label('MOUT / TRAINING VILLAGE',0,3.7,1,'#e1d5b2',3.2);

      const masts=new A.Builder();
      for(const side of [-1,1]){
        for(const z of [1.2,3.2,5.2,7.2])masts.box(.055,.65,.055,'#c4af75',side*1.38,.32,z);
        masts.box(.04,.04,6,'#c4af75',side*1.38,.55,4.2);
        masts.box(.14,4.25,.14,'#738179',side*8.3,2.05,1);
      }
      masts.box(16.7,.12,.14,'#738179',0,4.15,1);
      masts.mesh(api.world);

      for(const r of MOUT_ROOMS){
        box(1.8,.08,.25,lamp,r.side*4.2,r.y+2.68,r.z);
        const light=new THREE.PointLight('#fff2d1',9.5,9,1.35);light.position.set(r.side*4.2,r.y+2.5,r.z);api.world.add(light);
      }
    }

    // Spawn real moving OPFOR bots, 3D Civilians, and Friendly Alpha Fireteam
    combat=createMoutCombat({course,rooms:ROOMS,startPos:{x:position.x,y:position.y,z:position.z}});
    actorMap=spawnMoutCombatActors(api.world,combat,api,registry);

    weapon=A.makeRifle(api.camera,.26,-.26,-.56);
  }

  function start(asSurvey=false){
    m.exit();api.stopModes();api.clearWorld();survey=asSurvey;
    course=$('moutCourse').value==='urban'?'urban':'classic';
    ROOMS=course==='urban'?URBAN_ROOMS:MOUT_ROOMS;
    state=createDrill();kia=false;
    position.set(0,0,5);look={yaw:0,pitch:.05};heldFire=false;cooldown=0;
    notice=course==='urban'?'ALPHA SQUAD DEPLOYED · BREACH U1 & U2, CLEAR ROOFTOP OPFOR':'ALPHA SQUAD DEPLOYED · BREACH GROUND ROOMS & ENGAGE OPFOR';
    noticeUntil=5;flash=0;
    saved={
      hemiColor:api.lights.hemi.color.clone(),groundColor:api.lights.hemi.groundColor.clone(),hemiIntensity:api.lights.hemi.intensity,
      sunPosition:api.lights.sun.position.clone(),sunTarget:api.lights.sun.target.position.clone(),sunColor:api.lights.sun.color.clone(),sunIntensity:api.lights.sun.intensity,castShadow:api.lights.sun.castShadow,
      background:api.scene.background,fog:api.scene.fog,exposure:api.renderer.toneMappingExposure,shadows:api.renderer.shadowMap.enabled,fov:api.camera.fov
    };
    A.applyEnv('coast',api.scene,api.lights,api.renderer);
    api.scene.fog=new THREE.Fog('#d4d2bc',58,150);
    api.lights.hemi.color.set('#dce7e2');api.lights.hemi.groundColor.set('#968d6c');api.lights.hemi.intensity=1.6;
    api.lights.sun.color.set('#fff1d6');api.lights.sun.intensity=2.55;api.lights.sun.position.set(30,48,16);api.lights.sun.target.position.set(0,0,-14);api.lights.sun.castShadow=true;
    api.renderer.toneMappingExposure=1.02;
    if(!api.camera.parent)api.scene.add(api.camera);
    lastClock=clock();m.active=true;document.body.classList.add('mout-active');
    api.setMode('playing');api.show(null);api.clearKeys();controls(true);
    $('moutHud').classList.remove('hidden');api.startAudio();build();api.applyQuality?.();
    updateCamera();renderHud();A.updateArt(0,api.camera,new THREE.Vector3(0,0,-12),api.lights);
    if(survey){
      for(const name of ['containers','upper'])$('moutView'+name).classList.toggle('hidden',course==='urban');
      weapon.visible=false;$('moutHud').classList.add('hidden');api.clearKeys();api.setMode('moutSurvey');setSurveyView('village');
    }
  }

  function updateCamera(){
    const crouch=api.input().keys.c;
    api.camera.position.set(position.x,position.y+(crouch?1.05:1.65),position.z);
    const direction=new THREE.Vector3(-Math.sin(look.yaw)*Math.cos(look.pitch),Math.sin(look.pitch),-Math.cos(look.yaw)*Math.cos(look.pitch));
    api.camera.lookAt(api.camera.position.clone().add(direction));
    api.camera.fov=api.input().keys.k?48:72;api.camera.updateProjectionMatrix();api.camera.updateMatrixWorld();
    if(weapon){
      const reload=state.reload?Math.sin((1-state.reload/1.4)*Math.PI):0;
      const aimOffset=api.input().keys.k?-.13:0;
      weapon.rotation.z=api.settings?.().reducedMotion?0:-.55*reload;
      weapon.position.x=.26+aimOffset+.11*reload;
      weapon.position.z=-.56+(api.settings?.().reducedMotion?0:flash*.42);
      weapon.position.y=-.26+(api.input().keys.k?.04:0)+(state.reload>0?-.15:0);
      if(weapon.userData.muzzleFlash)weapon.userData.muzzleFlash.visible=flash>.045;
    }
  }

  function fire(){
    if(state.reload||!state.ammo){if(!state.ammo)setNotice('MAG EMPTY · TAP RELOAD');return;}
    api.world.updateMatrixWorld(true);raycaster.setFromCamera(center,api.camera);

    const liveOpforMeshes=[];
    for(const bot of combat.opfor){
      if(bot.down)continue;
      const entry=actorMap.opfor.get(bot.id);
      if(entry)entry.model.traverse(o=>{if(o.isMesh)liveOpforMeshes.push(o);});
    }
    const liveCivMeshes=[];
    for(const civ of combat.civilians){
      if(civ.down)continue;
      const entry=actorMap.civilians.get(civ.id);
      if(entry)entry.model.traverse(o=>{if(o.isMesh)liveCivMeshes.push(o);});
    }
    const closed=doors.filter(d=>!state.opened.has(d.room.id)).map(d=>d.mesh);
    const walls=solids.filter(mesh=>!doors.some(d=>d.mesh===mesh));
    const hit=raycaster.intersectObjects([...walls,...closed,...liveOpforMeshes,...liveCivMeshes],false)[0];

    // Visual ballistic tracer from rifle muzzle to impact point
    const camDir=new THREE.Vector3();api.camera.getWorldDirection(camDir);
    const from=api.camera.position.clone().addScaledVector(camDir,.55).add(new THREE.Vector3(0,-.12,0));
    const to=hit?hit.point:api.camera.position.clone().addScaledVector(camDir,38);
    spawnVisualTracer(api.world,actorMap,from,to,'friendly');

    const opforId=hit?.object?.userData?.opforId;
    const civId=hit?.object?.userData?.civilianId;
    if(opforId){
      const bot=combat.opfor.find(b=>b.id===opforId&&!b.down);
      if(bot){
        const isHead=hit.object.userData.hitZone==='head';
        const dmg=isHead?100:55;
        const res=hitOpforBot(combat,bot,dmg,{byPlayer:true});
        if(res.eliminated){
          recordShot(state,bot.roomId,false);
          api.tone(940,.05,'triangle',.035);
          feedback('hit');
          $('moutReticle').classList.add('confirmed');
          setNotice(isHead?'HEADSHOT · OPFOR DOWN':'OPFOR NEUTRALIZED');
        }else{
          state.shots++;state.ammo=Math.max(0,state.ammo-1);
          api.tone(680,.035,'triangle',.025);
          feedback('hit');
          $('moutReticle').classList.add('confirmed');
          setNotice('OPFOR HIT · FOLLOW UP');
        }
      }
    }else if(civId){
      const civ=combat.civilians.find(c=>c.id===civId&&!c.down);
      recordShot(state,null,true);
      if(civ)civ.down=true;
      api.tone(180,.07,'sawtooth',.04);
      feedback('penalty');
      setNotice('NO-SHOOT HIT · CHECK FIRE (−250)');
    }else{
      recordShot(state,null,false);
    }
    api.tone(72,.05,'sawtooth',.038);
    flash=.1;cooldown=.2;
  }

  m.update=dt=>{
    if(!m.active||state.ended||api.mode()!=='playing')return;
    const now=clock(),elapsedDelta=Math.max(0,(now-lastClock)/1000);lastClock=now;
    const input=api.input();
    tickDrill(state,elapsedDelta);
    if(state.ended){finish();return;}

    cooldown=Math.max(0,cooldown-elapsedDelta);
    if(cooldown===0)$('moutReticle').classList.remove('confirmed');
    flash=Math.max(0,flash-elapsedDelta);

    const gain=input.keys.k ? .8 : 1.6;
    look.yaw+=((input.keys.arrowleft?1:0)-(input.keys.arrowright?1:0))*dt*gain;
    look.pitch=THREE.MathUtils.clamp(look.pitch+((input.keys.arrowup?1:0)-(input.keys.arrowdown?1:0))*dt,-1.05,1.05);
    const pad=api.gamepadLook();
    if(pad){
      look.yaw-=pad.x*dt*1.8*(api.settings?.().sensitivity||1);
      look.pitch=THREE.MathUtils.clamp(look.pitch-pad.y*dt*1.2*(api.settings?.().sensitivity||1),-1.05,1.05);
    }

    let dx=(input.keys.d?1:0)-(input.keys.a?1:0),dz=(input.keys.s?1:0)-(input.keys.w?1:0);
    if(input.joy.on){dx=input.joy.x;dz=input.joy.y;}
    const length=Math.max(1,Math.hypot(dx,dz));dx/=length;dz/=length;
    const speed=input.keys.c?1.75:input.keys.shift?4.9:3.35;
    const vx=(dx*Math.cos(look.yaw)+dz*Math.sin(look.yaw))*speed*dt;
    const vz=(-dx*Math.sin(look.yaw)+dz*Math.cos(look.yaw))*speed*dt;
    sweepMove(position,vx,vz,canMove,floorAt,state.opened);

    if(course==='urban'){
      if(position.z>1&&position.y<.3)state.entered.add('COURTYARD');
      for(const r of ROOMS)if(urbanEntered(r,position))state.entered.add(r.id);
    }else{
      for(const r of ROOMS)if(Math.abs(position.y-r.y)<.35&&position.x*r.side>1.9&&Math.abs(position.z-r.z)<3.7)state.entered.add(r.id);
    }

    if(input.edges.e)tryBreach();
    if((input.edges.r||input.edges[' '])&&!state.reload&&state.ammo<MOUT_MAGAZINE){state.reload=1.4;setNotice('RELOADING');}

    // Animate breached doors swinging/dropping open smoothly + pulse sealed breach charges
    for(const d of doors){
      if(d.breached&&d.openProgress<1){
        d.openProgress=Math.min(1,d.openProgress+elapsedDelta*4.5);
        d.mesh.rotation.y=d.openProgress*(Math.PI/2)*(d.hingeSign||1);
        d.mesh.position.y=d.room.y+1.2-d.openProgress*2.5;
        if(d.openProgress>=1)d.mesh.visible=false;
      }else if(!d.breached&&d.mesh.userData.chargeMat){
        d.mesh.userData.chargeMat.emissiveIntensity=0.55+Math.sin(state.elapsed*5)*0.35;
      }
    }

    // Step moving OPFOR AI + Friendly Alpha Fireteam
    stepMoutCombat(combat,elapsedDelta,{
      elapsed:state.elapsed,
      playerPos:position,
      playerYaw:look.yaw,
      opened:state.opened,
      canMove,
      floorAt,
      doors,
      onOpforEliminatedBySquad:(bot,mate)=>{
        state.hits++;
        state.hitsByRoom.set(bot.roomId,(state.hitsByRoom.get(bot.roomId)||0)+1);
        setNotice(mate.callsign+' ELIMINATED OPFOR IN '+bot.roomId,2.0);
      },
      onPlayerHit:(_dmg,died)=>{
        api.tone(130,.06,'sawtooth',.04);
        feedback('damage');
        if(died){kia=true;state.ended=true;state.success=false;}
      },
      onTracer:(from,to,side)=>spawnVisualTracer(api.world,actorMap,from,to,side),
    });
    syncMoutCombatActors(api.world,combat,actorMap,state.elapsed,elapsedDelta,api.camera);

    const dmgEl=$('moutDamageFlash');
    if(dmgEl)dmgEl.style.opacity=String((combat.damageFlash*0.55).toFixed(3));

    if(state.ended){finish();return;}
    updateCamera();
    if((heldFire||input.keys.j||input.edges.j)&&cooldown===0)fire();
    if(extractDrill(state,position.x,position.y,position.z)){finish();return;}
    renderHud();
  };

  function renderHud(){
    const cleared=clearedRooms(state),nearest=nearestClosedDoor();
    const opforRemaining=combat?combat.opfor.filter(b=>!b.down).length:0;
    const hpPct=combat?Math.ceil(combat.playerHp):100;

    $('moutClock').textContent=stamp(state.elapsed)+' / '+stamp(limit());
    $('moutClock').classList.toggle('urgent',limit()-state.elapsed<30);
    $('moutAccuracy').textContent=accuracyFor(state)+'%';
    $('moutAmmo').textContent=state.reload?'RELOAD':state.ammo+'/'+MOUT_MAGAZINE;
    const hpEl=$('moutHp');
    if(hpEl){hpEl.textContent=hpPct+'%';hpEl.classList.toggle('urgent',hpPct<=35);}
    const sqEl=$('moutSquad');
    if(sqEl&&combat){sqEl.textContent='ALPHA SQUAD · '+combat.squad.length+' ACTIVE · '+opforRemaining+' OPFOR LEFT';}

    $('moutClearance').textContent=cleared.length+'/'+ROOMS.length+' ZONES · '+state.hits+'/'+ROOMS.length*2+' OPFOR DOWN';
    const nav=moutNavigation({course,position,lookYaw:look.yaw,rooms:ROOMS,state,cleared});
    $('moutDirection').textContent=nav.text;
    drawMoutMap($('moutMap'),{course,position,yaw:look.yaw,rooms:ROOMS,cleared:cleared.map(r=>r.id),opened:[...state.opened],target:nav.target});

    $('moutObjective').textContent=state.elapsed<noticeUntil
      ?notice
      :nearest?'BREACH '+nearest.room.id+' · TAP BREACH OR E'
      :course==='urban'?nav.text
      :cleared.length===6?'ALL CLEAR · EXTRACT ON UPPER CATWALK'
      :position.y>2.8?'UPPER DECK · CLEAR A3 / B3'
      :position.z<-16?'TAKE RAMP TO UPPER DECK'
      :'BREACH & CLEAR A1 / B1 / A2 / B2 WITH ALPHA SQUAD';

    if(breachBtn){
      breachBtn.classList.toggle('hidden',!nearest);
      if(nearest)breachBtn.textContent='BREACH '+nearest.room.id;
    }
    const eBtn=$('touchControls')?.querySelector('[data-key="e"]');
    if(eBtn)eBtn.classList.toggle('breach-ready',Boolean(nearest));

    $('moutRoomList').textContent=ROOMS.map(r=>r.id+': '+(cleared.some(c=>c.id===r.id)?'CLEAR':state.opened.has(r.id)?'OPEN':'SEALED')).join(' · ');
  }

  function finish(){
    unlock();touchLook.reset();api.clearKeys();api.setMode('moutResult');api.show('moutResult');
    $('moutHud').classList.add('hidden');
    $('moutBreachBtn')?.classList.add('hidden');
    const medal=course==='urban'?{fresh:[],saved:true}:recordCareer({mode:'mout',success:state.success,accuracy:accuracyFor(state),penalties:state.penalties});
    $('moutAnalysis').textContent=afterAction({mode:'mout',...state})+(combat?.squadKills?' · Alpha Fireteam assists: '+combat.squadKills+'.':'')+(medal.fresh.length?' · Clean Breach cosmetic earned'+(medal.saved?' locally.':' (not saved; storage unavailable).'):'');
    $('moutResultTitle').textContent=state.success?'EXTRACTION COMPLETE':kia?'SQUAD OVERRUN · KIA':'TIME EXPIRED';
    $('moutResultSummary').textContent=(course==='urban'?'URBAN BLOCK · ':'CONTAINER LANE · ')+clearedRooms(state).length+' / '+ROOMS.length+' zones · '+state.hits+' / '+ROOMS.length*2+' OPFOR neutralized · '+state.penalties+' no-shoot hits';
    const result=course==='urban'?saveUrbanRecord(state,drillScore(state)):saveDrillRecord({success:state.success,score:drillScore(state),time:state.elapsed,accuracy:accuracyFor(state)});
    $('moutRecordStatus').textContent=!result.eligible?'Extraction incomplete · personal best unchanged.':!result.saved?'Storage unavailable · result was not saved.':result.best?'NEW PERSONAL BEST · saved on this device.':'Personal best preserved on this device.';
    $('moutResultStats').textContent='Clearance '+state.elapsed.toFixed(2)+'s · Accuracy '+accuracyFor(state)+'% ('+state.hits+'/'+state.shots+') · Drill score '+drillScore(state);
  }

  m.text=()=>({
    course,survey,surveyView:survey?surveyView:null,kind:'mout',
    name:course==='urban'?'MOUT Urban Block':'MOUT Shoot House',
    ...position,elapsed:+state.elapsed.toFixed(2),limit:limit(),
    shots:state.shots,hits:state.hits,accuracy:accuracyFor(state),
    ammo:state.ammo,reload:state.reload,penalties:state.penalties,
    hp:combat?Math.round(combat.playerHp):100,
    squadActive:combat?combat.squad.length:0,
    opforRemaining:combat?combat.opfor.filter(b=>!b.down).length:0,
    breachPrompt:nearestClosedDoor()?.room.id||null,
    cleared:clearedRooms(state).map(r=>r.id),opened:[...state.opened],
    ended:state.ended,success:state.success,score:drillScore(state),
  });
  return m;
}
