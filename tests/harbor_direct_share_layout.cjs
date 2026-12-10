// Real call markup and presentation hook; no auth, call transport or media started.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright'),root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const code=read('app.js').match(/function packDirectCallPresentation\(video\)[\s\S]*?(?=\nfunction callUI)/)[0];
const index=read('index.html'), links=index.match(/<link[^>]+rel="stylesheet"[^>]*>/g).filter(s=>!s.includes('https:')).join(''), dialog=index.slice(index.indexOf('<div id="callPanel"'),index.indexOf('<div id="callPanel"')+17000).split('<div id="packBackgroundControls"')[0];
const html='<!doctype html><html data-genesis-theme="genesis" data-pack-skin><meta name="viewport" content="width=device-width,initial-scale=1">'+links+'<body>'+dialog+'</section></div><script>const $=id=>document.getElementById(id);'+code+'</script>';
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(html);}const file=path.resolve(root,'.'+u.pathname);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
 res.setHeader('Content-Type',u.pathname.endsWith('.css')?'text/css':'application/octet-stream');fs.createReadStream(file).pipe(res);
});
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,...(process.env.PACK_TEST_CHROMIUM?{executablePath:process.env.PACK_TEST_CHROMIUM,args:['--single-process','--no-zygote']}: {})});
 const page=await browser.newPage({serviceWorkers:'block'});await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 for(const [width,height] of [[320,568],[390,844],[844,390],[1366,768]]){
  await page.setViewportSize({width,height});await page.goto(origin);
  await page.evaluate(()=>{packDirectCallPresentation(false);$('callPanel').hidden=false;$('callName').textContent='Sample fixture';$('callType').textContent='VOICE CALL';$('callStatus').textContent='Ringing…';$('callQuality').textContent='Connecting';$('callRecovery').textContent='Recovering diagnostic fixture';$('activeControls').hidden=false;$('incomingControls').hidden=true;$('camera').hidden=true;const img=document.createElement('img');img.alt='Fixture face';img.src='data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="500" height="300"%3E%3Crect width="500" height="300" fill="salmon"/%3E%3C/svg%3E';$('callAvatar').append(img);});
  assert.equal(await page.locator('#callStatus').innerText(),'Ringing…');
  assert.equal(await page.locator('#callQuality').isVisible(),false);assert.equal(await page.locator('#callRecovery').isVisible(),false);
  const stage=page.locator('.stage'),avatar=page.locator('#callAvatar');
  const [s,a,i,end,details]=await Promise.all([stage.boundingBox(),avatar.boundingBox(),avatar.locator('img').boundingBox(),page.locator('#hangup').boundingBox(),page.locator('summary').boundingBox()]);
  assert.ok(s.height<=128&&a.height===a.width&&a.height<=88&&i.width<=a.width&&i.height<=a.height,JSON.stringify({s,a,i}));
  assert.equal(await avatar.evaluate(e=>getComputedStyle(e).borderRadius),'50%');
  assert.ok(end.y+end.height<=height&&end.x>=0&&end.x+end.width<=width);
  assert.ok(details.y+details.height<=height&&details.height>=44);
  await page.locator('summary').click();assert.equal(await page.locator('#callQuality').isVisible(),true);
  assert.equal(await page.locator('#callRecovery').getAttribute('aria-live'),'off');
  await page.evaluate(()=>{$('callStatus').textContent='Connected';$('callAvatar').querySelector('img').remove();$('callAvatar').textContent='SF';});
  assert.equal(await avatar.innerText(),'SF');
  // ontrack can reveal the video element and hide the avatar before the decoder plays a frame.
  await page.evaluate(()=>{packDirectCallPresentation(true);$('callType').textContent='VIDEO CALL';$('callStatus').textContent='Connecting…';$('camera').hidden=false;$('screenShare').hidden=false;$('callFullscreen').hidden=false;$('remoteVideo').hidden=false;$('callAvatar').hidden=true;});
  assert.equal(await page.locator('#packVoiceConnectionDetails').isVisible(),true);
  assert.equal(await page.locator('#callQuality').isVisible(),false);
  assert.equal(await page.locator('#camera').isVisible(),true);
  assert.equal(await page.locator('#remoteVideo').evaluate(e=>getComputedStyle(e).opacity),'0');
  assert.equal(await avatar.isVisible(),true);
  assert.equal((await stage.boundingBox()).height,s.height);
  await page.evaluate(async()=>{
    const canvas=document.createElement('canvas');canvas.width=96;canvas.height=64;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#da7345';ctx.fillRect(0,0,96,64);
    const stream=canvas.captureStream(20),remote=$('remoteVideo');remote.muted=true;remote.srcObject=stream;
    const draw=setInterval(()=>ctx.fillRect(0,0,96,64),40);
    window.stopFixtureVideo=()=>{clearInterval(draw);stream.getTracks().forEach(track=>track.stop());};
    await remote.play();$('callStatus').textContent='Connected';
  });
  await page.waitForSelector('#callPanel[data-pack-remote-video=playing]');
  assert.equal(await avatar.isVisible(),false);
  assert.equal(await page.locator('#remoteVideo').isVisible(),true);
  const videoStage=await stage.boundingBox(),video=await page.locator('#remoteVideo').boundingBox();
  assert.ok(videoStage.height>s.height);
  assert.ok(video.height>=videoStage.height-3&&video.width>=videoStage.width-3);
  for(const id of ['#hangup','#mute','#camera','#screenShare']){
    const bounds=await page.locator(id).boundingBox();assert.ok(bounds.y+bounds.height<=height,JSON.stringify({id,bounds,height}));
  }
  await page.evaluate(async()=>{
    $('callPanel').classList.add('callSharing');$('screenPreview').hidden=false;$('screenShareStatus').hidden=false;$('screenShareStatus').textContent='Your screen is shared. Your camera appears in the corner only while it is on.';
    const canvas=document.createElement('canvas');canvas.width=160;canvas.height=90;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#2371ee';ctx.fillRect(0,0,160,90);
    const stream=canvas.captureStream(20),display=$('screenPreview');display.srcObject=stream;
    const draw=setInterval(()=>ctx.fillRect(0,0,160,90),40);
    window.stopFixtureScreen=()=>{clearInterval(draw);stream.getTracks().forEach(track=>track.stop());};
    await display.play();
  });
  const sharing=await page.evaluate(()=>{
    const stage=document.querySelector('.stage').getBoundingClientRect(),screen=$('screenPreview').getBoundingClientRect(),remote=$('remoteVideo').getBoundingClientRect();
    const hit=document.elementFromPoint(remote.x+remote.width/2,remote.y+remote.height/2);
    return {stage:stage.toJSON(),screen:screen.toJSON(),remote:remote.toJSON(),hit:hit?.id,local:getComputedStyle($('localVideo')).visibility};
  });
  assert.ok(sharing.screen.width>=sharing.stage.width-3&&sharing.screen.height>=sharing.stage.height-3,JSON.stringify(sharing));
  assert.ok(sharing.remote.width<sharing.stage.width*.4&&sharing.remote.right<=sharing.stage.right&&sharing.remote.bottom<=sharing.stage.bottom);
  assert.ok(sharing.stage.bottom-sharing.remote.bottom<13&&sharing.stage.right-sharing.remote.right<13);
  assert.equal(sharing.hit,'remoteVideo');assert.equal(sharing.local,'hidden');
  for(const id of ['#hangup','#mute','#camera','#screenShare']) { const bounds=await page.locator(id).boundingBox(); assert.ok(bounds.y+bounds.height<=height,JSON.stringify({id,bounds,height})); }
  await page.evaluate(()=>{window.stopFixtureVideo();$('remoteVideo').srcObject=null;$('remoteVideo').hidden=true;});
  await page.waitForSelector('#callPanel:not([data-pack-remote-video=playing])');
  assert.equal((await stage.boundingBox()).height,sharing.stage.height,'Keep full share while the other camera is missing');
  assert.ok((await stage.boundingBox()).height>s.height);
  await page.evaluate(()=>{window.stopFixtureScreen();$('screenPreview').srcObject=null;$('screenPreview').hidden=true;$('callPanel').classList.remove('callSharing');});
  assert.equal((await stage.boundingBox()).height,s.height);
 }
 console.log('Harbor sharing: 320, 390, landscape and desktop; display fills stage, other video is a top overlay, and share stays full-size without remote video');
}finally{await browser?.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
