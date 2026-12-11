const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const index=fs.readFileSync(path.join(root,'index.html'),'utf8')
 .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
 .replace('</body>',`<button id="openFixture">Open chat details</button><script>
 let user={id:'owner-a'},peer={id:'contact-a'},ngPrefs={},rows={},requests=[],fail=false,hold=false,release;
 const ng$=id=>document.getElementById(id);
 const db={rpc:async (kind,args)=>{
   requests.push([kind,args]);
   if(fail)return {error:{code:'PGRST202'}};
   const key=user.id+':'+args.p_contact;
   if(kind==='pack_cp_settings'){
     if(args.p_owner!==user.id)throw Error('Wrong account');
     if(!('p_presence' in args) && hold){await new Promise(r=>release=r);hold=false;}
     if('p_presence' in args)rows[key]={hide_presence:args.p_presence,hide_reads:args.p_reads};
     return {data:rows[key]||{hide_presence:false,hide_reads:false}};
   }
   if(kind==='pack_cp_presence')return {data:[{id:'one',last_seen:null,availability:'invisible'},{id:'two',last_seen:'2026-12-11',availability:'online'}]};
   if(kind==='pack_cp_my_reads')return {data:[{id:'mine',read_at:'2026-12-11'},{id:'other',read_at:'not mine'}]};
 }};
 document.getElementById('openFixture').onclick=()=>ngOpenContact();
 </script><script src="pack-contact-privacy.js"></script><script src="contact-open.js"></script></body>`);
const open=fs.readFileSync(path.join(root,'pack-nextgen.js'),'utf8').split('\n').find(line=>line.startsWith('function ngOpenContact()'));
const mime={'.css':'text/css','.js':'application/javascript','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://local');
 if(u.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});return res.end(index)}
 if(u.pathname==='/contact-open.js'){res.writeHead(200,{'Content-Type':'application/javascript'});return res.end(open)}
 const file=path.resolve(root,'.'+u.pathname);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
 res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
});
(async()=>{
 let browser;
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,...(process.env.PACK_TEST_CHROMIUM?{executablePath:process.env.PACK_TEST_CHROMIUM,args:['--single-process','--no-zygote']}: {})});
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  for(const [width,height] of [[1366,768],[390,844],[320,640],[640,320]]){
    await page.setViewportSize({width,height});
    await page.goto(url);
    const d=page.getByRole('dialog',{name:'Conversation details'});
    const b=d.getByRole('button',{name:'Save privacy settings'});
    const presence=d.getByRole('checkbox',{name:'Hide my online and last-seen status'});
    const reads=d.getByRole('checkbox',{name:"Don't send read receipts"});
    // Exercise the actual conversation-details handler; chat list itself is fixture data.
    await page.evaluate(()=>ngOpenContact());await d.waitFor();
    assert.equal(await presence.isChecked(),false);
    assert.equal(await reads.isChecked(),false);
    await presence.check();await reads.check();await b.click();
    await d.getByText('Saved to your account.').waitFor();
    assert.ok(await b.boundingBox().then(x=>x.x>=0&&x.x+x.width<=width));
    assert.equal(await d.evaluate(e=>e.scrollWidth>e.clientWidth),false);
    await page.evaluate(()=>{ng$('ngContactDialog').close();peer.id='contact-b';ngOpenContact()});
    await reads.waitFor();assert.equal(await reads.isChecked(),false);
    await page.evaluate(()=>{ng$('ngContactDialog').close();peer.id='contact-a';ngOpenContact()});
    await reads.waitFor();assert.equal(await reads.isChecked(),true);
    await page.evaluate(()=>{ng$('ngContactDialog').close();user.id='owner-b';ngOpenContact()});
    await reads.waitFor();assert.equal(await reads.isChecked(),false);
    await page.evaluate(()=>{ng$('ngContactDialog').close();fail=true;ngOpenContact()});
    await d.getByText('Contact privacy is not available on this server yet.').waitFor();
    assert.equal(await b.isDisabled(),true);
    assert.deepEqual(errors,[]);
    console.log(width+'x'+height+': conversation details, save, account isolation, and unavailable-server handling passed');
  }
  await page.evaluate(()=>{fail=false});
  const out=await page.evaluate(async()=>({
    presence:await PackContactPrivacy.overlayPresence([{id:'one',last_seen:'stale'},{id:'two',last_seen:null}]),
    reads:await PackContactPrivacy.ownReads([{id:'mine',recipient:'owner-b'},{id:'other',recipient:'someone-else'}],'owner-b')
  }));
  assert.equal(out.presence[0].last_seen,null);
  assert.equal(out.presence[1].last_seen,'2026-12-11');
  assert.equal(out.reads[0].read_at,'2026-12-11');
  assert.equal(out.reads[1].read_at,undefined);
  await context.close();
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
