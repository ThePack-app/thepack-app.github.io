/* Direct messages and membership-verified group rows in the same inbox. */
(function(root){
'use strict';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const valid=v=>typeof v==='string'&&UUID.test(v);
function normalize(result,allowed){
 const seen=new Set();
 return result.filter(g=>g&&valid(g.id)&&allowed.has(g.id)&&!seen.has(g.id)&&seen.add(g.id)&&typeof g.name==='string').map(g=>({
  id:g.id,name:g.name.slice(0,60),icon:typeof g.icon==='string'&&g.icon.length<=10?g.icon:'◉',
  created:typeof g.created_at==='string'?g.created_at:'',muted:!!allowed.get(g.id)
 })).sort((a,b)=>b.created.localeCompare(a.created)||a.name.localeCompare(b.name));
}
function filter(rows,query){const q=String(query||'').trim().toLowerCase();return q?rows.filter(g=>g.name.toLowerCase().includes(q)):rows}
async function fetchGroups(client,uid){
 if(!valid(uid))throw Error('Could not verify the current account.');
 const {data:membership,error}=await client.from('ch_group_members').select('group_id,muted').eq('user_id',uid).order('group_id').limit(241);
 if(error||!Array.isArray(membership))throw Error('Could not load your groups.');
 const allowed=new Map(membership.filter(m=>m&&valid(m.group_id)).slice(0,240).map(m=>[m.group_id,m.muted]));
 const ids=[...allowed.keys()],rows=[];
 for(let i=0;i<ids.length;i+=60){
  const {data,error}=await client.from('ch_groups').select('id,name,icon,created_at').in('id',ids.slice(i,i+60));
  if(error||!Array.isArray(data))throw Error('Could not load your groups.');
  rows.push(...data);
 }
 return {groups:normalize(rows,allowed),truncated:membership.length>240};
}
function liveCounts(result){
 const counts=new Map();
 for(const row of Array.isArray(result)?result:[]){
  if(!row||!valid(row.group_id)||!valid(row.room_id)||!Number.isInteger(row.participant_count)||row.participant_count<1||row.participant_count>4)continue;
  counts.set(row.group_id,{count:row.participant_count,room:row.room_id});
 }
 return counts;
}
if(typeof module==='object'&&module.exports){module.exports={valid,normalize,filter,fetchGroups,liveCounts};return}
const $=id=>document.getElementById(id);
const make=(tag,value,cls)=>{const el=document.createElement(tag);if(value!==undefined)el.textContent=value;if(cls)el.className=cls;return el};
const button=(label,fn)=>{const b=make('button',label);b.type='button';b.onclick=fn;return b};
const identity=()=>typeof user==='undefined'?null:user?.id;
let searches={direct:'',groups:''};
let mode='direct',owner=null,rows=[],truncated=false,selected=null,request=0,busy=false,error=false,time=0,frame=null,holder=null,loading=null,readyTimer=null,source=null,authWatcher=null;
let live=new Map(),liveAt=0,liveTimer,livePolling=null,joinPending=null;
function updateLiveCalls(account,snapshot){
 if(owner!==account||identity()!==account)return;
 const next=liveCounts(snapshot),changed=next.size!==live.size||[...next].some(([id,v])=>live.get(id)?.count!==v.count||live.get(id)?.room!==v.room);
 live=next;liveAt=Date.now();
 clearTimeout(liveTimer);if(live.size)liveTimer=setTimeout(()=>{live.clear();render()},10000);
 if(changed)render();
}
async function pollLive(){
 const uid=identity();
 if(!valid(uid)||owner!==uid||mode!=='groups'||document.hidden||livePolling||typeof db==='undefined'||!db?.rpc)return;
 const currentLoading={};livePolling=currentLoading;
 try{
  const r=await db.rpc('pack_gc49_live');
  if(livePolling===currentLoading&&uid===owner&&uid===identity())updateLiveCalls(uid,r.error?[]:r.data);
 }catch{if(livePolling===currentLoading)updateLiveCalls(uid,[])}
 finally{if(livePolling===currentLoading)livePolling=null}
}
function active(){return selected!==null}
function activeCall(){
 if(!active())return false;
 try{return !!frame?.contentWindow?.PackInlineGroup?.inCall()}catch{return false}
}
function showStatus(text,fallback=false){
 if(loading){loading.textContent=text;loading.hidden=!text}
 holder?.classList.toggle('packInlineHasBanner',!!text);
 const full=$('packInlineGroupFull');if(full)full.hidden=!fallback;
}
function restoreView(){
 if(!holder)return;
 holder.hidden=true;
 $('app').classList.remove('packInlineGroupOpen');
}
function clear(force=false){
 if(!active())return true;
 if(!force){
  if(activeCall()){
   if(typeof notice==='function')notice('Leave the group call before opening another chat.');
   return false;
  }
 }
 clearTimeout(readyTimer);selected=null;source=null;joinPending=null;showStatus('');
 if(frame)frame.remove();frame=null;
 restoreView();render();
 return true;
}
function watchAuth(){
 if(authWatcher||typeof db==='undefined'||!db?.auth?.onAuthStateChange)return;
 authWatcher=db.auth.onAuthStateChange((event,session)=>{
  const uid=identity();if(!uid)return;
  if(event==='SIGNED_OUT'||session?.user?.id&&session.user.id!==uid){const open=active();reset();if(open&&typeof packCloseChat==='function')packCloseChat(true)}
 });
}
function reset(){
 request++;busy=false;rows=[];truncated=false;owner=null;time=0;error=false;livePolling=null;live.clear();clearTimeout(liveTimer);
 clear(true);searches={direct:'',groups:''};const field=$('search');if(field)field.value='';setMode('direct');
}
function viewStatus(box,text){
 const el=make('p',text,'packInboxStatus');el.setAttribute('role','status');box.append(el);
}
function render(){
 const box=$('packInboxGroups');if(!box||mode!=='groups')return;
 const focus=document.activeElement?.dataset?.groupRow, joinFocus=document.activeElement?.dataset?.joinGroup, y=box.scrollTop;
 box.replaceChildren();
 if(busy&&!rows.length)viewStatus(box,'Loading your groups…');
 if(error){
  viewStatus(box,'Could not load your groups.');
  box.append(button('Retry',()=>void refresh(true)));
 }
 const matches=filter(rows,$('search')?.value);
 for(const g of matches){
  const b=button('',()=>open(g.id));b.className='packInboxGroupRow';b.dataset.groupRow=g.id;
  b.setAttribute('aria-current',String(g.id===selected));
  const icon=make('span',g.icon,'packInboxGroupIcon');icon.setAttribute('aria-hidden','true');
  const label=make('span',undefined,'packInboxGroupLabel');
  label.append(make('strong',g.name),make('small',g.muted?'Group · Muted':'Group conversation'));
  b.append(icon,label);
  const row=make('div',undefined,'packInboxGroupEntry');
  row.append(b);
  const ongoing=owner===identity()&&Date.now()-liveAt<10000?live.get(g.id):null;
  if(ongoing){
   const {count,room}=ongoing;
   if(count>=4)row.append(make('span','Call full · 4','packInboxCallFull'));
   else{
    const join=button('Join call · '+count,()=>open(g.id,room));join.className='packInboxJoin';
    join.dataset.joinGroup=g.id;join.setAttribute('aria-label','Join '+g.name+' call · '+count+' in call');
    row.append(join);
   }
  }
  box.append(row);
 }
 if(!busy&&!error&&!matches.length)viewStatus(box,rows.length?'No matching groups.':'No group conversations yet.');
 if(truncated)viewStatus(box,'Open Manage groups to see the full list.');
 const manage=make('a','Create or manage groups','packInboxManage');manage.href='groups.html';manage.target='_blank';manage.rel='noopener noreferrer';
 box.append(manage);box.scrollTop=y;
 if(focus||joinFocus){const nodes=Array.from(box.querySelectorAll('[data-group-row],[data-join-group]'));(nodes.find(el=>el.dataset.joinGroup===joinFocus&&joinFocus)||nodes.find(el=>el.dataset.groupRow===(focus||joinFocus)))?.focus({preventScroll:true});}
}
function setMode(next){
 const field=$('search');
 if(field&&mode!==next){searches[mode]=field.value;field.value=searches[next]||''}
 mode=next;
 const direct=$('packInboxDirect'),groups=$('packInboxGroupTab'),list=$('packInboxGroups'),contacts=$('contacts');
 $('app')?.classList.toggle('packInboxGroupsMode',next==='groups');
 if(!direct||!groups||!list||!contacts)return;
 direct.setAttribute('aria-pressed',String(next==='direct'));groups.setAttribute('aria-pressed',String(next==='groups'));
 contacts.hidden=next==='groups';list.hidden=next!=='groups';
 const search=$('search');if(search){if(!search.dataset.packInboxDirectPlaceholder)search.dataset.packInboxDirectPlaceholder=search.placeholder||'Search chats';search.placeholder=next==='groups'?'Search groups':search.dataset.packInboxDirectPlaceholder}
 if(next==='groups'){render();void refresh();void pollLive()}
 else if(typeof renderContacts==='function')renderContacts();
}
async function refresh(force=false){
 const uid=identity();
 if(mode!=='groups'||!valid(uid)||typeof db==='undefined'||!db)return;
 watchAuth();
 if(owner!==uid){request++;busy=false;owner=uid;rows=[];time=0;error=false;livePolling=null;live.clear();clearTimeout(liveTimer)}
 if(busy||(!force&&Date.now()-time<15000))return;
 busy=true;error=false;const seq=++request;
 render();
 try{
  const p=await db.auth.getSession();if(p.error||p.data?.session?.user?.id!==uid)throw Error('Account changed.');
  const next=await fetchGroups(db,uid);
  const after=await db.auth.getSession();if(after.error||after.data?.session?.user?.id!==uid)throw Error('Account changed.');
  if(seq!==request||uid!==identity()||owner!==uid)return;
  rows=next.groups;truncated=next.truncated;time=Date.now();void pollLive();
  if(selected&&!rows.some(g=>g.id===selected))forceClose();
 }catch{
  if(seq===request&&uid===identity()&&owner===uid){rows=[];error=true}
 }finally{
  if(seq===request&&uid===identity()&&owner===uid){busy=false;render()}
 }
}
function open(id,join=null){
 if(owner!==identity()||!rows.some(g=>g.id===id))return;
 if(join&&typeof call!=='undefined'&&call){if(typeof notice==='function')notice('Leave the current call before joining a group call.');return;}
 if(id===selected){if(join&&!activeCall()){joinPending=join;if(!holder.classList.contains('packInlineHasBanner'))askToJoin();}return;}

 if(!clear())return;
 if(typeof packCloseChat==='function')packCloseChat(true);
 if(typeof packWorkspaceClose==='function')packWorkspaceClose();
 if(typeof call!=='undefined'&&call&&call.phase!=='ringing'&&typeof packCallMinimize==='function')packCallMinimize(true);
 selected=id;joinPending=join;
 const app=$('app');app.classList.remove('auroraHome');app.classList.add('chatOpen','packInlineGroupOpen');
 $('welcome').hidden=true;$('chat').hidden=true;holder.hidden=false;
 clearTimeout(readyTimer);showStatus('Opening group conversation…');
 const url=new URL('groups.html',location.href);url.searchParams.set('conversation',id);
 const full=$('packInlineGroupFull');full.href=url.href;
 url.searchParams.set('inbox','1');
 frame=make('iframe');frame.title='Group conversation';frame.setAttribute('allow',"camera 'self'; microphone 'self'; display-capture 'self'; geolocation 'none'");frame.referrerPolicy='same-origin';frame.src=url.href;
 holder.append(frame);source=frame.contentWindow;
 readyTimer=setTimeout(()=>showStatus('Group chat is taking a while to open.',true),10000);
 if(typeof packEnterChatHistory==='function')packEnterChatHistory();
 render();
}
function forceClose(){
 clear(true);if(typeof packCloseChat==='function')packCloseChat(true);
}
function showGroups(){
 if(!identity()||!$('packInboxGroupTab'))return false;
 if(typeof packCloseChat==='function'&&(!active()||typeof packPhoneView==='function'&&packPhoneView()))packCloseChat(true);
 setMode('groups');return true;
}
function direct(){
 if(!clear())return false;
 setMode('direct');return true;
}
function askToJoin(){
 if(!joinPending||!source)return;const room=joinPending;joinPending=null;
 source.postMessage({type:'pack-inline-group-prepare-call',group:selected,account:owner,room},location.origin);
}
function receive(event){
 if(!active()||event.source!==source||event.origin!==location.origin||event.data?.group!==selected||owner!==identity())return;
 if(event.data.type==='pack-inline-group-request'){
  source.postMessage({type:'pack-inline-group-owner',account:owner,group:selected,theme:document.documentElement.dataset.genesisTheme||'',tone:document.documentElement.dataset.packTone||'',harborTone:document.documentElement.dataset.harborTone||''},location.origin);
 }else if(event.data.type==='pack-inline-group-ready'){
  clearTimeout(readyTimer);showStatus('');askToJoin();
 }else if(event.data.type==='pack-inline-group-error'){
  clearTimeout(readyTimer);showStatus('The group could not be opened here.',true);
 }else if(event.data.type==='pack-inline-group-back'){
  if(typeof packCloseChat==='function')packCloseChat();
 }else if(event.data.type==='pack-inline-group-session-changed'){
  forceClose();request++;rows=[];error=true;busy=false;render();
 }
}
function wire(){
 const contacts=$('contacts');const sidebar=contacts?.parentElement;const chat=$('chat');
 if(!sidebar||!chat)return;
 const tabs=make('div',undefined,'packInboxTabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Inbox conversations');
 const d=button('Direct',()=>{if(typeof packCloseChat==='function'&&active())packCloseChat(true);if(active())return;direct()});d.id='packInboxDirect';
 const g=button('Groups',()=>setMode('groups'));g.id='packInboxGroupTab';
 tabs.append(d,g);const list=make('div',undefined,'packInboxList');list.id='packInboxGroups';list.hidden=true;list.setAttribute('aria-label','Your group chats');
 contacts.before(tabs,list);d.setAttribute('aria-pressed','true');g.setAttribute('aria-pressed','false');
 $('search')?.addEventListener('input',render);
 holder=make('section');holder.id='packInlineGroupPane';holder.hidden=true;holder.setAttribute('aria-label','Group conversation');
 const controls=make('div',undefined,'packInlineGroupControls');
 const back=button('Back to chats',()=>{if(typeof packCloseChat==='function')packCloseChat()});back.className='packInlineGroupBack';
 const full=make('a','Open full page');full.id='packInlineGroupFull';full.hidden=true;full.target='_blank';full.rel='noopener noreferrer';
 loading=make('p');loading.setAttribute('role','status');loading.hidden=true;controls.append(back,full,loading);holder.append(controls);
 chat.after(holder);
 root.addEventListener('message',receive);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&mode==='groups'){void refresh();void pollLive()}});
 setInterval(()=>{if(!document.hidden&&mode==='groups')void refresh()},45000);
 setInterval(pollLive,6000);
}
root.PackUnifiedInbox={clear,reset,showGroups,direct,active,activeCall,watchAuth};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',wire,{once:true});else wire();
})(typeof window==='object'?window:null);
