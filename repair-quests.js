(() => {
'use strict';
const $=id=>document.getElementById(id);
const key='pack-repair-quests-v1:'+new URL('.',location.href).pathname;
const states={open:'To diagnose',working:'In progress',waiting:'Waiting',done:'Resolved'};
const fields=['subject','bt','sn','ticket','diag','next','state'];
const form=$('questForm'), list=$('quests');
let rows=[], editing=null, editable=true;
if(new URLSearchParams(location.search).get('dock')==='1'){
  document.documentElement.classList.add('quest-compact');
  form.after($('notice'));
}
function validRows(value){return Array.isArray(value)&&value.every(r=>r&&typeof r.id==='string'&&Number.isSafeInteger(r.updated)&&fields.every(f=>typeof r[f]==='string')&&Object.hasOwn(states,r.state));}
function load(){
  const raw=localStorage.getItem(key);
  if(raw===null)return [];
  const value=JSON.parse(raw);
  if(!validRows(value))throw new Error('Invalid quest log');
  return value;
}
function tell(msg,error=false){$('notice').textContent=msg;$('notice').classList.toggle('error',error);}
function getScore(){
  const done=rows.filter(r=>r.state==='done').length, xp=done*25, level=1+Math.floor(xp/100);
  const names=['Bench Rookie','Troubleshooter','Repair Specialist','Bench Captain','Help Desk Hero'];
  $('rank').textContent='Level '+level+' · '+names[Math.min(level-1,names.length-1)];
  $('xp').textContent=xp+' XP';$('levelProgress').value=xp%100;
  $('nextLevel').textContent=(100-xp%100)+' XP to the next level';
  $('counts').textContent=(rows.length-done)+' active · '+done+' resolved';
}
function el(tag,txt,cls){const n=document.createElement(tag);n.textContent=txt;if(cls)n.className=cls;return n;}
function btn(txt,action,cls='quiet'){const b=el('button',txt,cls);b.type='button';b.disabled=!editable||busy;b.addEventListener('click',action);return b;}
function render(){
  getScore(); list.replaceChildren();
  const filter=$('filter').value, q=$('search').value.trim().toLowerCase();
  const shown=rows.filter(r=>(filter==='all'||(filter==='active'?r.state!=='done':r.state===filter))&&fields.some(f=>r[f].toLowerCase().includes(q))).sort((a,b)=>(a.state==='done')-(b.state==='done')||b.updated-a.updated);
  if(!shown.length){list.append(el('p',rows.length?'No quests match your filters.':'Your quest log is empty. Log your first repair to get started.','empty'));return;}
  for(const r of shown){
    const card=el('article','','quest');
    card.append(el('h3',r.subject),el('span',states[r.state]+(r.state==='done'?' · +25 XP':''),'pill'));
    const tags=[['BT',r.bt],['SN',r.sn],['Ticket',r.ticket]].filter(x=>x[1]).map(x=>x.join(': '));
    if(tags.length)card.append(el('p',tags.join('  ·  '),'hint'));
    if(r.diag)card.append(el('p',r.diag,'detail'));
    if(r.next)card.append(el('p','Next: '+r.next,'detail'));
    const actions=el('div','','quest-actions');
    actions.append(btn('Edit',()=>edit(r)),btn(r.state==='done'?'Reopen':'Resolve',()=>change(r,r.state==='done'?'open':'done')));
    const remove=btn('Delete',()=>{if(confirm(source==='account'?'Delete this quest from your account on all devices?':'Delete this quest from this browser?')) mutate(r,()=>null,'Quest deleted.');},'quiet danger');
    actions.append(remove);card.append(actions);list.append(card);
  }
}
function reset(){editing=null;form.reset();$('formTitle').textContent='Log a repair';$('save').textContent='Save quest';$('cancel').hidden=true;}
function edit(r){editing=r;for(const f of fields)$(f).value=r[f];$('formTitle').textContent='Edit quest';$('save').textContent='Save changes';$('cancel').hidden=false;$('formTitle').focus();}
function replaceRow(latest,previous,value){
 const i=previous?latest.findIndex(r=>r.id===previous.id):-1;
 if(previous&&(i<0||latest[i].updated!==previous.updated||fields.some(f=>latest[i][f]!==previous[f])))throw new Error('conflict');
 const next=latest.slice();
 if(i<0)next.push(value);else if(value)next[i]=value;else next.splice(i,1);
 return next;
}
async function mutate(previous,getValue,msg){
 if(!editable||busy)return false;
 const value=getValue();
 if(source==='account')return withCloud(async()=>{
   const fresh=await rpc('list'); if(!fresh)throw new Error('sign_in');
   viewLatest(fresh);
   const next=replaceRow(fresh.quests,previous,value);
   const saved=await rpc('save',fresh.revision,next);
   viewLatest(saved);tell(msg+' Synced to your account.');return true;
 });
 try{
   const latest=load(),next=replaceRow(latest,previous,value);
   localStorage.setItem(key,JSON.stringify(next));rows=next;render();tell(msg);return true;
 }catch(e){
   if(e.message==='conflict'){localLoad();tell('This quest changed in another tab. Your form wasn’t cleared; reopen Edit for the latest version.',true);}
   else tell('Could not save in this browser. Copy your notes before leaving the page.',true);
   return false;
 }
}
function now(prior){return Math.max(Date.now(),prior?prior.updated+1:0);}
async function change(r,state){if(await mutate(r,()=>({...r,state,updated:now(r)}),state==='done'?'Quest resolved. +25 XP!':'Quest reopened.')&&editing?.id===r.id)reset(); $('logTitle').setAttribute('tabindex','-1');$('logTitle').focus({preventScroll:true});}
form.addEventListener('submit',async e=>{
  e.preventDefault();if(!editable||busy)return;
  const values=Object.fromEntries(fields.map(f=>[f,$(f).value.trim()]));
  if(!values.subject){tell('Enter a short subject for the repair.',true);$('subject').focus();return;}
  const prior=editing;
  const isNewResolution=values.state==='done'&&prior?.state!=='done';
  if(await mutate(prior,()=>({id:prior?.id??crypto.randomUUID(),...values,updated:now(prior)}),isNewResolution?'Quest resolved. +25 XP!':prior?'Changes saved.':'Quest saved.')){
    reset();if(!prior){$('search').value='';$('filter').value='all';render();}$('subject').focus({preventScroll:true});
  }
});
$('cancel').addEventListener('click',()=>{reset();$('subject').focus();});
$('search').addEventListener('input',render);
$('filter').addEventListener('change',render);
let client=null, account=null, generation=0, source='local', snapshot=null, busy=false, querying=false;
let localChoice=false, authReady=false, checked=false, lastCheck=0, verified=false;
function lockView(message){verified=false;rows=[];editing=null;editable=false;reset();tell('');$('questContent').hidden=true;$('questGate').hidden=false;$('questGateStatus').textContent=message;$('questGateRetry').hidden=!account;controls();render();}
const dock=new URLSearchParams(location.search).get('dock')==='1';
function controls(){
 $('save').disabled=!editable||busy;
 $('questEnable').hidden=!account||!checked||!!snapshot;
 $('questAccount').hidden=!snapshot||source==='account';
 $('questLocal').hidden=source==='local';
 $('questReload').hidden=!account||source!=='account';
 $('questCopy').hidden=!snapshot||source!=='local'||!rows.length;
 $('questSignIn').hidden=dock;
 $('questGateRetry').disabled=querying||busy;
 for(const id of ['questEnable','questAccount','questLocal','questCopy','questReload']) $(id).disabled=busy;
 $('questSource').textContent=source==='account'?'Account log · syncs after saving':'This browser only';
 $('questPrivacy').textContent=source==='account'?'Visible in your signed-in Pack account. Only save work details your help desk allows. Never enter student or staff names, passwords, or personal details.':'Saved on this browser profile, not in your Pack account. Anyone using this profile can open the local log. Keep official tickets in your work system.';
 $('questSyncNote').textContent=!client?'Account sync is unavailable. Your local log still works.':!authReady?'Checking Pack sign-in…':!account?'Sign in to sync with your Pack account.':!checked?'Account sync status not available yet.':source==='account'?'Use Refresh to check changes from another device.':'Existing local quests won’t upload unless you choose Copy local quests.';
}
function localLoad(){if(!verified)return;try{rows=load();editable=true;}catch{editable=false;rows=[];tell('Could not open the local log. Your form won’t be cleared.',true);} controls();render();}
function hasDraft(){return !!editing||fields.slice(0,-1).some(f=>$(f).value.length>0)||$('state').value!=='open';}
function switchSource(next,force=false){
 if(!verified)return false;
 if(next===source)return true;
 if(!force&&hasDraft()&&!confirm('Switch logs and discard this unfinished form?'))return false;
 reset();tell('');source=next;
 if(next==='account'){rows=snapshot?.quests??[];editable=!!snapshot;controls();render();}
 else localLoad();
 return true;
}
const shortError=r=>({
 sign_in:'Pack sign-in expired or this account does not have access.',
 limit:'This account log is full. Delete a quest before adding more.',
 invalid:'One of the entries did not pass validation.',
 conflict:'Another device updated the log. Your form wasn’t cleared. Review the latest version and try again.'
}[r]||'Could not reach account sync. Your form wasn’t cleared.');
function assertResponse(v){
 if(!v?.ok)throw new Error(v?.reason||'network');
 if(v.enabled===false)return null;
 if(!Number.isInteger(v.revision)||v.revision<0||!validRows(v.quests))throw new Error('invalid');
 return {revision:v.revision,quests:v.quests};
}
async function rpc(action,revision=null,quests=null){
 const owner=account, token=generation;
 if(!client||!owner)throw new Error('sign_in');
 const {data,error}=await client.rpc('pack_repair_quests',{p_account:owner,p_action:action,p_revision:revision,p_quests:quests});
 if(token!==generation||owner!==account)throw new Error('stale');
 if(error)throw new Error(error.code==='PGRST301'||error.code==='42501'?'sign_in':'network');
 return assertResponse(data);
}
function viewLatest(next){
 if(snapshot&&next&&next.revision<snapshot.revision)return;
 const first=!verified;verified=true;$('questContent').hidden=false;$('questGate').hidden=true;
 snapshot=next;checked=true;
 if(source==='account'){rows=next?.quests??[];editable=!!next;}
 if(first&&source==='local')localLoad();else{controls();render();}
}
function refuse(error,quiet=false){
 if(error.message==='stale')return;
 if(error.message==='sign_in'){
   snapshot=null;source='local';
   lockView('Only the Pack owner can open Repair Quests. Sign in with the owner’s admin account.');return;
 }
 if(!quiet||source==='account')tell(shortError(error.message),true);
}
async function syncRead(manual=false){
 if(!account||querying||busy||(!manual&&Date.now()-lastCheck<8000))return;
 const token=generation;
 querying=true;lastCheck=Date.now();
 try{
  const fresh=await rpc('list');
  viewLatest(fresh);
  if(fresh&&source==='local'&&!localChoice&&!hasDraft())switchSource('account',true);
  if(manual)tell(fresh?'Account log refreshed.':'Account sync hasn’t been turned on.');
 }catch(e){if(e.message!=='stale'&&!verified&&e.message!=='sign_in')lockView('Could not verify access. Try again when you’re online.');else refuse(e,!manual);}
 finally{if(token===generation){querying=false;controls();}}
}
async function withCloud(run){
 if(busy||!account)return false;
 const token=generation;
 busy=true;controls();render();
 try{return await run();}
 catch(e){refuse(e);return false;}
 finally{if(token===generation){busy=false;lastCheck=Date.now();controls();render();}}
}
function sessionChanged(session,force=false){
 const next=session?.user?.id??null;authReady=true;
 if(next!==account||force){
  generation++;account=next;snapshot=null;checked=false;busy=false;querying=false;lastCheck=0;localChoice=false;
  source='local';lockView(next?'Checking owner access…':'Sign in with your Pack admin account to open Repair Quests.');
  if(next)setTimeout(()=>syncRead(),0);
 }else if(!next)lockView('Sign in with your Pack admin account to open Repair Quests.');else controls();
}
function startAuth(){
 try{
   if(!window.supabase?.createClient||!window.CONNECTHUB?.url||!window.CONNECTHUB?.key)throw Error();
   client=window.supabase.createClient(window.CONNECTHUB.url,window.CONNECTHUB.key,{auth:{detectSessionInUrl:false}});
   client.auth.onAuthStateChange((event,session)=>sessionChanged(session,event==='SIGNED_OUT'));
 }catch{authReady=true;lockView('The Pack sign-in service is unavailable. Refresh and try again.');}
}
$('questGateRetry').addEventListener('click',()=>void syncRead(true));
$('questEnable').addEventListener('click',async()=>{
 if(!confirm('Turn on account sync for new quests? Only sync details your help desk allows. Existing local quests stay here.'))return;
 if(hasDraft()&&!confirm('Your current draft is local. Discard it before opening the account log?'))return;
 await withCloud(async()=>{
  const fresh=await rpc('enable');viewLatest(fresh);
  if(fresh){localChoice=false;switchSource('account',true);tell('Account sync is on. No local quests were copied.');}
 });
});
$('questAccount').addEventListener('click',()=>{if(switchSource('account')){localChoice=false;void syncRead(true);}});
$('questLocal').addEventListener('click',()=>{if(switchSource('local'))localChoice=true;});
$('questReload').addEventListener('click',()=>void syncRead(true));
$('questCopy').addEventListener('click',async()=>{
 if(!confirm('Copy this browser’s saved quests, including any BT, serial, ticket numbers and diagnoses, into your signed-in Pack account? Continue only if your help desk allows this. Local originals will stay here.'))return;
 await withCloud(async()=>{
  const local=load();
  const latest=await rpc('list');if(!latest)throw new Error('sign_in');
  const ids=new Set(latest.quests.map(r=>r.id)), additions=local.filter(r=>!ids.has(r.id));
  if(!additions.length){tell('Nothing new to copy. Existing account entries were left alone.');return;}
  const saved=await rpc('save',latest.revision,[...latest.quests,...additions]);
  viewLatest(saved);tell('Copied '+additions.length+' saved '+(additions.length===1?'quest':'quests')+'. Local originals are still here.');
 });
});
window.addEventListener('focus',()=>{if(account)void syncRead();});
window.addEventListener('pageshow',e=>{if(e.persisted&&account)void syncRead();});
window.addEventListener('online',()=>{if(account)void syncRead(true);});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&account)void syncRead();});
window.addEventListener('message',e=>{if(dock&&e.origin===location.origin&&e.source===parent&&e.data==='pack-repair-refresh')void syncRead();});

window.addEventListener('storage',e=>{if(source==='local'&&(e.key===key||e.key===null))localLoad();});
startAuth();
})();
