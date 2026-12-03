/* Owner-only, bounded diagnostics. No destructive operations. */
(function(){'use strict';
const $=id=>document.getElementById(id), site=location.origin==='https://thepack-app.github.io'?'public':'legacy', bases={legacy:'https://wyattggg2009.github.io/connecthub/',public:'https://thepack-app.github.io/'}, assets={shell:'index.html',auth:'config.js',messages:'app.js',groups:'groups.html',calls:'pack-call-controls.js',notifications:'notify-sw.js',storage:'pack-photos.js'};
let db,run=null,joined=false,busy=false,auth=false,timer=null,controller=null,generation=0,results=[],counts={legacy:0,public:0},requested=new URLSearchParams(location.search).get('run');
if(!/^[a-f0-9-]{36}$/i.test(requested||''))requested=null;
function node(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e}
function state(text,cls){$('labState').textContent=text;$('labState').className='pill '+(cls||'')}
function report(text){$('labProgress').textContent=text}
function current(){return run&&!run.stopped_at&&Date.parse(run.expires_at)>Date.now()}
function eligible(){return current()&&(run.target==='both'||run.target===site)&&counts[site]<12}
function sync(){
 $('labStart').disabled=!auth||busy||!$('labConsent').checked||current();
 $('labJoin').disabled=!auth||busy||joined||!eligible();
 $('labPause').disabled=!joined;
 $('labStop').disabled=!auth||busy||!current();
 $('labRefresh').disabled=!auth||busy;
 $('labExport').disabled=!results.length;
}
function paint(){
 const box=$('labShared');box.replaceChildren();
 if(!run){box.append(node('p','No run selected.'));$('labLinks').hidden=true;sync();return}
 const rows=[['Current site',site==='legacy'?'Legacy':'Public'],['Subsystem',run.mode],['Targets',run.target],['Legacy accepted probes',counts.legacy+' / '+(run.target==='public'?0:12)],['Public accepted probes',counts.public+' / '+(run.target==='legacy'?0:12)],['Run state',run.stopped_at?'Stopped':Date.parse(run.expires_at)<=Date.now()?'Expired':'Open'],['Expires',new Date(run.expires_at).toLocaleTimeString()]];
 rows.forEach(([k,v])=>{const d=node('div',undefined,'detail');d.append(node('span',k),node('strong',v));box.append(d)});
 $('labLinks').hidden=false;$('labLegacy').hidden=run.target==='public';$('labPublic').hidden=run.target==='legacy';$('labLegacy').href=bases.legacy+'test-lab.html?run='+encodeURIComponent(run.id);$('labPublic').href=bases.public+'test-lab.html?run='+encodeURIComponent(run.id);sync();
}
function metrics(){
 const box=$('labMetrics');box.replaceChildren();const good=results.filter(x=>x.ok),api=results.map(x=>x.apiMs).filter(Number.isFinite).sort((a,b)=>a-b),pct=api.length?api[Math.ceil(api.length*.95)-1]+' ms':'—';
 [['Local probes',results.length],['Passed',good.length],['API p95 (local)',pct],['Peak DB connections',results.length?Math.max(...results.map(x=>x.connections||0)):'—']].forEach(([k,v])=>{const d=node('div',undefined,'metric');d.append(node('small',k),node('strong',String(v)));box.append(d)});sync();
}
function add(r){results.push(r);const tr=node('tr');[r.kind,r.apiMs==null?'—':r.apiMs+' ms',r.assetMs==null?'—':r.assetMs+' ms',r.ok?'Pass':r.reason||'Failed'].forEach((x,i)=>tr.append(node('td',String(x),i===3?(r.ok?'good':'warn'):'')));$('labRows').append(tr);metrics()}
async function rpc(action,args={},signal){let req=db.rpc('pack_test_lab151',{p_action:action,...args});if(signal)req=req.abortSignal(signal);const r=await req;if(r.error)throw Error(r.error.message);return r.data}
function accept(d){run=d?.run||null;counts={legacy:Number(run?.legacy_count||0),public:Number(run?.public_count||0)};paint()}
function pause(text){joined=false;generation++;clearTimeout(timer);if(controller)controller.abort();controller=null;if(text)report(text);sync()}
async function load(){
 if(busy)return;busy=true;sync();
 try{if(!window.CONNECTHUB||!window.supabase)throw Error('Official app client unavailable.');if(!db)db=window.supabase.createClient(CONNECTHUB.url,CONNECTHUB.key);const {data,error}=await db.auth.getSession();if(error||!data.session)throw Error('Sign in to the owner account on this website first.');
 accept(await rpc('status',requested?{p_run:requested}:{}));auth=true;$('labGate').hidden=true;$('labWorkspace').hidden=false;state('Owner verified','good');if(!current()&&joined)pause('Shared run ended.');
 }catch(e){auth=false;pause();$('labGate').hidden=false;$('labWorkspace').hidden=true;$('labGateText').textContent=e.message;state('Access unavailable','warn')}finally{busy=false;sync()}
}
async function start(){
 if(!auth||busy||!$('labConsent').checked||current())return;busy=true;sync();
 try{accept(await rpc('start',{p_mode:$('labMode').value,p_target:$('labTarget').value}));requested=run.id;results=[];$('labRows').replaceChildren();metrics();report('Shared run created. Join each selected site before expiry.');}
 catch(e){report(e.message)}finally{busy=false;sync()}
}
async function stop(){
 pause('Stopping the shared run…');if(!run||busy)return;busy=true;sync();try{accept(await rpc('stop',{p_run:run.id}));report('Shared run stopped. Both sites will reject further probes.')}catch(e){report('Stop request failed: '+e.message+'. The server expiry still applies.')}finally{busy=false;sync()}
}
async function step(gen){
 if(!joined||gen!==generation||!eligible()){pause('Local test finished or shared run expired.');return}
 const localController=new AbortController();controller=localController;const signal=localController.signal,timeout=setTimeout(()=>localController.abort(),8000),begin=performance.now();let apiMs=null,assetMs=null,kind=run.mode;
 try{
  const d=await rpc('probe',{p_run:run.id,p_site:site},signal);apiMs=Math.round(performance.now()-begin);if(gen!==generation)return;
  if(!d?.ok){pause(d?.reason||'Probe rejected');await load();return}
  kind=d.kind;counts={legacy:Number(d.legacy_count),public:Number(d.public_count)};paint();
  if(apiMs>3000){add({kind,apiMs,assetMs,ok:false,reason:'Slow API safety stop',connections:d.connections});pause('Slow API response. Local runner stopped.');return}
  const assetStart=performance.now(),r=await fetch(new URL(assets[kind],bases[site]),{method:'HEAD',cache:'no-store',signal,credentials:'omit',redirect:'error'});assetMs=Math.round(performance.now()-assetStart);if(gen!==generation)return;
  const ok=r.ok&&assetMs<=3000;add({kind,apiMs,assetMs,ok,reason:ok?'':'Asset HTTP '+r.status+' or slow response',connections:d.connections,at:new Date().toISOString()});
  if(!ok){pause('Asset check failed or was slow. Local runner stopped.');return}
  report('Accepted '+counts[site]+' / 12 probes for '+site+'.');
 }catch(e){if(gen===generation){add({kind,apiMs,assetMs,ok:false,reason:signal.aborted?'Timeout or cancelled':e.message});pause('Local runner stopped after a failed request.');}return}
 finally{clearTimeout(timeout);if(controller===localController)controller=null}
 if(gen===generation&&joined){if(eligible())timer=setTimeout(()=>step(gen),5500);else pause('Local test completed. Refresh shared status to see the other site.')}
}
function join(){if(!auth||busy||joined||!eligible())return;joined=true;const gen=++generation;sync();report('Running on '+site+' website…');step(gen)}
function exportData(){const blob=new Blob([JSON.stringify({site,run,sharedCounts:counts,results},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download='pack-test-'+site+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('labConsent').onchange=sync;$('labStart').onclick=start;$('labJoin').onclick=join;$('labPause').onclick=()=>pause('Local tab paused. Other selected site may continue.');$('labStop').onclick=stop;$('labRefresh').onclick=load;$('labRetry').onclick=load;$('labExport').onclick=exportData;window.addEventListener('pagehide',()=>pause());metrics();load();
})();