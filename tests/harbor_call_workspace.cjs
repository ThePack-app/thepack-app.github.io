const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),read=n=>fs.readFileSync(path.join(root,n),'utf8');
const code=read('app.js'),layout=code.slice(code.indexOf('let packCallLayoutFrame='),code.indexOf('\nfunction callUI('));
const mini=code.slice(code.indexOf('function packCallSetFullscreen('),code.indexOf('\nfunction packWorkspaceClose('));
const served=read('index.html').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace('</body>',`<script>
 const $=id=>document.getElementById(id);let call={video:true,other:'demo',phase:'calling'},peer={id:'demo'};
 for(const id of ['auth','packBoot','auroraMaintenance','profileSetup','welcome'])$(id).hidden=true;
 const app=$('app');app.hidden=false;app.classList.add('harbor','sameRoom','chatOpen');$('chat').hidden=false;
 const contacts=[{id:'demo'}];function selectPeer(person){peer=person;$('messages').dataset.peer=person.id;}
 const root=document.documentElement;root.dataset.genesisTheme='genesis';root.dataset.auroraTone='light';root.dataset.harborTone='light';
 $('messages').dataset.peer='demo';
 ${layout}
 ${mini}
 $('callMinimize').onclick=packReturnToCall;
 $('packCallToolsToggle').onclick=()=>packSetCallTools($('packCallTools').hidden);
 $('activeControls').hidden=false;$('incomingControls').hidden=true;
 $('callFullscreen').hidden=false;$('camera').hidden=false;$('screenShare').hidden=false;$('localVideo').hidden=false;
 $('callName').textContent='Sample caller';$('callAvatar').textContent='SC';$('callStatus').textContent='Ringing…';$('callType').textContent='VIDEO CALL · Chromebook';$('packBackgroundControls').hidden=false;
 packDirectCallPresentation(true);$('callPanel').hidden=false;
 </script></body>`);
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(served);}
 const f=path.resolve(root,'.'+u.pathname);
 if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end();}
 res.setHeader('Content-Type',({'.css':'text/css','.svg':'image/svg+xml','.png':'image/png'})[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res);
});
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,...(process.env.PACK_TEST_CHROMIUM?{executablePath:process.env.PACK_TEST_CHROMIUM,args:['--no-zygote','--single-process']}: {})});
 const page=await browser.newPage({serviceWorkers:'block'});
 await page.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());
 for(const [width,height] of [[1366,768],[900,750],[390,844],[320,568]]){
  await page.setViewportSize({width,height});await page.goto(origin);
  await page.waitForSelector('#callPanel.packCallInChat');
  const frame=page.locator('#callPanel .callWindow'),spot=page.locator('#packCallSlot');
  const [f,s,compose]=await Promise.all([frame.boundingBox(),spot.boundingBox(),page.locator('#message').boundingBox()]);
  assert.ok(Math.abs(f.y-s.y)<=2&&f.x>=s.x&&f.x+f.width<=s.x+s.width+1,JSON.stringify({width,f,s}));
  assert.ok(f.y+f.height<=compose.y+1&&compose.y+compose.height<=height+1,JSON.stringify({width,f,compose}));
  assert.equal(await frame.getAttribute('aria-modal'),'false');
  if(width<=600){
   const stageHeight=await page.locator('#callPanel .stage').evaluate(e=>e.getBoundingClientRect().height);
   assert.ok(stageHeight>=120&&stageHeight<=240,JSON.stringify({width,height,stageHeight}));
   const hangupHeight=await page.locator('#hangup').evaluate(e=>e.getBoundingClientRect().height);
   assert.ok(hangupHeight>=44,JSON.stringify({width,height,hangupHeight}));
  }
  assert.equal(await page.locator('#localVideo').isVisible(),false,'never show an undecoded black self-view');
  assert.equal(await page.locator('#packBackgroundControls').isVisible(),false);
  function luma(rgb){return rgb.match(/[\d.]+/g).map(Number).slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((a,v,i)=>a+[.2126,.7152,.0722][i]*v,0);}
  for(const tone of ['light','dark']){
   await page.evaluate(t=>{document.documentElement.dataset.harborTone=t;document.documentElement.dataset.auroraTone=t;},tone);
   for(const id of ['#callMinimize','#callFullscreen','#mute','#camera','#screenShare','#packCallToolsToggle','#hangup']){
    const button=page.locator(id);await button.hover();
    const colors=await button.evaluate(el=>{const s=getComputedStyle(el);return [s.color,s.backgroundColor];});
    const v=colors.map(luma).sort((a,b)=>b-a);
    assert.ok(v[1]<.28&&(v[0]+.05)/(v[1]+.05)>=4.5,JSON.stringify({width,tone,id,colors}));
   }
  }
  await page.evaluate(()=>{window.fixtureVideo=$('remoteVideo');peer={id:'different'};$('messages').dataset.peer='different';});
  await page.waitForSelector('#callPanel.callMini:not(.packCallInChat)');
  assert.equal(await spot.isVisible(),false);
  assert.equal(await page.locator('#callMinimize').innerText(),'Return');
  await page.locator('#callMinimize').click();
  await page.waitForSelector('#callPanel.packCallInChat');
  assert.equal(await page.evaluate(()=>window.fixtureVideo===$('remoteVideo')&&peer.id==='demo'),true);
  await page.locator('#packCallToolsToggle').click();
  assert.equal(await page.locator('#packBackgroundControls').isVisible(),true);
  assert.equal(await page.locator('#callMore').isVisible(),true);
  await page.locator('#packCallToolsToggle').click();
  assert.equal(await page.locator('#packBackgroundControls').isVisible(),false);
  await page.evaluate(()=>{$('callPanel').hidden=true;call=null;packCallMinimize(false);});
  await page.waitForSelector('#packCallSlot',{state:'hidden'});
 }
 console.log('Harbor direct workspace: in-chat stage and clear composer, no black self-view, both hover palettes, and same media node through Return.');
}finally{await browser?.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
