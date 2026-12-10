const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const uid='11111111-1111-1111-1111-111111111111',other='22222222-2222-2222-2222-222222222222',id='31111111-1111-1111-1111-111111111111',privateId='32222222-2222-2222-2222-222222222222';
const strip=s=>s.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
const index=strip(fs.readFileSync(path.join(root,'index.html'),'utf8')).replace('</body>',`<script>
 const $=id=>document.getElementById(id);
 let user={id:'${uid}'},call=null,tokenUser=user.id,authEvent;
 const db={auth:{getSession:async()=>({data:{session:{user:{id:tokenUser}}}}),onAuthStateChange:fn=>{authEvent=fn;return {data:{subscription:{}}}}},from:table=>{
  const q={select:()=>q,eq:(k,id)=>{if(k==='user_id'&&id!==tokenUser)throw Error('Wrong account');return q},order:()=>q,limit:async()=>({data:[{group_id:'${id}',muted:false}]}),in:async(k,ids)=>({data:[{id:'${id}',icon:'✳',name:'Allowed Group',created_at:'2026-12-10'},{id:'${privateId}',name:'Cross-account forbidden row'}]})};return q;
 }};
 function renderContacts(){ $('contacts').textContent='Original direct inbox'; }
 function notice(text){document.documentElement.dataset.fixtureNotice=text}
 function packCloseChat(){
  if(window.PackUnifiedInbox?.clear()===false)return;
  $('app').classList.remove('chatOpen');$('welcome').hidden=false;$('chat').hidden=true;
 }
 for(const id of ['auth','packBoot','auroraMaintenance'])if($(id))$(id).hidden=true;
 $('app').hidden=false;$('app').classList.add('harbor');renderContacts();
 </script><script src="pack-unified-inbox.js"></script><script>PackUnifiedInbox.watchAuth()</script></body>`);
const group=strip(fs.readFileSync(path.join(root,'groups.html'),'utf8')).replace('</body>',`<script>
 const $=id=>document.getElementById(id);
 const me={id:new URL(location.href).searchParams.has('wrong')?'${other}':'${uid}'},membership=new Map([['${id}',{}]]),groups=[{id:'${id}'}];
 let groupChatRequest=0,groupCall=false,selected=null,rows=[];
 const db={auth:{onAuthStateChange:()=>({})}};
 window.packGroupCallActive=()=>groupCall;
 function openGroup(id){ $('groupApp').classList.add('open');$('groupChat').hidden=false;$('groupWelcome').hidden=true;$('groupName').textContent='Allowed Group';$('groupMessages').textContent='Focus group fixture'; }
 for(const id of ['packBoot','auroraMaintenance','gate'])if($(id))$(id).hidden=true;
 </script><script src="pack-inline-group.js"></script><script>
 PackInlineGroup.bind(me.id).then(()=>{ $('groupApp').hidden=false;return PackInlineGroup.openSelected()}).catch(()=>{PackInlineGroup.error()});
 </script></body>`);
const files={'.css':'text/css','.js':'application/javascript','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://fixture');
 if(u.pathname==='/'||u.pathname==='/index.html'){res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});return res.end(index)}
 if(u.pathname==='/groups.html'){res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});return res.end(group)}
 const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end()}
 res.writeHead(200,{'Content-Type':files[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
});
(async()=>{
 let browser;
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,...(process.env.PACK_TEST_CHROMIUM?{executablePath:process.env.PACK_TEST_CHROMIUM,args:['--single-process','--no-zygote']}: {})});
  const context=await browser.newContext({viewport:{width:1366,height:768},serviceWorkers:'block'});
  await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const [width,height] of [[1366,768],[390,844],[320,640]]){
   await page.setViewportSize({width,height});
   await page.goto(origin+'/');await page.locator('#contacts').waitFor();
   await page.locator('#packInboxGroupTab').click();
   await page.locator('#packInboxGroups button[data-group-row]').waitFor();
   assert.equal(await page.locator('#contacts').isVisible(),false);
   assert.equal(await page.locator('#packInboxGroups button[data-group-row]').count(),1);
   assert.equal(await page.locator('#packInboxGroups').getByText('Cross-account forbidden row').count(),0);
   await page.locator('#search').fill('missing');
   await page.locator('#packInboxGroups').getByText('No matching groups.').waitFor();
   await page.locator('#search').fill('');
   await page.locator('#packInboxGroups button[data-group-row]').click();
   const view=page.locator('#packInlineGroupPane iframe');
   assert.equal(await view.getAttribute('allow'),"camera 'self'; microphone 'self'; display-capture 'self'; geolocation 'none'");
   assert.match(await view.getAttribute('src'),new RegExp('conversation='+id+'(&|$)'));
   assert(!String(await view.getAttribute('src')).includes(uid));
   const frame=page.frameLocator('#packInlineGroupPane iframe');
   await frame.getByText('Focus group fixture').waitFor();
   assert.equal(await frame.locator('#groupApp aside').isVisible(),false);
   assert(await view.boundingBox().then(b=>b.width>0&&b.height>200));
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(width>720)assert.equal(await page.locator('#packInboxGroups').isVisible(),true);
   await frame.locator('html').evaluate(()=>{groupCall=true});
   assert.equal(await page.evaluate(()=>PackUnifiedInbox.activeCall()),true);
   assert.equal(await page.evaluate(()=>PackUnifiedInbox.direct()),false);
   assert.match(await page.locator('html').getAttribute('data-fixture-notice'),/Leave the group call/);
   await frame.locator('html').evaluate(()=>{groupCall=false});
   assert.equal(await page.evaluate(()=>PackUnifiedInbox.activeCall()),false);
   if(width<=720){await page.getByRole('button',{name:'Back to chats',exact:true}).click();await page.locator('#packInboxGroups').waitFor();await page.locator('#packInboxGroups button[data-group-row]').click();await frame.getByText('Focus group fixture').waitFor();}
   await page.evaluate(()=>authEvent('SIGNED_IN',{user:{id:'${other}'}}));
   assert.equal(await view.count(),0);
   await page.locator('#contacts').waitFor();
   assert.deepEqual(errors,[]);
   await page.goto(origin+'/groups.html?conversation='+id);
   await page.getByText('Focus group fixture').waitFor();
   assert.equal(await page.locator('html').getAttribute('data-pack-inline-group'),null);
   console.log(width+'x'+height+': unified group/list, embedded call policy, call guard, and auth switching passed');
  }
  await context.close();
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
