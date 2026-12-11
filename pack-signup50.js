/* Horizon account creation. Server enforces the same bounds. */
(function(){
'use strict';
const $=id=>document.getElementById(id),dlg=$('signup50Dialog'),form=$('signup50Form'),status=$('signup50Status'),submit=$('signup50Submit'),close=$('signup50Close');
if(!dlg||!form||!status||!submit||!close)return;
const username=$('signup50Username'),displayName=$('signup50Name');
let busy=false,created=null;
function passwordError(pw){
 if(Array.from(pw).length<8)return 'Use at least 8 characters.';
 const bytes=typeof TextEncoder==='function'?new TextEncoder().encode(pw).length:encodeURIComponent(pw).replace(/%[0-9A-F]{2}/gi,'x').length;
 return bytes>72?'Use a password of no more than 72 UTF-8 bytes.':null;
}
$('signup50Open').onclick=()=>{if(!dlg.open){status.textContent='';dlg.showModal()}};
close.onclick=()=>{if(!busy)dlg.close()};
dlg.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
dlg.addEventListener('close',()=>{
 created=null;username.readOnly=false;displayName.readOnly=false;
 submit.textContent='Create account';form.reset();status.textContent='';
});
form.onsubmit=async e=>{
 e.preventDefault();if(busy)return;
 const pw=$('signup50Password').value,err=passwordError(pw);
 if(err){status.textContent=err;return}
 if(pw!==$('signup50Confirm').value){status.textContent='Passwords do not match.';return}
 const requested=username.value.trim().toLowerCase();
 busy=true;submit.disabled=true;close.disabled=true;
 status.textContent=created?'Signing in…':'Creating account…';
 try{
  if(!created){
   const r=await fetch(CONNECTHUB.url+'/functions/v1/pack-signup50',{method:'POST',headers:{'Content-Type':'application/json',apikey:CONNECTHUB.key},body:JSON.stringify({username:requested,display_name:displayName.value,password:pw})});
   const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'Registration failed');
   created=requested;username.readOnly=true;displayName.readOnly=true;
   submit.textContent='Retry sign-in';
  }
  status.textContent='Account created. Signing in…';
  $('email').value=created;
  $('authError').textContent='';
  await window.PackDeviceAccounts?.beforeLogin();
  packLoginStage='Sign-in';
  const session=check(await packClient().auth.signInWithPassword({email:created+'@connecthub.example.com',password:pw}));
  if(!session?.user?.id)throw Error('No account was returned. Please try signing in again.');
  try{await openSession(session.user)}catch(e){packLoginError(e);throw e}
  $('password').value='';
  dlg.close();
  if(typeof chPushAfterSignup==='function')try{chPushAfterSignup(session.user.id)}catch{}
 }catch(e){
  const detail=e.message||'Please try again.';
  status.textContent=created?'Account created, but sign-in couldn’t finish. '+detail:detail;
 }
 finally{busy=false;submit.disabled=false;close.disabled=false}
};
})();
