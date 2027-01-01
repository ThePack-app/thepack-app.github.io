/* Read-only owner operations dashboard. No user telemetry is collected. */
(function(){'use strict';
const $=id=>document.getElementById(id), fmt=n=>Number(n??0).toLocaleString(), bytes=n=>{n=Number(n)||0;return n>=1e9?(n/1e9).toFixed(2)+' GB':n>=1e6?(n/1e6).toFixed(2)+' MB':(n/1e3).toFixed(1)+' KB'};
let db,busy=false,last=null,history=[],timer=null,deployBusy=false,authorized=false;
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
function detail(parent,label,value,cls){const d=node('div',undefined,'detail');d.append(node('span',label),node('strong',value,cls));parent.append(d)}
function metric(parent,label,val,sub,cls){const d=node('div',undefined,'metric');d.append(node('small',label),node('strong',val,cls),node('small',sub));parent.append(d)}
function clear(id){const e=$(id);e.replaceChildren();return e}
function badge(text,cls){$('connectionStatus').textContent=text;$('connectionStatus').className='pill '+cls}
function gate(message){authorized=false;closeInspector();last=null;history=[];$('workspace').hidden=true;$('gate').hidden=false;$('gateText').textContent=message;badge('Access unavailable','warn')}
function render(d,latency){
 const a=d.accounts,p=d.presence,s=d.database,t=d.traffic,n=d.notifications,k=d.security,st=d.storage;
 const max=Number(s.max_connections),pct=max>0?100*Number(s.connections)/max:0,fail=Number(n.push.failed||0),alerts=clear('alerts');
 function alert(text){alerts.append(node('div',text,'alert'))}
 if(fail>0)alert(fmt(fail)+' failed push jobs in the last 24 hours — check delivery diagnostics.');
 if(pct>=75)alert('Connection pressure is above 75% of configured PostgreSQL capacity.');
 if(k.rls_missing||k.public_buckets)alert('Review database RLS or storage visibility immediately.');
 if(d.maintenance?.locked)alert('Maintenance mode is enabled.');
 const box=clear('overview');
 metric(box,'Approved accounts',fmt(a.approved),fmt(a.total)+' registered');
 metric(box,'Recently active',fmt(p.recent),'Visible presence · 2 min','good');
 metric(box,'Messages · 24h',fmt(Number(t.direct_day)+Number(t.group_day)),'Direct + group');
 metric(box,'Calls started · 24h',fmt(t.calls_day),fmt(t.video_day)+' video calls');
 metric(box,'Database connections',fmt(s.connections)+' / '+fmt(max),pct.toFixed(1)+'% of configured max',pct>=75?'warn':'good');
 metric(box,'Snapshot round trip',fmt(latency)+' ms','Browser + network + query');
 metric(box,'Failed push jobs',fmt(fail),'Last 24 hours',fail?'warn':'good');
 metric(box,'New accounts',fmt(a.new24h),'Last 24 hours');
 const v=clear('database');detail(v,'Connection capacity',pct.toFixed(1)+'%',pct>=75?'warn':'good');const meter=node('progress',undefined,'meter');meter.max=max||1;meter.value=Number(s.connections)||0;meter.setAttribute('aria-label','PostgreSQL connection usage');v.append(meter);
 detail(v,'Active queries',fmt(s.active_queries));detail(v,'Lock waits',fmt(s.lock_waits),s.lock_waits?'warn':'good');detail(v,'Deadlocks (cumulative)',fmt(s.deadlocks),s.deadlocks?'warn':'good');detail(v,'Commits (cumulative)',fmt(s.commits));detail(v,'Rollbacks (cumulative)',fmt(s.rollbacks));
 const blocks=Number(s.blocks_hit)+Number(s.blocks_read);detail(v,'Buffer cache hit ratio',blocks?(100*Number(s.blocks_hit)/blocks).toFixed(2)+'%':'Unavailable');detail(v,'Statistics reset',s.stats_reset?new Date(s.stats_reset).toLocaleString():'Not reported');
 const m=clear('members');detail(m,'Seen within 1 hour',fmt(p.hour));detail(m,'Seen within 24 hours',fmt(p.day));detail(m,'Suspended accounts',fmt(a.suspended));if(!d.members.length)m.append(node('p','No visible recent presence.','muted'));d.members.forEach(member=>{const row=node('div',undefined,'member');row.append(node('strong',member.display_name||'Member'),node('small',(member.availability||'Unknown')+' · '+new Date(member.last_seen).toLocaleTimeString()));m.append(row)});
 const chart=clear('trafficChart'),peak=Math.max(1,...d.hourly.map(x=>Number(x.direct)+Number(x.groups)+Number(x.calls)));chart.setAttribute('aria-label','Hourly traffic; peak '+peak+' recorded events in a bucket');d.hourly.forEach(h=>{const col=node('div',undefined,'bar');col.title=new Date(h.slot).toLocaleString()+' · Direct '+h.direct+' · Groups '+h.groups+' · Calls '+h.calls;['direct','groups','calls'].forEach((key,i)=>{const b=node('div',undefined,['direct','group','call'][i]);b.style.height=(100*Number(h[key])/peak)+'%';col.append(b)});chart.append(col)});
 const tt=clear('trafficTotals');detail(tt,'Direct messages · 1h / 24h',fmt(t.direct_hour)+' / '+fmt(t.direct_day));detail(tt,'Group messages · 1h / 24h',fmt(t.group_hour)+' / '+fmt(t.group_day));detail(tt,'Calls started · 1h / 24h',fmt(t.calls_hour)+' / '+fmt(t.calls_day));
 const nt=clear('notifications');detail(nt,'Registered push subscriptions',fmt(n.devices));detail(nt,'Browser display receipts · 24h',fmt(n.receipts));for(const [label,obj] of [['Push',n.push],['Email',n.mail],['Backup',n.backup]]){nt.append(node('h3',label+' jobs · 24h'));const states=Object.entries(obj||{});if(!states.length)nt.append(node('p','No recorded jobs','muted'));states.forEach(([state,count])=>detail(nt,state,fmt(count),state==='failed'?'warn':''))}
 const sec=clear('security');detail(sec,'Public-schema RLS enabled',fmt(k.tables-k.rls_missing)+' / '+fmt(k.tables),k.rls_missing?'bad':'good');detail(sec,'Private buckets',fmt(k.buckets-k.public_buckets)+' / '+fmt(k.buckets),k.public_buckets?'bad':'good');detail(sec,'Message rate-limit triggers',fmt(k.rate_triggers)+' / 2',k.rate_triggers===2?'good':'warn');detail(sec,'Audit events · 24h',fmt(k.audit_day));detail(sec,'Maintenance',d.maintenance?.locked?'Locked':'Open',d.maintenance?.locked?'warn':'good');
 const ss=clear('storage');detail(ss,'Database size',bytes(s.bytes));detail(ss,'Object storage (reported metadata)',bytes(st.bytes));detail(ss,'Stored objects',fmt(st.objects));
 history.push({at:d.at,connections:Number(s.connections),latency,commits:Number(s.commits),rollbacks:Number(s.rollbacks)});history=history.slice(-120);const tr=clear('trend');detail(tr,'Samples in this tab',fmt(history.length));detail(tr,'Round-trip average',Math.round(history.reduce((v,x)=>v+x.latency,0)/history.length)+' ms');detail(tr,'Peak connections',fmt(Math.max(...history.map(x=>x.connections))));if(history.length>1){const old=history[history.length-2];const seconds=(Date.parse(d.at)-Date.parse(old.at))/1000;if(seconds>0&&Number(s.commits)>=old.commits)detail(tr,'Commit rate since last sample',((Number(s.commits)-old.commits)/seconds).toFixed(2)+' / s');}
}
async function refresh(){
 if(busy)return;busy=true;$('refresh').disabled=true;
 try{if(!db){if(!window.CONNECTHUB||!window.supabase)throw Error('Client unavailable. Reload the official Pack website.');db=window.supabase.createClient(CONNECTHUB.url,CONNECTHUB.key);db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')gate('Sign in to The Pack again.');});}
 const {data:auth,error:ae}=await db.auth.getSession();if(ae||!auth.session){gate('Sign into your designated Pack owner account first.');return}
 const start=performance.now(),r=await db.rpc('pack_dev_snapshot151'),latency=Math.round(performance.now()-start);
 if(r.error){if(r.error.code==='42501'||r.error.code==='PGRST301'){gate('Developer owner access required. Ordinary members cannot view this page.');return}throw Error(r.error.message)}
 const d=r.data;if(!d?.database||!d?.accounts||!Array.isArray(d.hourly))throw Error('Incomplete monitoring response.');
 authorized=true;last={snapshot:d,roundTripMs:latency};render(d,latency);$('workspace').hidden=false;$('gate').hidden=true;badge('Live snapshot','good');$('updated').textContent='Updated '+new Date(d.at).toLocaleTimeString()+' · shared database';
 if(!$('deployment').dataset.checked)checkDeploy();
 }catch(e){if(!authorized)gate('Monitoring unavailable: '+e.message);else{badge('Snapshot stale','warn');$('updated').textContent='Refresh failed: '+e.message+' · displaying previous snapshot';}}
 finally{busy=false;$('refresh').disabled=false}
}
async function marker(base){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);try{const r=await fetch(base+'pack-source-commit.txt?t='+Date.now(),{cache:'no-store',signal:controller.signal});const text=r.ok?(await r.text()).trim():'';return /^[a-f0-9]{40}$/i.test(text)?{revision:text}:{error:'Revision marker unavailable ('+r.status+')'};}catch(e){return {error:'Not reachable from this browser (network/CORS)'}}finally{clearTimeout(timer)}}
async function readPublic(url){const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),8000);try{const r=await fetch(url,{cache:'no-store',signal:controller.signal});if(!r.ok)throw Error('HTTP '+r.status);return await r.text()}finally{clearTimeout(timeout)}}
async function checkDeploy(){
 if(!authorized||deployBusy)return;deployBusy=true;$('checkDeploy').disabled=true;const box=clear('deployment');box.append(node('p','Checking sites and source revision…','muted'));
 try{
 const bases=['https://wyattggg2009.github.io/connecthub/','https://thepack-app.github.io/'];
 const checks=await Promise.allSettled([readPublic(bases[0]+'pack-dev.js'),readPublic(bases[1]+'pack-dev.js'),marker(bases[1]),readPublic('https://api.github.com/repos/Wyattggg2009/connecthub/commits/main')]);
 if(!authorized)return;box.replaceChildren();const a=checks[0],b=checks[1],m=checks[2],g=checks[3];const ok=x=>x.status==='fulfilled'&&x.value.includes('pack_dev_snapshot151');
 detail(box,'Legacy dashboard asset',ok(a)?'Reachable':'Not verified',ok(a)?'good':'warn');detail(box,'Public dashboard asset',ok(b)?'Reachable':'Not verified',ok(b)?'good':'warn');
 detail(box,'Dashboard file comparison',ok(a)&&ok(b)?(a.value===b.value?'Identical':'Different'):'Not verifiable',ok(a)&&ok(b)&&a.value===b.value?'good':'warn');
 const published=m.status==='fulfilled'?m.value.revision:null;let master=null;try{if(g.status==='fulfilled')master=JSON.parse(g.value).sha}catch(e){}
 detail(box,'Public source revision',published?published.slice(0,12):'Unavailable');detail(box,'Master branch revision',master?master.slice(0,12):'Unavailable');
 detail(box,'Public sync against master',published&&master?(published===master?'Matched':'Update pending'):'Not verifiable',published&&master&&published===master?'good':'warn');$('deployment').dataset.checked='yes';
 }finally{deployBusy=false;$('checkDeploy').disabled=false}
}
function exportData(){if(!authorized||!last)return;const d={...last.snapshot};delete d.members;const b=new Blob([JSON.stringify({snapshot:d,roundTripMs:last.roundTripMs,localSamples:history},null,2)],{type:'application/json'}),url=URL.createObjectURL(b),a=node('a');a.href=url;a.download='pack-dev-diagnostics-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}

/* Owner-gated, local-only call diagnostics. No new media connections or network scans. */
let networkReport=null,networkImported=null,networkBusy=false;
const netNumber=(v,max=1e9)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max?v:null;
const netEnum=(v,values)=>values.includes(v)?v:null;
function netClean(raw){
 if(!raw||typeof raw!=='object'||raw.schema!=='pack-hyperlink-call-v1')return null;
 const types={};for(const k of ['host','srflx','prflx','relay','other']){const n=netNumber(raw.iceCandidateTypes?.[k],10000);if(n!==null)types[k]=n}
 const errors={};for(const k of ['300','400','401','403','438','441','442','486','487','500','701']){const n=netNumber(raw.iceErrorCounts?.[k],10000);if(n!==null)errors[k]=n}
 const samples=Array.isArray(raw.samples)?raw.samples.slice(-300).filter(x=>x&&typeof x==='object'):[];const lastSample=samples[samples.length-1]||{};
 return {connected:typeof raw.connected==='boolean'?raw.connected:null,relayConfigured:typeof raw.relayConfigured==='boolean'?raw.relayConfigured:null,iceState:netEnum(raw.iceState,['new','checking','connected','completed','failed','disconnected','closed']),connectionState:netEnum(raw.connectionState,['new','connecting','connected','disconnected','failed','closed']),elapsedMs:netNumber(raw.elapsedMs),connectedMs:netNumber(raw.connectedMs),candidatesReceived:netNumber(raw.candidatesReceived,10000),candidatesApplied:netNumber(raw.candidatesApplied,10000),candidateTypes:types,iceErrors:errors,lastSample:{rttMs:netNumber(lastSample.rttMs),audioPacketsLost:netNumber(lastSample.audioPacketsLost),audioJitterMs:netNumber(lastSample.audioJitterMs),candidateType:netEnum(lastSample.candidateType,['host','srflx','prflx','relay'])}};
}
async function netPermission(name){try{return netEnum((await navigator.permissions.query({name})).state,['granted','denied','prompt'])||'Unavailable'}catch{return 'Unavailable'}}
function netRender(d){
 const box=clear('networkResults'),c=d.call;
 detail(box,'HTTPS secure context',d.secureContext?'Yes':'No',d.secureContext?'good':'warn');
 detail(box,'Browser online flag',d.online?'Online':'Offline');
 detail(box,'Pack owner API snapshot',d.api);detail(box,'API round trip',d.apiMs===null?'Not measured':d.apiMs+' ms');
 detail(box,'WebRTC browser support',d.webrtc?'Available':'Unavailable');detail(box,'Microphone permission',d.microphone);detail(box,'Camera permission',d.camera);
 detail(box,'Realtime WebSocket','Not measured by this lab');detail(box,'Call report source',d.callSource);
 if(!c){detail(box,'ICE / STUN / TURN','No compatible call report');return}
 detail(box,'Call connected',c.connected===null?'Unknown':c.connected?'Yes':'No',c.connected?'good':'warn');
 detail(box,'ICE state',c.iceState||'Not recorded');detail(box,'Media connection',c.connectionState||'Not recorded');
 detail(box,'STUN-derived candidates',c.candidateTypes.srflx===undefined?'Not recorded':String(c.candidateTypes.srflx));
 detail(box,'TURN configuration',c.relayConfigured===null?'Not recorded':c.relayConfigured?'Available to call':'Unavailable to call');
 detail(box,'Relay candidates observed',c.candidateTypes.relay===undefined?'Not recorded':String(c.candidateTypes.relay));
 detail(box,'Selected candidate type',c.lastSample.candidateType||'Not measured');
 detail(box,'ICE error codes',Object.entries(c.iceErrors).map(([k,v])=>k+' ('+v+')').join(', ')||'None recorded');
 detail(box,'Media RTT',c.lastSample.rttMs===null?'Not measured':c.lastSample.rttMs+' ms');
 detail(box,'Audio packets lost',c.lastSample.audioPacketsLost===null?'Not measured':String(c.lastSample.audioPacketsLost));
 detail(box,'Audio jitter',c.lastSample.audioJitterMs===null?'Not measured':c.lastSample.audioJitterMs+' ms');
 detail(box,'Call elapsed',c.elapsedMs===null?'Not measured':Math.round(c.elapsedMs/1000)+' s');
}
async function networkRun(){
 if(!authorized||networkBusy)return;networkBusy=true;$('networkRun').disabled=true;$('networkExport').disabled=true;networkReport=null;$('networkStatus').textContent='Checking local browser and existing owner API…';
 try{
  const start=performance.now(),controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),8000);let api='Not available',apiMs=null;
  try{const r=await db.rpc('pack_dev_snapshot151').abortSignal(controller.signal);if(r.error||!r.data?.database||!r.data?.accounts){$('networkStatus').textContent='Owner API could not be verified. No report generated.';return}api='Reachable';apiMs=Math.round(performance.now()-start)}finally{clearTimeout(timeout)}
  const [microphone,camera]=await Promise.all([netPermission('microphone'),netPermission('camera')]);if(!authorized)return;
  let c=networkImported,source=c?'Imported direct call report':'None';if(!c)try{c=netClean(JSON.parse(sessionStorage.getItem('pack-hyperlink-last-call')||'null'));if(c)source='Last direct call in this tab'}catch{}
  networkReport={schema:'pack-network-diagnostics-v1',createdAt:new Date().toISOString(),secureContext:window.isSecureContext,online:navigator.onLine,webrtc:typeof window.RTCPeerConnection==='function',api,apiMs,microphone,camera,callSource:source,call:c};
  netRender(networkReport);$('networkStatus').textContent='Complete. Report stays on this device unless you download and share it.';$('networkExport').disabled=false;
 }catch{$('networkStatus').textContent='Diagnostics unavailable. Try refreshing your owner session.'}
 finally{networkBusy=false;$('networkRun').disabled=false}
}
$('networkRun').onclick=networkRun;
$('networkImport').onchange=async()=>{if(!authorized)return;networkImported=null;networkReport=null;$('networkExport').disabled=true;clear('networkResults');const f=$('networkImport').files[0];if(!f)return;try{if(f.size>262144)throw Error();networkImported=netClean(JSON.parse(await f.text()));if(!networkImported)throw Error();$('networkStatus').textContent='Call report loaded. Run local diagnostics.'}catch{$('networkStatus').textContent='Unsupported or oversized report. Use a direct-call HyperLink JSON export.'}};
$('networkExport').onclick=()=>{if(!authorized||!networkReport)return;const url=URL.createObjectURL(new Blob([JSON.stringify(networkReport,null,2)],{type:'application/json'})),a=node('a');a.href=url;a.download='pack-network-diagnostics.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)};

// Query one profile at a time. This is deliberately not included in the dashboard export.
let inspectorRequest=0;
function closeInspector(){
 const dialog=$('accountInspector');
 if(!dialog)return;
 ++inspectorRequest;
 if(dialog.open)dialog.close();
 $("inspectorInfo").replaceChildren();
 $('inspectorAccounts').replaceChildren(new Option('Choose an account',''));
 $('inspectorAccounts').disabled=$('inspectorReload').disabled=true;
 $('inspectorQuery').value='';
}
function inspectorDate(value){return value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleString():'Not recorded';}
function inspectorRender(d){
 const root=clear('inspectorInfo'),a=d.account,dv=d.devices,r=d.receipts,ac=d.activity;
 const group=(title,pairs)=>{const s=node('section',undefined,'inspectorGroup');s.append(node('h3',title));for(const [label,value] of pairs)detail(s,label,value);root.append(s);return s};
 group('Account',[['Display name',a.display_name||'Not set'],['Username',a.username],['Account ID',a.id],
  ['Access',a.active?'Approved':'Suspended'],['Role',a.role],['Joined',inspectorDate(a.created_at)],
  ['Contacts limited to owner',a.owner_only_contacts?'Yes':'No'],['Expanded workspace',a.workspace_enabled?'Enabled':'Disabled'],
  ['Visible presence',a.presence||'Not shown'],['Last visible heartbeat',inspectorDate(a.last_seen)]]);
 group('Browser push',[['Registered subscriptions',fmt(dv.registered)],['Subscriptions with previews',fmt(dv.with_preview)],
  ['Last registration',inspectorDate(dv.last_registration)],['Last test request',inspectorDate(dv.last_test)],
  ['Provider accepted · 24h',fmt(ac.push_accepted)],['Failed attempts · 24h',fmt(ac.push_failed_attempts)],
  ['Skipped · 24h',fmt(ac.push_skipped)],['Receipts issued · 24h',fmt(r.issued)],['Browser displayed · 24h',fmt(r.displayed)],['Last display',inspectorDate(r.last_display)]]);
 const activity=group('Recorded activity · 24h',[['Sign-ins',fmt(ac.sign_ins)],['Direct messages sent',fmt(ac.direct_sent)],
  ['Direct messages received',fmt(ac.direct_received)],['Group messages sent',fmt(ac.group_sent)],
  ['Calls started',fmt(ac.calls_started)],['Calls answered',fmt(ac.calls_answered)]]);
 activity.append(node('p','Counts reflect recorded events, not who read a message or watched a call.','muted'));
 const jobs=group('Recent incoming push jobs · 24h',[]);
 const names={message:'Direct message',group:'Group message',call:'Call',announcement:'Announcement',feed:'Feed',survey:'Survey',maintenance_down:'Maintenance',maintenance_up:'Back online'};
 if(!d.jobs.length)jobs.append(node('p','No jobs recorded for this account in the last 24 hours.','muted'));
 else for(const j of d.jobs)detail(jobs,(names[j.kind]||'Push')+' · '+inspectorDate(j.created_at),j.state+' · '+fmt(j.attempts)+' attempt(s)');
 jobs.append(node('p','A finished job may have been skipped. Browser display is the stronger signal. Subscriptions do not identify which Chromebook received a push.','muted'));
}
async function inspectLookup(account=null){
 const panel=$('accountInspector'),select=$('inspectorAccounts'),status=$('inspectorStatus');
 if(!authorized||!panel.open)return;
 const ticket=++inspectorRequest;
 clear('inspectorInfo');
 $('inspectorReload').disabled=true;
 if(!account)select.disabled=true;
 status.textContent=account?'Checking account…':'Searching accounts…';
 try{
  const r=await db.rpc('pack_dev_account_inspector',{p_account:account,p_query:account?null:$('inspectorQuery').value});
  if(ticket!==inspectorRequest||!panel.open||!authorized)return;
  if(r.error){
   if(r.error.code==='42501'||r.error.code==='PGRST301'){gate('Developer owner access required. Sign back in to continue.');return;}
   throw Error('Account diagnostics are unavailable.');
  }
  if(account){
   if(!r.data?.account){status.textContent='Account not found.';return;}
   inspectorRender(r.data);$('inspectorReload').disabled=false;
   status.textContent='Checked '+inspectorDate(r.data.checked_at)+'.';
  }else{
   const rows=Array.isArray(r.data?.accounts)?r.data.accounts:[];
   select.replaceChildren(new Option('Choose an account',''));
   for(const a of rows)select.add(new Option((a.display_name||a.username)+' (@'+a.username+')'+(a.active?'':' · Suspended'),a.id));
   select.disabled=!rows.length;
   status.textContent=rows.length?rows.length+' match(es). Select an account.':'No matching accounts.';
  }
 }catch{
  if(ticket===inspectorRequest&&panel.open)status.textContent='Account diagnostics are unavailable. Try again.';
 }
}
$('openAccountInspector').onclick=()=>{
 if(!authorized)return;
 $('accountInspector').showModal();
 void inspectLookup();
};
$('accountInspector').addEventListener('close',()=>{if(!$('accountInspector').open)closeInspector();});
$('inspectorSearch').onsubmit=e=>{e.preventDefault();void inspectLookup();};
$('inspectorAccounts').onchange=e=>{if(e.target.value)void inspectLookup(e.target.value);
 else{++inspectorRequest;clear('inspectorInfo');$('inspectorReload').disabled=true;}};
$('inspectorReload').onclick=()=>{if($('inspectorAccounts').value)void inspectLookup($('inspectorAccounts').value);};


/* Nova Evolution Center: reads local, bounded diagnostics only. */
function renderNovaEvolution(){
 const api=window.PackNova;
 const state=$('novaEvolutionState'),metrics=$('novaEvolutionMetrics'),issues=$('novaEvolutionIssues'),events=$('novaEvolutionEvents'),advice=$('novaEvolutionAdvice');
 if(!api||typeof api.healthSnapshot!=='function'){
  state.textContent='Engine unavailable';state.className='nova-state warn';
  metrics.replaceChildren();const p=node('p','Nova engine is not loaded on this page.','muted');metrics.append(p);if(advice)advice.replaceChildren(node('p','Reload the page and check that the Nova engine script loaded.','muted'));return;
 }
 const snap=api.healthSnapshot(),conn=snap.connection||{},stateLabel=snap.state||'unknown';
 if(advice){advice.replaceChildren();(snap.recommendations||[]).forEach(item=>{const row=node('div',undefined,'nova-issue-row');row.append(node('strong',item.title),node('span',item.action));advice.append(row)});}
 state.textContent=stateLabel.charAt(0).toUpperCase()+stateLabel.slice(1);
 state.className='nova-state '+(stateLabel==='healthy'?'good':stateLabel==='offline'?'bad':'warn');
 metrics.replaceChildren();
 const cards=[
  ['System state',stateLabel],
  ['Realtime',snap.realtime||'unknown'],
  ['Connection',conn.online===false?'Offline':(conn.tier||'unknown')+' · '+(conn.effectiveType||'network unknown')],
  ['Tracked issues',fmt((snap.issueCounts||[]).reduce((n,x)=>n+Number(x.count||0),0))]
 ];
 cards.forEach(([label,value])=>{const card=node('div');card.append(node('small',label),node('strong',value));metrics.append(card)});
 issues.replaceChildren();
 const counts=(snap.issueCounts||[]).slice(0,8);
 if(!counts.length)issues.append(node('p','No recurring issue categories recorded in this tab.','muted'));
 counts.forEach(item=>{const row=node('div',undefined,'nova-issue-row');row.append(node('strong',item.id),node('span',fmt(item.count)));issues.append(row)});
 events.replaceChildren();
 const recent=(snap.recentEvents||[]).slice().reverse().slice(0,12);
 if(!recent.length)events.append(node('li','No health events recorded yet.','muted'));
 recent.forEach(event=>{const li=node('li');const when=Number(event.at)?new Date(event.at).toLocaleTimeString():'Time unavailable';li.append(node('strong',event.type||'event'),node('span',(event.detail||'')+' · '+when));events.append(li)});
}
$('novaEvolutionRefresh').onclick=renderNovaEvolution;
$('novaSelfCheck').onclick=()=>{const result=window.PackNova?.runSelfCheck?.();if(!result)return;$('novaSelfCheckStatus').textContent='Checked '+new Date(result.at).toLocaleTimeString()+' · '+result.state+' · '+result.checks.filter(x=>x.ok).length+'/'+result.checks.length+' checks passed.';renderNovaEvolution();};
$('novaCopyHealth').onclick=()=>{const snap=window.PackNova?.healthSnapshot?.();if(!snap)return;const report={createdAt:new Date().toISOString(),state:snap.state,realtime:snap.realtime,connection:snap.connection,issueCounts:snap.issueCounts,recommendations:snap.recommendations,recentEvents:snap.recentEvents};const text=JSON.stringify(report,null,2);if(navigator.clipboard?.writeText){navigator.clipboard.writeText(text).then(()=>$('novaSelfCheckStatus').textContent='Health summary copied.').catch(()=>$('novaSelfCheckStatus').textContent='Clipboard unavailable in this browser.');}else $('novaSelfCheckStatus').textContent='Clipboard unavailable in this browser.';};
renderNovaEvolution();
const novaEvolutionTimer=setInterval(()=>{if(authorized&&!document.hidden)renderNovaEvolution()},3000);
window.addEventListener('pagehide',()=>clearInterval(novaEvolutionTimer));

packSpookyWirePreview($('packSpookyLab'));
$('refresh').onclick=refresh;$('retry').onclick=refresh;$('export').onclick=exportData;$('checkDeploy').onclick=checkDeploy;
timer=setInterval(()=>{if(authorized&&$('auto').checked&&!document.hidden)refresh()},30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&authorized&&$('auto').checked)refresh()});window.addEventListener('pagehide',()=>{clearInterval(timer);closeInspector();});refresh();
})();