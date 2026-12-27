// Display-only localization. Desktop keyboard and mouse bindings remain unchanged.
export const TOUCH_MOVE='Left thumbstick moves · Drag right side to look & aim · Tap buttons to jump, crawl, breach, and fire';

const exact=new Map(Object.entries({
'Move with WASD or the touch pad. Drag the scene to rotate your camera.':TOUCH_MOVE+'.',
'Follow the glowing markers in order. Press E at each station.':'Follow the glowing markers in order. Tap USE at each station.',
'A = left face · D = right face · S = about face · E = attention.':'Left thumbstick: left face · right: right face · down: about face · tap USE: attention.',
'WASD to move. Shift to sprint; resting restores stamina.':'Use the left thumbstick to move. Hold SPRINT to run faster; resting restores stamina.',
'Space to jump low walls. Hold C to crawl under the wire.':'Tap JUMP over low walls. Hold CRAWL to crawl under the wire.',
'Near the tall wall, hold Space to climb. Follow the gold markers.':'Near the tall wall, hold JUMP to climb. Follow the gold markers.',
'WASD to swim. Shift gives a burst but drains stamina.':'Use the left thumbstick to swim. SPRINT gives a burst but drains stamina.',
'Hold Space to tread water and recover your breath.':'Hold JUMP to tread water and recover your breath.',
'J or click to strike. K or right-click to block.':'Tap FIRE to strike. Hold AIM to block.',
'Stay close to your opponent; WASD moves around the ring.':'Stay close to your opponent; use the left thumbstick to move around the ring.',
'Move the mouse or drag the scene to aim. Arrow keys also aim.':'Drag the right side of the screen to aim.',
'J or click to fire. Hold K to zoom; Shift steadies the sight.':'Tap FIRE to shoot. Hold AIM to zoom; hold SPRINT to steady the sight.',
'Collect the supply crate at the first marker with E.':'Tap USE to collect the supply crate at the first marker.',
'Clear the wall with Space and crawl under the wire with C.':'Tap JUMP to clear the wall and hold CRAWL to crawl under the wire.',
'Reach your teammate and hold E to help them. March together to the summit.':'Reach your teammate and hold USE to help them. March together to the summit.',
'Press E to join your platoon.':'Tap USE to join your platoon.',
'Walk to the instructor and press E to complete the ceremony.':'Walk to the instructor and tap USE to complete the ceremony.',
'Long-range targets · zoom with K':'Long-range targets · hold AIM to zoom',
'Follow the gold markers. Shift to sprint, Space to jump or climb, C to crawl.':'Follow the gold markers. Hold SPRINT to run, tap JUMP to jump or climb, and hold CRAWL to crawl.',
'Firing stations start automatically: aim with the mouse, J or click to fire, K to zoom.':'Firing stations start automatically: drag the right side to aim, tap FIRE to shoot, and hold AIM to zoom.',
'Monkey bars: hold Space the whole way across.':'Monkey bars: hold JUMP the whole way across.',
'Ammo can: press E to pick it up and E again to deliver it.':'Ammo can: tap USE to pick it up and tap USE again to deliver it.',
'Joystick or WASD to move. Shift to sprint, Space to jump or climb, C to crawl.':TOUCH_MOVE+'.',
'Clear the gold checkpoints in order. Hold Space on monkey bars.':'Clear the gold checkpoints in order. Hold JUMP on monkey bars.',
'WASD / joystick moves. Drag to look. Follow the gold markers in order.':TOUCH_MOVE+'. Follow the gold markers in order.',
'Tap Space to jump; hold Space against the tall wall to climb. Hold C under the wire.':'Tap JUMP to jump; hold JUMP against the tall wall to climb. Hold CRAWL under the wire.',
'At the firing line aim with mouse / arrows, K to zoom and J / click to fire.':'At the firing line, drag the right side to aim, hold AIM to zoom, and tap FIRE to shoot.',
'At the last marker press E to rally with the squad. Try squad commands in War next: 1 follow, 2 hold, 3 push.':'At the last marker, tap USE to rally with the squad. In War, tap the squad command buttons to follow, hold, or push.',
'Sprint, then Space to jump the trench':'Hold SPRINT, then tap JUMP to clear the trench',
'Hold Space · hang on the monkey bars':'Hold JUMP · hang on the monkey bars',
'Press E to rally with your squad':'Tap USE to rally with your squad',
'Incoming strike · hold K to block':'Incoming strike · hold AIM to block',
'Opening · counter with J now':'Opening · tap FIRE to counter now',
'Hold Space · climbing':'Hold JUMP · climbing',
'Hold Space · tread water and recover your breath.':'Hold JUMP to tread water and recover your breath.',
'Hold Space · tread water and breathe':'Hold JUMP · tread water and breathe',
'Hold C · crawl under the wire':'Hold CRAWL · crawl under the wire',
'Hold Space · climb the wall':'Hold JUMP · climb the wall',
'Space · jump the wall':'Tap JUMP · jump the wall',
'Hold E · help your teammate':'Hold USE · help your teammate',
'Move within 2m of a door and press E / BREACH. Doors block shots until opened.':'Move within 2m of a door and tap BREACH. Doors block shots until opened.',
'WASD / joystick moves; drag or captured mouse aims; J / left mouse fires; K / right mouse aims down sights; R or Space reloads; C crouches; Shift sprints.':'Left thumbstick moves · Drag right side to look & aim · Hold FIRE to shoot · Hold AIM to aim down sights',
'Touch: left joystick moves, swipe the scene to look, hold FIRE, tap BREACH / RELOAD. P / Escape pauses the local timer.':'Tap BREACH, RELOAD, or CROUCH, and hold SPRINT to run. Tap PAUSE to pause the local timer.',
'E breach · R / Space reload · J fire · K aim · C crouch':'BREACH · RELOAD · FIRE · AIM · CROUCH',
'Joystick, keyboard and gamepad supported. Fastest finish wins; otherwise furthest progress wins. Places 6–8 are disqualified at the buzzer, even if they finish.':'Use the left thumbstick to move and tap the on-screen buttons. Fastest finish wins; otherwise furthest progress wins. Places 6–8 are disqualified at the buzzer, even if they finish.',
'Joystick / WASD to move · click the arena for mouse-look (Esc releases) or drag to look · J / left mouse to fire · E / R reload · K / right mouse for shoulder aim · C crouch · Space jump · Shift sprint. War match cash requires 20 seconds of server-verified active play. No friendly fire.':'Left thumbstick moves · Drag right side to look & aim · Tap FIRE, RELOAD, AIM, CROUCH, JUMP, or SPRINT. War match cash requires 20 seconds of server-verified active play. No friendly fire.',
'WASD / joystick move · Drag aim':'Left thumbstick moves · Drag right side to look & aim',
'J / mouse fire · E / R reload · K zoom':'FIRE · RELOAD · AIM',
'Space jump · C crouch · Shift sprint':'JUMP · CROUCH · SPRINT',
'1 · Follow':'Follow',
'2 · Hold here':'Hold here',
'3 · Push objective':'Push objective'
}));

export function touchText(text,context=''){
 if(typeof text!=='string'||!text)return text;
 const core=text.trim();
 let out=exact.get(core);
 if(out===undefined){
  out=core;
  if(context==='prompt')out=out.replace(/^E · /,'Tap USE · ');
  out=out.replace(/\bF \/ ABILITY\b/g,'ABILITY')
   .replace(/\bPress E to rally with your squad\b/g,'Tap USE to rally with your squad')
   .replace(/\b[Pp]ress E \/ BREACH\b/g,'tap BREACH')
   .replace(/\b[Pp]ress (?:the )?E(?: key)?\b/g,m=>m[0]==='P'?'Tap USE':'tap USE')
   .replace(/\b[Pp]ress (?:the )?R(?: key)?\b/g,m=>m[0]==='P'?'Tap RELOAD':'tap RELOAD')
   .replace(/\b[Pp]ress (?:the )?F(?: key)?\b/g,m=>m[0]==='P'?'Tap ABILITY':'tap ABILITY')
   .replace(/\b[Pp]ress (?:the )?Space(?:bar)?\b/g,m=>m[0]==='P'?'Tap JUMP':'tap JUMP')
   .replace(/\b[Hh]old Space\b/g,m=>(m[0]==='H'?'Hold':'hold')+' JUMP')
   .replace(/\b[Tt]ap Space\b/g,m=>(m[0]==='T'?'Tap':'tap')+' JUMP')
   .replace(/\b[Hh]old C\b/g,m=>(m[0]==='H'?'Hold':'hold')+' CRAWL')
   .replace(/\b[Hh]old E\b/g,m=>(m[0]==='H'?'Hold':'hold')+' USE')
   .replace(/\b[Hh]old K\b/g,m=>(m[0]==='H'?'Hold':'hold')+' AIM')
   .replace(/\bWASD\b/g,'left thumbstick');
 }
 if(out===core)return text;
 return text.slice(0,text.indexOf(core))+out+text.slice(text.indexOf(core)+core.length);
}

const hud={
'WASD Move · E Interact':'Left thumbstick moves · Drag right side to look<br>Tap USE to interact',
'A Left · D RightS About · E Attention':'Left thumbstick: left, right, or down (about face)<br>Tap USE for attention',
'Space Jump / climbC Crawl · Shift Sprint':'Tap JUMP to jump · Hold JUMP to climb<br>Hold CRAWL · Hold SPRINT',
'WASD Swim · Space Tread':'Left thumbstick swims · Hold JUMP to tread water',
'J Strike · K Block':'Tap FIRE to strike · Hold AIM to block',
'Mouse / arrows: aimJ Fire · K Zoom':'Drag right side to aim<br>Tap FIRE · Hold AIM to zoom',
'Space Jump · C CrawlE Collect / help':'Tap JUMP · Hold CRAWL<br>Tap USE to collect / help',
'Space Jump / climb / hang · C CrawlE Use · J Fire · K Zoom':'JUMP · CRAWL · USE<br>FIRE · AIM',
'WASD March · E Interact':'Left thumbstick marches · Tap USE to interact',
'Space Jump / climb · C CrawlShift Sprint · gold rings in order':'JUMP · CRAWL · SPRINT<br>Clear the gold rings in order'
};

export function isTouchUI(win=globalThis.window){
 if(!win)return false;
 const nav=win.navigator||{};
 return Boolean(win.Capacitor?.isNativePlatform?.()||win.Capacitor?.isNative||
  /iPhone|iPad|iPod|Android/i.test(nav.userAgent||'')||
  (nav.platform==='MacIntel'&&nav.maxTouchPoints>1)||
  win.matchMedia?.('(pointer: coarse)').matches||
  win.document?.getElementById('touchControls')?.classList.contains('enabled'));
}

export function installTouchPrompts(doc=document,win=window){
 let active=false;
 const skip=el=>!el||['SCRIPT','STYLE','TEXTAREA','INPUT','NOSCRIPT'].includes(el.tagName);
 function text(node){
  const parent=node.parentElement;
  if(skip(parent))return;
  const prompt=parent.closest('#prompt');
  const next=touchText(node.nodeValue,prompt?'prompt':'');
  if(next!==node.nodeValue)node.nodeValue=next;
  if(parent.id==='roleAbility'||parent.closest('#roleAbility')){
   const title=parent.getAttribute('title');
   if(title&&/\bF\b|keyboard|key/i.test(title))parent.removeAttribute('title');
  }
 }
 function scan(root){
  if(!active||!root)return;
  const el=root.nodeType===3?root.parentElement:root;
  if(!el||skip(el))return;
  const hints=el.id==='hudKeys'?[el]:[...el.querySelectorAll('#hudKeys')];
  if(el.closest('#hudKeys')&&el.id!=='hudKeys')hints.push(el.closest('#hudKeys'));
  for(const h of hints){
   if(!h.querySelector('kbd'))continue;
   const raw=h.textContent.replace(/P Pause · M Mute$/,'');
   h.innerHTML=hud[raw]||TOUCH_MOVE;
  }
  if(root.nodeType===3){text(root);return;}
  const walker=doc.createTreeWalker(root,4);
  let n;while((n=walker.nextNode()))text(n);
 }
 function controls(){
  const table=doc.querySelector('#controls table.keys');
  if(!table)return;
  const rows=[
   ['Left thumbstick','Move; push further to go faster'],
   ['Drag right side','Look around and aim'],
   ['JUMP','Jump / hold to climb walls and nets / hang on monkey bars / tread water'],
   ['CRAWL / CROUCH','Crawl under obstacles / crouch'],
   ['USE','Interact / carry ammo cans / hold to help teammate'],
   ['FIRE','Strike (pugil sticks) / Fire'],
   ['AIM','Block (pugil sticks) / Zoom scope'],
   ['SPRINT','Sprint (drains stamina) / steady aim when firing'],
   ['BREACH','Open sealed doors during urban training'],
   ['RELOAD','Reload your weapon'],
   ['PAUSE','Pause the game'],
   ['SOUND','Turn audio on or off']
  ];
  table.innerHTML=rows.map(([a,b])=>'<tr><td><strong>'+a+'</strong></td><td>'+b+'</td></tr>').join('');
 }
 function activate(){
  if(active||!isTouchUI(win))return;
  active=true;
  doc.documentElement.classList.add('touch-ui');
  controls();
  scan(doc.body);
 }
 const observer=new win.MutationObserver(records=>{
  if(!active){activate();return;}
  for(const r of records){
   if(r.type==='characterData')scan(r.target);
   else if(r.type==='attributes'){
    if(r.target.id==='roleAbility')scan(r.target);
   }else for(const n of r.addedNodes)scan(n);
  }
 });
 observer.observe(doc.body,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['title']});
 activate();
 doc.addEventListener('touchstart',activate,{capture:true,passive:true});
 const tc=doc.getElementById('touchControls');
 if(tc)new win.MutationObserver(activate).observe(tc,{attributes:true,attributeFilter:['class']});
}
