/* Belmont renders the shared Group chat in this document, without an iframe. */
(function(){
'use strict';
const el=id=>document.getElementById(id);
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
let room=null,account=null,token=0,busy=false,manages=false,started=false,everStarted=false,reloading=false;
function gate(title,message,{signIn=false,retry=false,create=false}={}){
 el('clubRoom').hidden=true;el('clubGate').hidden=false;
 el('gateTitle').textContent=title;el('gateText').textContent=message;
 el('signIn').hidden=!signIn;el('clubRetry').hidden=!retry;el('clubCreate').hidden=!create;
}
function revoke(){
 ++token;room=null;account=null;manages=false;started=false;
 el('clubRoom').hidden=true;el('groupApp').hidden=true;
 window.PackBelmontPractice?.clearSeason();window.PackBelmontToolkit?.clear();window.PackBelmontTeams?.clear();window.PackBelmontCoach?.clear();window.PackBelmontBoard?.clear();
 for(const dialog of el('clubRoom').querySelectorAll('dialog[open]'))dialog.close();
 try{
  clearInterval(timer); if(channel){const old=channel;channel=null;setTimeout(()=>void db.removeChannel(old),0);}
  groupChatRequest++;rows=[];reactions=[];selected=null;me=null;
  el('groupMessages').replaceChildren();el('groupText').value='';
 }catch{}
}
function restart(message){
 if(reloading)return;reloading=true;
 revoke();gate('Checking access',message);
 setTimeout(()=>location.reload(),0);
}
const scoped={
 inline:true,get group(){return room;},
 async bind(uid){if(!account||uid!==account||!room)throw Error('Membership must be verified before opening chat.');},
 async openSelected(){
  if(!room||!membership.has(room)||!groups.some(g=>g.id===room))throw Error('This room is unavailable to this account.');
  await openGroup(room);
 },
 inCall:()=>!!window.packGroupCallActive?.()
};
window.PackInlineGroup=scoped;
window.PackBelmontNative={get room(){return room;}};
function showOwner(){
 el('groupMembers').textContent=manages?'Manage members':'Members';
 el('clubShare').hidden=!manages;
}
async function verify(create=false){
 if(busy||reloading)return;
 busy=true;const run=++token;el('clubCreate').disabled=true;el('clubRetry').disabled=true;
 try{
  const auth=await db.auth.getUser();
  if(run!==token)return;
  const user=auth.data?.user;
  if(!user||!uuid(user.id)){
   if(auth.error&&![401,403].includes(auth.error.status)&&auth.error.name!=='AuthSessionMissingError')throw auth.error;
   if(started)revoke();
   gate('Sign in to continue','Sign in to your Pack account to open this invite-only room.',{signIn:true});return;
  }
  if(account&&account!==user.id){restart('The signed-in account changed.');return;}
  account=user.id;
  const access=await db.rpc('pack_debate_club',{p_account:account,p_create:create});
  if(run!==token)return;
  if(access.error)throw access.error;
  const next=access.data;
  if(next?.state==='member'&&uuid(next.room)){
   if(room&&room!==next.room){restart('Opening the updated club room…');return;}
   room=next.room;manages=next.manage===true;
   if(!started&&everStarted){restart('Opening the club with your updated access…');return;}
   if(!started){
    el('gateTitle').textContent='Opening team chat';el('gateText').textContent='Loading Belmont’s private room…';
    await init();
    if(run!==token||me?.id!==account||selected?.id!==room)return;
    started=true;everStarted=true;
    void window.PackBelmontPractice?.loadSeason(db,account);
   }
   showOwner();
   el('roomStatus').hidden=true;
   el('clubGate').hidden=true;el('clubRoom').hidden=false;window.PackBelmontTeams?.enter(db,account);void window.PackBelmontCoach?.load(db,account);window.PackBelmontBoard?.attach(db,account);
   if(!el('team-chat').hidden)void markRead().catch(()=>{});
   return;
  }
  if(started)revoke();else room=null;
  if(next?.state==='setup'){gate('Set up Debate Club','Create the room, then use Manage members to invite teammates.',{create:true});return;}
  if(next?.state==='sign_in'){gate('Sign in again','Your Pack session is no longer valid.',{signIn:true});return;}
  if(next?.state==='invite_required'){gate('Invite required','Ask the club organizer to add your Pack account.',{retry:true});return;}
  throw Error('Unexpected response from the club service.');
 }catch(e){
  if(run!==token)return;
  if(started){el('roomStatus').textContent='Could not recheck access. Refresh if chat does not reconnect.';el('roomStatus').hidden=false;return;}
  room=null;el('groupApp').hidden=true;
  gate('Could not open Debate Club',e?.code==='PGRST202'?'The club service is not available here yet.':'Try again in a moment.',{retry:true,signIn:true});
 }finally{
  if(!reloading){busy=false;el('clubCreate').disabled=false;el('clubRetry').disabled=false;}
 }
}
el('clubCreate').onclick=()=>void verify(true);
el('clubRetry').onclick=()=>void verify();
el('clubShare').onclick=async()=>{
 if(!manages||!room||selected?.id!==room||!owns())return;
 const button=el('clubShare');
 try{await navigator.clipboard.writeText(new URL('debate.html',location.href).href);button.textContent='Link copied';setTimeout(()=>{button.textContent='Copy room link'},2500);}
 catch{el('roomStatus').textContent='Copy this page’s address to share the room link.';el('roomStatus').hidden=false;}
};
function start(){
 if(typeof packBootHide==='function')packBootHide();
 try{
  db.auth.onAuthStateChange((event,session)=>{
   if(event==='INITIAL_SESSION'||!account)return;
   if(event==='SIGNED_OUT'||session?.user?.id&&session.user.id!==account)restart('Checking your new session…');
  });
 }catch{}
 const view=el('team-chat');
 new MutationObserver(()=>{
  if(!view.hidden&&started&&room&&selected?.id===room){const box=el('groupMessages');box.scrollTop=box.scrollHeight;void markRead().catch(()=>{});}
 }).observe(view,{attributes:true,attributeFilter:['hidden']});
 new MutationObserver(()=>{
  if(started&&room&&!busy&&el('groupChat').hidden)void verify();
 }).observe(el('groupChat'),{attributes:true,attributeFilter:['hidden']});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void verify();});
 setInterval(()=>{if(!document.hidden&&started&&room)void verify()},30000);
 void verify();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
