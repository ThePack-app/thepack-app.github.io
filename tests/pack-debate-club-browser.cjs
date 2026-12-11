const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const actor='10000000-0000-4000-8000-000000000001',room='10000000-0000-4000-8000-000000000002';
const html=fs.readFileSync(path.join(root,'debate.html'),'utf8').replace(/<script\b[^>]*><\/script>/g,tag=>tag.includes('pack-debate-club.js')||tag.includes('pack-belmont-practice.js')?tag:'').replace('<script defer src="pack-debate-club.js?v=2">',`<script>
 let mode=new URLSearchParams(location.search).get('fixture')||'owner',listener,writes=0;
 window.CONNECTHUB={url:'fixture',key:'fixture'};
 const auth={getUser:async()=>({data:{user:mode==='signedout'?null:{id:'${actor}'}}}),onAuthStateChange:cb=>{listener=cb}};
 window.supabase={createClient:()=>({auth,rpc:(name,args)=>({then:(resolve)=>{if(name==='pack_belmont_debate_schedule'){resolve({data:[{label:'Fixture tournament',when:'Thu · 5:00 p.m.',where:'Fixture venue',junior:'Junior topic',senior:'Senior topic'}]});return;} if(args.p_create){writes++;mode='owner';};resolve({data:mode==='setup'?{state:'setup'}:mode==='invite'?{state:'invite_required'}:{state:'member',room:'${room}',manage:mode==='owner'}})}})})};
 </script><script defer src="pack-debate-club.js?v=2">`);
const frame=`<!doctype html><section id="groupMessages">Only authorized group data</section><button id="groupMembers">Members</button><script>
 const me={id:'${actor}'},selected={id:'${room}'},membership=new Map([[selected.id,true]]),groups=[selected]; let groupChatRequest=0,rows=[];
 const owns=()=>parent.eval("mode==='owner'");
 const db={auth:{onAuthStateChange:()=>{}}};
 let expanded=false;document.getElementById('groupMembers').onclick=()=>{expanded=true;document.getElementById('groupMessages').textContent='Manage invited accounts'};
 function openGroup(){}
 </script><script src="pack-inline-group.js"></script><script>PackInlineGroup.bind(me.id).then(()=>PackInlineGroup.openSelected());</script>`;
const server=http.createServer((req,res)=>{
 const p=new URL(req.url,'http://local').pathname;
 if(p==='/debate.html'){res.setHeader('content-type','text/html');return res.end(html)}
 if(p==='/groups.html'){res.setHeader('content-type','text/html');return res.end(frame)}
 const f=path.resolve(root,'.'+p);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end();}
 res.setHeader('content-type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.html')?'text/html':'application/octet-stream');
 fs.createReadStream(f).pipe(res);
});
(async()=>{
 let browser;
 try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,...(process.env.PACK_TEST_CHROMIUM?{executablePath:process.env.PACK_TEST_CHROMIUM,args:['--single-process','--no-zygote']}: {})});
  const page=await browser.newPage(),errors=[];
  await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  page.on('pageerror',e=>errors.push(e.message));
  
  for(const [width,height] of [[1366,768],[390,844],[320,640]]){
   await page.setViewportSize({width,height});
   await page.goto(base+'/debate.html?fixture=signedout');await page.getByRole('link',{name:'Sign in to The Pack'}).waitFor();assert.equal(await page.locator('iframe').count(),0);
   assert.match(await page.locator('#signIn').getAttribute('href'),/open-debate=1/);
   await page.goto(base+'/debate.html?fixture=invite&conversation='+room);
   await page.getByRole('heading',{name:'Invite required'}).waitFor();assert.equal(await page.locator('iframe').count(),0);
   assert.equal(await page.getByText('Practice and tournament resources').isVisible(),false);
   await page.goto(base+'/debate.html?fixture=setup');await page.getByRole('button',{name:'Create debate room'}).click();
   await page.getByRole('button',{name:'Manage members'}).click();
   await page.getByText('Fixture tournament').waitFor(); await page.getByText('Resolutions').click();
   await page.getByText('Junior: Junior topic').waitFor();
   assert.equal(await page.locator('#round-phase option').count(),11);
   await page.locator('#round-phase').selectOption('2');assert.equal(await page.locator('#round-clock').innerText(),'3:00');
   await page.locator('#round-start').click();await page.getByRole('button',{name:'Pause',exact:true}).waitFor();
   await page.locator('#round-start').click();await page.getByRole('button',{name:'Resume',exact:true}).waitFor();
   await page.locator('#round-next').click();assert.equal(await page.locator('#round-clock').innerText(),'4:00');
   await page.frameLocator('iframe').getByText('Manage invited accounts').waitFor();
   assert.equal(await page.evaluate(()=>writes),1);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.getByText('Practice and tournament resources').click();
   await page.getByText('Run a practice round').waitFor();
   await page.evaluate(()=>{mode='signedout';listener('SIGNED_OUT',null)});
   await page.getByRole('link',{name:'Sign in to The Pack'}).waitFor();assert.equal(await page.locator('iframe').count(),0);assert.equal(await page.getByText('Fixture tournament').count(),0);
   await page.goto(base+'/debate.html?fixture=member');
   await page.getByText('Private group chat').waitFor();
   assert.equal(await page.getByRole('button',{name:'Manage members'}).isVisible(),false);
   await page.evaluate(()=>{window.postMessage({type:'pack-debate-manage',group:'${room}',account:'${actor}'},location.origin)});
   assert.equal(await page.frameLocator('iframe').getByText('Only authorized group data').count(),1);
   assert.deepEqual(errors,[]);
   console.log(width+'x'+height+': signed-out and invite gates, owner creation/membership controls, member chat, and account reset passed');
  }
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
