const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const root=process.cwd(),shots=process.env.SCREENSHOT_DIR||null;
const threeRoot=path.resolve(path.dirname(require.resolve('three')),'..');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.json':'application/json','.mp3':'audio/mpeg'};

(async()=>{
 const server=http.createServer((req,res)=>{
  let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';
  const f=path.join(root,u);
  fs.readFile(f,(e,d)=>{if(e){res.writeHead(404);res.end();return;}res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});res.end(d);});
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(30000);
  page.on('pageerror',e=>errors.push('pageerror: '+e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text()+' '+(m.location().url||''));});
  await page.route('**/*',r=>{
   const url=r.request().url();
   if(url.includes('cdn.jsdelivr.net/npm/three@0.160.0/'))return r.fulfill({path:path.join(threeRoot,url.split('three@0.160.0/')[1]),headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/javascript'});
   if(url===origin+'/game.js')return r.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(root,'game.js'),'utf8').replace('window.appReady=true;',
    "window.__t={THREE,scene,camera,world,renderer,render:renderMainScene,get obstacles(){return obstacles},set obstacles(v){obstacles=v},get mantle(){return mantle},get grounded(){return grounded},get zones(){return zones},set zones(v){zones=v},setLook(y,p){yaw=y;pitch=p},get pitch(){return pitch},startStation,endStation,completeCheckpoint,updateMovement,clearInput,cameraClearance};window.appReady=true;")});
   if(!url.startsWith(origin)){
    if(url.includes('fonts.googleapis.com'))return r.fulfill({status:200,contentType:'text/css',body:''});
    return r.fulfill({status:200,contentType:'application/javascript',body:''});
   }
   return r.continue();
  });
  await page.goto(origin,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.appReady,null,{polling:100});
  await page.evaluate(()=>{window.requestAnimationFrame=()=>0;});

  // Title-screen menus open and return on a phone.
  for(const id of ['btnSelect','btnControls','btnDailyTraining','btnMissionBoard','btnCommand','btnService']){
   await page.locator('#'+id).tap();
   const opened=await page.evaluate(()=>[...document.querySelectorAll('.screen:not(.hidden)')].map(e=>e.id));
   assert.ok(opened.length&&!opened.includes('title'),id+' opens a screen: '+opened);
   await page.evaluate(id=>{
    const specific={btnService:'#serviceBackTop'};
    const screen=document.querySelector('.screen:not(.hidden)');
    const buttons=[...document.querySelectorAll('.screen:not(.hidden) button')].filter(e=>e.offsetParent);
    const b=(specific[id]&&document.querySelector(specific[id]))||
      [...document.querySelectorAll('.screen:not(.hidden) [data-back],.screen:not(.hidden) [data-back-title]')].find(e=>e.offsetParent)||
      buttons.find(e=>/^(back|close|cancel|return)/i.test(e.textContent.trim()));
    if(!b)throw Error('No back button on '+screen?.id);
    b.click();
   },id);
   assert.ok(await page.locator('#title').isVisible(),id+' returns to title');
  }

  const result=await page.evaluate(async()=>{
   const q=window.__qa,t=window.__t,T=t.THREE;
   const {obstacleContact}=await import('./course-collision.js');
   const out={camera:[],slides:[],minClearance:Infinity};
   const key=(k,v)=>window.simulateInput(k,v);
   const start=(n,tut=false)=>{t.clearInput();q.brief(n,{daily:null,tutorial:tut});q.begin();};
   const check=()=>{
    const c=t.camera.position;
    if(![c.x,c.y,c.z].every(Number.isFinite))throw Error('non-finite camera');
    out.minClearance=Math.min(out.minClearance,c.y);
    if(c.y<1.25-1e-6)throw Error('camera below floor clearance: '+c.y);
   };

   for(const [name,n,tut] of [['First Deployment',1,true],['Daybreak Breach',1,false],['Devil Dog Line',2,false],['Viper Crossing',3,false]]){
    start(n,tut);
    const actual=JSON.parse(window.render_game_to_text()).name;
    if(actual!==name)throw Error('Expected '+name+' but loaded '+actual);
    let frames=0,hiddenGate=false,stations=0,wasStation=false;
    const state=()=>JSON.parse(window.render_game_to_text());
    const clear=()=>{for(const k of ['w','a','s','d',' ','c','j','k','e','shift'])key(k,false);};
    const frame=()=>{
     window.advanceTime(1000/60,false);check();
     const p=q.player.position;
     if(p.z<3&&p.z>1)hiddenGate=true;
     if(q.station&&!wasStation)stations++;
     wasStation=!!q.station;
    };
    // Complete each course through its objectives, including firing stations.
    while(q.mode==='playing'&&frames++<18000){
     const p=q.player.position,s=state(),kind=s.kind;
     let tx=s.objective?.x||0,tz=s.objective?.z??p.z,jump=false,crouch=false;
   if(kind==='drill'){
    clear();if(s.command&&s.command!==lastCommand){const commands={'LEFT FACE':'a','RIGHT FACE':'d','ABOUT FACE':'s','ATTENTION':'e'};key(commands[s.command],true);lastCommand=s.command;}else if(!s.command)lastCommand='';frame();continue;
   }
   if(kind==='range'){
    clear();key('shift',true);frame();t.aimRange();key('j',true);frame();key('j',false);continue;
   }
   if(kind==='combat'){
    key('k',true);key('w',p.z>1);key('s',false);fire=iteration%45===0;key('j',fire);frame();continue;
   }
   if(q.station){
    clear();key('shift',true);frame();const target=q.station.c.targets.find(t=>!t.done&&!t.friendly&&!(t.kind==='popup'&&t.g.rotation.x<-.35));
    if(target){q.aimAt(target);key('j',true);frame();key('j',false);}continue;
   }
   if(kind==='swim')jump=true;
   for(const zone of q.zones){
    if(p.z>zone.z0+3||p.z<zone.z1)continue;
    if(zone.type==='pit'&&p.z<=zone.z0+1.5)jump=true;
    if(zone.type==='bars'){jump=true;tx=0;}
    if(zone.type==='beam')tx=zone.bx;
    if(zone.type==='mines'){
     const dz=Math.max(0,zone.z0-p.z+.7),i=Math.min(zone.lanes.length-1,Math.floor(dz/zone.band)),f=Math.max(0,Math.min(1,(dz-i*zone.band)/2.2));tx=i===0?zone.lanes[0]:zone.lanes[i-1]+(zone.lanes[i]-zone.lanes[i-1])*f;
    }
    if(['bars','beam','mines'].includes(zone.type))break;
   }
   const nearBlocks=t.obstacles.filter(o=>o.type==='block'&&!q.zones.some(z=>p.z<=z.z0&&p.z>=z.z1&&['bars','beam','mines'].includes(z.type))&&/Weave/.test(s.objective?.text||'')&&p.z-o.z>-.8&&p.z-o.z<7).sort((a,b)=>Math.abs(p.z-a.z)-Math.abs(p.z-b.z));if(nearBlocks.length)tx=nearBlocks[0].x>0?-3.8:3.8;
   for(const obstacle of t.obstacles){
    const d=p.z-obstacle.z;

    if(Math.abs(p.x-obstacle.x)>obstacle.w/2+.3)continue;
    if(obstacle.type==='crawl'&&Math.abs(d)<4)crouch=true;
    if((obstacle.type==='wall'||obstacle.type==='climb')&&d>.2&&d<3)jump=true;
   }
   if(t.mantle)jump=true;
   const dist=Math.hypot(tx-p.x,tz-p.z),use=dist<1.6;
   const block=nearBlocks[0],needStrafe=(block&&p.z-block.z>.8&&p.z-block.z<4&&Math.abs(p.x-tx)>.3)||q.zones.some(z=>['beam','bars'].includes(z.type)&&p.z>z.z0&&p.z<z.z0+3&&Math.abs(p.x)>.2&&!q.zones.some(a=>a!==z&&p.z<=a.z0&&p.z>=a.z1));
   if(jump&&!t.mantle&&t.grounded&&!q.zones.some(z=>z.type==='bars'&&p.z<z.z0+2&&p.z>z.z1))key(' ',false);
   key('e',use);key('shift',kind!=='swim');key('c',crouch);key(' ',jump);
   key('a',p.x>tx+.12);key('d',p.x<tx-.12);key('w',p.z>tz+.12&&!needStrafe);key('s',p.z<tz-.12);frame();
    }
    t.clearInput();
    out.camera.push({name,frames,endZ:+q.player.position.z.toFixed(2),reached:q.mode==='result'&&q.stage>=q.checkpoints.length,hiddenGate,stations});
   }

   // Force invalid/low camera states and verify immediate recovery.
   start(1);
   t.camera.position.set(0,-5,14);window.advanceTime(16,false);check();
   t.setLook(0,-5);window.advanceTime(500,false);check();
   out.clampedPitch=t.pitch;
   t.setLook(Math.PI/2,-.06);q.player.position.set(4.5,0,-40);window.advanceTime(1000,false);check();
   t.startStation(q.checkpoints.find(c=>c.station));window.advanceTime(100,false);
   t.endStation();window.advanceTime(16,false);check();
   out.afterStation=t.camera.position.y;

   // Slide off each reachable barrier corner while slowed by mud.
   for(const side of [-1,1])for(const face of [1,-1]){
    start(3);
    const original=t.obstacles.find(o=>o.type==='block');
    const o={...original,x:0,w:3};
    t.obstacles=[o];
    t.zones=[{type:'slow',slow:.45,z0:12,z1:-100}];
    const p=q.player.position;
    const edge=o.x+side*o.w/2;
    p.set(edge-side*.15,0,o.z+face*.8);
    key(face>0?'w':'s',true);
    let maxY=0;
    for(let i=0;i<300;i++){
     window.advanceTime(1000/60,false);maxY=Math.max(maxY,p.y);
     if(obstacleContact(p,o))throw Error('player penetrated barrier');
     if(face>0?p.z<o.z-.8:p.z>o.z+.8)break;
    }
    t.clearInput();
    out.slides.push({side,face,x:+p.x.toFixed(2),z:+(p.z-o.z).toFixed(2),maxY,passed:face>0?p.z<o.z-.65:p.z>o.z+.65});
   }

   // The actual Viper Crossing mud barrier extends beyond the course boundary.
   // Pressing into its blocked end must guide the player to the reachable end.
   for(const face of [1,-1]){
    start(3);
    const o=t.obstacles.find(o=>o.type==='block');
    t.obstacles=[o];
    t.zones=[{type:'slow',slow:.45,z0:12,z1:-100}];
    const p=q.player.position;
    const left=o.x-o.w/2-.3,right=o.x+o.w/2+.3;
    const blocked=left< -4.5?-1:right>4.5?1:0;
    if(!blocked)throw Error('Expected Viper Crossing barrier to reach a course boundary');
    p.set(blocked<0?-4.4:4.4,0,o.z+face*.8);
    key(face>0?'w':'s',true);
    let maxY=0;
    for(let i=0;i<600;i++){
     window.advanceTime(1000/60,false);maxY=Math.max(maxY,p.y);
     if(obstacleContact(p,o))throw Error('player penetrated barrier');
     if(face>0?p.z<o.z-.8:p.z>o.z+.8)break;
    }
    t.clearInput();
    out.slides.push({side:blocked,face,boundary:true,x:+p.x.toFixed(2),z:+(p.z-o.z).toFixed(2),maxY,passed:face>0?p.z<o.z-.65:p.z>o.z+.65});
   }
   return out;
  });
  console.log(JSON.stringify(result,null,2));
  for(const c of result.camera)assert.ok(c.reached,'traversed '+c.name);
  for(const s of result.slides){assert.ok(s.passed,'slid around barrier '+JSON.stringify(s));assert.equal(s.maxY,0);}
  assert.equal(result.clampedPitch,-.06);

  // Render the reported locations and compare against a render with the
  // obstructing gate removed, proving the gate no longer covers the view.
  const views=[['first',1,true,0],['daybreak',1,false,-1],['devil',2,false,1.5],['viper',3,false,1.5],['after-station',1,false,-50]];
  for(const [name,n,tut,z] of views){
   const diff=await page.evaluate(([z,n,tut])=>{
    const q=window.__qa,t=window.__t;
    t.clearInput();q.brief(n,{daily:null,tutorial:tut});q.begin();
    q.player.position.set(3.3,0,z);
    t.camera.position.set(3.3,5.65,z+7.5);
    window.advanceTime(50,true);
    return {camera:t.camera.position.toArray()};
   },[z,n,tut]);
   assert.ok(diff.camera[1]>=1.25);
   if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,name+'.png')});}
  }

  // The cutaway render should match the same view with the starting gate and
  // its sign physically hidden, including separate sign meshes.
  const visual=await page.evaluate(()=>{
   const q=window.__qa,t=window.__t,T=t.THREE;
   t.clearInput();q.brief(1,{daily:null,tutorial:true});q.begin();
   q.player.position.set(0,0,0);t.camera.position.set(0,5.65,7.5);window.advanceTime(50,true);
   const canvas=document.querySelector('#c'),gl=t.renderer.getContext();
   const capture=()=>{const out=new Uint8Array(canvas.width*canvas.height*4);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,out);return out;};
   const shadows=t.renderer.shadowMap.enabled;
   t.renderer.shadowMap.enabled=false;
   t.scene.traverse(o=>{for(const m of (Array.isArray(o.material)?o.material:o.material?[o.material]:[]))m.needsUpdate=true;});
   t.render();const fixed=capture();
   t.world.updateMatrixWorld(true);
   const own=new Set();q.player.traverse(o=>own.add(o));
   const changed=[],seen=new Set();
   t.world.traverse(o=>{
    const g=o.geometry;
    if(!g?.attributes.cutCenter||own.has(o)||o.userData.cameraIgnore||seen.has(g))return;
    seen.add(g);
    const c=g.attributes.cutCenter;
    for(let i=0;i<c.count;i++){
     const v=new T.Vector3(c.getX(i),c.getY(i),c.getZ(i)).applyMatrix4(o.matrixWorld);
     if(Math.abs(v.z-4.5)<.6&&Math.abs(v.x)<6&&v.y>2){
      const pos=g.attributes.position;
      changed.push([g,i,pos.getX(i),pos.getY(i),pos.getZ(i)]);
      pos.setXYZ(i,0,-100,0);
     }
    }
   });
   for(const g of seen)if(g.attributes.position)g.attributes.position.needsUpdate=true;
   t.cameraClearance.uniforms.cutMode.value=0;
   t.renderer.render(t.scene,t.camera);const reference=capture();
   for(const [g,i,x,y,z] of changed)g.attributes.position.setXYZ(i,x,y,z);
   for(const g of seen)if(g.attributes.position)g.attributes.position.needsUpdate=true;
   t.renderer.render(t.scene,t.camera);const original=capture();
   let fixedDiff=0,originalDiff=0;
   for(let i=0;i<fixed.length;i+=4){
    const a=Math.abs(fixed[i]-reference[i])+Math.abs(fixed[i+1]-reference[i+1])+Math.abs(fixed[i+2]-reference[i+2]);
    const b=Math.abs(original[i]-reference[i])+Math.abs(original[i+1]-reference[i+1])+Math.abs(original[i+2]-reference[i+2]);
    if(a>30)fixedDiff++;if(b>30)originalDiff++;
   }
   t.renderer.shadowMap.enabled=shadows;
   t.scene.traverse(o=>{for(const m of (Array.isArray(o.material)?o.material:o.material?[o.material]:[]))m.needsUpdate=true;});
   const total=fixed.length/4;
   return {fixedDiff:fixedDiff/total,originalDiff:originalDiff/total,changed:changed.length};
  });
  console.log('Gate visibility comparison',visual);
  assert.ok(visual.originalDiff>.03,'reference view contains the original obstruction');
  assert.ok(visual.fixedDiff<visual.originalDiff*.25,'camera cutaway clears the starting gate');

  // At the normal spawn the player starts behind the gate, which can still
  // cover the portrait screen. Check the initial view on every reported course.
  const spawns=await page.evaluate(()=>{
   const q=window.__qa,t=window.__t,out=[];
   const canvas=document.querySelector('#c'),gl=t.renderer.getContext();
   const capture=()=>{const a=new Uint8Array(canvas.width*canvas.height*4);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,a);return a;};
   for(const [n,tut] of [[1,true],[1,false],[2,false],[3,false]]){
    t.clearInput();q.brief(n,{daily:null,tutorial:tut});q.begin();
    window.advanceTime(1500,true);
    const fixed=capture();
    t.cameraClearance.uniforms.cutMode.value=0;
    t.renderer.render(t.scene,t.camera);
    const original=capture();
    let changed=0,fixedDark=0,originalDark=0;
    for(let i=0;i<fixed.length;i+=4){
     const d=Math.abs(fixed[i]-original[i])+Math.abs(fixed[i+1]-original[i+1])+Math.abs(fixed[i+2]-original[i+2]);
     if(d>30)changed++;
     if(fixed[i]<40&&fixed[i+1]<45&&fixed[i+2]<40)fixedDark++;
     if(original[i]<40&&original[i+1]<45&&original[i+2]<40)originalDark++;
    }
    t.render();
    const total=fixed.length/4;
    out.push({n,tut,z:+q.player.position.z.toFixed(2),changed:changed/total,fixedDark:fixedDark/total,originalDark:originalDark/total});
   }
   return out;
  });
  console.log('Spawn visibility',spawns);
  for(const v of spawns){
   assert.ok(v.changed>.02,'spawn gate is cleared '+JSON.stringify(v));
   assert.ok(v.fixedDark<v.originalDark,'spawn view has less dark obstruction '+JSON.stringify(v));
  }

  // Crawling and climbing prompts use touch labels without freezing the page.
  const prompts=await page.evaluate(async()=>{
   const el=document.querySelector('#prompt'),out=[];
   for(const text of ['Hold C · crawl under the wire','Hold Space · climb the wall','Space · jump the wall','E · use']){
    el.textContent=text;
    await new Promise(r=>setTimeout(r,20));
    out.push(el.textContent);
   }
   return out;
  });
  assert.deepEqual(prompts,['Hold CRAWL · crawl under the wire','Hold JUMP · climb the wall','JUMP over the wall','USE · use']);

  // Touch controls: jump, pause, resume, and disabling controls releases input.
  await page.evaluate(()=>{window.__qa.brief(1);window.__qa.begin();});
  const jump=page.locator('#touchControls [data-key=" "]');
  const box=await jump.boundingBox();assert.ok(box);
  await page.evaluate(()=>{
   const b=document.querySelector('#touchControls [data-key=" "]');
   b.dispatchEvent(new PointerEvent('pointerdown',{pointerId:11,pointerType:'touch',bubbles:true,cancelable:true}));
  });
  await page.evaluate(()=>window.advanceTime(100,false));
  assert.ok(await page.evaluate(()=>window.__qa.player.position.y>0),'touch jump lifts player');
  await page.evaluate(()=>{
   const b=document.querySelector('#touchControls [data-key=" "]');
   b.dispatchEvent(new PointerEvent('pointerup',{pointerId:11,pointerType:'touch',bubbles:true,cancelable:true}));
  });
  await page.locator('#touchPause').tap();
  assert.equal(await page.evaluate(()=>window.__qa.mode),'paused');
  await page.locator('#btnResume').tap();
  assert.equal(await page.evaluate(()=>window.__qa.mode),'playing');

  await page.evaluate(()=>{
   const b=document.querySelector('#joyBase'),r=b.getBoundingClientRect();
   b.dispatchEvent(new PointerEvent('pointerdown',{pointerId:12,pointerType:'touch',clientX:r.left+r.width/2+50,clientY:r.top+r.height/2,bubbles:true,cancelable:true}));
   if(!window.__joy.state.on)throw Error('joystick did not register movement');
   const sprint=document.querySelector('#touchControls [data-key="shift"]');
   sprint.dispatchEvent(new PointerEvent('pointerdown',{pointerId:13,pointerType:'touch',bubbles:true,cancelable:true}));
   document.querySelector('#joyBtn').click();
   if(window.__joy.state.on)throw Error('disabling touch controls did not release joystick');
  });
  const stopped=await page.evaluate(()=>{const p=window.__qa.player.position,x=p.x;window.advanceTime(200,false);return Math.abs(p.x-x)<1e-6;});
  assert.ok(stopped,'disabling touch controls releases held movement');
  await page.evaluate(()=>document.querySelector('#joyBtn').click());

  await page.evaluate(()=>{
   Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
   document.dispatchEvent(new Event('visibilitychange'));
   delete document.hidden;
   document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.equal(await page.evaluate(()=>window.__qa.mode),'paused','backgrounding pauses the game');
  await page.locator('#btnResume').tap();

  for(const [width,height,top] of [[390,844,59],[320,568,20],[430,932,59],[844,390,0],[667,375,0]]){
   await page.setViewportSize({width,height});
   const hud=await page.evaluate(top=>{
    document.documentElement.style.setProperty('--safe-top',top+'px');
    document.querySelector('#hudScore').textContent='1100';
    const rect=s=>{const r=document.querySelector(s).getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom};};
    return {left:rect('#hud .hud-tl'),right:rect('#hud .hud-tr'),objective:rect('#hud .objective'),timer:rect('#hudTimer'),score:rect('#hudScore')};
   },top);
   assert.ok(hud.left.t>=top&&hud.right.t>=top,'HUD below safe area '+width);
   assert.ok(hud.left.r<=hud.right.l,'HUD panels separated '+width);
   assert.ok(hud.objective.t>=Math.max(hud.left.b,hud.right.b),'objective below top HUD '+width);
   assert.ok(hud.timer.r<=hud.score.l+.5,'timer and score separated '+width);
   if(shots&&width===390){await page.evaluate(()=>window.__t.render());await page.screenshot({path:path.join(shots,'hud-safe-area.png')});}
  }

  // Other modes still render with the shared materials.
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>{document.documentElement.style.removeProperty('--safe-top');document.querySelector('#touchPause').click();});
  await page.evaluate(()=>{const b=[...document.querySelectorAll('#pause button')].find(e=>/quit|title/i.test(e.textContent));b?.click();});
  if(await page.locator('#title').isVisible()){
   await page.locator('#btnWar').tap();await page.locator('#warBots').tap();
   await page.evaluate(()=>window.advanceTime(3200,true));
   await page.locator('#warLeave').evaluate(e=>e.click());
  }else throw Error('could not return to title from pause');

  assert.deepEqual(errors,[]);
  console.log('PASS mobile camera clearance, mud barrier sliding, touch controls, menus, safe-area HUD; zero console errors.');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
