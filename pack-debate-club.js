/* The Pack's existing group engine owns all messages, calls, and membership. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const valid=value=>typeof value==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const frameBox=$('clubFrame');
let db=null, account=null, room=null, frame=null, manages=false, run=0, busy=false, readyTimer;
function clearRoom(){
 clearTimeout(readyTimer); room=null; frame=null; manages=false;
 frameBox.replaceChildren();window.PackBelmontPractice?.clearSeason();window.PackBelmontToolkit?.clear();$('clubRoom').hidden=true;$('clubOwner').hidden=true;
 $('clubOwnerTip').hidden=true;$('clubMembers').disabled=true;
}
function showGate(title,text,{signIn=false,retry=false,create=false}={}){
 clearRoom();$('clubGate').hidden=false;$('gateTitle').textContent=title;$('gateText').textContent=text;
 $('signIn').hidden=!signIn;$('clubRetry').hidden=!retry;$('clubCreate').hidden=!create;
}
function mount(id,manage){
 if(room===id&&frame){manages=manage;$('clubOwner').hidden=!manage;$('clubOwnerTip').hidden=!manage;return;}
 clearRoom();room=id;manages=manage;
 $('clubGate').hidden=true;$('clubRoom').hidden=false;$('clubOwner').hidden=!manage;$('clubOwnerTip').hidden=!manage;
 $('roomStatus').textContent='Opening chat…';
 if(window.PackBelmontPractice)void window.PackBelmontPractice.loadSeason(db,account);
 const link=new URL('groups.html',location.href);
 link.searchParams.set('conversation',id);link.searchParams.set('inbox','1');
 frame=document.createElement('iframe');frame.title='Debate Club team chat';
 frame.referrerPolicy='same-origin';
 frame.setAttribute('allow',"camera 'self'; microphone 'self'; display-capture 'self'; geolocation 'none'");
 frame.src=link.href; frameBox.append(frame);
 readyTimer=setTimeout(()=>{if(room===id&&frame)$('roomStatus').textContent='Chat is taking a while. Refresh this page to try again.'},15000);
}
async function refresh(make=false){
 if(busy)return;busy=true;const id=++run;
 $('clubCreate').disabled=true;$('clubRetry').disabled=true;
 try{
  if(!db)throw Error('The Pack service did not load.');
  const got=await db.auth.getUser();
  if(id!==run)return;
  const user=got.data?.user;
  if(!user||!valid(user.id)){
   account=null;
   if(got.error&&(![401,403].includes(got.error.status)&&got.error.name!=='AuthSessionMissingError'))throw got.error;
   showGate('Sign in to continue','Sign in with your own Pack account. Debate Club is invite-only.',{signIn:true});return;
  }
  if(account!==user.id){clearRoom();account=user.id;}
  const initial=await db.rpc('pack_debate_club',{p_account:account,p_create:make});
  if(id!==run)return;
  if(initial.error)throw initial.error;
  const result=initial.data;
  if(result?.state==='member'&&valid(result.room)){mount(result.room,result.manage===true);return;}
  if(result?.state==='setup'){showGate('Set up Debate Club','Create the room first. It starts with just you; then you can add your teammates.',{create:true});return;}
  if(result?.state==='sign_in'){showGate('Sign in again','Your Pack session is no longer valid.',{signIn:true});return;}
  if(result?.state==='invite_required'){showGate('Invite required','Ask your Debate Club organizer to add your Pack account. Having this link does not give you access.',{retry:true});return;}
  throw Error('Unexpected service response.');
 }catch(e){
  if(id!==run)return;
  if(frame){$('roomStatus').textContent='Access check interrupted. Refresh if chat does not reconnect.';return;}
  if(e?.code==='PGRST202'||e?.code==='42883'){showGate('Debate Club is not ready','The room service has not been published here yet.',{retry:true});return;}
  showGate('Could not check access','Try again in a moment.',{retry:true,signIn:true});
 }finally{
  if(id===run){busy=false;$('clubCreate').disabled=false;$('clubRetry').disabled=false;}
 }
}
function reset(){++run;busy=false;account=null;showGate('Checking access','Checking your Pack account…');}
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==frame?.contentWindow||e.data?.group!==room||!account)return;
 switch(e.data.type){
 case 'pack-inline-group-request':
  e.source.postMessage({type:'pack-inline-group-owner',group:room,account,harborTone:document.documentElement.dataset.harborTone||''},location.origin);break;
 case 'pack-inline-group-ready':
  clearTimeout(readyTimer);$('roomStatus').textContent='Private group chat';$('clubMembers').disabled=!manages;break;
 case 'pack-inline-group-back':
  if(!frame.contentWindow.PackInlineGroup?.inCall())location.assign(new URL('./',location.href));break;
 case 'pack-inline-group-session-changed':
  reset();setTimeout(()=>void refresh(),0);break;
 case 'pack-inline-group-error':
  ++run;busy=false;showGate('Could not open the chat','Check that your account is still a member, then try again.',{retry:true});break;
 }
});
$('clubCreate').onclick=()=>void refresh(true);
$('clubRetry').onclick=()=>void refresh();
$('clubMembers').onclick=()=>{
 if(!manages||$('clubMembers').disabled||!frame)return;
 frame.contentWindow.postMessage({type:'pack-debate-manage',group:room,account},location.origin);
};
$('clubShare').onclick=async()=>{
 const url=new URL('debate.html',location.href);const button=$('clubShare');
 if(!manages)return;
 try{await navigator.clipboard.writeText(url.href);button.textContent='Link copied';setTimeout(()=>{button.textContent='Copy room link';},2500);}
 catch{$('roomStatus').textContent='Copy this page’s address to share it privately.';}
};
if(window.supabase&&window.CONNECTHUB){
 db=window.supabase.createClient(window.CONNECTHUB.url,window.CONNECTHUB.key);
 db.auth.onAuthStateChange((event,session)=>{
  if(event==='INITIAL_SESSION')return;
  if(event==='SIGNED_OUT'||(session?.user?.id&&session.user.id!==account)){reset();setTimeout(()=>void refresh(),0);}
 });
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
setInterval(()=>{if(!document.hidden)void refresh();},30000);
setTimeout(()=>void refresh(),0);
})();
