// Chromium decodes the actual outgoing track using synthetic display and camera. No devices or networking.
const assert=require('node:assert/strict');
const { chromium }=require('playwright');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PACK_TEST_CHROMIUM?{executablePath:process.env.PACK_TEST_CHROMIUM,args:['--no-zygote','--single-process','--disable-gpu']}: {})});
 try {
  const page=await browser.newPage();
  await page.route('http://localhost/pack-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Synthetic share test</title>'}));
  await page.goto('http://localhost/pack-test');
  await page.setContent('<section id="callPanel"><video id="screenPreview" autoplay muted playsinline hidden></video><video id="localVideo" autoplay muted playsinline hidden></video><p id="screenShareStatus"></p><button id="screenShare"></button></section>');
  await page.addScriptTag({path:path.join(__dirname,'../extras.js')});
  const result=await page.evaluate(async()=>{
   const $=window.$=id=>document.getElementById(id);
   window.report=e=>{throw e};
   window.stableConnected=()=>true;
   window.stableQuality=async()=>{};
   const wait=async(fn,label)=>{
    for(let i=0;i<160;i++){if(fn())return;await new Promise(r=>setTimeout(r,50));}
    throw Error('Timed out: '+label);
   };
   const feeds=[];
   function synthetic(color){
    const canvas=document.createElement('canvas');
    canvas.width=640;canvas.height=360;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=color;ctx.fillRect(0,0,640,360);
    const stream=canvas.captureStream(25);
    const timer=setInterval(()=>ctx.fillRect(0,0,640,360),40);
    feeds.push(()=>{clearInterval(timer);stream.getTracks().forEach(t=>t.stop());});
    return stream;
   }
   const remote=document.createElement('video');
   remote.muted=true;remote.autoplay=true;remote.playsInline=true;
   document.body.append(remote);
   try {
    const camera=synthetic('#18de22'), screen=synthetic('#1627e2');
    const camTrack=camera.getVideoTracks()[0];
    // The sender is simulated; the resulting canvas track is decoded, not mocked.
    const sender={track:camTrack,async replaceTrack(track){
     this.track=track;
     remote.srcObject=new MediaStream([track]);
     await remote.play();
    }};
    await sender.replaceTrack(camTrack);
    const sample=document.createElement('canvas');
    sample.width=100;sample.height=100;
    const ctx=sample.getContext('2d',{willReadFrequently:true});
    const at=(x,y)=>{
      if(remote.readyState<2)return [0,0,0];
      ctx.drawImage(remote,0,0,100,100);
      return [...ctx.getImageData(x,y,1,1).data];
    };
    const green=p=>p[1]>120&&p[2]<110,blue=p=>p[2]>120&&p[1]<110;
    await wait(()=>green(at(45,40)),'camera before sharing');
    const c=window.call={video:true,stream:camera,pc:{getSenders:()=>[sender]},recovery:{}};
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getDisplayMedia:async()=>screen}});
    // Self view stays detached and paused throughout: the outgoing compositor needs its own source.
    await window.extraScreen();
    if(!c.screenComposite)throw Error('missing canvas share');
    const outgoing=c.screenComposite.track;
    await wait(()=>blue(at(45,40))&&green(at(87,88)),'shared display and camera tile on receiver');
    camTrack.enabled=false;
    await wait(()=>blue(at(45,40))&&blue(at(87,88)),'camera off removes tile');
    camTrack.enabled=true;
    await wait(()=>blue(at(45,40))&&green(at(87,88)),'camera on restores tile');
    // Browser share bar can stop the stream while the call remains connected.
    screen.getVideoTracks()[0].stop();
    screen.getVideoTracks()[0].dispatchEvent(new Event('ended'));
    await wait(()=>!c.share&&green(at(45,40)),'camera restored after browser share stop');
    if(sender.track!==camTrack||outgoing.readyState!=='ended'||document.querySelector('.packShareCameraSource')||$('screenPreview').srcObject!==null||!$('screenPreview').hidden)throw Error('share resources not cleared');
    return 'synthetic receiver saw screen, camera on/off/on, then camera restored and share released';
   } finally{feeds.forEach(done=>done());remote.srcObject=null;}
  });
  assert.match(result,/camera on\/off\/on/);
  console.log(result);
 } finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
