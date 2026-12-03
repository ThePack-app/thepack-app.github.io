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
const extract=(file,name)=>{const s=fs.readFileSync(path.join(root,file),'utf8').split('\n').find(x=>x.startsWith('function '+name+'(')||x.startsWith('async function '+name+'(')||x.startsWith('const '+name+'='));assert.ok(s,name);return s};
const code=[
"const $=id=>document.getElementById(id),ng$=$;let call=null,ngPreflight=null,ngAudioContext=null,ngMeterFrame=0,ngPreflightGeneration=0,ngPrefs={lowData:false};const stableDevicePrefs=()=>({});const notice=()=>{};",
...['stableAudioConstraints','stableVideoConstraints','stableMedia'].map(n=>extract('pack-call-stability.js',n)),
...['ngStopTest','ngTestMedia'].map(n=>extract('pack-nextgen.js',n)),extract('app.js','toggleTrack'),extract('app.js','packCallMinimize')
].join('\n');
const source='<!doctype html><meta charset="utf-8"><dialog id="ngPreflightDialog"><video id="ngTestVideo" autoplay muted playsinline></video><i id="ngMicMeter"></i><p id="ngTestStatus"></p></dialog><div id="callPanel"><section class="callWindow"><button id="callMinimize"></button><button id="mute"></button><button id="camera"></button></section></div><video id="remote" autoplay muted playsinline></video><script>'+code+'</script>';
const server=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(source)});
(async()=>{let browser;const directory=fs.mkdtempSync(path.join(os.tmpdir(),'pack-camera-'));try{const videoFixture=writeCameraFixture(directory);await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;browser=await chromium.launch({args:['--use-fake-device-for-media-stream',`--use-file-for-fake-video-capture=${videoFixture}`,'--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']});const ctx=await browser.newContext({permissions:['camera','microphone'],serviceWorkers:'block'});await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());const page=await ctx.newPage();await page.goto(origin+'/');const result=await page.evaluate(async()=>{
 const require=(x,m)=>{if(!x)throw Error(m)};const wait=async(label,fn,ms=15000)=>{const end=performance.now()+ms;while(!await fn()){if(performance.now()>end)throw Error(label+' timed out');await new Promise(r=>setTimeout(r,100))}};
 $('ngPreflightDialog').showModal();await ngTestMedia();require(ngPreflight?.getTracks().length===2,'Preflight tracks missing');const pre=ngPreflight.getTracks();ngStopTest();$('ngPreflightDialog').close();require(pre.every(t=>t.readyState==='ended')&&!$('ngTestVideo').srcObject,'Preflight failed to release');
 // Delayed capture after closing the dialog must be discarded, not reattached.
 const media=navigator.mediaDevices,real=media.getUserMedia.bind(media);let release;media.getUserMedia=async c=>{const s=await real(c);await new Promise(r=>release=r);window.delayedTracks=s.getTracks();return s};
 $('ngPreflightDialog').showModal();const pending=ngTestMedia();await wait('Delayed camera capture',()=>!!release);ngStopTest();$('ngPreflightDialog').close();release();await pending;media.getUserMedia=real;require(window.delayedTracks.every(t=>t.readyState==='ended')&&!ngPreflight,'Late capture leaked');
 const a=new RTCPeerConnection({iceServers:[]}),b=new RTCPeerConnection({iceServers:[]});let stream;try{
 call={video:true};stream=await stableMedia(call);call.stream=stream;for(const t of stream.getTracks())a.addTrack(t,stream);
 const qa=[],qb=[];a.onicecandidate=e=>{if(e.candidate){if(b.remoteDescription)b.addIceCandidate(e.candidate).catch(()=>{});else qb.push(e.candidate)}};b.onicecandidate=e=>{if(e.candidate){if(a.remoteDescription)a.addIceCandidate(e.candidate).catch(()=>{});else qa.push(e.candidate)}};
 const received=new MediaStream();b.ontrack=e=>{received.addTrack(e.track);$('remote').srcObject=received};await a.setLocalDescription(await a.createOffer());await b.setRemoteDescription(a.localDescription);for(const c of qb)await b.addIceCandidate(c);await b.setLocalDescription(await b.createAnswer());await a.setRemoteDescription(b.localDescription);for(const c of qa)await a.addIceCandidate(c);
 await wait('Peer connection',()=>a.connectionState==='connected'&&b.connectionState==='connected'&&received.getTracks().length===2);
 await wait('Inbound audio and video',async()=>{const s=await b.getStats();let audio=false,video=false;s.forEach(r=>{if(r.type==='inbound-rtp'&&r.packetsReceived>0){if((r.kind||r.mediaType)==='audio')audio=true;if((r.kind||r.mediaType)==='video')video=true}});return audio&&video});
 toggleTrack('audio');require(!stream.getAudioTracks()[0].enabled&&$('mute').getAttribute('aria-pressed')==='true','Mute failed');toggleTrack('audio');require(stream.getAudioTracks()[0].enabled,'Unmute failed');toggleTrack('video');require(!stream.getVideoTracks()[0].enabled,'Camera off failed');toggleTrack('video');require(stream.getVideoTracks()[0].enabled,'Camera on failed');packCallMinimize(true);require($('callPanel').classList.contains('callMini'),'Minimize failed');packCallMinimize(false);require(!$('callPanel').classList.contains('callMini'),'Expand failed');return {preflight:'passed',lateCapture:'released',localAudio:'packets received',localVideo:'packets received',mute:'passed',camera:'passed',dock:'passed'}
 }finally{a.close();b.close();stream?.getTracks().forEach(t=>t.stop());receivedCleanup();call=null}
 function receivedCleanup(){$('remote').srcObject=null}
 });console.log('GENESIS LOCAL MEDIA '+JSON.stringify(result));await ctx.close()}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));fs.rmSync(directory,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
