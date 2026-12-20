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
 let buttons=[];
 function obj(){return {dataset:{},focus(){},classList:{add(){},remove(){}},addEventListener(k,f){this[k]=f},setPointerCapture(){},getBoundingClientRect:()=>({width:960,height:540})}}
 for(const m of builds[0].split('<script>')[0].matchAll(/ id="([^"]+)"/g))ids[m[1]]=obj();
 for(const m of builds[0].matchAll(/<button data-key="([^"]+)"/g)){const b=obj();b.dataset.key=m[1];controls.push(b)}
 ids.game.getContext=()=>world.getContext('2d');
 ids.gameText=text;ids.touchControls.querySelectorAll=()=>controls;
 Object.defineProperty(ids.panel,'innerHTML',{set(html){
  buttons=[];
  for(const m of html.matchAll(/<button\b([^>]*)>/g)){
   const b=obj();buttons.push(b);
   b.disabled=/\bdisabled\b/.test(m[1]);
   for(const a of m[1].matchAll(/(id|data-\w+)="([^"]*)"/g)){
    if(a[1]==='id')b.id=a[2];else b.dataset[a[1].slice(5)]=a[2];
   }
  }
 }});
 ids.panel.querySelectorAll=s=>buttons.filter(b=>s.slice(6,-1) in b.dataset);
 const document={documentElement:obj(),getElementById:k=>ids[k]||buttons.find(b=>b.id===k),querySelector:s=>s==='.game'?ids.game:controls.find(b=>b.dataset.key==='KeyC'),querySelectorAll:()=>[],addEventListener(){}};
 const box={document,matchMedia:query=>({matches:mobile&&query.includes('reduced-motion')}),navigator:{maxTouchPoints:mobile?5:0},requestAnimationFrame(){},localStorage:{getItem:()=>seeded,setItem:(k,v)=>writes.push(v)},addEventListener:(k,fn)=>events[k]=fn};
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
  assert.ok(run("idx==="+i+"&&practice&&!bossOnly&&!boss&&cam===0&&runGuns.length===6&&dashUnlocked()===(L.chapter>=1)&&doubleUnlocked()===(L.chapter>=2)"));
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
  run("boss.t=L.chapter?70:120;{const b=bossBody();shots=[{x:b.x-4,y:b.y+35,vx:8,vy:0,life:5,dmg:100,color:'#fff',phase:0}];step()}");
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
  run('shoot(true,3)');
  verify('one bonus per hit even with three pellets '+ph,'boss.hp===boss.max-6&&boss.charge===0&&boss.flash>0');
  run('aimedOrb(1-phase);die()');
  verify('death resets charge '+ph,'boss.charge===0&&player.hp===3');
 }
 run("retryRun();boss.shots=[{kind:'column',ph:1-phase,x:player.x+13,y:140,r:43,wait:0,life:20}];player.inv=0;bossStep()");
 verify('opposite beams give no charge','!boss.charge&&player.hp===3');
 run('phase=1-phase;bossStep()');
 verify('matching beams hurt','player.hp===2&&!boss.charge');
 run('retryRun();boss.hp=1;shoot(true);step()');
 key('KeyR');
 verify('arena restart cancels wreck',"state==='play'&&!boss.wreck&&boss.hp===boss.max");
 key('KeyT');
 click('test',2);
 run('player.x=L.arena+70;step();boss.hp=1;shoot(true);player.x=L.exit;player.y=432;step()');
 verify('campaign stage exit held during crash',"!boss.done&&!!boss.wreck&&state==='play'");
 run('while(!boss.done&&boss.wreck.age<120)step()');
 verify('stage waits for exit after crash',"boss.done&&state==='play'");
 run('step()');
 verify('exit completes stage after crash',"state==='tested'");
 key('KeyT');
 // Beat each boss from its normal health with unmodified weapon damage and physics.
 // Remain at spawn, hold fire, and phase away from predicted contact on the next step.
 for(const i of [2,5,8,11,14]){
  click('boss',i);
  run(`while(weapon!==5)cycleGun();keys.add('KeyZ');
  for(let f=0;f<2700 && state==='play'&&!deaths;f++){
   if(boss.shots.some(q=>!q.wait&&q.ph===phase&&bossAttackHits({...q,x:q.x+(q.vx||0),y:q.y+(q.vy||0)},player)))pressed.add('KeyX');
   step();
  }`);
  verify('live combat with normal shots vs '+run('L.boss'),"state==='tested'&&boss.done&&boss.hp===0&&deaths===0");
  key('KeyT');
 }
 click('leave');
 check(screen+' campaign unchanged, zero practice writes',initial===run('JSON.stringify(save)')&&!writes.length);
 verify('campaign still locked after practice',"start(14);state==='menu'&&!practice&&!bossOnly");
 click('start');verify('campaign loadout restored','weapon===save.gun&&runGuns.length===save.guns.length');
 verify('six guns fire horizontally both directions',`(()=>{for(let w=0;w<6;w++)for(let d of [-1,1]){start(0);weapon=w;player.face=d;player.x=100;keys.add('KeyZ');combat();if(!shots.length||shots.some(q=>q.vy!==0||Math.sign(q.vx)!==d))return false}return true})()`);
 run('start(0);die();finish()');seeded=writes.at(-1);
 check(screen+' normal saving resumes',writes.length===2&&JSON.parse(seeded).open===2);
 // Start with a synthetic campaign and check that boss rewards still require the exit.
 run('save=fresh()');
 for(let i=0;i<15;i++){
  run('start('+i+')');
  if(i%3!==2){run('finish()'); continue}
  const before=writes.length;
  run('player.x=L.arena+70;step();boss.hp=1;shoot(true);for(let n=0;n<120&&!boss.done;n++)step()');
  assert.ok(run("boss.done&&state==='play'&&!save.records[idx].clear&&!practice"));
  assert.equal(writes.length,before);
  run('player.x=L.exit;player.y=432;step()');
  check(screen+' campaign exit banks '+run('L.boss')+' once',writes.length===before+1&&JSON.parse(writes.at(-1)).records[i].clear);
 }
}
console.log(passed+' checks passed (Node with simulated page, controls and storage)');
