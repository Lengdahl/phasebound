// Run the shipped game code in memory with a small stand-in for the page and storage.
// Optional RENDER_DIR uses @napi-rs/canvas to draw frames. Tests need only Node 20+.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict'), crypto=require('node:crypto');
const read=f=>fs.readFileSync(path.resolve(__dirname,'..',f),'utf8');
const builds=['standalone.html','public/index.html'].map(read);
const script=html=>html.split('<script>')[1].split('</script>')[0];
let passed=0;
function check(name,condition){assert.ok(condition,name);console.log('PASS',name);passed++}
check('Same game script in both editions',script(builds[0])===script(builds[1]));
for(const html of builds){
 const policy=html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
 for(const m of html.matchAll(/<(script|style)>([\s\S]*?)<\/\1>/g)){
  const digest=crypto.createHash('sha256').update(m[2]).digest('base64');
  check(m[1]+' digest in CSP',policy.split(m[1]+'-src ')[1].split(';')[0].includes(digest));
 }
}
const render=process.env.RENDER_DIR;
const makeCanvas=(w,h)=>render?require('@napi-rs/canvas').createCanvas(w,h):
 {width:w,height:h,getContext:()=>new Proxy({getTransform:()=>({a:.5,b:0,c:0,d:.5,e:0,f:0}),measureText:s=>({width:s.length*10})},{get:(target,k)=>target[k]||(()=>{})})};
let seeded=null;
for(const mobile of [false,true]){
 const world=makeCanvas(480,270),text=makeCanvas(960,540);
 const ids={},events={},writes=[],controls=[],screen=mobile?'touch':'keyboard';
 let buttons=[],options={},view={width:836,height:382,left:0,top:0},prefs=null;
 const vibrations=[];
 const overlayCanvas=makeCanvas(836,382);
 
 function obj(){return {style:{setProperty(k,v){this[k]=v}},dataset:{},focus(){},classList:{add(){},remove(){}},addEventListener(k,f){this[k]=f},setPointerCapture(){},getBoundingClientRect:()=>({width:960,height:540})}}
 for(const m of builds[0].split('<script>')[0].matchAll(/ id="([^"]+)"/g))ids[m[1]]=obj();
 for(const m of builds[0].matchAll(/<button data-key="([^"]+)"/g)){const b=obj();b.dataset.key=m[1];controls.push(b)}
 ids.padArt=overlayCanvas;ids.touchControls.getBoundingClientRect=()=>view;
 ids.game.getContext=()=>world.getContext('2d');
 ids.gameText=text;ids.touchControls.querySelectorAll=()=>controls;
 let markup='';
 Object.defineProperty(ids.panel,'innerHTML',{set(html){
  markup=html;ids.deckArt=html.includes('id="deckArt"')?makeCanvas(1,1):null;
  buttons=[];options={};
  for(const a of html.matchAll(/ id="(opt-[^"]+|modeHelp)"/g))options[a[1]]=obj();
  for(const m of html.matchAll(/<button\b([^>]*)>/g)){
   const b=obj();buttons.push(b);
   b.disabled=/\bdisabled\b/.test(m[1]);
   for(const a of m[1].matchAll(/(id|data-\w+)="([^"]*)"/g)){
    if(a[1]==='id')b.id=a[2];else b.dataset[a[1].slice(5)]=a[2];
   }
  }
 }});
 ids.panel.querySelectorAll=s=>buttons.filter(b=>s.slice(6,-1) in b.dataset);
 const document={documentElement:obj(),getElementById:k=>ids[k]||options[k]||buttons.find(b=>b.id===k),querySelector:s=>s==='.game'?ids.game:controls.find(b=>b.dataset.key==='KeyC'),querySelectorAll:()=>[],addEventListener(){}};
 const box={document,matchMedia:query=>({matches:mobile&&query.includes('reduced-motion')}),navigator:{vibrate:t=>vibrations.push(t),maxTouchPoints:mobile?5:0},requestAnimationFrame(){},localStorage:{getItem:k=>k==='phasebound_controls_v1'?prefs:seeded,setItem:(k,v)=>{if(k==='phasebound_controls_v1')prefs=v;else writes.push(v)}},addEventListener:(k,fn)=>events[k]=fn};
 box.window=box;vm.createContext(box);
 const run=code=>vm.runInContext(code,box);
 run(script(builds[+mobile]));
 const click=(key,val)=>{const b=val===undefined?document.getElementById(key):buttons.find(b=>b.dataset[key]===String(val));assert.ok(b&&!b.disabled,key+' '+val);b.onclick()};
 const key=code=>{events.keydown({code,target:{tagName:'CANVAS'},preventDefault(){}});events.keyup({code})};
 const snap=name=>{
  run('draw()');
  if(render&&!mobile){
   const out=makeCanvas(960,540),g=out.getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(world,0,0,960,540);g.drawImage(text,0,0);
   fs.writeFileSync(path.join(render,name+'.png'),out.toBuffer('image/png'));
  }
 };
 const verify=(name,expr)=>check(screen+' '+name,run(expr));
 verify('default mode',mobile?'touchMode&&pad.auto':'!touchMode&&!pad.auto');
 verify('settings parser rejects invalid data',`[null,'{','7','{"opacity":77,"size":-1,"height":3,"left":1,"buzz":"yes"}',' '.repeat(513)].every(raw=>JSON.stringify(parsePad(raw))===JSON.stringify(defaults))`);
 const button=k=>controls.find(c=>c.dataset.key===k);
 const point=(k,event,id,x=0,y=0)=>button(k)[event]({preventDefault(){},pointerId:id,clientX:x,clientY:y});
 click('settings');click('option','auto');click('option','size');click('option','height');click('option','opacity');click('option','left');
 if(!mobile)click('option','preview');
 click('padDone');
 verify('settings toggled and preview available',`touchMode&&pad.auto!==defaults.auto&&pad.size===2&&pad.height===1&&pad.left&&pad.opacity===2`);
 check(screen+' separate preference storage',!!prefs&&JSON.stringify(JSON.parse(prefs))===run('JSON.stringify(pad)')&&!writes.length);
 click('settings');click('padReset');click('padDone');
 if(mobile){
  verify('all 360 phone layout combinations fit and have separate hit areas',`(()=>{
   for(const [w,h] of [[312,554],[382,836],[560,312],[659,367],[836,382],[888,400],[1016,760],[732,352],[320,460],[1280,720]])
    for(const size of [0,1,2])for(const height of [0,1,2])for(const left of [false,true])for(const auto of [false,true]){
     const v=padLayout(w,h,{...pad,size,height,left,auto},true);
     if(v.gx<0||v.gy<44||v.gx+v.gw>w||v.gy+v.gh>h)return false;
     const boxes=Object.values(v.boxes);
     for(const [i,[x,y,a,b]] of boxes.entries()){
      if(x<0||y<0||a<42||b<42||x+a>w||y+b>h)return false;
      if(boxes.slice(i+1).some(([l,t,r,d])=>x<l+r&&l<x+a&&y<t+d&&t<y+b))return false;
     }
    }
   return true
  })()`);
  click('start');
  verify('no auto-fire without threats',`for(let j=0;j<20;j++)step();!shots.length&&!fireWait`);
  run("foes=[{...foes[0],x:330,range:0}];player.face=-1;step()");
  verify('no auto turn or firing at enemy behind','player.face===-1&&!shots.length');
  point('ArrowRight','pointerdown',1);point('Space','pointerdown',2);
  run('step()');
  verify('run + jump + auto-fire forward together','player.vx>0&&player.vy<0&&shots.length===1&&shots[0].vx>0&&shots[0].vy===0');
  point('Space','pointerup',2);
  verify('lifting jump keeps movement','down("ArrowRight")&&!down("Space")');
  const [x,y]=run('geometry.boxes.ArrowLeft');
  point('ArrowRight','pointermove',1,x+20,y+20);
  verify('slide reverses while still captured','step();!down("ArrowRight")&&down("ArrowLeft")&&player.face===-1');
  point('ArrowRight','pointercancel',1);
  verify('canceled movement stops','!down("ArrowLeft")&&!touchPointers.size');
  point('ArrowLeft','pointerdown',1);point('ArrowLeft','pointerdown',2);point('ArrowLeft','pointerup',1);
  verify('second finger holds independent direction','down("ArrowLeft")');
  point('ArrowLeft','lostpointercapture',2);
  verify('capture loss clears movement','!down("ArrowLeft")');
  run('start(0)');
  ids.game.pointerdown({pointerId:5,preventDefault(){}});run('step()');ids.game.pointerup({pointerId:5});
  verify('field fires manually without targets','shots.length===1&&shots[0].vy===0&&!down("KeyZ")');
  point('ArrowRight','pointerdown',4);point('Escape','pointerdown',6);
  verify('pause releases all controls',"state==='paused'&&!touchPointers.size");
  click('tune');click('option','auto');click('option','buzz');click('padDone');
  verify('change mode and resume mid-stage',"state==='play'&&!pad.auto&&!!geometry.boxes.KeyZ");
  run("start(0);foes=[{...foes[0],x:330,range:0}];step()");
  verify('classic waits for trigger','!shots.length');
  point('KeyZ','pointerdown',9);run('step()');point('KeyZ','pointerup',9);
  verify('classic fires manually','shots.length===1');
  run("player.inv=0;hurt()");
  check('vibration enabled explicitly',vibrations.join(',')==='25,35');
  run("menu()");click('settings');click('padReset');click('padDone');
  run('rumble(80)');
  check('vibration off after reset',vibrations.length===2);
  run("start(0);player.y=429;player.vy=2;player.jumps=1");
  point('Space','pointerdown',2);point('Space','pointerup',2);
  verify('jump buffered shortly before landing',"step();step();step();player.vy<0&&player.jumps===1");
  run('start(0);player.x=545;player.y=432;player.ground=true;step();step()');
  point('Space','pointerdown',2);point('Space','pointerup',2);
  verify('jump accepted just after walking off a ledge','step();player.vy<0&&player.jumps===1');
  run('start(0);player.x=280;player.face=-1;foes=[{...foes[0],x:85,kind:"fly",range:0}];step()');
  verify('automatic shots at flying enemies stay horizontal and face left','shots.length===1&&shots[0].vx<0&&shots[0].vy===0');
  run('start(0);foes=[{...foes[0],x:290,range:0,dead:true}];step()');
  verify('defeated targets do not trigger auto fire','!shots.length');
  run('start(0);player.vy=0;player.ground=true;player.y=432;step()');
  point('ArrowRight','pointerdown',8);point('KeyX','pointerdown',3);run('step()');
  verify('phase switching and movement together','phase===1&&player.vx>0');
  events.resize();
  verify('rotation clears held inputs and retains run',"state==='play'&&!touchPointers.size");
  run('menu()');

 }

 // Find the gaps by measuring the floor. No checkpoint, collectible or other
 // progress state is used to get across. Exercise the real input/physics loop.
 const input=(k,on,n)=>mobile?point(k,on?'pointerdown':'pointerup',n):
   events[on?'keydown':'keyup']({code:k,target:{tagName:'CANVAS'},preventDefault(){}});
 const pulse=k=>{input(k,true,99);input(k,false,99)};
 const tick=n=>run('for(let t=0;t<'+n+';t++)step()');
 function cross(i,n,skill){
  box.skill=skill;
  run('nextTrialMove=skill;launchTest('+i+');foes=[];hostile=[];shots=[]');
  const gaps=run(`(()=>{
    const floor=L.platforms.filter(t=>t.y===468&&t.phase<0).sort((a,b)=>a.x-b.x);
    return floor.slice(1).map((right,j)=>{
     const x=floor[j].x+floor[j].w;
     return {x,end:right.x,ledges:L.platforms.filter(t=>t.x>=x&&t.x<right.x)};
    }).filter(g=>g.end-g.x>900)
  })()`);
  assert.equal(gaps.length,2);
  const {x,end,ledges:r}=gaps[n],base=x-200,describe=[i,n,skill].join('/');
  assert.equal(r.length,4);
  assert.ok(r[0].phase===r[1].phase&&r[2].phase===r[3].phase&&r[0].phase!==r[3].phase);
  assert.ok(r[2].x-x>maxReach&&end-r[1].x-r[1].w>maxReach);
  run(`player=makePlayer(${base+120});player.ground=true;player.y=432;cam=${base-230}`);
  if(r[0].phase!==run('phase'))pulse('KeyX');
  input('ArrowRight',true,1);tick(7);
  const until=target=>run('for(let t=0;t<30&&player.x<'+target+';t++)step()');
  function leap(to,skip=false){
   pulse('Space');
   tick(skip?(skill==='dash'?24:29):13);
   if(skip){pulse(skill==='dash'?'KeyC':'Space');tick(2)}
   if(to&&to.phase!==run('phase'))pulse('KeyX');
   run('step();for(let t=0;t<85&&!player.ground;t++)step()');
   const [px,y,ground,deaths]=run('[player.x,player.y+player.h,player.ground,deaths]');
   assert.ok(!deaths&&ground&&(to?y===to.y&&px+26>to.x&&px<to.x+to.w:y===468&&px+26>end),
     describe+' missed '+(to?.x-base)+' at '+(px-base)+' y='+y);
  }
  leap(r[0]);
  if(skill){
   until(base+490);
   leap(r[2],true); // Skip the second platform entirely.
   until(base+950);
  }else{leap(r[1]);leap(r[2])}
  leap(r[3]);leap(null);
  input('ArrowRight',false,1);
 }
 // Upper bound from a running takeoff. Allow coyote time, the full width of
 // the character, a generous 200px descent and every airborne skill timing.
 function reach(){
  let best=0;
  for(const skill of ['','dash','double'])for(let delay=0;delay<65;delay++){
   let x=26+7*5.7,y=0,vx=5.7,vy=-12.9;
   for(let f=0;f<145;f++){
    if(f===delay&&skill==='double')vy=-11.6;
    if(skill==='dash'&&f>=delay&&f<delay+11){vx=13.8;vy=0}
    else{vx+=(5.7-vx)*.34;vy=Math.min(15,vy+.52)}
    x+=vx;y+=vy;
    if(y>200&&vy>0)break;
    if(vy>=0)best=Math.max(best,x);
   }
  }
  return Math.ceil(best);
 }
 const maxReach=reach();
 for(const skill of ['','dash','double']){
  for(let i=0;i<15;i++)for(let n=0;n<2;n++)cross(i,n,skill);
  check(screen+' all 30 gaps need both colors · '+(skill?skill+' skips a ledge':'basic jump'),true);
 }
 // Try to fly across the missing color from the last solid edge. Give
 // the player a running start and use five frames of coyote time.
 for(const skill of ['','dash','double']){
  box.skill=skill;
  run('nextTrialMove=skill');
  for(let i=0;i<15;i++){
   run('launchTest('+i+');foes=[]');
   const floor=run('L.platforms.filter(t=>t.y===468).sort((a,b)=>a.x-b.x)');
   for(let j=1;j<floor.length;j++){
    const left=floor[j-1],right=floor[j],edge=left.x+left.w;
    if(right.x-edge<900)continue;
    const steps=run('L.platforms.filter(t=>t.x>='+edge+'&&t.x<'+right.x+')');
    for(const ph of [0,1]){
     const from=ph===steps[0].phase?steps[1]:left;
     run(`player=makePlayer(${from.x+from.w-1});player.y=${from.y}-36;player.vx=5.7;player.ground=true;
      phase=${ph};checkpoint=false;deaths=0;keys.add('ArrowRight');for(let t=0;t<5;t++)step()`);
     pulse('Space');tick(skill==='double'?48:24);
     if(skill)pulse(skill==='dash'?'KeyC':'Space');
     run("for(let t=0;t<90&&!deaths;t++)step();keys.clear()");
     assert.equal(run("deaths"),1,'single color shortcut '+i+' '+ph+' '+skill);
    }
   }
  }
  check(screen+' single-color running attempts fall in both phases · '+(skill||'basic'),true);
 }
 run("menu();nextTrialMove='';trialMove=''");
 const initial=run('JSON.stringify(save)');
 verify('campaign locks enforced',"start(14); state==='menu'&&!practice");
 click('start');run('step()');key('KeyT');key('Escape');
 verify('cancel test picker restores live run',"state==='play'&&!practice&&elapsed===1");
 click('pause');click('admin');
 verify('pause opens picker',"state==='testing'");
 check(screen+' all shortcuts available',buttons.filter(b=>'test' in b.dataset).length===15&&buttons.filter(b=>'boss' in b.dataset).length===5);
 verify('invalid targets rejected',"for(const i of [-1,15,NaN,null,1.4,'1'])launchTest(i);launchTest(0,true);state==='testing'&&!practice");
 for(let i=0;i<15;i++){
  click('test',i);
  assert.ok(run("idx==="+i+"&&practice&&!bossOnly&&!boss&&cam===0&&runGuns.length===7&&!dashUnlocked()&&!doubleUnlocked()"));
  run('for(let j=0;j<50;j++)step()');
  if(!i){snap('bridge');key('KeyX');run('step()');snap('switch')}
  assert.ok(run("L.spikes.every(s=>{player.x=s.x+4;player.y=s.y-20;player.inv=60;let old=deaths;step();return deaths===old+1})"));
  run('player.x=L.exit;player.y=432;if(L.boss){beginBoss();boss.done=true}step()');
  assert.equal(run('state'),'tested');
  if(i===0){click('advance');assert.equal(run('idx'),1)}
  key('KeyT');
 }
 check(screen+' 15 stage starts, skills, lethal spikes and finishes',true);
 for(let i=2;i<15;i+=3){
  click('boss',i);
  assert.ok(run("practice&&bossOnly&&bossCheckpoint&&boss.hp===boss.max&&idx==="+i+"&&cam===L.arena&&player.x===L.arena+70&&!foes.length"));
  if(mobile){
   const q=controls.find(b=>b.dataset.key==='KeyQ');
   q.pointerdown({pointerId:1,preventDefault(){}});q.pointerup({pointerId:1});run('step()');
  }else{key('KeyQ');run('step()')}
  assert.equal(run('weapon'),(i+1)/3);
  run('die()');assert.ok(run('deaths===1&&boss.t===0&&player.x===L.arena+70'));
  key('KeyR');assert.ok(run('bossOnly&&boss.t===0&&deaths===0'));
  click('pause');click('restart');assert.ok(run('bossOnly&&boss.t===0'));
  run('for(let j=0;j<55;j++)step()');snap('warning'+i);
  run('for(let j=0;j<40;j++)step();noticeTime=0');snap('attack'+i);
  run(`boss.t=L.chapter?70:120;shots=[];function heavy(ph){
   const b=bossBody();shots=[{x:b.x-4,y:b.y+35,vx:8,vy:0,life:5,dmg:100,color:'#fff',phase:ph}];combat()
  }heavy(1)`);
  verify('pink cannot damage blue core '+i,'boss.hp===boss.max');
  run('heavy(0);heavy(0)');
  verify('large hits cannot bypass color change '+i,'boss.hp===boss.max/2&&!boss.wreck');
  run('phase=1;heavy(0)');
  verify('in-flight shots retain their original phase '+i,'boss.hp===boss.max/2&&!boss.wreck');
  run('heavy(1)');
  assert.ok(run("state==='play'&&boss.wreck&&!boss.done&&!boss.shots.length&&!hostile.length&&!shots.length"));
  const stopped=run('elapsed'),hp=run('player.hp');
  click('pause');run('step()');assert.equal(run('boss.wreck.age'),0);click('resume');
  const duration=mobile?32:108;
  for(let t=1;t<duration;t++){
   run('step()');
   if([8,24,44,55,76,103].includes(t))snap('wreck'+i+'-'+t);
   if(mobile)assert.equal(run('shake'),0);
  }
  assert.ok(run("state==='play'&&!boss.done"));
  run('step()');assert.equal(run('elapsed'),stopped);assert.equal(run('player.hp'),hp);
  verify('timed crash, pause, clock and health vs '+run('L.boss'),"boss.done&&state==='tested'");
  click('retry');assert.ok(run('bossOnly&&boss.hp===boss.max'));
  run('boss.done=true;step()');
  if(i<14){click('advance');assert.ok(run('bossOnly&&idx==='+ (i+3)))}
  key('KeyT');
 }
 check(screen+' 5 arenas, weapons, respawns, restarts, wins, retries and next boss',true);
 // Exercise both phase directions and the single-charge rule, with no writes to the campaign.
 click('boss',8);
 run(`function aimedOrb(ph,wait=0){
  boss.shots=[{kind:'orb',ph,x:player.x+13,y:player.y+18,r:13,vx:0,vy:0,wait,life:100}];
  bossStep();
 }
 function shoot(open,n=1){
  boss.t=open?120:8;
  const r=bossBody();
  shots=Array.from({length:n},()=>({x:r.x-2,y:r.y+28,vx:10,vy:0,life:9,dmg:1,color:'#fff',phase}));
  combat();
 }`);
 for(const ph of [0,1]){
  run("retryRun();phase="+ph+";player.inv=0;aimedOrb(phase)");
  verify('matching orb damages phase '+ph,'player.hp===2&&!boss.charge');
  run('player.inv=0;aimedOrb(1-phase,4)');
  verify('orb telegraph grants nothing in phase '+ph,'player.hp===2&&!boss.charge');
  run('aimedOrb(1-phase);aimedOrb(1-phase)');
  verify('opposite orbs cap at +3 in phase '+ph,'boss.charge===3&&player.hp===2&&!boss.shots.length');
  run('shoot(false);phase=1-phase;cycleGun()');
  verify('armor, phase and weapon switches preserve charge '+ph,'boss.charge===3&&boss.hp===boss.max');
  run('phase=0;shoot(true,3)');
  verify('one bonus per hit even with three pellets '+ph,'boss.hp===boss.max-6&&boss.charge===0&&boss.flash>0');
  run('aimedOrb(1-phase);die()');
  verify('death resets charge '+ph,'boss.charge===0&&player.hp===3');
 }
 run("retryRun();boss.shots=[{kind:'column',ph:1-phase,x:player.x+13,y:140,r:43,wait:0,life:20}];player.inv=0;bossStep()");
 verify('opposite beams give no charge','!boss.charge&&player.hp===3');
 run('phase=1-phase;bossStep()');
 verify('matching beams hurt','player.hp===2&&!boss.charge');
 run('retryRun();boss.hp=1;phase=1;shoot(true);step()');
 key('KeyR');
 verify('arena restart cancels wreck',"state==='play'&&!boss.wreck&&boss.hp===boss.max");
 key('KeyT');
 click('test',2);
 run('player.x=L.arena+70;step();boss.hp=1;phase=1;shoot(true);player.x=L.exit;player.y=432;step()');
 verify('campaign stage exit held during crash',"!boss.done&&!!boss.wreck&&state==='play'");
 run('while(!boss.done&&boss.wreck.age<120)step()');
 verify('stage waits for exit after crash',"boss.done&&state==='play'");
 run('step()');
 verify('exit completes stage after crash',"state==='tested'");
 key('KeyT');
 // Beat each boss from its normal health with unmodified weapon damage and physics.
 // Scripted movement uses jump and directional input, without modifying weapon damage.
 run(`function fight(tough,n,gun=5,move=true,hp=3){
 trialHard=tough;launchTest(n,true);
 weapon=gun;keys.add('KeyZ');player.hp=hp;
 let hits=[],target=null;
 const ax=L.arena;
 for(let f=0;f<4500&&state==='play'&&!deaths;f++){
  const p=player,b=boss,X=p.x-ax;
  if(move&&!b.wreck){
   if(n===14&&tough){if(X<160)keys.add('ArrowRight');else keys.delete('ArrowRight')}
   if(n===8){
    if(b.t%92===13)target=[180,302,60][Math.floor(b.t/92)%3];
    keys.delete('ArrowRight');keys.delete('ArrowLeft');
    if(target&&Math.abs(X-target)>11)keys.add(X<target?'ArrowRight':'ArrowLeft');
    else{target=null;if(p.face<0)keys.add('ArrowRight')}
   }
   for(const q of b.shots){
    if(q.kind==='saw'&&q.wait<5&&Math.abs(q.x-p.x-13)<104&&p.ground)pressed.add('Space');
    if(q.kind==='root'&&q.wait===10&&Math.abs(q.x-p.x-13)<48&&p.ground)pressed.add('Space');
   }
  }
  const threats=b.shots.filter(q=>!q.wait&&q.ph>=0&&bossAttackHits({...q,x:q.x+(q.vx||0),y:q.y+(q.vy||0)},p));
  if(threats.length?threats.some(q=>q.ph===phase):phase!==corePhase())pressed.add('KeyX');
  const before=p.hp;
  step();
  if(p.hp<before)hits.push([f,p.hp,Math.round(X)]);
 }
 return [boss.done,deaths,boss.hp,elapsed,hits];
}
`);
 for(const tough of [false,true])for(const i of [2,5,8,11,14]){
  const win=run('fight('+tough+','+i+')');
  check(screen+' live '+(tough?'hard ':'normal ')+run('L.boss')+' win with basic movement and 3 HP',win[0]&&win[1]===0&&win[2]===0);
 }
 for(let w=0;w<7;w++){
  const result=run('fight(false,8,'+w+',false,5)');
  check(screen+' camping with 5 HP fails vs Archivist, gun '+w,!result[0]&&result[1]===1);
 }
 key('KeyT');
 click('leave');
 check(screen+' campaign unchanged, zero practice writes',initial===run('JSON.stringify(save)')&&!writes.length);
 verify('campaign still locked after practice',"start(14);state==='menu'&&!practice&&!bossOnly");
 click('start');verify('campaign loadout restored','weapon===save.gun&&runGuns.length===save.guns.length');
 verify('seven guns fire horizontally both directions',`(()=>{for(let w=0;w<7;w++)for(let d of [-1,1]){start(0);weapon=w;player.face=d;player.x=100;keys.add('KeyZ');combat();if(!shots.length||shots.some(q=>q.vy!==0||Math.sign(q.vx)!==d))return false}return true})()`);
 run('start(0);die();finish()');seeded=writes.at(-1);
 check(screen+' normal saving resumes',writes.length===2&&JSON.parse(seeded).open===2);
 // Start with a synthetic campaign and check that boss rewards still require the exit.
 run('save=fresh()');
 for(let i=0;i<15;i++){
  run('start('+i+')');
  if(i%3!==2){run('finish()'); continue}
  const before=writes.length;
  run('player.x=L.arena+70;step();boss.hp=1;phase=1;shoot(true);for(let n=0;n<120&&!boss.done;n++)step()');
  assert.ok(run("boss.done&&state==='play'&&!save.records[idx].clear&&!practice"));
  assert.equal(writes.length,before);
  run('player.x=L.exit;player.y=432;step()');
  check(screen+' campaign exit banks '+run('L.boss')+' once',writes.length===before+1&&JSON.parse(writes.at(-1)).records[i].clear);
 }
 // Simulate ordinary input on a fresh save. No warps or movement upgrades on the route.
 const left='ArrowLeft',right='ArrowRight';
 const send=(k,held,id)=>mobile?point(k,held?'pointerdown':'pointerup',id):
   events[held?'keydown':'keyup']({code:k,target:{tagName:'CANVAS'},preventDefault(){}});
 const press=k=>{send(k,true,52);send(k,false,52)};
 function travel(){
  run('for(let t=0;t<20;t++)step()');
  press('KeyX');run('step()');send(left,true,41);press('Space');
  run('for(let i=0;i<64&&!sideTrip;i++)step()');send(left,false,41);
  assert.ok(run('!!sideTrip&&L===passage&&!dashUnlocked()&&!doubleUnlocked()'));
  run('for(let i=0;i<20;i++)step()');send(right,true,41);
  const marks=[170,420,680,1020,1360,1620,1890,2215];
  let n=0;
  for(let t=0;t<500&&run("state==='play'");t++){
   const [x,ground]=run('[player.x,player.ground]');
   if(ground&&x>=marks[n]){
    if(n===2||n===6)press('KeyX');
    press('Space');n++;
   }
   run('step()');
  }
  send(right,false,41);
  assert.ok(n===8&&run("state==='shop'&&deaths===0&&checkpoint"));
 }
 run("save=fresh();menu();start(0);for(let t=0;t<25;t++)step();keys.add('ArrowLeft');pressed.add('Space');for(let t=0;t<60;t++)step()");
 verify('normal blue jump stays in bounds','player.x===0&&!sideTrip');
 run('menu();launchTest(0)');
 const beforeMarket=writes.length;
 travel();run("purchase('armor')");
 check(screen+' practice reaches Rook but never banks discovery or purchases',writes.length===beforeMarket&&run('!save.armor&&!save.market'));
 click('leaveShop');run('menu()');click('start');
 travel();
 verify('all eight secret jumps, discovery, no stage skip',"save.market&&save.ach.includes('rook')&&!save.records[0].clear&&save.open===1");
 run("purchase('copper');purchase('armor')");
 verify('empty wallet blocks purchases','!save.copper&&!save.armor&&credits()===0');
 click('leaveShop');
 verify('returns safely to stage 1-1','!sideTrip&&L===levels[0]&&state==="play"&&player.x===65');
 run('coins=new Set(L.coins.map((_,i)=>i));finish()');
 verify('first clear credits saved shards','credits()===24');
 run('start(0);coins=new Set(L.coins.map((_,i)=>i));finish()');
 verify('repeat clear cannot duplicate credits','credits()===24');
 run("for(const i of [1,2]){start(i);coins=new Set(L.coins.map((_,n)=>n));finish()}menu()");
 click('market');click('buy-copper');
 run("purchase('copper');purchase('armor');purchase('__proto__')");
 verify('withdraw once, preserve all original shards and refuse overdraft','credits()===22&&shardTotal()===72&&save.copper&&save.gun===6&&save.guns.includes(6)&&!save.armor');
 click('leaveShop');click('start');
 verify('Copperhead automatically equipped after leaving shop','weapon===6');
 run("for(const i of [3,4,5]){start(i);coins=new Set(L.coins.map((_,n)=>n));finish()}menu()");
 verify('two fully collected chapters can fund both items','shardTotal()===160&&credits()===110');
 click('market');
 const oldWrite=box.localStorage.setItem;
 box.localStorage.setItem=()=>{throw Error('storage disabled')};click('buy-armor');
 verify('failed purchase rolls back','!save.armor&&credits()===shardTotal()-50');
 box.localStorage.setItem=oldWrite;click('buy-armor');
 box.rawSave=writes.at(-1);
 run('save=normalizeSave(JSON.parse(rawSave));checkAchievements()');
 verify('both upgrades survive a reload','save.market&&save.copper&&save.gun===6&&save.guns.includes(6)&&save.armor&&maxHP()===5&&credits()===shardTotal()-150&&skins[4][4]()');
 run("menu();start(0);player.hp=1;player.x=L.cp-13;player.y=432;step()");
 verify('checkpoint fills five HP','checkpoint&&player.hp===5');
 run("die()");
 verify('respawn fills five HP','player.hp===5');
 run("start(2);player.hp=1;player.x=L.arena+70;step()");
 verify('boss starts with five HP','bossCheckpoint&&player.hp===5');
 verify('legacy save automatically earns credits',`(()=>{const d=JSON.parse(rawSave);delete d.market;delete d.copper;delete d.armor;const old=normalizeSave(d);return credits(old)===shardTotal()&&!old.guns.includes(6)&&!old.market})()`);
 verify('forged balances and unfunded flags ignored',`(()=>{const d=fresh();Object.assign(d,{market:true,copper:true,armor:true,gun:6,guns:[0,6],credits:999});const v=normalizeSave(d);return !v.copper&&!v.armor&&!v.guns.includes(6)&&credits(v)===0})()`);
 run("menu()");click('relicBook');click('back');
 verify('all relics named and menu accessible',"state==='menu'&&new Set(relicNames).size===15");
 // A wallet consists only of distinct shards actually banked on cleared stages.
 run(`function wallet(n){
  const d=fresh();d.market=true;
  for(let i=0;n>0&&i<levels.length;i++){
   const r=d.records[i];r.clear=true;
   r.shards=Array.from({length:Math.min(levels[i].coins.length,n)},(_,j)=>j);
   n-=r.shards.length;
  }
  return d;
 }
 function oldWallet(n,copper,armor){
  const d=wallet(n);delete d.paid;d.copper=copper;d.armor=armor;
  if(copper){d.gun=6;d.guns.push(6)}
  return normalizeSave(d);
 }
 function reloadWallet(){save=normalizeSave(JSON.parse(JSON.stringify(save)))}`);
 verify('chapter three has 243 shards and 65% funds both items',`levels.slice(0,9).reduce((n,l)=>n+l.coins.length,0)===243&&Math.floor(243*.65)>=prices.copper+prices.armor`);
 for(const [id,cost] of [['copper',50],['armor',100]]){
  run(`save=normalizeSave(wallet(${cost-1}));shop();purchase('${id}')`);
  check(screen+' '+id+' blocked one credit short',document.getElementById('buy-'+id).disabled&&run(`!save.${id}&&credits()===${cost-1}`));
  run(`save=normalizeSave(wallet(${cost}));shop()`);click('buy-'+id);
  verify(id+' exact price and reload',`reloadWallet();save.${id}&&save.paid.${id}===${cost}&&credits()===0`);
 }
 run('save=oldWallet(60,true,true);reloadWallet()');
 verify('0.4.9 purchases keep both items and original change','credits()===6&&save.gun===6&&save.guns.includes(6)&&maxHP()===5');
 run('save=oldWallet(118,true,false);shop()');click('buy-armor');
 verify('old gun and new suit charge 118','reloadWallet();credits()===0&&save.copper&&save.armor');
 run('save=oldWallet(86,false,true);shop()');click('buy-copper');
 verify('old suit and new gun charge 86','reloadWallet();credits()===0&&save.copper&&save.armor');
 run("save=normalizeSave(wallet(150));shop()");click('buy-armor');click('buy-copper');
 verify('suit first still totals 150','reloadWallet();credits()===0&&save.copper&&save.armor');
 verify('reject unsupported prices, negative amounts and invalid receipts',`[null,true,{},[],{copper:-1,armor:'36'},{copper:1,armor:2}].every(paid=>{
  const d=normalizeSave({...wallet(160),paid,copper:true,armor:true});return !d.copper&&!d.armor&&credits(d)===160;
 })`);
 // Movement gear is a single slot with one receipt. Exercise both purchase orders.
 verify('clearing every stage no longer grants free gear', "save=normalizeSave(wallet(TOTAL));!doubleUnlocked()&&!dashUnlocked()&&credits()===TOTAL");
 run("save=normalizeSave(wallet(29));shop();fitMove('double');fitMove('dash')");
 check(screen+' both movement choices blocked at 29',document.getElementById('buy-double').disabled&&document.getElementById('buy-dash').disabled&&run("!save.move&&credits()===29"));
 for(const move of ['dash','double']){
  const alt=move==='dash'?'double':'dash';
  run("save=normalizeSave(wallet(30));shop();fitMove('other')");
  const storeOK=box.localStorage.setItem;
  box.localStorage.setItem=()=>{throw Error('storage disabled')};click('buy-'+move);
  verify(move+' failed first purchase rolls back',"!save.move&&credits()===30");
  box.localStorage.setItem=storeOK;click('buy-'+move);
  box.justSaved=writes.at(-1);
  verify(move+' exact price and saved selection',`save=normalizeSave(JSON.parse(justSaved));save.move==='${move}'&&save.paid.move===30&&credits()===0&&dashUnlocked()!==doubleUnlocked()`);
  const countWrites=writes.length;
  run("fitMove('"+move+"')");
  check(screen+' '+move+' ignores repeat buy',writes.length===countWrites&&document.getElementById('buy-'+move).disabled);
  click('leaveShop');run("start(0);for(let t=0;t<10;t++)step()");
  if(mobile)verify(move+' correct mobile controls',`!!geometry.boxes.KeyC===${move==='dash'}`);
  pulse('Space');run("for(let t=0;t<15;t++)step()");pulse('Space');run("step()");
  verify(move+' respects air jump',`player.jumps===${move==='dash'?1:2}`);
  if(!mobile||move==='dash')pulse('KeyC');else key('KeyC');
  run('step()');
  verify(move+' respects dash',`!!player.dash===${move==='dash'}`);
  run("menu()");click('market');
  box.localStorage.setItem=()=>{throw Error('storage disabled')};click('buy-'+alt);
  verify(move+' retained if swap cannot save',`save.move==='${move}'&&credits()===0`);
  box.localStorage.setItem=storeOK;click('buy-'+alt);
  box.justSaved=writes.at(-1);
  verify(move+' free exchange persists',`save=normalizeSave(JSON.parse(justSaved));save.move==='${alt}'&&credits()===0&&dashUnlocked()!==doubleUnlocked()`);
 }
 run('save=normalizeSave(wallet(180));shop()');click('buy-dash');click('buy-armor');click('buy-copper');click('buy-double');
 verify('180 CR covers full selection','reloadWallet();save.copper&&save.armor&&doubleUnlocked()&&!dashUnlocked()&&credits()===0');
 verify('invalid gear and invalid payment removed',`[ ['dash',-1],['double',0],['double',33],['both',30],[['dash'],30],['__proto__',30] ].every(([move,m])=>{
   const d=normalizeSave({...wallet(34),paid:{move:m},move});return !d.move&&credits(d)===34;
 })`);
 verify('migrate earned skills from older campaign saves',`[0,72,160].every((n,i)=>{
  const d=wallet(n);delete d.move;delete d.paid.move;d.market=false;
  const s=normalizeSave(normalizeSave(d));return s.move===['','dash','double'][i]&&credits(s)===n;
 })`);
 run("menu();nextTrialMove=''");click('admin');click('trialSkill');click('test',1);
 verify('practice selector tests dash independently',"practice&&dashUnlocked()&&!doubleUnlocked()");
 key('KeyT');click('trialSkill');click('keep');
 verify('resuming a run preserves its original loadout',"dashUnlocked()&&!doubleUnlocked()");
 key('KeyT');click('boss',2);
 verify('practice selector tests double jump independently',"practice&&doubleUnlocked()&&!dashUnlocked()");
 run("menu();save=normalizeSave(wallet(50));launchTest(0);enterPassage();shop(true);fitMove('dash')");
 verify('practice cannot spend on gear',"credits()===50&&!save.move");
 // Play 1-1 in one continuous run. The only commands are move, fire, jump and phase.
 run("menu();save=fresh();menu()");click('start');
 input('ArrowRight',true,1);if(!mobile)input('KeyZ',true,2);
 const route=[[495,"j"],[760,"j"],[1020,"j"],[1100,"x"],[1310,"j"],[1590,"j"],[2140,"j"],[2634,"j"],[2874,"j"],[3304,"j"],[3549,"j"],[3664,"x"],[4125,"j"],[4390,"j"],[4650,"j"],[4730,"x"],[4940,"j"],[5220,"j"]];
 for(let frame=0;frame<1250&&run("state==='play'");frame++){
  if(route.length&&run('player.x')>=route[0][0])pulse(route.shift()[1]==='j'?'Space':'KeyX');
  run('step()');
 }
 input('ArrowRight',false,1);if(!mobile)input('KeyZ',false,2);
 verify('1-1 live route from spawn to exit without movement gear',"state==='complete'&&!deaths&&!equipped()&&save.records[0].clear&&save.open===2&&save.guns.includes(1)&&credits()>=10");
 // Menu destinations and shop return paths with keyboard and touch profiles.
 const btn=id=>document.getElementById(id);
 const pauseGame=()=>mobile?point('Escape','pointerdown',88):key('Escape');
 check(screen+' clear screen explains locked shop',btn('openShop').disabled&&markup.includes('Find Rook in 1-1'));
 click('mainMenu');
 verify('clear screen Main Menu returns immediately',"state==='menu'");
 click('start');pauseGame();
 check(screen+' pause screen explains locked shop',btn('openShop').disabled&&markup.includes('Find Rook in 1-1'));
 btn('openShop').onclick();
 verify('shop shortcut requires prior discovery',"state==='paused'&&!save.market");
 click('mainMenu');
 verify('mid-stage exit asks before abandoning a run',"state==='leaving'");
 key('Escape');click('resume');
 verify('cancel exit and resume',"state==='play'&&idx===1");
 click('menu');click('quitRun');
 verify('header exit follows same warning',"state==='menu'&&save.open===2");
 run("save=normalizeSave(wallet(180));start(0);player.hp=2;player.x=222;phase=1;elapsed=190;coins.add(0);checkpoint=true;runKills=3");
 pauseGame();click('openShop');
 verify('shop return is pause',"state==='shop'&&shopReturn==='paused'");
 click('buy-armor');click('buy-copper');click('buy-dash');
 run("for(let t=0;t<80;t++)step()");
 click('menu');click('stay');
 check(screen+' cancel exit from garage retains destination',run("state==='shop'")&&markup.includes('Back to pause'));
 click('leaveShop');
 verify('shop preserves run and equips purchases',"state==='paused'&&player.x===222&&player.hp===4&&phase===1&&elapsed===190&&coins.has(0)&&checkpoint&&runKills===3&&weapon===6&&runGuns.includes(6)&&credits()===0&&dashUnlocked()");
 click('resume');
 verify('resume after shop includes correct dash control',"state==='play'&&(!touchMode||!!geometry.boxes.KeyC)");
 run("player.y=280;player.ground=false;player.jumps=1;player.dashReady=false");
 pauseGame();click('openShop');click('buy-double');key('Escape');
 verify('Escape backs out to pause and a swap cannot stack aerial skills',"state==='paused'&&doubleUnlocked()&&player.jumps===2&&!player.dashReady");
 click('resume');pulse('Space');run('step()');
 verify('used air action still spent after resume',"player.vy>=0&&(!touchMode||!geometry.boxes.KeyC)");
 pauseGame();click('mainMenu');click('quitRun');
 verify('Main Menu preserves paid upgrades without banking the run',"state==='menu'&&save.copper&&save.armor&&save.kills===0&&credits()===0");
 run("save=normalizeSave(wallet(48));start(2);player.x=L.arena+70;step();boss.hp=13;boss.t=29;boss.charge=3");
 pauseGame();click('openShop');tick(55);click('leaveShop');click('resume');
 verify('boss fight resumes with same charge, clock and health',"state==='play'&&boss.hp===13&&boss.t===29&&boss.charge===3");
 run("start(2);coins=new Set([0,1,2]);runKills=2;finish()");
 check(screen+' new credits available on results',markup.includes('+3 CR · 51 available'));
 const doneWrites=writes.length;
 click('openShop');click('buy-copper');click('leaveShop');
 check(screen+' results retained and wallet updated',run("state==='complete'&&credits()===1&&save.kills===2")&&markup.includes('+3 CR · 1 available'));
 click('openShop');key('Escape');
 check(screen+' reopening results never re-awards credit or kills',writes.length===doneWrites+1&&run("state==='complete'&&save.kills===2&&credits()===1&&save.records[2].clear"));
 click('next');
 verify('next stage uses newly purchased gear',"state==='play'&&idx===3&&weapon===6");
 run('finish()');click('openShop');click('leaveShop');click('replay');
 verify('replay after results shop keeps the selected stage',"state==='play'&&idx===3&&weapon===6");
 run("save=normalizeSave(wallet(TOTAL));start(14);finish()");
 click('openShop');click('leaveShop');
 check(screen+' final screen has shop, replay and Main Menu without a next stage',!btn('next')&&btn('replay')&&btn('mainMenu')&&btn('openShop'));
 click('mainMenu');click('market');click('leaveShop');
 verify('normal garage still returns to Chapters',"state==='menu'");
 run('start(0);enterPassage();player.x=1302;elapsed=119');
 pauseGame();click('openShop');click('leaveShop');click('resume');
 verify('pause in Cinder Row keeps rooftop position',"state==='play'&&!!sideTrip&&player.x===1302&&elapsed===119");
 run('shop(true)');click('menu');key('Escape');click('leaveShop');
 verify('visiting Rook in person still returns to stage 1-1',"state==='play'&&!sideTrip&&L===levels[0]");
 run('launchTest(0)');pauseGame();
 check(screen+' practice shortcut disabled even after discovery',btn('openShop').disabled&&markup.includes('Practice only'));
 click('mainMenu');
 verify('practice shortcut restores main menu',"state==='menu'&&!practice");
 // Hard is unlocked per chapter. Old saves are upgraded without clearing records.
 run("save=fresh();menu()");
 check(screen+' hard locked at start',btn('hardMode').disabled&&btn('stage1').disabled&&btn('stage2').disabled);
 verify('no hard entry by calling start early',"start(0,false,true);state==='menu'&&!hard");
 verify('reject orphaned or malformed Hard records',`(()=>{
  const a=fresh();a.hard=a.hard.map(()=>({clear:true,time:7}));if(normalizeSave(a).hard.some(r=>r.clear))return false;
  a.records.slice(0,6).forEach(r=>r.clear=true);a.hard[0]={clear:'true'};a.hard[3].time=-4;a.hard[4]=null;
  const h=normalizeSave(a).hard;
  return h.filter(r=>r.clear).length===1&&h[3].clear&&h[3].time===null
 })()`);
 for(let ch=0;ch<5;ch++){
  run(`{const old=fresh();delete old.hard;old.records.slice(0,${ch*3+3}).forEach(r=>r.clear=true);save=normalizeSave(old);menu()}`);
  click('ch'+ch);
  check(screen+' old chapter '+(ch+1)+' unlock',!btn('hardMode').disabled&&run(`unlocked(${ch})&&!unlocked(${ch+1})&&!save.hard.some(h=>h.clear)`));
  click('hardMode');
  check(screen+' hard starts with first stage only '+ch,run("pickHard")&&!btn('stage'+(ch*3)).disabled&&btn('stage'+(ch*3+1)).disabled);
  click('armory');click('back');
  verify('return from loadout preserves mode '+ch,'pickHard&&selectedChapter==='+ch);
 }
 run('save=fresh();menu()');
 // Isolate progression by ending each run at its exit. Full combat is exercised separately.
 for(let c=0;c<5;c++){
  const base=3*c;
  click('start');
  for(let j=0;j<3;j++){
   assert.ok(run('idx==='+ (base+j)+'&&!hard'));
   run("coins.add(0);elapsed=480;finish()");
   if(j<2)click('next');
  }
  click('tryHard');
  verify('normal boss exposes chapter challenge '+c,'pickHard&&selectedChapter==='+c);
  const old=run('JSON.stringify(save.records)'),wallet=run('credits()'),open=run('save.open');
  run("start("+(base+1)+",false,true)");
  verify('cannot skip unopened Hard stage '+c,"state==='menu'");
  click('start');
  for(let j=0;j<3;j++){
   const i=base+j;
   verify('extra enemies on Hard stage '+i,`hard&&idx===${i}&&foes.length>=L.enemies.length+3&&foes.filter(e=>e.kind==='striker').length===2`);
   click('pause');click('restart');assert.ok(run('hard&&idx==='+i));
   run("coins.add(0);deaths=1;elapsed=620;finish()");
   assert.ok(run('save.hard['+i+'].clear&&save.hard['+i+'].time>10&&!save.hard['+i+'].flawless'));
   if(j<2)click('next');
  }
  check(screen+' chapter '+c+' Hard ends independently',!btn('next')&&run("JSON.stringify(save.records)")===old&&run('save.open')===open&&run('credits()')===wallet);
  box.disk=writes.at(-1);run('save=normalizeSave(JSON.parse(disk));checkAchievements()');
  verify('Hard medal and three clears survive reload '+c,`save.ach.includes("hard${c}")&&save.hard.filter(r=>r.clear).length===${base+3}`);
  click('replay');verify('Hard replay and restart '+c,'hard&&idx==='+ (base+2));
  click('pause');click('mainMenu');click('quitRun');
  click('normalMode');if(c<4)click('ch'+(c+1));
 }
 const writesBefore=writes.length;
 click('admin');click('trialMode');click('boss',8);
 verify('Admin Hard practice', "hard&&practice&&bossOnly&&boss.max===78");
 run('die();retryRun()');
 verify('Hard arena restart and death preserve mode', "hard&&boss.max===78&&boss.t===0");
 key('KeyT');click('trialMode');click('keep');
 verify('pending selection does not change resumed difficulty',"hard&&boss.max===78");
 for(const [ch,t,kind] of [[0,117,'saw'],[1,134,'horizon'],[2,104,'echo'],[3,84,'root'],[4,61,'saw']]){
  const i=3*ch+2;
  run(`trialHard=false;launchTest(${i},true);globalThis.letNormal=boss.max;`);
  run(`trialHard=true;launchTest(${i},true);boss.lastMark=L.arena+310;boss.t=${t-1};step()`);
  verify('increased HP and new warning '+ch,`boss.max===letNormal*1.5&&boss.shots.some(q=>q.kind==='${kind}'&&q.wait>0)`);
  if(ch===4)assert.equal(run('boss.shots.filter(q=>q.kind==="saw").length'),2);
  snap('hazard'+ch);
  run(`{const q=boss.shots.find(q=>q.kind==='${kind}');q.wait=0;player.x=q.x-13;player.y=432;player.inv=0;phase=q.ph===-1?1:q.ph;boss.shots=[q];bossStep()}`);
  verify('live hazard deals damage '+ch,'player.hp===2');
 }
 for(const ph of [0,1]){
  run(`trialHard=false;launchTest(8,true);phase=${ph};player.inv=0;for(let i=0;i<57;i++)step()`);
  verify('amber warning safe '+ph,'player.hp===3&&boss.shots.some(q=>q.kind==="erase")');
  run("step()");
  verify('amber ignores phase '+ph,'player.hp===1&&!boss.charge');
 }
 run("trialHard=true;launchTest(0);foes=foes.filter(e=>e.kind==='striker');globalThis.swoop=foes[0];player.x=swoop.x-82;player.y=432;player.inv=0;swoop.cool=1;combat();globalThis.lock=swoop.path.x;player.x-=50;for(let t=0;t<20;t++)combat()");
 verify('Striker locks in before diving',"swoop.path.t===20&&swoop.path.x===lock&&player.hp===3");
 run('cam=player.x-310;noticeTime=0');snap('striker');
 run('player.x=lock-13;for(let t=0;t<49;t++)combat()');
 verify('dive hits the marked spot','player.hp===2');
 run('for(let t=0;t<60;t++)combat()');
 verify('Striker returns to perch','!swoop.path&&drone(swoop).y===swoop.y');
 run("menu();trialHard=false");
 check(screen+' extra practice runs never write the campaign',writes.length===writesBefore);
 // Painted coordinates and native hit areas share the same layout.
 for(const width of [312,390,540,680,820,960,1114]){
  box.innerHeight=width===820||width===680?390:844;
  run(`paintDeck(document.getElementById("deckArt"),${width},4,false,14,save.records)`);
  const areas=buttons.map(b=>['left','top','width','height'].map(k=>parseFloat(b.style[k])));
  check(screen+' menu hit areas fit without overlaps at '+width,areas.length===17&&areas.every(([x,y,a,b],i)=>
   x>=0&&y>=0&&a>0&&b>0&&x+a<=100.01&&y+b<=100.01&&!areas.slice(i+1).some(([l,t,r,d])=>x<l+r&&l<x+a&&y<t+d&&t<y+b)));
 }
 // A real Hard 1-1 route with both Strikers enabled and no movement upgrade.
 run("save=normalizeSave(wallet(72));menu()");click('ch0');click('hardMode');click('start');
 input('ArrowRight',true,1);if(!mobile)input('KeyZ',true,2);
 const jumps=[[495,"j"],[760,"j"],[1020,"j"],[1100,"x"],[1310,"j"],[1590,"j"],[2140,"j"],[2634,"j"],[2874,"j"],[3304,"j"],[3549,"j"],[3664,"x"],[4125,"j"],[4390,"j"],[4650,"j"],[4730,"x"],[4940,"j"],[5220,"j"]];
 for(let frame=0;frame<1250&&run("state==='play'");frame++){
  if(jumps.length&&run('player.x')>=jumps[0][0])pulse(jumps.shift()[1]==='j'?'Space':'KeyX');
  run('step()');
 }
 input('ArrowRight',false,1);if(!mobile)input('KeyZ',false,2);
 verify('Hard 1-1 end to end, base movement, no bonus for repeat shards',"state==='complete'&&hard&&!deaths&&!equipped()&&save.hard[0].clear&&credits()===72&&stageResult.earnedCR===0");
 // Record the inputs to both shared sprites while still drawing real frames.
 run(`menu();save=normalizeSave(wallet(210));save.records.slice(0,5).forEach(r=>r.relic=true);
 save.guns=[0,1,2,3,5];save.skin=0;save.gun=0;
 const drawnPlayers=[],drawnRobots=[],basePlayerSprite=playerSprite,baseRobotSprite=robotSprite;
 playerSprite=(put,...args)=>{drawnPlayers.push(args);basePlayerSprite(put,...args)};
 robotSprite=(put,...args)=>{drawnRobots.push(args);baseRobotSprite(put,...args)};
 menu()`);
 verify('banner shows starting visor, suit, sidearm and walker', "drawnPlayers.at(-1)[4]===skins[0][1]&&drawnPlayers.at(-1)[5]===COL[0]&&drawnPlayers.at(-1)[6]===0&&drawnRobots.at(-1)[2]==='walker'");
 click('wardrobe');click('skin',3);click('back');click('armory');click('gun',5);click('back');
 verify('banner updates after choosing Amethyst and Void Blaster', "drawnPlayers.at(-1)[4]===skins[3][1]&&drawnPlayers.at(-1)[6]===5");
 click('market');click('buy-copper');click('leaveShop');
 verify('shop equipment updates the banner','drawnPlayers.at(-1)[6]===6');
 run("const fromDeck=drawnPlayers.at(-1);start(0);draw()");
 verify('world uses same idle pose, colors and Copperhead as banner', "drawnPlayers.at(-1)!==fromDeck&&JSON.stringify(drawnPlayers.at(-1).slice(2))===JSON.stringify(fromDeck.slice(2))");
 run('playerSprite=basePlayerSprite;robotSprite=baseRobotSprite;menu()');
}
console.log(passed+' checks passed (Node with simulated page, controls and storage)');
