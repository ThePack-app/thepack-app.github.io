// Loopback-only browser-engine smoke: real registration, simulated installed mode, no real push or accounts.
const {chromium,firefox,webkit}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..');
const files={'notify-sw.js':'application/javascript','pack-install-guide.js':'application/javascript','manifest.webmanifest':'application/manifest+json','genesis-192.png':'image/png','genesis-512.png':'image/png','genesis-icon.svg':'image/svg+xml','genesis-badge.png':'image/png','same-room-mark.svg':'image/svg+xml','same-room-mark-32.png':'image/png','same-room-mark-alert-32.png':'image/png','same-room-mark-180.png':'image/png','same-room-mark-192.png':'image/png','same-room-mark-512.png':'image/png','same-room-mark-badge.png':'image/png','pack-tab-badge.js':'application/javascript'};
const html='<!doctype html><meta charset="utf-8"><link rel="manifest" href="manifest.webmanifest"><button data-pack-install-guide>Install guide</button><script>window.CONNECTHUB={};localStorage.setItem("pack-install-guide-v1","yes")</script><script src="pack-install-guide.js"></script>';
const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://127.0.0.1').pathname.replace(/^\/connecthub\//,'/').slice(1);if(!p||p==='index.html'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(html)}if(!Object.hasOwn(files,p)){res.writeHead(404);return res.end()}res.writeHead(200,{'Content-Type':files[p],'Cache-Control':'no-store'});res.end(fs.readFileSync(path.join(root,p)))});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
try{for(const [name,engine,ua,expected,standalone] of [
 ['Chromium Chromebook',chromium,'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 Chrome/134.0.0.0 Safari/537.36','chrome',false],
 ['Chromium Samsung UA',chromium,'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36 SamsungBrowser/25.0','samsung',false],
 ['Firefox desktop',firefox,'Mozilla/5.0 (X11; Linux x86_64; rv:136.0) Gecko/20100101 Firefox/136.0','firefox',false],
 ['WebKit iPhone UA',webkit,'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1','ios',true],
 ['Chromium PS4 fallback',chromium,'Mozilla/5.0 (PlayStation 4 11.00) AppleWebKit/605.1.15','console',false]
 ]){
 const b=await engine.launch({headless:true});try{for(const prefix of ['/','/connecthub/']){
 const c=await b.newContext({userAgent:ua});try{
 // All served resources are allowlisted local fixtures; interception can alter worker navigation semantics.
 const unexpected=[];c.on('request',r=>{if(new URL(r.url()).origin!==base)unexpected.push(r.url())});
 if(standalone)await c.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true,configurable:true}));
 const p=await c.newPage();await p.goto(base+prefix);await p.locator('[data-pack-install-guide]').click();await p.locator('#packInstallGuide[open]').waitFor();assert.equal(await p.locator('#piPlatform').inputValue(),expected);assert.match(await p.locator('.pi-status').innerText(),standalone?/Already running/:/Optional setup/);await p.getByRole('button',{name:'Next',exact:true}).click();assert.match(await p.locator('.pi-step').innerText(),/Step 2/);await p.getByRole('button',{name:'Skip for now'}).click();assert.equal(await p.locator('#packInstallGuide[open]').count(),0);
 const m=await p.evaluate(async()=>{const r=await fetch('manifest.webmanifest');return r.json()});for(const k of ['id','scope','start_url'])assert.equal(m[k],'./');assert.equal(m.display,'standalone');assert.equal(new URL(m.start_url,base+prefix).href,base+prefix);
 if(expected==='console'){assert.equal(await p.evaluate(async()=>navigator.serviceWorker?(await navigator.serviceWorker.getRegistrations()).length:0),0)}else{
 const sw=await p.evaluate(async()=>{if(!navigator.serviceWorker)return null;const reg=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('worker not ready')),12000))]);return {scope:reg.scope,script:reg.active.scriptURL,state:reg.active.state}});assert.ok(sw,name+' missing worker');assert.equal(sw.scope,base+prefix);assert.equal(sw.script,base+prefix+'notify-sw.js');assert.equal(sw.state,'activated');
 await p.goto(base+prefix+'index.html?worker-check=1');
 try{await p.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:12000})}catch(e){const diag=await p.evaluate(async()=>({url:location.href,secure:isSecureContext,controller:navigator.serviceWorker.controller?.scriptURL||null,registrations:(await navigator.serviceWorker.getRegistrations()).map(r=>({scope:r.scope,active:r.active?.state}))}));throw Error(name+' '+prefix+' page control missing: '+JSON.stringify(diag),{cause:e})}
 assert.equal(await p.evaluate(async()=> (await navigator.serviceWorker.getRegistrations()).length),1);
 }
 assert.deepEqual(unexpected,[],'unexpected non-loopback page requests');console.log('PASS',name,prefix);
 }finally{await c.close()}}
 }finally{await b.close()}
 }}finally{await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
