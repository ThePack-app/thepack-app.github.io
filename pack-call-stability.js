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
const STABLE_HISTORY_KEY='pack.nova.connection-history.v1';
function stableHistoryRead(){try{const v=JSON.parse(localStorage.getItem(STABLE_HISTORY_KEY)||'[]');return Array.isArray(v)?v.filter(x=>x&&typeof x.time==='number'&&typeof x.event==='string').slice(0,30):[]}catch{return []}}
function stableHistoryRecord(event,detail=''){
 try{const items=stableHistoryRead();items.unshift({time:Date.now(),event:String(event).slice(0,48),detail:String(detail).slice(0,140)});localStorage.setItem(STABLE_HISTORY_KEY,JSON.stringify(items.slice(0,30)));stableHistoryRender()}catch{}
}
function stablePatternInsight(items,now=Date.now()){
 const recent=(Array.isArray(items)?items:[]).filter(x=>x&&Number.isFinite(x.time)&&x.time<=now&&now-x.time<=7*86400000);
 const count=(event)=>recent.filter(x=>x.event===event).length;
 const interruptions=count('Connection interrupted'),offline=count('Device offline'),retries=count('Recovery attempt');
 const device=recent.filter(x=>/Microphone disconnected|Camera disconnected|device unavailable/i.test(String(x.detail||''))).length;
 if(device>=2)return {title:'Repeated device interruptions',message:'A camera or microphone has disconnected repeatedly. Check the device cable, battery, browser permission and selected device before the next call.',kind:'device'};
 if(offline>=2)return {title:'Repeated network dropouts',message:'This device has gone offline more than once recently. Check Wi-Fi stability or try another trusted network; Nova cannot diagnose the router or school network policy directly.',kind:'network'};
 if(interruptions>=3||retries>=5)return {title:'Recurring call instability',message:'Recent calls show repeated interruptions or recovery attempts. Try a steadier network and pause large uploads or downloads. If this happens only on one network, its firewall or policy may be involved.',kind:'network'};
 if(interruptions>=1||retries>=2)return {title:'Some connection trouble detected',message:'Nova has seen a recent interruption. Keep video on Auto or Data Saver and let Nova monitor the next call.',kind:'watch'};
 return {title:'No recurring problem detected',message:'Nova has not found a repeated connection or device issue in the recent local history.',kind:'healthy'};
}
function stableSelfHealingProfile(items,lowData=false){
 const insight=stablePatternInsight(items);
 if(lowData)return {mode:'low',audioBitrate:32000,reason:'Data Saver is enabled in Pack settings.'};
 if(insight.kind==='network')return {mode:'low',audioBitrate:32000,reason:'Recent network problems detected. Nova is starting with Data Saver and prioritizing voice.'};
 if(insight.kind==='device')return {mode:'auto',audioBitrate:64000,reason:'Recent device interruptions detected. Nova will keep automatic quality and prioritize a stable voice connection.'};
 if(insight.kind==='watch')return {mode:'auto',audioBitrate:48000,reason:'Recent call interruptions detected. Nova is using automatic quality with extra voice protection.'};
 return {mode:'auto',audioBitrate:64000,reason:'Nova is using automatic quality and monitoring the connection.'};
}
function stableDiagnosticCenter(c=call){
 const root=stable$('callNovaDiagnostics');
 if(!root)return;
 const recent=stableHistoryRead().filter(x=>/^(Recovery attempt|Network returned|Device offline|Connection interrupted|Call connected|Nova quality|Nova voice|Nova diagnosis|Nova recovery started|Nova recovery success|Nova recovery failed)$/.test(x.event)).slice(0,8);
 const list=stable$('callNovaActions');
 if(list){
  list.replaceChildren();
  if(!recent.length){const li=document.createElement('li');li.textContent='No recovery actions recorded on this device yet.';list.append(li)}
  else for(const item of recent){const li=document.createElement('li');const when=new Date(item.time).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});li.textContent=when+' · '+item.event+(item.detail?' — '+item.detail:'');list.append(li)}
 }
 const status=stable$('callNovaDiagnosisText');
 if(status&&!c?.recovery)status.textContent='Start a call to see live diagnostics.';
}
function stableNovaTimelineRender(items=stableHistoryRead()){
 const list=stable$('callNovaTimelineList');
 if(!list)return;
 const rows=(Array.isArray(items)?items:[]).slice(0,12);
 list.replaceChildren();
 if(!rows.length){const li=document.createElement('li');li.textContent='Nova has not recorded any actions on this device yet.';list.append(li);return}
 for(const item of rows){
  const li=document.createElement('li'),head=document.createElement('div'),kind=document.createElement('span'),time=document.createElement('time'),detail=document.createElement('p'),outcome=document.createElement('small');
  const event=String(item.event||'');
  const detection=/diagnosis|offline|interrupted|disconnected/i.test(event)?'Detected':/quality|voice|recovery started|Recovery attempt/i.test(event)?'Action':/success|failed|connected|returned/i.test(event)?'Follow-up':'Event';
  kind.textContent=detection;time.dateTime=new Date(item.time).toISOString();time.textContent=new Date(item.time).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
  head.append(kind,time);detail.textContent=event+(item.detail?' — '+item.detail:'');
  const later=rows.filter(x=>x.time>item.time);
  const follow=later.find(x=>['Nova recovery success','Nova recovery failed','Connection interrupted','Call connected'].includes(x.event));
  if(follow&&detection==='Action'){
   outcome.textContent=follow.event==='Nova recovery success'?'Follow-up: connection restored afterward.':follow.event==='Nova recovery failed'?'Follow-up: recovery did not restore the connection.':follow.event==='Connection interrupted'?'Follow-up: another interruption was recorded.':'Follow-up: call connection was recorded.';
  }else if(detection==='Action')outcome.textContent='Outcome: waiting for a later connection event; improvement is not confirmed.';
  li.append(head,detail);if(outcome.textContent)li.append(outcome);list.append(li);
 }
}
function stableDashboardRender(c=call){
 const root=stable$('callNovaDashboard');
 if(!root)return;
 const items=stableHistoryRead(),insight=stablePatternInsight(items),r=c?.recovery;
 stableNovaTimelineRender(items);
 const mode=r?.mode||'auto',tier=r?.lastTier||'waiting',stage=r?.stage||'idle';
 const recent=items.filter(x=>Date.now()-x.time<=86400000).length;
 const set=(id,value)=>{const e=stable$(id);if(e)e.textContent=value};
 set('callNovaMode',mode==='auto'?'Automatic':mode==='low'?'Data Saver':mode.toUpperCase());
 set('callNovaNetwork',tier==='waiting'?'Waiting for call':tier.charAt(0).toUpperCase()+tier.slice(1));
 set('callNovaRecovery',stage==='idle'?'Standing by':stage.charAt(0).toUpperCase()+stage.slice(1));
 set('callNovaEvents',String(recent));
 const samples=Array.isArray(r?.networkSamples)?r.networkSamples:[];
 const latest=samples.length?samples[samples.length-1].score:null;
 const health=stableNovaHealthBreakdown(latest,items);
 const healthScore=health.score;
 set('callNovaHealthScore',String(healthScore)+'/100');
 set('callNovaHealthLabel',health.label);
 const factors=stable$('callNovaHealthFactors');
 if(factors){
  factors.replaceChildren();
  for(const factor of health.factors){
   const li=document.createElement('li'),name=document.createElement('span'),value=document.createElement('strong');
   name.textContent=factor.label;
   value.textContent=(factor.points>0?'+':'')+factor.points;
   li.append(name,value);factors.append(li);
  }
  const total=document.createElement('li'),name=document.createElement('span'),value=document.createElement('strong');
  name.textContent='Final score'+(health.clamped?' (bounded to 0–100)':'');
  value.textContent=healthScore+'/100';
  total.className='nova-health-total';total.append(name,value);factors.append(total);
 }
 set('callNovaDecision',r?.lastMode?'Currently applying '+r.lastMode+' video quality':insight.kind==='device'?'Check selected camera or microphone':insight.kind==='network'?'Using voice-first Data Saver':'Monitoring connection automatically');
 const recommendation=stableNovaRecommendation({items,samples,healthScore,online:navigator.onLine!==false,mode});
 const recTitle=stable$('callNovaRecommendationTitle'),recDetail=stable$('callNovaRecommendationDetail'),recSteps=stable$('callNovaRecommendationSteps'),recRoot=stable$('callNovaRecommendation');
 if(recTitle)recTitle.textContent=recommendation.title;
 if(recDetail)recDetail.textContent=recommendation.detail;
 if(recRoot)recRoot.dataset.kind=recommendation.kind;
 if(recSteps){recSteps.replaceChildren();for(const step of recommendation.steps){const li=document.createElement('li');li.textContent=step;recSteps.append(li)}}
 root.dataset.health=insight.kind;
 stableDiagnosticCenter(c);
}
function stableHistoryRender(){
 const list=stable$('callNovaHistoryList');const items=stableHistoryRead();const insight=stablePatternInsight(items);const insightEl=stable$('callNovaInsight');if(insightEl)insightEl.textContent=insight.title+' — '+insight.message;stableDashboardRender();if(!list)return;list.replaceChildren();
 if(!items.length){const li=document.createElement('li');li.textContent='No connection events recorded yet.';list.append(li);return}
 for(const item of items){const li=document.createElement('li'),time=document.createElement('time'),detail=document.createElement('span');time.dateTime=new Date(item.time).toISOString();time.textContent=new Date(item.time).toLocaleString();detail.textContent=' · '+item.event+(item.detail?' — '+item.detail:'');li.append(time,detail);list.append(li)}
}
function stableStage(c,stage,message=''){
 const r=c?.recovery;
 if(!stableLive(c)||!r||r.closed)return false;
 if(stage==='restored'&&!stableConnected(c))return false;
 if(stage==='reconnecting'&&!['connecting','recovering'].includes(c.phase))return false;
 if(stage==='restored')stableHistoryRecord('Nova recovery success',message||'Connection restored.');
 else if(stage==='failed')stableHistoryRecord('Nova recovery failed',message||'Recovery could not restore the connection.');
 else if(stage==='reconnecting')stableHistoryRecord('Nova recovery started',message||'Nova began a reconnect attempt.');

 const e=stable$('callRecovery');
 if(!e)return false;
 r.stage=stage;
 e.dataset.stage=stage;
 e.setAttribute('aria-atomic','true');
 if(message)e.textContent=message;
 return true;
}
function stableStatus(c,t){if(call===c){stable$('callRecovery').textContent=t}}
const STABLE_NOVA_PREFS_KEY='pack.nova.preferences.v1';
function stableNovaPrefs(){
 const defaults={autoRecovery:true,optimization:'balanced',dataSaver:false,networkProfile:'auto'};
 try{const saved=JSON.parse(localStorage.getItem(STABLE_NOVA_PREFS_KEY)||'{}');return {autoRecovery:saved.autoRecovery!==false,optimization:['gentle','balanced','aggressive'].includes(saved.optimization)?saved.optimization:'balanced',dataSaver:saved.dataSaver===true,networkProfile:['auto','wifi','mobile','restricted'].includes(saved.networkProfile)?saved.networkProfile:'auto'}}catch{return defaults}
}
function stableSaveNovaPrefs(prefs){
 const safe={autoRecovery:prefs.autoRecovery!==false,optimization:['gentle','balanced','aggressive'].includes(prefs.optimization)?prefs.optimization:'balanced',dataSaver:prefs.dataSaver===true,networkProfile:['auto','wifi','mobile','restricted'].includes(prefs.networkProfile)?prefs.networkProfile:'auto'};
 try{localStorage.setItem(STABLE_NOVA_PREFS_KEY,JSON.stringify(safe))}catch{}
 return safe;
}
function stableNovaProfilePolicy(profile,tier){
 const order=['survival','low','normal','high','full','ultra'];
 if(profile==='restricted')return {tier:'survival',audioBitrate:24000,cap:'survival',label:'Restricted network'};
 if(profile==='mobile')return {tier, audioBitrate:Math.min(32000,stableAudioBitrate(tier)),cap:order[Math.min(order.indexOf(tier),1)],label:'Mobile data'};
 return {tier,audioBitrate:stableAudioBitrate(tier),cap:null,label:profile==='wifi'?'Wi-Fi':'Automatic'};
}
function stableNovaSettingsInit(){
 const prefs=stableNovaPrefs(),recovery=stable$('callNovaAutoRecovery'),optimization=stable$('callNovaOptimization'),dataSaver=stable$('callNovaDataSaver'),networkProfile=stable$('callNovaNetworkProfile');
 if(recovery)recovery.checked=prefs.autoRecovery;
 if(optimization)optimization.value=prefs.optimization;
 if(dataSaver)dataSaver.checked=prefs.dataSaver;
 if(networkProfile)networkProfile.value=prefs.networkProfile;
 const summary=stable$('callNovaSettingsStatus');
 if(summary)summary.textContent=(prefs.autoRecovery?'Automatic recovery on':'Automatic recovery off')+' · '+prefs.optimization+' · '+(prefs.dataSaver?'Data Saver on':'Data Saver off')+' · '+prefs.networkProfile+' profile';
}
function stableQualityPreference(){try{const value=localStorage.getItem('pack.call.video-quality.v1');return ['auto','survival','low','normal','high','full','ultra'].includes(value)?value:'auto'}catch{return 'auto'}}
function stablePrepare(c){stableNovaSettingsInit();const clearHistory=stable$('callNovaHistoryClear');if(clearHistory)clearHistory.onclick=()=>{try{localStorage.removeItem(STABLE_HISTORY_KEY)}catch{}stableHistoryRender()};const preferred=stableQualityPreference();c.recovery={attempts:0,nonce:null,started:0,busy:false,requestAt:0,downAt:0,offlineAt:0,mode:preferred,lastMode:null,weak:0,good:0,audioBitrate:64000,audioWeak:0,audioGood:0,lastTier:null,lastSample:null,signalBusy:false,signalAgain:false,closed:false,mediaBusy:false,deviceRecoveryAttempts:{audio:0,video:0},deviceRecoveryBusy:{audio:false,video:false}};stable$('callVideoQuality').value=preferred;stable$('callRecovery').textContent='';stable$('callRecovery').dataset.stage='idle';c.recovery.stage='idle';stable$('callRepair').disabled=true;const e=stable$('callNetwork41');if(e)e.textContent='Waiting for call connection…'}
function stableClear(c){const r=c.recovery;if(!r)return;r.closed=true;r.stage='idle';const recoveryEl=stable$('callRecovery');if(recoveryEl){recoveryEl.textContent='';recoveryEl.dataset.stage='idle'}clearInterval(r.timer);clearTimeout(r.mediaTimer);if(c.pc){c.pc.oniceconnectionstatechange=null;c.pc.onconnectionstatechange=null}for(const t of c.stream?.getTracks()||[])t.onended=null;stable$('callRepair').disabled=true}
function stableTrack(c,t){
  packBgBind(c,t);
  t.onended=()=>{
    if(call!==c||!c.stream?.getTracks().includes(t)||c.recovery?.closed)return;
    const kind=t.kind;
    stableStage(c,'diagnosing',(kind==='video'?'Camera':'Microphone')+' disconnected. Nova is checking for another device…');
    stable$('callRepair').disabled=false;
    stableRecoverDevice(c,kind,t).catch(()=>{});
  };
}
async function stableRecoverDevice(c,kind,endedTrack){
  const r=c?.recovery;
  if(!stableLive(c)||!r||r.closed||c.phase==='ending'||c.phase==='ended'||(kind==='video'&&(!c.video||c.share)))return false;
  if(r.deviceRecoveryBusy[kind]||r.deviceRecoveryAttempts[kind]>=2)return false;
  r.deviceRecoveryBusy[kind]=true;
  const attempt=++r.deviceRecoveryAttempts[kind];
  try{
    await new Promise(resolve=>setTimeout(resolve,attempt===1?900:2200));
    if(!stableLive(c)||r.closed||c.stream?.getTracks().find(t=>t.kind===kind)!==endedTrack)return false;
    const devices=await navigator.mediaDevices.enumerateDevices();
    if(!stableLive(c))return false;
    const deviceKind=kind==='audio'?'audioinput':'videoinput';
    const available=devices.filter(d=>d.kind===deviceKind&&d.deviceId);
    const previous=endedTrack.getSettings?.().deviceId||'';
    const replacement=available.find(d=>d.deviceId!==previous)||available[0];
    if(!replacement){
      stableStatus(c,(kind==='video'?'Camera':'Microphone')+' unavailable. Connect a device, then use Devices to retry.');
      return false;
    }
    if(endedTrack.enabled===false){
      stableStatus(c,(kind==='video'?'Camera':'Microphone')+' was off when it disconnected. Use Devices to restore it when ready.');
      return false;
    }
    stableStage(c,'optimizing','Nova found another '+(kind==='video'?'camera':'microphone')+' and is switching to it…');
    await pcReplace(kind,replacement.deviceId,{recovery:true,quiet:true});
    if(!stableLive(c))return false;
    r.deviceRecoveryAttempts[kind]=0;
    if(stableConnected(c))stableStage(c,'restored',(kind==='video'?'Camera':'Microphone')+' restored by Nova.');else stableStatus(c,(kind==='video'?'Camera':'Microphone')+' restored by Nova.');
    return true;
  }catch(error){
    if(!stableLive(c))return false;
    const denied=['NotAllowedError','PermissionDeniedError','SecurityError'].includes(error?.name);
    stableStatus(c,denied
      ?'Nova cannot restore this device because browser permission is blocked. Allow access, then select Retry in Devices.'
      :(kind==='video'?'Camera':'Microphone')+' could not be restored automatically. Open Devices to retry or choose another device.');
    return false;
  }finally{
    r.deviceRecoveryBusy[kind]=false;
  }
}
// Local per-account device preference; only explicit selections are remembered.
function stableDevicePrefs(){try{return user?JSON.parse(localStorage.getItem('pack-call-devices41:'+user.id)||'{}'):{} }catch{return {}}}
function stableRemember(kind,id){if(!user)return;try{const d=stableDevicePrefs();d[kind]=id||'';localStorage.setItem('pack-call-devices41:'+user.id,JSON.stringify(d))}catch{}}
function stableCallDiagnosis(pc,pair,localCandidate,remoteCandidate,online,turnConfigured){
 if(online===false)return 'Device is offline. Nova has paused reconnect attempts until the network returns.';
 const state=pc?.iceConnectionState||pc?.connectionState||'unknown';
 if(state==='failed'&&!pair)return turnConfigured===false?'No connection path was established. A relay server is not configured, and this network may restrict direct calling.':'No connection path was established. A firewall or network policy may be restricting calling; Nova cannot identify the exact rule.';
 if(state==='disconnected'&&!pair)return 'The call lost its network path. Nova is checking whether it can reconnect.';
 if(!pair)return 'No active network path is selected yet. Nova is still checking the connection.';
 const local=localCandidate?.candidateType||'unknown',remote=remoteCandidate?.candidateType||'unknown';
 if(local==='relay'||remote==='relay')return 'Call is using a relay path. This can help on restricted networks, though it may add delay.';
 if(local==='host'&&remote==='host')return 'Call is using a direct local-network path. If the other person is on another network, Nova may need another route.';
 if(local==='srflx'||remote==='srflx')return 'Call is using a direct internet path. Network delay and packet-loss readings show how steady it is.';
 return 'A network path is active. Nova is monitoring its delay, packet loss and available bandwidth.';
}
function stableNovaRecommendation({items=[],samples=[],healthScore=75,online=true,mode='auto',now=Date.now()}={}){
 const recent=(Array.isArray(items)?items:[]).filter(x=>x&&Number.isFinite(x.time)&&x.time<=now&&now-x.time<=86400000);
 const failures=recent.filter(x=>x.event==='Nova recovery failed').length;
 const deviceIssues=recent.filter(x=>/device unavailable|Microphone disconnected|Camera disconnected/i.test(String(x.event||'')+' '+String(x.detail||''))).length;
 const interruptions=recent.filter(x=>x.event==='Connection interrupted').length;
 const trend=stableNetworkTrend(samples);
 if(online===false)return {title:'Reconnect your device first',detail:'Your device appears offline. Nova will wait for the network before retrying.',steps:['Reconnect to Wi-Fi or mobile data.','When online, return to the call and let Nova check the route.'],kind:'offline'};
 if(failures>=2)return {title:'Check the network route',detail:'Nova has recorded multiple failed recoveries in the last 24 hours.',steps:['Try a different trusted network if available.','If this is a school or managed network, calling may be restricted by its policy.','Use the in-call reconnect control after the network is ready.'],kind:'network'};
 if(deviceIssues>=1)return {title:'Check your camera or microphone',detail:'A recent device event suggests a camera or microphone became unavailable.',steps:['Open browser site settings and confirm camera and microphone permission.','Check that the device is connected and not being used by another app.','Choose the intended device in Pack’s Devices controls.'],kind:'device'};
 if(trend.kind==='worsening'||interruptions>=2||healthScore<50)return {title:'Reduce call demand',detail:'Recent call measurements or events suggest the connection needs attention.',steps:['Switch video quality to Data Saver or Low.','Pause large downloads, uploads, and heavy browser tabs.','Move closer to a stronger Wi-Fi signal if possible.'],kind:'network'};
 if(mode==='low')return {title:'Keep voice prioritized',detail:'Data Saver is active, which reduces video demand to help protect the call.',steps:['Keep Data Saver on while the network is unstable.','Turn video off temporarily if audio also becomes unreliable.'],kind:'watch'};
 if(samples.length<4)return {title:'Let Nova collect more call data',detail:'There are not enough live samples yet for a confident connection recommendation.',steps:['Keep the call active briefly so Nova can collect measurements.','If audio or video is already failing, check browser permissions and network access.'],kind:'waiting'};
 if(trend.kind==='improving')return {title:'The connection is recovering',detail:'Recent measurements are improving. Keep the current settings while Nova monitors.',steps:['Avoid switching networks during the call.','Keep heavy downloads paused until the call is stable.'],kind:'improving'};
 return {title:'No action needed right now',detail:'Nova has not detected a strong reason to change your current call setup.',steps:['Keep your current quality setting.','Nova will continue monitoring the connection.'],kind:'healthy'};
}
function stableNovaHealthBreakdown(networkScore,items,now=Date.now()){
 const recent=(Array.isArray(items)?items:[]).filter(x=>x&&Number.isFinite(x.time)&&x.time<=now&&now-x.time<=86400000);
 const failures=recent.filter(x=>x.event==='Nova recovery failed').length;
 const successes=recent.filter(x=>x.event==='Nova recovery success').length;
 const interruptions=recent.filter(x=>x.event==='Connection interrupted').length;
 const deviceIssues=recent.filter(x=>/device unavailable|Microphone disconnected|Camera disconnected/i.test(String(x.event||'')+' '+String(x.detail||''))).length;
 const base=Number.isFinite(networkScore)?Math.max(0,Math.min(100,networkScore)):75;
 const factors=[
  {label:Number.isFinite(networkScore)?'Current network estimate':'Network baseline (waiting for live stats)',points:Math.round(base)},
  {label:'Failed recoveries ('+failures+')',points:-Math.min(24,failures*8)},
  {label:'Connection interruptions ('+interruptions+')',points:-Math.min(18,interruptions*6)},
  {label:'Device issues ('+deviceIssues+')',points:-Math.min(12,deviceIssues*6)},
  {label:'Successful recoveries ('+successes+')',points:Math.min(8,successes*2)}
 ];
 const raw=factors.reduce((sum,f)=>sum+f.points,0);
 const score=Math.max(0,Math.min(100,Math.round(raw)));
 return {score,label:stableNovaHealthLabel(score),base,raw,factors,clamped:score!==Math.round(raw)};
}
function stableNovaHealthScore(networkScore,items,now=Date.now()){
 return stableNovaHealthBreakdown(networkScore,items,now).score;
}
function stableNovaHealthLabel(score){
 return score>=85?'Excellent':score>=70?'Good':score>=50?'Fair':'Needs attention';
}
function stableNetworkTrend(samples){
 const rows=(Array.isArray(samples)?samples:[]).filter(x=>x&&Number.isFinite(x.time)&&Number.isFinite(x.score)).slice(-8);
 if(rows.length<4)return {title:'Building connection history',message:'Nova needs a few more live samples before it can tell whether this call is improving or worsening.',kind:'waiting'};
 const mid=Math.floor(rows.length/2),avg=a=>a.reduce((n,x)=>n+x.score,0)/a.length;
 const earlier=avg(rows.slice(0,mid)),later=avg(rows.slice(mid)),delta=earlier-later;
 if(delta>=12)return {title:'Connection is getting worse',message:'Recent call measurements have declined. Try steadier Wi-Fi or reduce video quality.',kind:'worsening'};
 if(delta<=-12)return {title:'Connection is improving',message:'Recent call measurements are better than the earlier samples.',kind:'improving'};
 return {title:'Connection is holding steady',message:'Recent call measurements have not changed significantly.',kind:'steady'};
}
function stableNetworkScore(pair,remoteAudio,remoteVideo,localAudio,outVideo){
 const rtt=Number.isFinite(pair?.currentRoundTripTime)?pair.currentRoundTripTime*1000:null;
 const loss=[remoteAudio?.fractionLost,remoteVideo?.fractionLost].filter(Number.isFinite);
 const lost=loss.length?Math.max(...loss)*100:null;
 const jitter=Number.isFinite(localAudio?.jitter)?localAudio.jitter*1000:null;
 let score=100;
 if(rtt!==null)score-=Math.min(40,Math.max(0,rtt-80)*.08);
 if(lost!==null)score-=Math.min(35,lost*3);
 if(jitter!==null)score-=Math.min(25,Math.max(0,jitter-10)*.5);
 if(outVideo?.qualityLimitationReason==='cpu')score-=15;
 return Math.max(0,Math.min(100,Math.round(score)));
}
function stableNetworkInsight({online=true,pair=null,localCandidate=null,remoteCandidate=null,outVideo=null,remoteAudio=null,remoteVideo=null,localAudio=null}={}){
 if(online===false)return {kind:'offline',title:'Device offline',message:'Your device has no network connection. Nova will pause retries until it returns.'};
 const state=pair?'connected':'no-path';
 if(!pair)return {kind:'route',title:'Call route unavailable',message:'No active media path is selected. Check whether this network permits real-time calling; Nova cannot identify a specific firewall rule.'};
 const rtt=pair.currentRoundTripTime,bandwidth=pair.availableOutgoingBitrate;
 const losses=[remoteAudio?.fractionLost,remoteVideo?.fractionLost].filter(Number.isFinite);
 const loss=losses.length?Math.max(...losses):null;
 const jitter=Number.isFinite(localAudio?.jitter)?localAudio.jitter*1000:null;
 const cpu=outVideo?.qualityLimitationReason==='cpu';
 const relay=localCandidate?.candidateType==='relay'||remoteCandidate?.candidateType==='relay';
 if(cpu)return {kind:'device',title:'Device performance is limiting video',message:'The browser reports CPU-limited video encoding. Close heavy tabs or apps, keep the device cool, or lower video quality.'};
 if(Number.isFinite(loss)&&loss>.08||Number.isFinite(jitter)&&jitter>45||Number.isFinite(rtt)&&rtt>.45)
  return {kind:'network',title:'Network quality is limiting the call',message:'Delay, packet loss or audio jitter is elevated. Try stronger Wi-Fi, move closer to the router, or pause large downloads.'};
 if(Number.isFinite(bandwidth)&&bandwidth>0&&bandwidth<350000)
  return {kind:'network',title:'Limited upload capacity',message:'Available upload capacity is low. Nova is prioritizing voice and reducing video demand.'};
 if(relay)return {kind:'route',title:'Call is using a relay route',message:'A relay is carrying the call. This can help across restricted networks, but may add delay; it does not by itself mean there is a problem.'};
 if(localCandidate?.candidateType==='host'&&remoteCandidate?.candidateType==='host')
  return {kind:'route',title:'Direct local route',message:'The call is using a local-network path. If participants are on separate networks, another route may be needed.'};
 return {kind:'healthy',title:'Connection looks steady',message:'No strong network or device warning is visible in the current call statistics.'};
}
function stableCallHealth(pair,remoteAudio,remoteVideo,localAudio,audio,c){
 if(!stableLive(c))return 'Call ended.';
 if(!audio||audio.readyState==='ended')return 'Microphone unavailable. Check your selected microphone in Devices.';
 if(audio.muted)return 'Microphone is temporarily interrupted. Check the device connection and browser permissions.';
 if(audio.enabled===false)return 'Your microphone is muted.';
 const rtt=pair?.currentRoundTripTime;
 const lossValues=[remoteAudio?.fractionLost,remoteVideo?.fractionLost].filter(Number.isFinite);
 const loss=lossValues.length?Math.max(...lossValues):null;
 const jitter=Number.isFinite(localAudio?.jitter)?localAudio.jitter*1000:null;
 const bandwidth=pair?.availableOutgoingBitrate;
 if(!pair)return 'No active network path is selected yet. Nova is still checking the connection.';
 if(Number.isFinite(rtt)&&rtt>.55)return 'High network delay is affecting the call. Try moving closer to Wi-Fi or pausing other downloads.';
 if(Number.isFinite(loss)&&loss>.10)return 'Network packets are being lost. Move closer to your router or switch to a steadier network.';
 if(Number.isFinite(jitter)&&jitter>45)return 'Your connection is unstable. Try a stronger Wi-Fi signal; Nova is protecting voice first.';
 if(Number.isFinite(bandwidth)&&bandwidth>0&&bandwidth<180000)return 'Very limited upload bandwidth. Nova is reducing video to help keep audio connected.';
 if(Number.isFinite(rtt)&&rtt>.25)return 'Network delay is elevated. Audio should remain prioritized while Nova adjusts video.';
 if(Number.isFinite(loss)&&loss>.03)return 'Some network packets are being lost. Nova is monitoring the call and adjusting video.';
 if(Number.isFinite(jitter)&&jitter>25)return 'Audio timing is uneven. A steadier Wi-Fi connection may improve sound.';
 if(Number.isFinite(bandwidth)&&bandwidth>0&&bandwidth<900000)return 'Upload bandwidth is limited. Nova is balancing video quality to protect the call.';
 if(c.video&&!c.stream?.getVideoTracks().some(t=>t.readyState==='live'))return 'Camera is unavailable. Check Devices or reconnect the camera.';
 return 'Connection looks healthy. Nova is monitoring audio and video.';
}
async function stableDiagnostics(c){
 if(!stableLive(c))return;
 const e=stable$('callNetwork41'),r=c.recovery;
 if(!e||!r||r.diagnosticsBusy)return;
 r.diagnosticsBusy=true;
 const pc=c.pc;
 try{
  const stats=await pc.getStats();
  if(!stableLive(c))return;
  let pair=null,transport=null,remoteAudio=null,remoteVideo=null,localAudio=null,outVideo=null;
  stats.forEach(x=>{
   if(x.type==='transport'&&x.selectedCandidatePairId)transport=x;
   if(x.type==='candidate-pair'&&x.nominated&&x.state==='succeeded')pair=x;
   if(x.type==='remote-inbound-rtp'){
    if((x.kind||x.mediaType)==='audio')remoteAudio=x;
    else if((x.kind||x.mediaType)==='video')remoteVideo=x;
   }
   if(x.type==='inbound-rtp'&&(x.kind||x.mediaType)==='audio'&&!x.isRemote)localAudio=x;
   if(x.type==='outbound-rtp'&&(x.kind||x.mediaType)==='video'&&!x.isRemote)outVideo=x;
  });
  if(transport)pair=stats.get(transport.selectedCandidatePairId)||pair;
  hyperSample(c,stats,pair);
  const fmt=(v,scale,suffix)=>Number.isFinite(v)?Math.round(v*scale)+suffix:'—';
  const audio=c.stream?.getAudioTracks()[0];
  const localCandidate=stats.get(pair?.localCandidateId),remoteCandidate=stats.get(pair?.remoteCandidateId);
  const diagnosis=stableCallDiagnosis(pc,pair,localCandidate,remoteCandidate,navigator.onLine,c.turnServers);
  const networkInsight=stableNetworkInsight({online:navigator.onLine,pair,localCandidate,remoteCandidate,outVideo,remoteAudio,remoteVideo,localAudio});
  r.networkSamples=Array.isArray(r.networkSamples)?r.networkSamples:[];
  r.networkSamples.push({time:Date.now(),score:stableNetworkScore(pair,remoteAudio,remoteVideo,localAudio,outVideo)});
  r.networkSamples=r.networkSamples.slice(-8);
  const trend=stableNetworkTrend(r.networkSamples);
  r.lastHealthScore=stableNovaHealthScore(r.networkSamples[r.networkSamples.length-1]?.score,stableHistoryRead());
  const healthScoreEl=stable$('callNovaHealthScore');if(healthScoreEl)healthScoreEl.textContent=r.lastHealthScore+'/100';
  const healthLabelEl=stable$('callNovaHealthLabel');if(healthLabelEl)healthLabelEl.textContent=stableNovaHealthLabel(r.lastHealthScore);
  if(r.lastNetworkInsight!==networkInsight.kind){r.lastNetworkInsight=networkInsight.kind;stableHistoryRecord('Nova diagnosis',networkInsight.title);}
  const pattern=stablePatternInsight(stableHistoryRead());
  const insightEl=stable$('callNovaInsight');if(insightEl)insightEl.textContent=pattern.title+' — '+pattern.message;
  const health=stableCallHealth(pair,remoteAudio,remoteVideo,localAudio,audio,c);
  const technical='Connection: '+(pc.connectionState||pc.iceConnectionState)+' · ICE: '+pc.iceConnectionState+' · Path: '+(stats.get(pair?.localCandidateId)?.candidateType||'not selected')+' · Relay: '+(c.turnServers?'available':'unavailable')+' · RTT: '+fmt(pair?.currentRoundTripTime,1000,' ms')+' · Outbound capacity: '+fmt(pair?.availableOutgoingBitrate,0.001,' kb/s')+' · Remote audio loss: '+fmt(remoteAudio?.fractionLost,100,'%')+' · Remote video loss: '+fmt(remoteVideo?.fractionLost,100,'%')+' · Audio jitter: '+fmt(localAudio?.jitter,1000,' ms')+' · Audio packets lost: '+fmt(localAudio?.packetsLost,1,'')+' · Mic: '+(!audio?'unavailable':!audio.enabled?'muted':audio.muted?'interrupted':audio.readyState);
  e.textContent=diagnosis+' '+health+' '+technical;const diagnosisText=stable$('callNovaDiagnosisText');if(diagnosisText)diagnosisText.textContent=networkInsight.title+'. '+networkInsight.message+' Trend: '+trend.title+'. '+trend.message+' '+diagnosis+' '+health;stableDiagnosticCenter(c);
 }catch{if(stableLive(c))e.textContent='Nova could not read network statistics in this browser. The call may still work normally.'}
 finally{r.diagnosticsBusy=false}
}
async function stableMediaExplain(error){
  if(error?.name==='NotAllowedError'||error?.name==='PermissionDeniedError'||error?.name==='SecurityError')
    return Error('Camera or microphone access is blocked. Allow Pack to use the device in your browser site settings, then try again. On a managed school device, an administrator may block access.');
  if(error?.name==='NotFoundError'||error?.name==='DevicesNotFoundError')
    return Error('No camera or microphone was found. Connect a device or check that one is available, then try again.');
  if(error?.name==='NotReadableError'||error?.name==='TrackStartError')
    return Error('The camera or microphone is busy or unavailable. Close other apps or tabs using it, then try again.');
  if(error?.name==='OverconstrainedError')
    return Error('The selected camera or microphone does not support the requested settings. Open Devices and choose another device.');
  if(error?.name==='AbortError')
    return Error('The camera or microphone could not start. Try selecting the device again.');
  return error instanceof Error?error:Error('Camera or microphone could not start. Check browser permissions and device availability.');
}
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
function stableAttach(c){const pc=c.pc,r=c.recovery;stable$('callRepair').disabled=false;for(const t of c.stream.getTracks())stableTrack(c,t);pc.onconnectionstatechange=()=>stableState(c);pc.oniceconnectionstatechange=()=>stableState(c);r.timer=setInterval(()=>{if(!stableLive(c))return;stableTick(c).catch(()=>{});stableQuality(c).catch(()=>{});stableDiagnostics(c).catch(()=>{})},2000);const preferred=stableQualityPreference(),profile=stableSelfHealingProfile(stableHistoryRead(),typeof ngPrefs!=='undefined'&&!!ngPrefs.lowData);const manual=preferred!=='auto';r.mode=manual?preferred:profile.mode;stable$('callVideoQuality').value=r.mode;r.audioBitrate=profile.audioBitrate;stableStatus(c,manual?'Manual '+r.mode+' video quality selected. Nova will continue protecting voice and monitoring the connection.':profile.reason);stableDashboardRender(c);stableApplyQuality(c,r.mode==='auto'?'normal':r.mode).catch(()=>{});stableAudioPriority(c,profile.audioBitrate).catch(()=>{})}
function stableState(c){if(!stableLive(c))return;const r=c.recovery,pc=c.pc;if(stableConnected(c)){const first=!c.connectedAt;c.connectedAt=c.connectedAt||Date.now();c.phase='connected';stableHistoryRecord('Call connected','Media path established');clearTimeout(c.timeout);stopRing(c);r.downAt=0;if(!r.busy&&!r.nonce){r.attempts=0;r.exhaustedNotice=false;if(r.downAt||r.stage==='reconnecting'||r.stage==='diagnosing'||r.stage==='waiting')stableStage(c,'restored','Connection restored. Nova is monitoring call quality.');else if(r.stage!=='restored')stableStage(c,'idle','');callStatus('Connected')}if(first){if(c.hyper)c.hyper.connected=performance.now();stableAudioPriority(c).catch(()=>{});pcDevices().then(()=>{if(call===c)stable$('callDevices').hidden=true}).catch(()=>{})}packBgPlay(c);return}if(!c.saved||!['connecting','connected','recovering'].includes(c.phase))return;if(['failed','disconnected'].includes(pc.connectionState)||['failed','disconnected'].includes(pc.iceConnectionState)){r.downAt=r.downAt||Date.now();stableHistoryRecord('Connection interrupted',pc.connectionState+' / ICE '+pc.iceConnectionState);c.phase='recovering';clearTimeout(c.timeout);callStatus('Connection interrupted — recovering…');stableStage(c,'diagnosing','Connection interrupted. Nova is diagnosing the call…');if(pc.connectionState==='failed'||pc.iceConnectionState==='failed')stableTick(c).catch(()=>{})}}
async function stableSignalPoll(c){if(!stableLive(c)||!c.saved)return;try{await readEvents(c)}catch{}}
async function stableRestart(c,manual=false){if(!manual&&!stableNovaPrefs().autoRecovery)return;if(!stableLive(c)||!c.saved||navigator.onLine===false||!['connecting','connected','recovering'].includes(c.phase))return;const pc=c.pc,r=c.recovery,now=Date.now();if(r.busy||r.nonce||now-r.requestAt<3000)return;if(r.attempts>=6){if(!r.exhaustedNotice){r.exhaustedNotice=true;stableStatus(c,'Nova paused automatic retries after six attempts to avoid wasting data. Use Reconnect or redial when your network is ready.')}if(!manual)return;r.attempts=0;r.exhaustedNotice=false}r.requestAt=now;r.attempts++;stableHistoryRecord('Recovery attempt',r.attempts+' of 6 · reconnect requested');stableDiagnosticCenter(c);r.downAt=r.downAt||now;c.phase='recovering';clearTimeout(c.timeout);callStatus('Reconnecting…');stableStage(c,'reconnecting','Nova is reconnecting · attempt '+r.attempts+' of 6');if(c.direction==='in'){try{await event(c,'restart_request',{})}catch(e){stableStatus(c,'Could not contact the caller. Checking connection again…')}return}r.busy=true;const nonce=crypto.randomUUID();try{hyperStop(c);if(!stableLive(c))return;if(pc.signalingState==='have-local-offer')await pc.setLocalDescription({type:'rollback'});if(!stableLive(c)||pc.signalingState!=='stable')throw Error('Signaling busy');await packTurnPrefetch();await packTurnApply(c,6500);if(!stableLive(c)||pc.signalingState!=='stable')return;await pc.setLocalDescription(await pc.createOffer({iceRestart:true}));await gather(pc);if(!stableLive(c))return;r.nonce=nonce;r.started=Date.now();const desc=pc.localDescription;await event(c,'restart_offer',{type:'offer',sdp:desc.sdp,nonce})}catch(e){if(stableLive(c)){r.nonce=null;stableStatus(c,'Recovery attempt failed; retrying if needed.')}}finally{r.busy=false}}
async function stableEvent(c,ev){const r=c.recovery,pc=c.pc;if(!stableLive(c)||!r||!['connecting','connected','recovering'].includes(c.phase))return;if(ev.kind==='restart_request'&&c.direction==='out'){stableRestart(c).catch(()=>{});return}const p=ev.payload;if(!p||typeof p.nonce!=='string'||typeof p.sdp!=='string')return;if(ev.kind==='restart_offer'&&c.direction==='in'){if(r.busy)return;r.busy=true;r.downAt=r.downAt||Date.now();c.phase='recovering';clearTimeout(c.timeout);callStatus('Reconnecting…');stableStage(c,'reconnecting','Nova is responding to a connection recovery request…');try{hyperStop(c);if(!stableLive(c))return;await packTurnPrefetch();await packTurnApply(c,6500);if(!stableLive(c))return;await pc.setRemoteDescription({type:'offer',sdp:p.sdp});if(!stableLive(c))return;await pc.setLocalDescription(await pc.createAnswer());await gather(pc);if(!stableLive(c))return;await event(c,'restart_answer',{type:'answer',sdp:pc.localDescription.sdp,nonce:p.nonce});r.requestAt=Date.now();stableState(c)}catch(e){if(stableLive(c))stableStatus(c,'Could not answer recovery offer. Waiting for retry.')}finally{r.busy=false;if(stableConnected(c))stableState(c)}return}if(ev.kind==='restart_answer'&&c.direction==='out'&&r.nonce===p.nonce&&pc.signalingState==='have-local-offer'){await pc.setRemoteDescription({type:'answer',sdp:p.sdp});if(!stableLive(c))return;r.nonce=null;r.started=0;stableState(c)}}
function stableRetryPlan({failed=false,disconnected=false,connecting=false,attempts=0,elapsed=0}){
 const delays=[4000,8000,14000,22000,32000,45000];
 const count=Math.max(0,Math.floor(Number(attempts)||0));
 if(count>=6)return {wait:true,exhausted:true,delay:0};
 if(connecting&&!failed&&!disconnected&&elapsed<15000)return {wait:true,exhausted:false,delay:15000};
 if(disconnected&&!failed&&elapsed<8000)return {wait:true,exhausted:false,delay:8000};
 return {wait:false,exhausted:false,delay:delays[Math.min(count,delays.length-1)]};
}
async function stableTick(c){
  if(!stableLive(c)||!c.saved)return;
  const r=c.recovery,pc=c.pc,now=Date.now();
  if(navigator.onLine===false){
    if(!r.offlineAt)stableHistoryRecord('Device offline','Automatic retries paused');
    r.offlineAt=r.offlineAt||now;
    stableStage(c,'waiting','Your device is offline. Nova will pause reconnect attempts and resume when the network returns.');
    callStatus('Waiting for network…');
    return;
  }
  if(r.offlineAt){
    if(r.downAt)r.downAt+=now-Math.max(r.offlineAt,r.downAt);
    r.offlineAt=0;
    stableHistoryRecord('Network returned','Checking call connection');
    stableStage(c,'diagnosing','Network detected again. Nova is checking the call and will reconnect if needed.');
  }
  if(r.busy||c.connectedAt&&now<(c.bgAudio?.resumeUntil||0))return;
  if(r.nonce&&now-r.started>18000){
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
  const disconnected=pc.connectionState==='disconnected'||pc.iceConnectionState==='disconnected';
  const connecting=c.phase==='connecting';
  if(!failed&&!disconnected&&!connecting&&c.phase!=='recovering')return;
  r.downAt=r.downAt||now;
  const elapsed=now-r.downAt;
  if(elapsed>150000){
    await endCall('Unable to recover the connection. Please redial.');
    return;
  }
  const plan=stableRetryPlan({failed,disconnected,connecting,attempts:r.attempts,elapsed});
  if(plan.exhausted){
    if(!r.exhaustedNotice){r.exhaustedNotice=true;stableStatus(c,'Nova paused automatic retries after six attempts to avoid wasting data. Use Reconnect or redial when your network is ready.');}
    return;
  }
  if(plan.wait){
    if(connecting&&elapsed>=15000)stableStatus(c,c.turnServers?'No media path yet. Nova is waiting before another low-impact recovery attempt.':'No media path yet and no relay is available. Nova is waiting before another attempt.');
    return;
  }
  if(!r.nonce&&elapsed>= (failed?1000:3000)&&now-r.requestAt>=plan.delay)await stableRestart(c);
}
const PACK_VIDEO_PROFILES=Object.freeze({survival:{bitrate:100000,fps:10,height:144},low:{bitrate:250000,fps:15,height:240},normal:{bitrate:750000,fps:24,height:480},high:{bitrate:2200000,fps:30,height:720},full:{bitrate:4000000,fps:30,height:1080},ultra:{bitrate:6000000,fps:60,height:1080}});
const PACK_VIDEO_ORDER=['survival','low','normal','high','full','ultra'];
async function stableAudioPriority(c,bitrate=64000){if(!stableLive(c))return false;const s=c.pc.getSenders().find(s=>s.track?.kind==='audio');if(!s)return false;const limit=Math.max(16000,Math.min(96000,Math.round(Number(bitrate)||64000)));try{const p=s.getParameters();if(!p.encodings?.length)return false;for(const e of p.encodings){e.priority='high';e.networkPriority='high';e.maxBitrate=limit}try{await s.setParameters(p)}catch{const fallback=s.getParameters();if(!fallback.encodings?.length)return false;for(const e of fallback.encodings){e.priority='high';e.maxBitrate=limit}await s.setParameters(fallback)}if(c.recovery)c.recovery.audioBitrate=limit;return true}catch{return false}}
async function stableApplyQuality(c,mode){if(!stableLive(c)||!c.video||c.share)return;const r=c.recovery;if(r.lastMode===mode||r.mediaBusy||r.applying)return;const s=c.pc.getSenders().find(s=>s.track?.kind==='video');if(!s)return;const q=PACK_VIDEO_PROFILES[mode]||PACK_VIDEO_PROFILES.normal,t=s.track;r.applying=true;try{const capture=q.height>=1080?'1080-'+q.fps:mode==='survival'||mode==='low'?'low':'720';if(r.capture!==capture&&t.applyConstraints&&!document.hidden&&!packBgIsPiP()&&Date.now()>=(c.bgAudio?.resumeUntil||0)){const h=capture==='low'?320:capture==='720'?720:1080;try{await t.applyConstraints({width:{ideal:Math.round(h*16/9)},height:{ideal:h},frameRate:{ideal:q.fps,max:q.fps}});r.capture=capture}catch{}}if(!stableLive(c)||c.share||s.track!==t)return;const p=s.getParameters();if(!p.encodings?.length)return;const settings=t.getSettings?.()||{},h=Math.min(settings.width||720,settings.height||720);for(const e of p.encodings){e.maxBitrate=q.bitrate;e.maxFramerate=q.fps;e.scaleResolutionDownBy=Math.max(1,h/q.height)}p.degradationPreference='maintain-framerate';try{await s.setParameters(p)}catch{const fallback=s.getParameters();if(!fallback.encodings?.length)return;for(const e of fallback.encodings)e.maxBitrate=q.bitrate;await s.setParameters(fallback)}if(stableLive(c))r.lastMode=mode}catch{}finally{r.applying=false}}
function stableAudioBitrate(tier){return tier==='survival'?24000:tier==='low'?32000:tier==='normal'?48000:64000}
function stableNetworkTier(pair,remote,out,audio){
 const rtt=pair?.currentRoundTripTime,bw=pair?.availableOutgoingBitrate;
 const videoLoss=remote?.fractionLost,jitter=Number.isFinite(audio?.jitter)?audio.jitter*1000:null;
 const received=Number(audio?.packetsReceived),lost=Number(audio?.packetsLost);
 const audioLoss=Number.isFinite(received)&&Number.isFinite(lost)&&received+Math.max(0,lost)>0?Math.max(0,lost)/(received+Math.max(0,lost)):null;
 const loss=Math.max(Number.isFinite(videoLoss)?videoLoss:0,Number.isFinite(audioLoss)?audioLoss:0);
 const known=Number.isFinite(bw)&&bw>0;
 if(rtt>.55||loss>.13||jitter>55||(known&&bw<180000))return 'survival';
 if(rtt>.35||loss>.07||jitter>35||(known&&bw<350000))return 'low';
 if(out?.qualityLimitationReason==='cpu'||rtt>.22||loss>.03||jitter>22||(known&&bw<1200000))return 'normal';
 if(!known||!Number.isFinite(rtt))return 'normal';
 if(bw>10000000&&rtt<.10&&loss<=.008)return 'ultra';
 if(bw>6500000&&rtt<.14&&loss<=.015)return 'full';
 if(bw>3000000&&rtt<.18&&loss<=.02)return 'high';
 return 'normal';
}
async function stableQuality(c){
 if(!stableConnected(c))return;
 const r=c.recovery;
 if(r.qualityBusy)return;
 r.qualityBusy=true;
 try{
  const stats=await c.pc.getStats();
  if(!stableLive(c))return;
  let pair=null,transport=null,remoteVideo=null,outVideo=null,inAudio=null;
  stats.forEach(x=>{
   const kind=x.kind||x.mediaType;
   if(x.type==='transport'&&x.selectedCandidatePairId)transport=x;
   if(x.type==='candidate-pair'&&x.nominated&&x.state==='succeeded')pair=x;
   if(x.type==='remote-inbound-rtp'&&kind==='video')remoteVideo=x;
   if(x.type==='outbound-rtp'&&kind==='video'&&!x.isRemote)outVideo=x;
   if(x.type==='inbound-rtp'&&kind==='audio'&&!x.isRemote)inAudio=x;
  });
  if(transport)pair=stats.get(transport.selectedCandidatePairId)||pair;
  const tier=stableNetworkTier(pair,remoteVideo,outVideo,inAudio);
  if(r.lastTier!==tier){r.lastTier=tier;stableStatus(c,'Nova Auto · voice first · '+tier+' network');stableDashboardRender(c)}
  const prefs=stableNovaPrefs(),policy=stableNovaProfilePolicy(prefs.networkProfile,tier),desiredAudio=prefs.dataSaver?Math.min(32000,policy.audioBitrate):policy.audioBitrate,currentAudio=r.audioBitrate||64000;
  const optimization=stableNovaPrefs().optimization,downThreshold=optimization==='aggressive'?1:optimization==='gentle'?3:2,upThreshold=optimization==='aggressive'?3:optimization==='gentle'?7:5;
  if(desiredAudio<currentAudio){
   r.audioWeak++;r.audioGood=0;
   if(desiredAudio<=32000||r.audioWeak>=2)await stableAudioPriority(c,desiredAudio);
  }else if(desiredAudio>currentAudio){
   r.audioGood++;r.audioWeak=0;
   if(r.audioGood>=5){await stableAudioPriority(c,desiredAudio);r.audioGood=0}
  }else{r.audioWeak=0;r.audioGood=0}
  if(!stableLive(c))return;
  if(!c.video||c.share){stableStatus(c,prefs.dataSaver?'Nova Data Saver · voice prioritized · video unavailable or shared':'Nova Auto · voice prioritized · '+tier+' network');return}
  if(prefs.dataSaver||policy.cap){const cap=policy.cap||(tier==='survival'?'survival':'low');await stableApplyQuality(c,cap);stableStatus(c,'Nova '+(prefs.dataSaver?'Data Saver':'Network profile')+' · '+policy.label+' · '+cap+' video · voice prioritized');return}
  if(r.mode!=='auto'){await stableApplyQuality(c,r.mode);return}
  const cur=PACK_VIDEO_ORDER.indexOf(r.lastMode||'normal'),goal=PACK_VIDEO_ORDER.indexOf(tier);
  let target=r.lastMode||'normal';
  if(goal<cur){r.weak++;r.good=0;if(goal<=1||r.weak>=downThreshold)target=PACK_VIDEO_ORDER[goal]}
  else if(goal>cur){r.good++;r.weak=0;if(r.good>=upThreshold)target=PACK_VIDEO_ORDER[cur+1]}
  else{r.good=0;r.weak=0}
  if(target!==r.lastMode){
   await stableApplyQuality(c,target);
   if(r.lastMode===target){r.good=0;r.weak=0;stableHistoryRecord('Nova quality','Automatic video adjusted to '+target);stableStatus(c,'Nova Auto · '+target+' video · voice protected');stableDashboardRender(c);}
  }
 }finally{r.qualityBusy=false}
}
async function stableNovaPreflight(){
 const button=stable$('callNovaPreflightRun'),output=stable$('callNovaPreflightResults');
 if(button){button.disabled=true;button.textContent='Checking…'}
 if(output)output.textContent='Checking browser and connection readiness…';
 const checks=[];
 const addCheck=(label,ok,detail)=>checks.push({label,ok,detail});
 try{
  const secure=window.isSecureContext===true;
  addCheck('Secure connection',secure,secure?'This page is in a secure browser context.':'Camera and microphone access generally require HTTPS or localhost.');
  const online=navigator.onLine!==false;
  addCheck('Internet connection',online,online?'Browser reports that it is online.':'Browser reports that it is offline.');
  const media=navigator.mediaDevices;
  const supported=!!media?.getUserMedia;
  addCheck('Media API',supported,supported?'Browser exposes camera and microphone capture.':'This browser or page does not expose camera/microphone capture.');
  if(media?.enumerateDevices){
   try{
    const devices=await media.enumerateDevices();
    const mics=devices.filter(d=>d.kind==='audioinput').length,cameras=devices.filter(d=>d.kind==='videoinput').length;
    addCheck('Microphone detected',mics>0,mics?mics+' microphone input(s) detected.':'No microphone input is currently listed.');
    addCheck('Camera detected',cameras>0,cameras?cameras+' camera(s) detected.':'No camera is currently listed; audio-only calls may still work.');
   }catch{addCheck('Device listing',false,'The browser would not allow device enumeration.')}
  }
  if(navigator.permissions?.query){
   for(const name of ['microphone','camera']){
    try{
     const p=await navigator.permissions.query({name});
     const state=p.state;
     addCheck(name==='microphone'?'Microphone permission':'Camera permission',state==='granted',state==='granted'?'Permission is granted.':state==='denied'?'Permission is blocked. Change it in browser site settings.':'Permission has not been granted yet; the browser may ask when a call starts.');
    }catch{addCheck(name==='microphone'?'Microphone permission':'Camera permission',null,'This browser does not report this permission state.')}
   }
  }else{
   addCheck('Permission status',null,'This browser does not expose permission status. It may ask when a call starts.');
  }
  const connection=navigator.connection||navigator.mozConnection||navigator.webkitConnection;
  if(connection?.effectiveType){
   addCheck('Connection estimate',true,'Browser estimate: '+connection.effectiveType+(Number.isFinite(connection.downlink)?' · '+connection.downlink+' Mbps down':'')+'. This is an estimate, not a call test.');
  }else addCheck('Connection estimate',null,'Browser does not expose a connection-type estimate. Nova will measure an active call instead.');
 }catch(e){addCheck('Preflight',false,'The check could not finish: '+(e?.message||'unknown error'))}
 if(output){
  output.replaceChildren();
  const list=document.createElement('ul');
  for(const item of checks){
   const li=document.createElement('li');
   const mark=item.ok===true?'✓':item.ok===false?'!':'·';
   li.textContent=mark+' '+item.label+' — '+item.detail;
   li.dataset.state=item.ok===true?'good':item.ok===false?'warning':'info';
   list.appendChild(li);
  }
  output.appendChild(list);
  const blocked=checks.some(x=>x.ok===false);
  const unknown=checks.some(x=>x.ok===null);
  const summary=document.createElement('p');
  summary.textContent=blocked?'Some checks need attention. This does not prove the network blocks calls.':unknown?'No blocking issue was detected, but some checks are unavailable.':'Basic checks look ready. A real call is still needed to test the connection.';
  output.appendChild(summary);
 }
 if(button){button.disabled=false;button.textContent='Run preflight again'}
 return checks;
}
function stableWire(){
 const recoverySetting=stable$('callNovaAutoRecovery'),optimizationSetting=stable$('callNovaOptimization'),dataSaverSetting=stable$('callNovaDataSaver') ,networkProfileSetting=stable$('callNovaNetworkProfile');
 const saveSettings=()=>{const prefs=stableSaveNovaPrefs({autoRecovery:recoverySetting?.checked!==false,optimization:optimizationSetting?.value||'balanced',dataSaver:dataSaverSetting?.checked===true,networkProfile:networkProfileSetting?.value||'auto'});const status=stable$('callNovaSettingsStatus');if(status)status.textContent=(prefs.autoRecovery?'Automatic recovery on':'Automatic recovery off')+' · '+prefs.optimization+' · '+(prefs.dataSaver?'Data Saver on':'Data Saver off')+' · '+prefs.networkProfile+' profile';if(call?.recovery){if(prefs.dataSaver){stableHistoryRecord('Nova quality','Data Saver enabled · video target capped at low bandwidth and voice prioritized');stableQuality(call).catch(()=>{})}else stableQuality(call).catch(()=>{});if(!prefs.autoRecovery)stableStatus(call,'Nova automatic recovery is paused by your settings. Manual reconnect remains available.')}};
 if(recoverySetting)recoverySetting.onchange=saveSettings;
 if(optimizationSetting)optimizationSetting.onchange=saveSettings;
 if(dataSaverSetting)dataSaverSetting.onchange=saveSettings;
 if(networkProfileSetting)networkProfileSetting.onchange=saveSettings;
 stableNovaSettingsInit();
 const preflightButton=stable$('callNovaPreflightRun');if(preflightButton)preflightButton.onclick=()=>stableNovaPreflight();
 stable$('callVideoQuality').onchange=()=>{const selected=stable$('callVideoQuality').value;try{localStorage.setItem('pack.call.video-quality.v1',selected)}catch{}if(!call?.recovery)return;call.recovery.mode=selected;call.recovery.lastMode=null;call.recovery.weak=0;call.recovery.good=0;if(selected==='auto')stableQuality(call).catch(()=>{});else stableApplyQuality(call,selected).catch(()=>{});stableDashboardRender(call)};stable$('callRepair').onclick=()=>{const c=call;if(!c?.pc)return;stable$('remoteVideo').play().catch(()=>{});stableRestart(c,true).catch(e=>notice(e.message))};window.addEventListener('online',async()=>{
  const c=call;
  if(!c?.pc)return;
  await stableSignalPoll(c);
  if(stableLive(c)&&!stableConnected(c))stableRestart(c).catch(()=>{});
});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&call?.pc)packBgResume('stable-visible')})}

