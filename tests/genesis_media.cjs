// Real local Chromium WebRTC transport with synthetic camera/mic. No hosted signaling or TURN.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
// Feed Chromium a repeatable fake camera across consecutive capture sessions.
function writeCameraFixture(directory) {
  const width = 320;
  const height = 240;
  const lumaSize = width * height;
  const frame = Buffer.alloc(lumaSize * 3 / 2, 128);
  frame.fill(120, 0, lumaSize);
  const frameMarker = Buffer.from('FRAME\n');
  const frames = [Buffer.from(`YUV4MPEG2 W${width} H${height} F30:1 Ip A1:1 C420\n`)];
  for (let i = 0; i < 30; i++) frames.push(frameMarker, frame);
  const filename = path.join(directory, 'camera.y4m');
  fs.writeFileSync(filename, Buffer.concat(frames));
  return filename;
}
const extract = (file, name) => {
  const lines = fs.readFileSync(path.join(root, file), 'utf8').split('\n');
  const start = lines.findIndex(line => line.startsWith('function ' + name + '(') || line.startsWith('async function ' + name + '(') || line.startsWith('const ' + name + '='));
  assert.notEqual(start, -1, name);
  if (!lines[start].endsWith('{')) return lines[start];
  const end = lines.findIndex((line,index)=>index>start&&(line==='}'||line==='};'));
  assert.notEqual(end, -1, name);
  return lines.slice(start, end + 1).join('\n');
};
const code=[
"const $=id=>document.getElementById(id),ng$=$,stable$=$;let call=null,ngPreflight=null,ngAudioContext=null,ngMeterFrame=0,ngPreflightGeneration=0,ngPrefs={lowData:false};const stableDevicePrefs=()=>({});const notice=()=>{};const report=error=>{window.screenError=error.message};const stableQuality=async()=>{};",
...['stableLive','stableConnected','stableStatus','stableAudioConstraints','stableVideoConstraints','stableMedia','stableTick'].map(n=>extract('pack-call-stability.js',n)),
...['ngStopTest','ngTestMedia'].map(n=>extract('pack-nextgen.js',n)),
...['toggleTrack','packCallSetFullscreen','packCallExitFullscreen','packCallToggleFullscreen','packCallMinimize','packCallWireView'].map(n=>extract('app.js',n)),
...['extraScreenDraw','extraScreenComposite','extraScreenUnavailable','extraScreenStatus','extraScreenClearPreview','extraScreenRelease','extraScreenButton','extraScreen','extraScreenStop'].map(n=>extract('extras.js',n)),
"packCallWireView();"
].join('\n');
const source=fs.readFileSync(path.join(root,'index.html'),'utf8')
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
  .replace('</body>','<video id="remote" autoplay muted playsinline hidden></video><script>'+code+'</script></body>');
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(source)}
  if(!/^\/[\w.-]+\.css$/.test(url.pathname)){res.writeHead(404);return res.end()}
  const file=path.join(root,url.pathname);
  if(!fs.existsSync(file)){res.writeHead(404);return res.end()}
  res.writeHead(200,{'Content-Type':'text/css'});
  fs.createReadStream(file).pipe(res);
});
(async()=>{let browser;const directory=fs.mkdtempSync(path.join(os.tmpdir(),'pack-camera-'));try{const videoFixture=writeCameraFixture(directory);await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;browser=await chromium.launch({args:['--use-fake-device-for-media-stream',`--use-file-for-fake-video-capture=${videoFixture}`,'--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']});const ctx=await browser.newContext({permissions:['camera','microphone'],serviceWorkers:'block'});await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());const page=await ctx.newPage();page.setDefaultTimeout(12000);await page.goto(origin+'/');const result=await page.evaluate(async()=>{
 const require=(x,m)=>{if(!x)throw Error(m)};const wait=async(label,fn,ms=15000)=>{const end=performance.now()+ms;while(!await fn()){if(performance.now()>end)throw Error(label+' timed out');await new Promise(r=>setTimeout(r,100))}};
 $('ngPreflightDialog').showModal();await ngTestMedia();require(ngPreflight?.getTracks().length===2,'Preflight tracks missing');const pre=ngPreflight.getTracks();ngStopTest();$('ngPreflightDialog').close();require(pre.every(t=>t.readyState==='ended')&&!$('ngTestVideo').srcObject,'Preflight failed to release');
 // Delayed capture after closing the dialog must be discarded, not reattached.
 const media=navigator.mediaDevices,real=media.getUserMedia.bind(media);let release;media.getUserMedia=async c=>{const s=await real(c);await new Promise(r=>release=r);window.delayedTracks=s.getTracks();return s};
 $('ngPreflightDialog').showModal();const pending=ngTestMedia();await wait('Delayed camera capture',()=>!!release);ngStopTest();$('ngPreflightDialog').close();release();await pending;media.getUserMedia=real;require(window.delayedTracks.every(t=>t.readyState==='ended')&&!ngPreflight,'Late capture leaked');
 $('packBoot').hidden=true;
 $('auroraMaintenance').hidden=true;
 $('auth').hidden=true;
 $('callPanel').hidden=false;
 $('activeControls').hidden=false;
 $('incomingControls').hidden=true;
 $('callFullscreen').hidden=false;
 $('callName').textContent='Test contact with a long name';
 const a=new RTCPeerConnection({iceServers:[]}),b=new RTCPeerConnection({iceServers:[]});let stream,otherCamera;try{
 call={video:true};stream=await stableMedia(call);call.stream=stream;for(const t of stream.getTracks())a.addTrack(t,stream);
 const qa=[],qb=[];a.onicecandidate=e=>{if(e.candidate){if(b.remoteDescription)b.addIceCandidate(e.candidate).catch(()=>{});else qb.push(e.candidate)}};b.onicecandidate=e=>{if(e.candidate){if(a.remoteDescription)a.addIceCandidate(e.candidate).catch(()=>{});else qa.push(e.candidate)}};
 const received=new MediaStream();b.ontrack=e=>{received.addTrack(e.track);$('remote').srcObject=received};
 const remote=$('remoteVideo');
 a.ontrack=e=>{remote.srcObject=new MediaStream([e.track]);remote.hidden=false};
 await a.setLocalDescription(await a.createOffer());await b.setRemoteDescription(a.localDescription);for(const c of qb)await b.addIceCandidate(c);
 otherCamera=stream.getVideoTracks()[0].clone();b.addTrack(otherCamera);
 await b.setLocalDescription(await b.createAnswer());await a.setRemoteDescription(b.localDescription);for(const c of qa)await a.addIceCandidate(c);
 await wait('Peer connection',()=>a.connectionState==='connected'&&b.connectionState==='connected'&&received.getTracks().length===2);
 await wait('Inbound audio and video',async()=>{const s=await b.getStats();let audio=false,video=false;s.forEach(r=>{if(r.type==='inbound-rtp'&&r.packetsReceived>0){if((r.kind||r.mediaType)==='audio')audio=true;if((r.kind||r.mediaType)==='video')video=true}});return audio&&video});
 call.pc = a;
 call.recovery = {mediaBusy: false};
 const cameraTrack = stream.getVideoTracks()[0];
 const cameraSender = a.getSenders().find(sender => sender.track === cameraTrack);
 $('localVideo').srcObject = stream;
 $('localVideo').hidden = false;
 await $('localVideo').play();
 const displayCanvas = document.createElement('canvas');
 displayCanvas.width = 640;
 displayCanvas.height = 360;
 const displayContext = displayCanvas.getContext('2d');
 const display = displayCanvas.captureStream(20);
 const displayTrack = display.getVideoTracks()[0];
 const displayTimer = setInterval(() => {
   displayContext.fillStyle = '#14b42d';
   displayContext.fillRect(0, 0, 640, 360);
 }, 50);
 const originalDisplay = media.getDisplayMedia;
 try {
   media.getDisplayMedia = async () => display;
   await extraScreen();
   const combined = cameraSender.track;
   require(combined !== cameraTrack && combined !== displayTrack, 'Expected one combined outgoing track');
   require($('localVideo').srcObject === stream && cameraTrack.enabled, 'Camera preview or camera was replaced');
   require($('screenShare').getAttribute('aria-pressed') === 'true', 'Share control state missing');
   await wait('Shared screen preview and remote face', () => {
     const preview=$('screenPreview');
     const shareBounds=preview.getBoundingClientRect(),faceBounds=remote.getBoundingClientRect();
     return preview.srcObject===display&&preview.videoWidth&&remote.videoWidth&&shareBounds.width>faceBounds.width&&shareBounds.right<=faceBounds.left+1;
   });
   const sample = document.createElement('canvas');
   sample.width = 160;
   sample.height = 90;
   const sampleContext = sample.getContext('2d', {willReadFrequently: true});
   const green = ([red, g, blue]) => g > red + 60 && g > blue + 50;
   const frame = () => {
     sampleContext.drawImage($('remote'), 0, 0, 160, 90);
     return [[24,20],[141,78]].map(([x,y]) => sampleContext.getImageData(x,y,1,1).data);
   };
   await wait('Screen and camera inset over WebRTC', () => {
     const [screen, inset] = frame();
     return green(screen) && inset[0] > 65 && Math.abs(inset[0] - inset[1]) < 15 && Math.abs(inset[0] - inset[2]) < 15;
   });
   toggleTrack('video');
   await wait('Camera inset hidden while screen remains live', () => frame().every(green));
   toggleTrack('video');
   await wait('Camera inset returns', () => { const [screen,inset] = frame(); return green(screen) && !green(inset); });
   displayTrack.stop();
   displayTrack.dispatchEvent(new Event('ended'));
   await wait('Camera sender restored when screen capture ends', () => cameraSender.track === cameraTrack && combined.readyState === 'ended');
   require($('screenShare').getAttribute('aria-pressed') === 'false' && !window.screenError, 'Screen share did not reset');
   require(!$('screenPreview').srcObject && $('screenPreview').hidden && !$('callPanel').classList.contains('callSharing'), 'Screen preview survived stopping a share');
   require(remote.srcObject?.getVideoTracks().length===1,'Stopping share removed the other camera');
   const userAgent=navigator.userAgent;
   Object.defineProperty(navigator,'userAgent',{configurable:true,value:'Android SamsungBrowser/29.0'});
   media.getDisplayMedia=undefined;
   await extraScreen();
   require($('screenShareStatus').textContent.includes('Samsung Internet can view shared screens') && cameraSender.track===cameraTrack, 'Samsung fallback affected the active call');
   Object.defineProperty(navigator,'userAgent',{configurable:true,value:userAgent});
   const lateDisplay = displayCanvas.captureStream(1);
   let approveShare;
   media.getDisplayMedia = () => new Promise(resolve => { approveShare = resolve; });
   const activeCall = call;
   const choosing = extraScreen();
   call = null;
   try {
     approveShare(lateDisplay);
     await choosing;
     require(lateDisplay.getVideoTracks()[0].readyState === 'ended', 'Screen capture survived the end of the call');
     require(cameraSender.track === cameraTrack, 'A delayed screen chooser changed the call');
   } finally {
     call = activeCall;
     lateDisplay.getTracks().forEach(track => track.stop());
   }
 } finally {
   if (call.share) await extraScreenStop(call);
   displayTrack.stop();
   clearInterval(displayTimer);
   media.getDisplayMedia = originalDisplay;
 }
 toggleTrack('audio');require(!stream.getAudioTracks()[0].enabled&&$('mute').getAttribute('aria-pressed')==='true','Mute failed');toggleTrack('audio');require(stream.getAudioTracks()[0].enabled,'Unmute failed');toggleTrack('video');require(!stream.getVideoTracks()[0].enabled,'Camera off failed');toggleTrack('video');require(stream.getVideoTracks()[0].enabled,'Camera on failed');packCallMinimize(true);require($('callPanel').classList.contains('callMini'),'Minimize failed');packCallMinimize(false);require(!$('callPanel').classList.contains('callMini'),'Expand failed');return {preflight:'passed',lateCapture:'released',localAudio:'packets received',localVideo:'packets received',screenAndCamera:'passed',mute:'passed',camera:'passed',dock:'passed'}
 }finally{a.close();b.close();otherCamera?.stop();stream?.getTracks().forEach(t=>t.stop());receivedCleanup();call={video:true}}
 function receivedCleanup(){$('remote').srcObject=null}
 });
 await page.setViewportSize({width:1366,height:768});
 await page.locator('#callFullscreen').click();
 await page.waitForFunction(()=>document.fullscreenElement===$('callPanel')&&document.querySelector('.stage').clientHeight>500);
 await page.locator('#callFullscreen').click();
 await page.waitForFunction(()=>!document.fullscreenElement&&!$('callPanel').classList.contains('callFullscreen'));
 await page.evaluate(()=>{$('callPanel').requestFullscreen=()=>Promise.reject(new DOMException('Fullscreen blocked'))});
 await page.locator('#callFullscreen').click();
 await page.waitForFunction(()=>!document.fullscreenElement&&$('callPanel').classList.contains('callFullscreen')&&document.querySelector('.stage').clientHeight>500);
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>!$('callPanel').classList.contains('callFullscreen'));
 await page.setViewportSize({width:320,height:640});
 await page.locator('#callMinimize').click();
 const bar=await page.locator('.callWindow').boundingBox();
 assert.ok(bar.width>=300&&bar.height<=60,'The minimized phone call should be a single bar');
 assert.ok(await page.locator('#hangup').isVisible()&&await page.getByRole('button',{name:'Restore call'}).isVisible());
 assert.ok(!await page.locator('#callMore').isVisible());
 await page.getByRole('button',{name:'Restore call'}).click();
 await page.waitForFunction(()=>!$('callPanel').classList.contains('callMini'));
 const recovery=await page.evaluate(async()=>{
   const media=navigator.mediaDevices,originalCapture=media.getUserMedia;
   const constraints=[];
   media.getUserMedia=async options=>{
     constraints.push(options);
     if(options.audio!==true)throw new DOMException('Unsupported audio constraints','OverconstrainedError');
     return new MediaStream();
   };
   await stableMedia(call);
   media.getUserMedia=originalCapture;

   const now=Date.now(),rtc={signalingState:'stable',connectionState:'connected',iceConnectionState:'failed'};
   call={saved:true,pc:rtc,phase:'recovering',recovery:{downAt:now-2000,requestAt:0}};
   const iceFailureDetected=!stableConnected(call);
   let restarts=0,ended=false;
   window.stableRestart=async()=>{restarts++};
   window.endCall=async()=>{ended=true};
   Object.defineProperty(navigator,'onLine',{configurable:true,value:false});
   await stableTick(call);
   const waitedOffline=restarts===0&&!!call.recovery.offlineAt&&!ended;
   call.recovery.offlineAt-=180000;
   call.recovery.downAt-=180000;
   Object.defineProperty(navigator,'onLine',{configurable:true,value:true});
   await stableTick(call);
   return {defaultCapture:constraints.length===2&&constraints[1].audio===true&&constraints[1].video===true,iceFailureDetected,waitedOffline,retriedOnline:restarts===1&&!ended};
 });
 assert.deepEqual(recovery,{defaultCapture:true,iceFailureDetected:true,waitedOffline:true,retriedOnline:true});
 console.log('GENESIS LOCAL MEDIA '+JSON.stringify({...result,remoteFace:'passed',samsungFallback:'passed',fullscreen:'passed',phoneBar:'passed',recovery:'passed'}));
 await ctx.close();
}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));fs.rmSync(directory,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
