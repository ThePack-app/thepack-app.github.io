/* Companion for existing Groups engine; verify the parent session before reading group data. */
(function(root){
'use strict';
const params=new URLSearchParams(location.search),requested=params.get('conversation');
const valid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const inline=root.parent!==root&&params.get('inbox')==='1';
const group=valid(requested)?requested:null;
const send=type=>{if(inline&&valid(requested))root.parent.postMessage({type,group:requested},location.origin)};
async function bind(account){
 if(!inline)return;
 if(!valid(account)||!valid(requested))throw Error('No group was selected.');
 const data=await new Promise((resolve,reject)=>{
  const stop=setTimeout(()=>{root.removeEventListener('message',receive);reject(Error('Open this group from the main Chats list.'))},6000);
  function receive(e){
   if(e.source!==root.parent||e.origin!==location.origin||e.data?.type!=='pack-inline-group-owner'||e.data.group!==requested)return;
   clearTimeout(stop);root.removeEventListener('message',receive);resolve(e.data);
  }
  root.addEventListener('message',receive);send('pack-inline-group-request');
 });
 if(data.account!==account)throw Error('The signed-in account changed. Open the group again.');
 document.documentElement.dataset.packInlineGroup='yes';
 const buttonIds=['gc49TestMic','gc49TestVideo','messageSearch','groupExport','bgOpen'];
 const tools=document.getElementById(buttonIds[0])?.parentElement;
 if(tools){const details=document.createElement('details'),summary=document.createElement('summary'),items=document.createElement('div');summary.textContent='Conversation tools';details.className='packInlineExtraTools';for(const id of buttonIds){const button=document.getElementById(id);if(button)items.append(button)}details.append(summary,items);tools.append(details)}
 if(typeof data.theme==='string'&&/^[a-z]{1,30}$/.test(data.theme)&&window.packGenesis?.themes?.[data.theme])window.packGenesis.set?.(data.theme,false);
 if(data.tone==='light'||data.tone==='dark')document.documentElement.dataset.packTone=data.tone;
 if(data.harborTone==='light'||data.harborTone==='dark')document.documentElement.dataset.harborTone=data.harborTone;
 root.addEventListener('message',e=>{
  if(e.source===root.parent&&e.origin===location.origin&&e.data?.type==='pack-debate-manage'&&e.data.group===requested&&e.data.account===account){
   if(me?.id===account&&selected?.id===requested&&membership.has(requested)&&owns())document.getElementById('groupMembers')?.click();
   return;
  }
  if(e.source!==root.parent||e.origin!==location.origin||e.data?.type!=='pack-inline-group-prepare-call'||e.data.group!==requested||e.data.account!==account||!valid(e.data.room))return;
  if(me?.id===account&&selected?.id===requested&&membership.has(requested))void root.packGroupPrepareJoin?.(requested,e.data.room);
 });
 db.auth.onAuthStateChange((event,session)=>{
  if(event!=='SIGNED_OUT'&&(!session||session.user?.id===account))return;
  document.documentElement.dataset.packInlineGroupBlocked='yes';
  try{groupChatRequest++;rows=[];selected=null;me=null;document.getElementById('groupMessages')?.replaceChildren()}catch{}
  send('pack-inline-group-session-changed');
 });
}
async function openSelected(){
 if(!valid(requested))return;
 if(!membership.has(requested)||!groups.some(g=>g.id===requested)){
  send('pack-inline-group-error');
  if(inline)throw Error('This group is unavailable to your account.');
  return;
 }
 await openGroup(requested);send('pack-inline-group-ready');
}
const inCall=()=>typeof root.packGroupCallActive==='function'&&root.packGroupCallActive();
root.PackInlineGroup={bind,openSelected,inCall,inline,group,error:()=>send('pack-inline-group-error'),back:()=>send('pack-inline-group-back')};
})(window);
