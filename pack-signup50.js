/* Horizon account creation. Server enforces the same bounds. */
(function(){
'use strict';
const $=id=>document.getElementById(id),dlg=$('signup50Dialog'),form=$('signup50Form'),status=$('signup50Status'),submit=$('signup50Submit'),close=$('signup50Close');
if(!dlg||!form||!status||!submit||!close)return;
let busy=false;
function passwordError(pw){
 if(Array.from(pw).length<8)return 'Use at least 8 characters.';
 const bytes=typeof TextEncoder==='function'?new TextEncoder().encode(pw).length:encodeURIComponent(pw).replace(/%[0-9A-F]{2}/gi,'x').length;
 return bytes>72?'Use a password of no more than 72 UTF-8 bytes.':null;
}
$('signup50Open').onclick=()=>{if(!dlg.open){status.textContent='';dlg.showModal()}};
close.onclick=()=>{if(!busy)dlg.close()};
dlg.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
dlg.addEventListener('close',()=>{form.reset();status.textContent=''});
form.onsubmit=async e=>{
 e.preventDefault();if(busy)return;
 const pw=$('signup50Password').value,err=passwordError(pw);
 if(err){status.textContent=err;return}
 if(pw!==$('signup50Confirm').value){status.textContent='Passwords do not match.';return}
 busy=true;submit.disabled=true;close.disabled=true;status.textContent='Creating account…';
 try{
  const r=await fetch(CONNECTHUB.url+'/functions/v1/pack-signup50',{method:'POST',headers:{'Content-Type':'application/json',apikey:CONNECTHUB.key},body:JSON.stringify({username:$('signup50Username').value,display_name:$('signup50Name').value,password:pw})});
  const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'Registration failed');
  form.reset();status.textContent='Account created and automatically approved. Close this window to sign in.';
 }catch(e){status.textContent=e.message||'Registration unavailable. Please try again.'}
 finally{busy=false;submit.disabled=false;close.disabled=false}
};
})();
