const {chromium}=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),http=require('node:http');
const root=path.resolve(__dirname,'..');
const fixture=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
.replace('</body>',`<script>
 document.documentElement.dataset.genesisTheme='genesis';
 document.documentElement.dataset.auroraTone='dark';
 for(const id of ['auth','packBoot','auroraMaintenance','profileSetup'])document.getElementById(id).hidden=true;
 document.getElementById('app').hidden=false;document.getElementById('app').classList.add('harbor','sameRoom','chatOpen');
 document.getElementById('chat').hidden=false;
 document.getElementById('welcome').hidden=true;
 Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(ok){ window.geoCalls=(window.geoCalls||0)+1;ok({coords:{latitude:39.75,longitude:-84.19}}); }}, configurable:true});
</script><script src="pack-harbor-mode.js"></script></body>`);
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');if(u.pathname==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(fixture);}
 const target=path.resolve(root,'.'+u.pathname);if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()){res.writeHead(404);return res.end();}
 const m={'.css':'text/css','.js':'application/javascript','.svg':'image/svg+xml','.png':'image/png'};res.setHeader('Content-Type',m[path.extname(target)]||'application/octet-stream');fs.createReadStream(target).pipe(res);
});
(async()=>{let b;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port+'/';
 b=await chromium.launch({headless:true,...(process.env.PACK_TEST_CHROMIUM?{executablePath:process.env.PACK_TEST_CHROMIUM,args:['--single-process','--no-zygote']}: {})});
 const p=await b.newPage({viewport:{width:1366,height:768},serviceWorkers:'block'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 await p.goto(origin);
 const mode=p.locator('#harborThemeMode');
 assert.equal(await mode.count(),1);
 assert.equal(await p.evaluate(()=>window.geoCalls||0),0,'Never request permission automatically');
 await p.evaluate(()=>document.getElementById('auroraTheme').showModal());
 await mode.selectOption('light');
 assert.equal(await p.locator('html').getAttribute('data-harbor-tone'),'light');
 assert.equal(await p.locator('.horizonPerfSettings small').evaluate(n=>getComputedStyle(n).color),'rgb(78, 97, 103)');
 await p.evaluate(()=>{document.getElementById('auroraTheme').close();document.getElementById('ngContactDialog').showModal()});
 let cv=()=>p.locator('#ngContactDialog').evaluate(e=>[getComputedStyle(e).backgroundColor,getComputedStyle(e).color]);
 assert.deepEqual(await cv(),['rgb(249, 245, 234)','rgb(21, 44, 53)']);
 await p.evaluate(()=>{document.getElementById('ngContactDialog').close();document.getElementById('hubSettings').showModal()});
 assert.deepEqual(await p.locator('#hubSettings').evaluate(e=>[getComputedStyle(e).backgroundColor,getComputedStyle(e).color]),['rgb(249, 245, 234)','rgb(21, 44, 53)']);
 await p.evaluate(()=>document.getElementById('hubSettings').close());
 
 await p.evaluate(()=>{document.getElementById('ngContactDialog').close();document.getElementById('auroraTheme').showModal()});
 await mode.selectOption('dark');
 assert.equal(await p.locator('html').getAttribute('data-harbor-tone'),'dark');
 assert.equal(await p.locator('.horizonPerfSettings small').evaluate(n=>getComputedStyle(n).color),'rgb(197, 214, 213)');
 await p.reload();assert.equal(await p.locator('html').getAttribute('data-harbor-tone'),'dark');
 for(const width of [1366,390,320]){
  await p.setViewportSize({width,height:600});
  await p.evaluate(()=>{const d=document.getElementById('ngContactDialog');if(!d.open)d.showModal()});
  assert.deepEqual(await cv(),['rgb(20, 43, 53)','rgb(255, 244, 227)']);
  const widthInside=await p.locator('#ngContactDialog').evaluate(e=>e.scrollWidth<=e.clientWidth+1);
  assert(widthInside,'conversation details cannot scroll horizontally at '+width);
 }
 await p.evaluate(()=>{document.getElementById('ngContactDialog').close();document.getElementById('auroraTheme').showModal()});
 await p.getByRole('button',{name:'Use local dawn and dusk'}).click();
 assert.equal(await p.evaluate(()=>window.geoCalls),1,'Permission requested only on button click');
 let saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('pack-harbor-appearance-v1')));
 assert.equal(saved.mode,'auto');assert.deepEqual(saved.position,{latitude:39.8,longitude:-84.2});
 await p.getByRole('button',{name:'Forget this device’s location'}).click();
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('pack-harbor-appearance-v1')).position),null);
 assert.deepEqual(errors,[]);
 console.log('Passed real-browser Light/Dark selection, persistence, 320px dialog, and opt-in/forget twilight location.');
}finally{if(b)await b.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
