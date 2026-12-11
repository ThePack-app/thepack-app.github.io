/* Return from the club sign-in link only after Pack starts an authenticated workspace. */
window.packOpenDebateAfterLogin=function(){
 const next=new URL(location.href);
 if(next.searchParams.get('open-debate')!=='1')return false;
 window.location.replace(new URL('debate.html',location.href));
 return true;
};

/* Show a conversation-style shortcut without treating the club as a DM. */
document.addEventListener('DOMContentLoaded',()=>{
 const app=document.getElementById('app'),list=document.getElementById('contacts'),search=document.getElementById('search');
 if(!app||!list||!search)return;
 const identity=()=>typeof user==='undefined'?null:user?.id;
 const button=document.createElement('button');
 button.type='button';button.id='packDebateChatRow';button.className='contact genesisContact';
 button.setAttribute('aria-label','Belmont Debate Club');
 button.innerHTML='<span class="avatar" aria-hidden="true" style="background:#fff"><img src="belmont-bison.webp" width="40" height="40" alt="" style="display:block;width:100%;height:100%;object-fit:contain;padding:2px"></span><span class="contactText"><span class="genesisContactName"><span class="genesisContactLabel">Belmont Debate</span></span><small>Private team chat</small></span>';
 let owner=null,state=null,version=0,checked=0,interrupted=false,watcher=null;
 const secondary=button.querySelector('small');
 function render(){
  const shown=!app.hidden&&!list.hidden&&owner&&owner===identity()&&state&&
   (typeof ngFilter==='undefined'||ngFilter==='all')&&['belmont debate','debate club','bison'].some(name=>name.includes(search.value.trim().toLowerCase()));
  const empty=list.querySelector(".genesisEmptyChats");if(empty)empty.hidden=!!shown;
  if(!shown){button.remove();return;}
  if(list.firstElementChild!==button)list.prepend(button);
 }
 button.onclick=()=>{
  if(app.hidden||owner!==identity()||!state)return;
  if((typeof call!=='undefined'&&call)||window.PackUnifiedInbox?.activeCall?.()){
   if(typeof notice==='function')notice('End your call before opening Debate Club.');
   return;
  }
  window.location.assign(new URL('debate.html',location.href));
 };
 function clear(){++version;state=null;owner=null;checked=0;render()}
 async function refresh(force=false){
  const uid=identity();
  if(app.hidden||!uid||interrupted){clear();return}
  if(typeof db==='undefined'||!db?.rpc)return;
  if(!watcher&&db.auth?.onAuthStateChange)watcher=db.auth.onAuthStateChange((event,session)=>{
   if(event==='SIGNED_OUT'||session?.user?.id&&session.user.id!==identity()){
    interrupted=true;clear();
   }else if(event==='SIGNED_IN'&&session?.user?.id===identity()&&interrupted){
    interrupted=false;setTimeout(()=>void refresh(true),0);
   }
  });
  if(owner!==uid){clear();owner=uid;}
  if(!force&&Date.now()-checked<60000)return;
  checked=Date.now();
  const token=++version;
  try{
   const r=await db.rpc('pack_debate_club',{p_account:uid,p_create:false});
   if(token!==version||identity()!==uid||app.hidden||interrupted)return;
   const next=r.error?null:r.data?.state;
   state=next==='member'||next==='setup'?next:null;
   secondary.textContent=state==='setup'?'Set up your team chat':'Private team chat';
   render();
  }catch{if(token===version){state=null;render()}}
 }
 new MutationObserver(()=>{
  if(app.hidden){clear();interrupted=false;}
  else void refresh();
 }).observe(app,{attributes:true,attributeFilter:['hidden']});
 new MutationObserver(render).observe(list,{childList:true,attributes:true,attributeFilter:['hidden']});
 search.addEventListener('input',render);
 document.getElementById('ngTabs')?.addEventListener('click',()=>queueMicrotask(render));
 document.getElementById('genesisFolderFilter')?.addEventListener('change',()=>queueMicrotask(render));
 window.addEventListener('pageshow',event=>{if(event.persisted)void refresh(true)});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh()});
 void refresh();
});

window.packOpenBelmontContact=async function(contacts,uid){
 let next;try{
  const value=sessionStorage.getItem('pack-belmont-handoff');
  if(!value)return;
  sessionStorage.removeItem('pack-belmont-handoff');next=JSON.parse(value);
 }catch{return;}
 if(!uid||next?.owner!==uid)return;
 if(next.action==='requests'){window.packFriend50?.open();return;}
 if(next.action!=='message'||(typeof call!=='undefined'&&call))return;
 const contact=contacts.find(c=>c.id===next.target);
 if(!contact){if(typeof notice==='function')notice('Accept the contact request in Pack before starting a direct chat.');window.packFriend50?.open();return;}
 try{await selectPeer(contact)}catch{if(typeof notice==='function')notice('Could not open that contact. Try again from Chats.');}
};
