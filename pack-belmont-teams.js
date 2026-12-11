/* Private club partner requests and ordinary Pack contacts. No address book or external messages. */
(function(){
'use strict';
const $=id=>document.getElementById(id),box=$('belmont-teams');
if(!box)return;
const valid=value=>typeof value==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const log=$('team-status'),pairBox=$('team-pair'),directory=$('team-directory'),search=$('team-search');
const node=(tag,label,cls)=>{const x=document.createElement(tag);if(label!==undefined)x.textContent=label;if(cls)x.className=cls;return x};
const button=(label,action)=>{const b=node('button',label,'team-action');b.type='button';b.onclick=action;return b};
let db=null,owner=null,rows=[],pair=null,epoch=0,working=false,last=0,ready=false;
const lookup=id=>rows.find(x=>x.id===id);
const label=id=>lookup(id)?.display_name||'Belmont teammate';
const errors={not_allowed:'You no longer have access to this team area.',unavailable:'This teammate or request is no longer available.',busy:'One of you already has a pair or pending request. Refresh to check.',stale:'That request changed. Refresh Teams to see the latest status.',invalid:'That team action couldn’t be completed.',contact_unavailable:'Pack contact settings don’t allow this request.',cooldown:'You’ve reached a request limit. Wait before sending another.'};
function setStatus(message){log.textContent=message}
function handoff(action,target){
 if(!owner||!valid(target))return;
 try{sessionStorage.setItem('pack-belmont-handoff',JSON.stringify({owner,target,action}));window.location.assign(new URL('./',location.href));}
 catch{setStatus('Open Chats in this browser and look for '+label(target)+'.');}
}
function contactControl(row){
 switch(row.contact){
 case 'accepted':return button('Message',()=>handoff('message',row.id));
 case 'incoming':return button('Review request',()=>handoff('requests',row.id));
 case 'outgoing':case 'pending':return node('span','Contact request pending','team-note');
 case 'available':return button('Send contact request',()=>void run('contact',row.id,null));
 default:return null;
 }
}
function renderPair(){
 pairBox.replaceChildren();
 const title=node('h3',!ready?'Your pair':pair?.status==='active'?'Your team of two':pair?.status==='pending'?'Partner request':'Your pair');
 pairBox.append(title);
 if(!ready){pairBox.append(node('p','Teams load when you open this tab.'));return;}
 if(!pair){
  pairBox.append(node('p','Not paired yet. Choose a teammate below and send a partner request. It becomes a team when they accept.'));
  return;
 }
 const outgoing=pair.inviter===owner, other=outgoing?pair.invitee:pair.inviter;
 pairBox.append(node('p',pair.status==='active'?'You + '+label(other):outgoing?'Waiting for '+label(other)+' to accept.':label(other)+' invited you to pair up.'));
 const actions=node('div',undefined,'team-actions');
 if(pair.status==='active'){
  const c=contactControl(lookup(other)||{});if(c)actions.append(c);
  actions.append(button('Leave pair',()=>{if(window.confirm('Leave this pair? Your messages and club access stay unchanged.'))void run('leave',null,pair.id)}));
 }else if(outgoing){actions.append(button('Cancel request',()=>void run('cancel',null,pair.id)));}
 else{actions.append(button('Accept partner',()=>void run('accept',null,pair.id)),button('Decline',()=>void run('decline',null,pair.id)));}
 pairBox.append(actions);
}
function renderList(){
 directory.replaceChildren();
 const term=search.value.trim().toLowerCase(),matches=rows.filter(row=>row.display_name.toLowerCase().includes(term));
 if(!ready||!matches.length){
  directory.append(node('p',!ready?'Open Teams to load the roster.':term?'No teammates match that search.':'No other club members are available yet.','team-note'));
  return;
 }
 for(const row of matches){
  const item=node('li',undefined,'team-member');
  const avatar=node('span',row.display_name.trim().slice(0,1).toUpperCase()||'B','team-avatar');avatar.setAttribute('aria-hidden','true');
  const identity=node('div',undefined,'team-identity');identity.append(node('strong',row.display_name),node('small',pair?.status==='active'&&[pair.inviter,pair.invitee].includes(row.id)?'Your debate partner':'Belmont club member'));
  const actions=node('div',undefined,'team-actions');const contact=contactControl(row);if(contact)actions.append(contact);
  if(!pair&&row.can_pair!==false)actions.append(button('Request partner',()=>void run('invite',row.id,null)));
  item.append(avatar,identity,actions);directory.append(item);
 }
}
function render(){renderPair();renderList();for(const b of box.querySelectorAll('button'))b.disabled=working;}
const success={invite:'Partner request sent.',accept:'Your two-person team is ready.',decline:'Partner request declined.',cancel:'Partner request canceled.',leave:'You left the pair. Your club access and chat are unchanged.',contact:'Contact request sent. They need to accept it in Pack.'};
async function run(action='state',other=null,id=null){
 if(!db||!owner||working)return;
 const ticket=epoch;working=true;setStatus(action==='state'?'Loading your club roster…':'Updating…');render();
 try{
  const r=await db.rpc('pack_belmont_teams',{p_account:owner,p_action:action,p_other:other,p_pair:id});
  if(ticket!==epoch)return;
  if(r.error)throw r.error;
  const value=r.data;
  if(!value?.ok){if(value?.error==='not_allowed'){rows=[];pair=null;ready=false;}setStatus(errors[value?.error]||'This action is unavailable.');return;}
  rows=(Array.isArray(value.members)?value.members:[]).filter(x=>x&&valid(x.id)&&x.id!==owner&&typeof x.display_name==='string').map(x=>({...x,display_name:x.display_name.slice(0,90)}));
  pair=value.pair&&valid(value.pair.id)&&valid(value.pair.inviter)&&valid(value.pair.invitee)&&[value.pair.inviter,value.pair.invitee].includes(owner)&&['pending','active'].includes(value.pair.status)?value.pair:null;
  last=Date.now();ready=true;setStatus(success[action]||'');
 }catch(e){
  if(ticket!==epoch)return;
  setStatus(['PGRST202','42883'].includes(e?.code)?'Teams haven’t been enabled on this site yet.':'Couldn’t load Teams. Try Refresh.');
 }finally{if(ticket===epoch){working=false;render();}}
}
function focused(force=false){if(!box.hidden&&owner&&(force||!ready||Date.now()-last>45000))void run();}
function clear(){++epoch;db=null;owner=null;rows=[];pair=null;working=false;last=0;ready=false;search.value='';setStatus('');render();}
function enter(client,uid){if(!valid(uid))return;if(owner!==uid)clear();db=client;owner=uid;focused();}
search.oninput=render;
$('team-refresh').onclick=()=>focused(true);
new MutationObserver(()=>focused()).observe(box,{attributes:true,attributeFilter:['hidden']});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)focused();});
window.PackBelmontTeams={enter,clear};
})();
