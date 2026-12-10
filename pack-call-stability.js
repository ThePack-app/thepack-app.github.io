// Pack call resilience: caller is the sole ICE restart offerer to avoid glare.
const stable$=id=>document.getElementById(id);
const stableLive=c=>!!c&&call===c&&!!c.pc&&c.pc.signalingState!=='closed';
const stableConnected=c=>{
  if(!stableLive(c))return false;
  const {connectionState,iceConnectionState}=c.pc;
  if(['failed','disconnected','closed'].includes(iceConnectionState))return false;
  return connectionState==='connected'||(!connectionState&&['connected','completed'].includes(iceConnectionState));
};
const stableVideoConstraints=(id='',quality='auto')=>({...(id?{deviceId:{exact:id}}:{facingMode:{ideal:'user'}}),width:{ideal:quality==='low'?320:1280},height:{ideal:quality==='low'?240:720},frameRate:{ideal:quality==='low'?12:30,max:30}});
const stableAudioConstraints=id=>({...(id?{deviceId:{exact:id}}:{}),echoCancellation:true,noiseSuppression:true,autoGainControl:true,sampleRate:{ideal:48000},channelCount:{ideal:1},latency:{ideal:.02}});
function stablePreferOpus(c){try{const codecs=RTCRtpReceiver.getCapabilities?.('audio')?.codecs||[];if(!codecs.some(x=>x.mimeType.toLowerCase()==='audio/opus'))return;const ordered=[...codecs.filter(x=>x.mimeType.toLowerCase()==='audio/opus'),...codecs.filter(x=>x.mimeType.toLowerCase()!=='audio/opus')];for(const t of c.pc.getTransceivers())if(t.sender.track?.kind==='audio')t.setCodecPreferences?.(ordered)}catch{}}
function stableStatus(c,t){if(call===c){stable$('callRecovery').textContent=t}}
function stablePrepare(c){c.recovery={attempts:0,nonce:null,started:0,busy:false,requestAt:0,downAt:0,offlineAt:0,mode:'auto',lastMode:null,weak:0,good:0,lastSample:null,signalBusy:false,signalAgain:false,closed:false,mediaBusy:false};stable$('callVideoQuality').value='auto';stable$('callRecovery').textContent='';stable$('callRepair').disabled=true;const e=stable$('callNetwork41');if(e)e.textContent='Waiting for call connection…'}
function stableClear(c){const r=c.recovery;if(!r)return;r.closed=true;clearInterval(r.timer);clearTimeout(r.mediaTimer);if(c.pc){c.pc.oniceconnectionstatechange=null;c.pc.onconnectionstatechange=null}for(const t of c.stream?.getTracks()||[])t.onended=null;stable$('callRepair').disabled=true}
function stableTrack(c,t){packBgBind(c,t);t.onended=()=>{if(call===c&&c.stream?.getTracks().includes(t)){stableStatus(c,(t.kind==='video'?'Camera':'Microphone')+' disconnected. Open Devices to select it again.');stable$('callRepair').disabled=false}}}
// Local per-account device preference; only explicit selections are remembered.
function stableDevicePrefs(){try{return user?JSON.parse(localStorage.getItem('pack-call-devices41:'+user.id)||'{}'):{} }catch{return {}}}
function stableRemember(kind,id){if(!user)return;try{const d=stableDevicePrefs();d[kind]=id||'';localStorage.setItem('pack-call-devices41:'+user.id,JSON.stringify(d))}catch{}}
async function stableDiagnostics(c){if(!stableLive(c))return;const e=stable$('callNetwork41'),r=c.recovery;if(!e||!r||r.diagnosticsBusy)return;r.diagnosticsBusy=true;const pc=c.pc;try{const stats=await pc.getStats();if(!stableLive(c))return;let pair=null,transport=null,remoteAudio=null,remoteVideo=null;stats.forEach(x=>{if(x.type==='transport'&&x.selectedCandidatePairId)transport=x;if(x.type==='candidate-pair'&&x.nominated&&x.state==='succeeded')pair=x;if(x.type==='remote-inbound-rtp'){if((x.kind||x.mediaType)==='audio')remoteAudio=x;else if((x.kind||x.mediaType)==='video')remoteVideo=x}});if(transport)pair=stats.get(transport.selectedCandidatePairId)||pair;hyperSample(c,stats,pair);const fmt=(v,scale,suffix)=>Number.isFinite(v)?Math.round(v*scale)+suffix:'—';const audio=c.stream?.getAudioTracks()[0];e.textContent='Connection: '+(pc.connectionState||pc.iceConnectionState)+ ' · ICE: '+pc.iceConnectionState+' · Path: '+(stats.get(pair?.localCandidateId)?.candidateType||'not selected')+' · Relay: '+(c.turnServers?'available':'unavailable')+' · RTT: '+fmt(pair?.currentRoundTripTime,1000,' ms')+' · Outbound capacity: '+fmt(pair?.availableOutgoingBitrate,0.001,' kb/s')+' · Remote audio loss: '+fmt(remoteAudio?.fractionLost,100,'%')+' · Remote video loss: '+fmt(remoteVideo?.fractionLost,100,'%')+' · Mic: '+(!audio?'unavailable':!audio.enabled?'muted':audio.muted?'interrupted':audio.readyState); }catch{if(stableLive(c))e.textContent='Network statistics unavailable in this browser.'}finally{r.diagnosticsBusy=false}}
async function stableMedia(c){
  const media=navigator.mediaDevices;
  if(!media?.getUserMedia)throw Error('Camera and microphone require HTTPS and a supported browser.');
  const prefs=stableDevicePrefs(),quality=ngPrefs?.lowData?'low':'auto';
  const rememberVideo=c.video&&prefs.video;
  const capture=(audioId='',videoId='')=>media.getUserMedia({
    audio:stableAudioConstraints(audioId),
    video:c.video?stableVideoConstraints(videoId,quality):false
  });
  let stream;
  try{
    try{
      stream=await capture(prefs.audio,rememberVideo||'');
    }catch(e){
      if(call!==c||!['NotFoundError','OverconstrainedError'].includes(e.name)||!prefs.audio&&!rememberVideo)throw e;
      stream=await capture();
    }
  }catch(e){
    if(call!==c||!['OverconstrainedError','NotReadableError','TypeError'].includes(e.name))throw e;
    // Some mobile camera drivers accept only the browser's default capture settings.
    stream=await media.getUserMedia({audio:true,video:!!c.video});
  }
  if(call!==c){
    stream.getTracks().forEach(t=>t.stop());
    throw Error('Call cancelled');
  }
  return stream;
}
function stableAttach(c){const pc=c.pc,r=c.recovery;stable$('callRepair').disabled=false;for(const t of c.stream.getTracks())stableTrack(c,t);pc.onconnectionstatechange=()=>stableState(c);pc.oniceconnectionstatechange=()=>stableState(c);r.timer=setInterval(()=>{if(!stableLive(c))return;stableTick(c).catch(()=>{});stableQuality(c).catch(()=>{});stableDiagnostics(c).catch(()=>{})},2000);if(typeof ngPrefs!=='undefined'&&ngPrefs.lowData){r.mode='low';stable$('callVideoQuality').value='low'}stableApplyQuality(c,r.mode==='low'?'low':'normal').catch(()=>{});stableAudioPriority(c).catch(()=>{})}
function stableState(c){if(!stableLive(c))return;const r=c.recovery,pc=c.pc;if(stableConnected(c)){const first=!c.connectedAt;c.connectedAt=c.connectedAt||Date.now();c.phase='connected';clearTimeout(c.timeout);stopRing(c);r.downAt=0;if(!r.busy&&!r.nonce){r.attempts=0;stableStatus(c,'');callStatus('Connected')}if(first){if(c.hyper)c.hyper.connected=performance.now();stableAudioPriority(c).catch(()=>{});pcDevices().then(()=>{if(call===c)stable$('callDevices').hidden=true}).catch(()=>{})}packBgPlay(c);return}if(!c.saved||!['connecting','connected','recovering'].includes(c.phase))return;if(['failed','disconnected'].includes(pc.connectionState)||['failed','disconnected'].includes(pc.iceConnectionState)){r.downAt=r.downAt||Date.now();c.phase='recovering';clearTimeout(c.timeout);callStatus('Connection interrupted — recovering…');stableStatus(c,'Trying to keep this call connected.');if(pc.connectionState==='failed'||pc.iceConnectionState==='failed')stableTick(c).catch(()=>{})}}
async function stableSignalPoll(c){if(!stableLive(c)||!c.saved)return;try{await readEvents(c)}catch{}}
async function stableRestart(c,manual=false){if(!stableLive(c)||!c.saved||navigator.onLine===false||!['connecting','connected','recovering'].includes(c.phase))return;const pc=c.pc,r=c.recovery,now=Date.now();if(r.busy||r.nonce||now-r.requestAt<5000)return;if(r.attempts>=3){stableStatus(c,'Automatic recovery limit reached. End and redial, or try Reconnect.');if(!manual)return;r.attempts=0}r.requestAt=now;r.attempts++;r.downAt=r.downAt||now;c.phase='recovering';clearTimeout(c.timeout);callStatus('Reconnecting…');stableStatus(c,'Recovery attempt '+r.attempts+' of 3');if(c.direction==='in'){try{await event(c,'restart_request',{})}catch(e){stableStatus(c,'Could not contact the caller. Checking connection again…')}return}r.busy=true;const nonce=crypto.randomUUID();try{hyperStop(c);if(!stableLive(c))return;if(pc.signalingState==='have-local-offer')await pc.setLocalDescription({type:'rollback'});if(!stableLive(c)||pc.signalingState!=='stable')throw Error('Signaling busy');await packTurnApply(c,6500);if(!stableLive(c)||pc.signalingState!=='stable')return;await pc.setLocalDescription(await pc.createOffer({iceRestart:true}));await gather(pc);if(!stableLive(c))return;r.nonce=nonce;r.started=Date.now();const desc=pc.localDescription;await event(c,'restart_offer',{type:'offer',sdp:desc.sdp,nonce})}catch(e){if(stableLive(c)){r.nonce=null;stableStatus(c,'Recovery attempt failed; retrying if needed.')}}finally{r.busy=false}}
async function stableEvent(c,ev){const r=c.recovery,pc=c.pc;if(!stableLive(c)||!r||!['connecting','connected','recovering'].includes(c.phase))return;if(ev.kind==='restart_request'&&c.direction==='out'){stableRestart(c).catch(()=>{});return}const p=ev.payload;if(!p||typeof p.nonce!=='string'||typeof p.sdp!=='string')return;if(ev.kind==='restart_offer'&&c.direction==='in'){if(r.busy)return;r.busy=true;r.downAt=r.downAt||Date.now();c.phase='recovering';clearTimeout(c.timeout);callStatus('Reconnecting…');try{hyperStop(c);if(!stableLive(c))return;await packTurnApply(c,6500);if(!stableLive(c))return;await pc.setRemoteDescription({type:'offer',sdp:p.sdp});if(!stableLive(c))return;await pc.setLocalDescription(await pc.createAnswer());await gather(pc);if(!stableLive(c))return;await event(c,'restart_answer',{type:'answer',sdp:pc.localDescription.sdp,nonce:p.nonce});r.requestAt=Date.now();stableState(c)}catch(e){if(stableLive(c))stableStatus(c,'Could not answer recovery offer. Waiting for retry.')}finally{r.busy=false;if(stableConnected(c))stableState(c)}return}if(ev.kind==='restart_answer'&&c.direction==='out'&&r.nonce===p.nonce&&pc.signalingState==='have-local-offer'){await pc.setRemoteDescription({type:'answer',sdp:p.sdp});if(!stableLive(c))return;r.nonce=null;r.started=0;stableState(c)}}
async function stableTick(c){
  if(!stableLive(c)||!c.saved)return;
  const r=c.recovery,pc=c.pc,now=Date.now();
  if(navigator.onLine===false){
    r.offlineAt=r.offlineAt||now;
    return;
  }
  if(r.offlineAt){
    if(r.downAt)r.downAt+=now-Math.max(r.offlineAt,r.downAt);
    r.offlineAt=0;
  }
  if(r.busy||c.connectedAt&&now<(c.bgAudio?.resumeUntil||0))return;
  if(r.nonce&&now-r.started>22000){
    r.busy=true;
    r.nonce=null;
    r.started=0;
    stableStatus(c,'No recovery answer yet. Retrying…');
    try{if(pc.signalingState==='have-local-offer')await pc.setLocalDescription({type:'rollback'})}
    catch{}
    finally{r.busy=false}
    if(!stableLive(c))return;
  }
  if(stableConnected(c)&&!r.nonce){
    if(c.phase!=='connected'||r.downAt)stableState(c);
    return;
  }
  if(!['connecting','recovering','connected'].includes(c.phase))return;
  const failed=pc.connectionState==='failed'||pc.iceConnectionState==='failed';
  if(!failed&&pc.connectionState!=='disconnected'&&pc.iceConnectionState!=='disconnected'&&c.phase!=='recovering'){
    if(c.phase!=='connecting')return;
    r.downAt=r.downAt||now;
    if(now-r.downAt<15000)return;
    stableStatus(c,c.turnServers?'No media path yet; retrying connection.':'No media path yet; relay unavailable. Retrying direct connection.');
  }
  r.downAt=r.downAt||now;
  if(now-r.downAt>120000){
    await endCall('Unable to recover the connection. Please redial.');
    return;
  }
  if(!r.nonce&&now-r.downAt>=(failed?1000:3000)&&now-r.requestAt>=8000)await stableRestart(c);
}
const PACK_VIDEO_PROFILES=Object.freeze({survival:{bitrate:100000,fps:10,height:144},low:{bitrate:250000,fps:15,height:240},normal:{bitrate:750000,fps:24,height:480},high:{bitrate:2200000,fps:30,height:720},full:{bitrate:4000000,fps:30,height:1080},ultra:{bitrate:6000000,fps:60,height:1080}});
const PACK_VIDEO_ORDER=['survival','low','normal','high','full','ultra'];
async function stableAudioPriority(c){if(!stableLive(c))return;const s=c.pc.getSenders().find(s=>s.track?.kind==='audio');if(!s)return;try{const p=s.getParameters();if(!p.encodings?.length)return;for(const e of p.encodings){e.priority='high';e.networkPriority='high';e.maxBitrate=80000}try{await s.setParameters(p)}catch{const fallback=s.getParameters();if(fallback.encodings?.length){for(const e of fallback.encodings)e.maxBitrate=80000;await s.setParameters(fallback)}}}catch{}}
async function stableApplyQuality(c,mode){if(!stableLive(c)||!c.video||c.share)return;const r=c.recovery;if(r.lastMode===mode||r.mediaBusy||r.applying)return;const s=c.pc.getSenders().find(s=>s.track?.kind==='video');if(!s)return;const q=PACK_VIDEO_PROFILES[mode]||PACK_VIDEO_PROFILES.normal,t=s.track;r.applying=true;try{const capture=q.height>=1080?'1080-'+q.fps:mode==='survival'||mode==='low'?'low':'720';if(r.capture!==capture&&t.applyConstraints&&!document.hidden&&!packBgIsPiP()&&Date.now()>=(c.bgAudio?.resumeUntil||0)){const h=capture==='low'?320:capture==='720'?720:1080;try{await t.applyConstraints({width:{ideal:Math.round(h*16/9)},height:{ideal:h},frameRate:{ideal:q.fps,max:q.fps}});r.capture=capture}catch{}}if(!stableLive(c)||c.share||s.track!==t)return;const p=s.getParameters();if(!p.encodings?.length)return;const settings=t.getSettings?.()||{},h=Math.min(settings.width||720,settings.height||720);for(const e of p.encodings){e.maxBitrate=q.bitrate;e.maxFramerate=q.fps;e.scaleResolutionDownBy=Math.max(1,h/q.height)}p.degradationPreference='maintain-framerate';try{await s.setParameters(p)}catch{const fallback=s.getParameters();if(!fallback.encodings?.length)return;for(const e of fallback.encodings)e.maxBitrate=q.bitrate;await s.setParameters(fallback)}if(stableLive(c))r.lastMode=mode}catch{}finally{r.applying=false}}
function stableNetworkTier(pair,remote,out){const rtt=pair?.currentRoundTripTime,bw=pair?.availableOutgoingBitrate,loss=remote?.fractionLost,known=Number.isFinite(bw)&&bw>0;if(rtt>.55||loss>.13||(known&&bw<180000))return 'survival';if(rtt>.35||loss>.07||(known&&bw<350000))return 'low';if(out?.qualityLimitationReason==='cpu'||rtt>.22||loss>.03||(known&&bw<1200000))return 'normal';if(!known||!Number.isFinite(rtt))return 'normal';if(bw>10000000&&rtt<.10&&!(loss>.008))return 'ultra';if(bw>6500000&&rtt<.14&&!(loss>.015))return 'full';if(bw>3000000&&rtt<.18&&!(loss>.02))return 'high';return 'normal'}
async function stableQuality(c){if(!stableConnected(c)||!c.video||c.share)return;const r=c.recovery;if(r.qualityBusy)return;r.qualityBusy=true;try{if(r.mode!=='auto'){await stableApplyQuality(c,r.mode);return}const stats=await c.pc.getStats();if(!stableLive(c))return;let pair=null,transport=null,remote=null,out=null;stats.forEach(x=>{if(x.type==='transport'&&x.selectedCandidatePairId)transport=x;if(x.type==='candidate-pair'&&x.nominated&&x.state==='succeeded')pair=x;if(x.type==='remote-inbound-rtp'&&(x.kind==='video'||x.mediaType==='video'))remote=x;if(x.type==='outbound-rtp'&&(x.kind==='video'||x.mediaType==='video')&&!x.isRemote)out=x});if(transport)pair=stats.get(transport.selectedCandidatePairId)||pair;let tier=stableNetworkTier(pair,remote,out);const cur=PACK_VIDEO_ORDER.indexOf(r.lastMode||'normal'),goal=PACK_VIDEO_ORDER.indexOf(tier);let target=r.lastMode||'normal';if(goal<cur){r.weak++;r.good=0;if(goal<=1||r.weak>=2)target=PACK_VIDEO_ORDER[goal]}else if(goal>cur){r.good++;r.weak=0;if(r.good>=5)target=PACK_VIDEO_ORDER[cur+1]}else{r.good=0;r.weak=0}if(target!==r.lastMode){await stableApplyQuality(c,target);if(r.lastMode===target){r.good=0;r.weak=0;stableStatus(c,'HyperLink Auto · '+target+' video target')}}}finally{r.qualityBusy=false}}
function stableWire(){stable$('callVideoQuality').onchange=()=>{if(!call?.recovery)return;call.recovery.mode=stable$('callVideoQuality').value;call.recovery.lastMode=null;stableQuality(call).catch(()=>{})};stable$('callRepair').onclick=()=>{const c=call;if(!c?.pc)return;stable$('remoteVideo').play().catch(()=>{});stableRestart(c,true).catch(e=>notice(e.message))};window.addEventListener('online',async()=>{
  const c=call;
  if(!c?.pc)return;
  await stableSignalPoll(c);
  if(stableLive(c)&&!stableConnected(c))stableRestart(c).catch(()=>{});
});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&call?.pc)packBgResume('stable-visible')})}
