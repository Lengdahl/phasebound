import json, os, random, urllib.request, urllib.error, subprocess, time, sys
from pathlib import Path
http_only="--http-only" in sys.argv
if not http_only:
 from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent; server=subprocess.Popen([sys.executable,str(root/'serve.py'),'--no-browser'],stdout=subprocess.PIPE,stderr=subprocess.STDOUT); print(server.stdout.readline().decode().strip(),flush=True)
results=[]
def check(name,condition):
 if not condition: raise AssertionError(name)
 results.append(name);print('PASS',name,flush=True)
def req(path='/',method='GET',headers=None):
 try:
  with urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8000'+path,method=method,headers=headers or {}),timeout=4) as r:return r.status,r.read(),r.headers
 except urllib.error.HTTPError as e:return e.code,e.read(),e.headers
try:
 for path in ['/','/index.html','/sw.js','/manifest.webmanifest','/icon-192.png','/icon-512.png','/icon-maskable.png']:check('HTTP allow '+path,req(path)[0]==200)
 for path in ['/serve.py','/headers.json','/_headers','/../serve.py','/%2e%2e/serve.py','/index.html?x=1','//serve.py','/public/','/README.txt']:check('HTTP deny '+path,req(path)[0]==404)
 for method in ['POST','PUT','DELETE','PATCH','OPTIONS','TRACE']:check('HTTP method denied '+method,req(method=method)[0]==405)
 check('DNS rebinding host blocked',req(headers={'Host':'evil.example:8000'})[0]==403)
 check('cross-site blocked',req(headers={'Sec-Fetch-Site':'cross-site'})[0]==403)
 check('HEAD body empty',req(method='HEAD')[1]==b'')
 check('security headers',all(k in req()[2] for k in ['Content-Security-Policy','X-Frame-Options','Permissions-Policy','X-Content-Type-Options','Referrer-Policy']))
 if http_only:
  print(len(results),'local HTTP checks passed')
  sys.exit(0)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,chromium_sandbox=os.environ.get('TEST_DISABLE_SANDBOX')!='1')
  ctx=browser.new_context();page=ctx.new_page();errors=[];page.on('pageerror',lambda e: errors.append(str(e)));page.on('console',lambda m: print('CONSOLE',m.text[:200],flush=True) if m.type=='error' else None)
  html=(root/'standalone.html').read_text(encoding='utf-8');page.set_content(html);page.wait_for_selector('#start');check('standalone HTML menu renders (set_content)',page.locator('#start').is_visible())
  check('save rejects wrong record shape',page.evaluate('''()=>{try{normalizeSave({records:Array(15).fill(null)});return false}catch{return true}}'''))
  check('save sanitizes malicious field values',page.evaluate('''()=>{let d=fresh();d.records[0]={clear:true,shards:[0,0,-1,999,'<img onerror=alert(1)>',{}],relic:'yes',flawless:1,time:-10};d.records[2].clear=true;d.open=15;d.guns=[0,5,999,1];d.gun=999;d.skin=999;d.ach=['<script>'];d.kills='100';d.deaths=-1;d.__proto__={bad:1};const c=normalizeSave(d);return JSON.stringify(c.records[0].shards)==='[0]'&&c.open===2&&!c.records[2].clear&&!c.records[0].relic&&!c.records[0].flawless&&c.records[0].time===null&&c.guns.join(',')==='0,1'&&c.gun===0&&c.skin===0&&c.ach.length===0&&c.kills===0&&c.deaths===0&&!c.bad}'''))
  check('1000 fuzzed save objects normalize safely',page.evaluate('''()=>{let v=[null,{},[],true,false,1,-1,NaN,Infinity,'<img src=x onerror=alert(1)>',1e30];for(let i=0;i<1000;i++){let d=fresh(),pick=()=>v[Math.random()*v.length|0];for(let r of d.records){r.clear=pick();r.shards=pick();r.relic=pick();r.flawless=pick();r.time=pick()}for(let k of ['guns','gun','skin','open','ach','kills','deaths'])d[k]=pick();let c=normalizeSave(d);if(c.records.length!==15||!c.records.every(r=>Array.isArray(r.shards))||!c.guns.includes(c.gun)||!Number.isInteger(c.open)||c.open<1||c.open>15)return false}return true}'''))
  check('valid save round trip',page.evaluate('''()=>{let d=fresh();d.records[0]={clear:true,shards:[0,1],relic:true,flawless:true,time:23};d.guns=[0,1];d.gun=1;d.kills=12;let c=normalizeSave(d);return c.open===2&&c.records[0].time===23&&c.records[0].relic&&c.gun===1&&c.kills===12}'''))
  check('stage guard rejects invalid IDs',page.evaluate('''()=>{for(const n of [-1,NaN,Infinity,1.5,'0',15,2])start(n);return state==='menu'}'''))
  check('CSP blocks injected inline script',page.evaluate('''()=>{window.__x=0;let s=document.createElement('script');s.textContent='window.__x=1';document.head.append(s);return window.__x===0}'''))
  check('CSP blocks network fetch with policy violation',page.evaluate('''async()=>{let violation=new Promise(resolve=>{document.addEventListener('securitypolicyviolation',e=>{if(e.effectiveDirective==='connect-src')resolve(true)});setTimeout(()=>resolve(false),1000)});try{await fetch('https://example.invalid/phasebound-test')}catch{}return await violation}'''))
  check('CSP blocks inline event handler',page.evaluate('''()=>{let b=document.createElement('button');window.__handler=0;b.setAttribute('onclick','window.__handler=1');document.body.append(b);b.click();b.remove();return window.__handler===0}'''))
  check('CSP blocks unauthorized CSS',page.evaluate('''()=>{let e=document.createElement('div');e.setAttribute('style','display:none');document.body.append(e);let result=getComputedStyle(e).display!=='none';e.remove();return result}'''))
  # actual UI and persistence
  page.locator('#start').click();page.keyboard.down('d');page.wait_for_timeout(300);page.keyboard.up('d');check('keyboard moves player',page.evaluate('player.x>65'))
  check('all six gun trajectories both directions',page.evaluate('''()=>{for(let w=0;w<6;w++)for(let d of [-1,1]){start(0);weapon=w;player.face=d;player.x=100;keys.add('KeyZ');combat();if(!shots.length||shots.some(q=>q.vy!==0||Math.sign(q.vx)!==d))return false;}return true}'''))
  check('all 15 stages lethal spikes while invulnerable',page.evaluate('''()=>{save.open=15;for(let i=0;i<15;i++){start(i);for(let s of L.spikes){player.x=s.x+4;player.y=s.y-20;player.inv=60;let old=deaths;step();if(deaths!==old+1)return false;}}return true}'''))
  check('five bosses accept weapon damage and complete',page.evaluate('''()=>{for(let i of [2,5,8,11,14]){start(i);player.x=L.arena+70;beginBoss();boss.t=L.chapter?70:120;const b=bossBody();shots=[{x:b.x-4,y:b.y+35,vx:8,vy:0,life:5,dmg:100,color:'#fff',phase:0}];combat();if(!boss.wreck||boss.done)return false;for(let j=0;j<120&&!boss.done;j++)step();if(!boss.done)return false;player.x=L.exit;player.y=432;step();if(state!=='complete'||!save.records[i].clear)return false;}return true}'''))
  check('first boss neutral attacks both phases',page.evaluate('''()=>{start(2);player.x=L.arena+70;beginBoss();for(let ph of [0,1]){phase=ph;player.inv=0;player.hp=3;boss.shots=[{kind:'bolt',x:player.x+13,y:player.y+18,vx:0,vy:0,life:30,wait:0,ph:-1,r:8}];bossStep();if(player.hp!==2)return false;}return true}'''))
  for raw,label in [('{broken','corrupted save'),('x'*70000,'oversized save')]:
   p=ctx.new_page();p.evaluate("raw=>Object.defineProperty(window,'localStorage',{value:{getItem:()=>raw,setItem:()=>{}}})",raw);p.set_content(html);p.wait_for_selector('#start');check(label+' recovers with visible warning',p.locator('#saveStatus').inner_text().startswith('Save unavailable'));p.close()
  check('no unexpected page exceptions',not errors)
  ctx.close();mobile=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=3);p=mobile.new_page();p.set_content(html);p.locator('#start').tap();check('mobile controls visible',p.locator('#touchControls').is_visible());p.locator('[data-key=KeyZ]').tap();p.wait_for_timeout(100);check('mobile shoot input',p.evaluate('fireWait>0||shots.length>0'));mobile.close()
  # Inspect the test menu on a clean page with observable storage.
  for width,height,touch in [(1200,800,False),(390,844,True),(844,390,True)]:
   ui=browser.new_context(viewport={'width':width,'height':height},has_touch=touch,is_mobile=touch)
   tab=ui.new_page()
   tab.on('pageerror',lambda e: errors.append(str(e)))
   tab.evaluate("()=>{window.writes=[];Object.defineProperty(window,'localStorage',{value:{getItem:()=>null,setItem:(k,v)=>writes.push(v)}})}")
   tab.set_content(html)
   def activate(selector):
    loc=tab.locator(selector)
    if touch:loc.tap(timeout=3000)
    else:loc.click(timeout=3000)
   activate('#admin')
   check(f'{width}px picker layout',tab.evaluate("state==='testing'&&panel.scrollWidth<=panel.clientWidth+1&&overlay.scrollWidth<=overlay.clientWidth+1"))
   activate('[data-boss="14"]')
   check(f'{width}px direct boss',tab.evaluate("bossOnly&&boss&&bossCheckpoint&&idx===14"))
   activate('#pause')
   activate('#restart')
   check(f'{width}px boss restart',tab.evaluate("bossOnly&&state==='play'&&boss.t<100"))
   tab.evaluate("die()")
   activate('#pause')
   activate('#admin')
   activate('[data-test="8"]')
   tab.evaluate("finish()")
   activate('#leave')
   check(f'{width}px campaign intact',tab.evaluate("!practice&&save.open===1&&save.deaths===0&&writes.length===0&&state==='menu'"))
   ui.close()
  check('test picker without page exceptions',not errors)
  file=browser.new_page();file.set_content(html);file.wait_for_selector('#start');check('fresh standalone HTML renders',file.locator('#start').is_visible());browser.close()
finally:
 server.terminate();server.wait(timeout=5);(root/('http-test-results.txt' if http_only else 'test-results.txt')).write_text('\n'.join(results)+f'\n{len(results)} checks passed (see process exit status for complete run).\n')
