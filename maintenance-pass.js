'use strict';
(async function () {
 const $=id=>document.getElementById(id);
 const show=(id,on)=>{$(id).hidden=!on};
 const say=msg=>{$('feedback').textContent=msg};
 if (!window.supabase || !window.CONNECTHUB?.url || !window.CONNECTHUB?.key) { say('The sign-in service couldn’t load. Refresh and try again.'); return; }
 const client=window.supabase.createClient(window.CONNECTHUB.url,window.CONNECTHUB.key);
 async function call(action,code) {
  const payload={p_action:action}; if(code!==undefined)payload.p_code=code;
  const result=await client.rpc('pack_maintenance_pass',payload);
  if(result.error||!result.data)throw Error('Maintenance access could not be checked. Refresh and try again.');
  return result.data;
 }
 function paint(user,res) {
  for(const item of ['login','owner','member','switch','enter','archiveSection']) show(item,false);
  if (!user) {show('login',true);say('Sign in to approve or use a maintenance pass.');return;}
  show('switch',true);
  if(res.role==='owner') {show('owner',true);show('enter',true);say(res.approved?'One browser session is approved.':'No browser session is approved.');}
  else if(res.role==='member') {show('member',!res.approved);show('enter',res.approved);say(res.approved?'This browser session is approved.':'This browser session needs a one-time code.');}
  else say('This account is not eligible for a maintenance pass.');
 }
 async function refresh(){
  const x=await client.auth.getSession();if(x.error)throw Error('Could not verify your sign-in.');
  const user=x.data.session?.user, state=user?await call('status'):null;paint(user,state);
  if(state?.role==='member') {
   const a=await client.rpc('pack_archive_my_dms_once',{p_action:'available'});
   if(!a.error&&a.data===true)show('archiveSection',true);
  }
 }
 let busy=false;
 const go=fn=>async event=>{
  event.preventDefault();if(busy)return;busy=true;
  const buttons=[...document.querySelectorAll('button')];buttons.forEach(b=>{b.disabled=true});
  try{await fn()}catch(e){say(e?.message||'Try again.')}finally{busy=false;buttons.forEach(b=>{b.disabled=false});}
 };
 $('login').onsubmit=go(async ()=>{
  const username=$('username').value.trim().toLowerCase();
  if(!/^[a-z0-9_]{3,24}$/.test(username)){say('Enter a valid Pack username.');return;}
  const x=await client.auth.signInWithPassword({email:username+'@connecthub.example.com',password:$('password').value});$('password').value='';
  if(x.error){say('Could not sign in. Check your username and password.');return;}
  await refresh();
 });
 $('issue').onclick=go(async ()=>{
  show('result',false);$('issued').value='';
  const r=await call('issue');
  if(r.role!=='owner'||!r.code){say('Could not make a code.');return;}
  $('issued').value=r.code;show('result',true);$('issued').focus();$('issued').select();say('Code created. It can be used once in the next five minutes.');
 });
 $('revoke').onclick=go(async ()=>{if(!confirm('Revoke both the current pass and any unused code?'))return;const r=await call('revoke');if(r.role!=='owner'||r.approved!==false)throw Error('Revoke not confirmed.');show('result',false);$('issued').value='';await refresh();});
 $('member').onsubmit=go(async ()=>{
  const code=$('code').value.trim().toLowerCase();$('code').value='';
  if(!/^[0-9a-f-]{36}$/.test(code)){say('Paste the entire one-time code.');return;}
  const r=await call('redeem',code);
  if(r.approved!==true){say('That code didn’t work. Ask the owner for a fresh one.');return;}
  await refresh();
 });
 $('archive').onclick=go(async ()=>{
  const original=(await client.auth.getUser()).data?.user?.id;
  if(!original){show('archiveSection',false);say('Sign in to your own account first.');return;}
  if(!confirm('Archive all direct messages sent or received so far from your view on every device? You cannot restore them in The Pack. Other people keep their copies. This does not change groups or future messages.'))return;
  const current=(await client.auth.getUser()).data?.user?.id;
  if(current!==original){show('archiveSection',false);say('The account changed. Refresh and try again.');return;}
  const r=await client.rpc('pack_archive_my_dms_once',{p_action:'archive'});
  if(r.error||r.data!==true){await refresh();say('Archive not confirmed. Refresh before trying again.');return;}
  show('archiveSection',false);
  say('Your existing DMs are archived from your view. Refresh any open Pack tabs.');
 });
 $('switch').onclick=go(async ()=>{
  show('result',false);$('issued').value='';
  const r=await client.auth.signOut({scope:'local'});if(r.error)throw Error('Sign-out could not be confirmed.');await refresh();
 });
 try{await refresh()}catch(e){say(e.message);}
})();
