const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const fixture=`<script>
 const params=new URLSearchParams(location.search);
 let user, ngFilter='all', call=null, calls=0, authHandler;
 let directOpened=null, friendsOpened=0;
 window.packFriend50={open(){friendsOpened++}};
 function selectPeer(target){directOpened=target.id}

 const db={auth:{onAuthStateChange(fn){authHandler=fn;return {}}},rpc(name,args){
  if(name!=='pack_debate_club'||args.p_create!==false)throw Error('expected read-only club lookup');
  calls++;return Promise.resolve({data:{state:params.get('state')||'member'}});
 }};
 addEventListener('DOMContentLoaded',()=>{
  if(params.get('state')==='out')return;
  user={id:'known-fixture'};
  document.getElementById('packBoot').hidden=true;document.getElementById('auth').hidden=true;
  document.getElementById('app').hidden=false;
 });
</script>`;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,x=>x.includes('pack-debate-entry.js')?x:'').replace('</head>',fixture+'</head>');
const server=http.createServer((req,res)=>{
 const p=new URL(req.url,'http://local').pathname;
 if(p==='/'){res.setHeader('content-type','text/html');return res.end(html)}
 const f=path.resolve(root,'.'+p);
 if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end();}
 res.setHeader('content-type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.html')?'text/html':'application/octet-stream');
 fs.createReadStream(f).pipe(res);
});
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,...(process.env.PACK_TEST_CHROMIUM?{executablePath:process.env.PACK_TEST_CHROMIUM,args:['--single-process','--no-zygote']}: {})});
 const page=await browser.newPage(),errors=[];
 await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 page.on('pageerror',e=>errors.push(e.message));
 for(const width of [1366,390,320]){
  await page.setViewportSize({width,height:800});
  for(const state of ['out','invite_required']){
   await page.goto(base+'/?state='+state); assert.equal(await page.locator('#packDebateChatRow').count(),0);
  }
  await page.goto(base+'/?state=setup');
  const row=page.locator('#contacts').getByRole('button',{name:'Belmont Debate Club'});
  await row.waitFor();assert.equal(await row.locator('img').getAttribute('src'),'belmont-bison.webp');
  assert.equal(await row.innerText().then(x=>x.includes('Set up your team chat')),true);
  await page.locator('#search').fill('wrong');
  assert.equal(await row.count(),0);
  await page.locator('#search').fill('debate');
  await row.waitFor();
  await page.evaluate(()=>{document.getElementById('contacts').replaceChildren()});
  await row.waitFor();
  assert.equal(await page.evaluate(()=>calls),1);
  await page.evaluate(()=>{authHandler('SIGNED_OUT',null)});
  assert.equal(await row.count(),0);
  await page.goto(base+'/?state=member');
  await row.waitFor();
  const handoffs=await page.evaluate(async()=>{
   const c={id:'10000000-0000-4000-8000-000000000006'};
   const send=(who,action)=>{sessionStorage.setItem('pack-belmont-handoff',JSON.stringify({owner:who,target:c.id,action}));};
   send('wrong-account','message');await packOpenBelmontContact([c],user.id);
   const ignored=directOpened===null;
   send(user.id,'message');await packOpenBelmontContact([c],user.id);
   const opened=directOpened===c.id;
   send(user.id,'message');await packOpenBelmontContact([],user.id);
   send(user.id,'requests');await packOpenBelmontContact([c],user.id);
   return {ignored,opened,friendsOpened,consumed:!sessionStorage.getItem('pack-belmont-handoff')};
  });
  assert.deepEqual(handoffs,{ignored:true,opened:true,friendsOpened:2,consumed:true});
  await page.evaluate(()=>{call={}});
  await row.click();assert.equal(new URL(page.url()).pathname,'/');
  await page.evaluate(()=>{call=null});
  await row.click(); await page.waitForURL('**/debate.html');
  assert.deepEqual(errors,[]);
  console.log(width+': setup/member row, search, rerender, sign-out, invite denial and call guard passed');
 }
}finally{await browser?.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
