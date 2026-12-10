/* One active Pack session per browser origin. Remembered entries contain usernames only. */
(function(root){
 'use strict';
 const savedKey='pack-device-account-names-v1', pendingKey='pack-device-account-switch-v1',limit=8;
 const valid=x=>typeof x==='string'&&/^[a-z0-9_]{3,24}$/.test(x);
 const username=u=>{const email=typeof u?.email==='string'?u.email.toLowerCase():'';const host='@connecthub.example.com';const value=email.endsWith(host)?email.slice(0,-host.length):'';return valid(value)?value:''};
 function list(storage){try{const a=JSON.parse(storage.getItem(savedKey)||'[]');return Array.isArray(a)?[...new Set(a.filter(valid))].slice(0,limit):[]}catch{return []}}
 function save(storage,add='',remove=''){
  if(add&&!valid(add)||remove&&!valid(remove))return false;
  try{const a=list(storage).filter(x=>x!==remove&&x!==add);if(add)a.unshift(add);storage.setItem(savedKey,JSON.stringify(a.slice(0,limit)));return true}catch{return false}
 }
 function pending(storage){
  try{const p=JSON.parse(storage.getItem(pendingKey)||'null');return p&&Number.isFinite(p.at)&&(p.name===''||valid(p.name))?{name:p.name,at:p.at}:null}catch{return null}
 }
 function setPending(storage,name=''){if(name&&!valid(name))return false;try{storage.setItem(pendingKey,JSON.stringify({name,at:Date.now()}));return true}catch{return false}}
 function clearPending(storage){try{storage.removeItem(pendingKey)}catch{}}
 if(typeof module==='object'&&module.exports){module.exports={savedKey,pendingKey,valid,username,list,save,pending,setPending,clearPending};return}
 if(root!==root.top)return;
 const by=id=>document.getElementById(id);
 const storage=(key)=>{try{return root[key]}catch{return null}};
 const local=()=>storage('localStorage'),sessionBox=()=>storage('sessionStorage');
 const text=(tag,txt,cls)=>{const el=document.createElement(tag);el.textContent=txt;if(cls)el.className=cls;return el};
 const mkButton=(label,act)=>{const b=text('button',label);b.type='button';b.onclick=act;return b};
 const setStatus=s=>{const el=by('pdaStatus');if(el)el.textContent=s};
 const current=()=>typeof user!=='undefined'?user:null;
 const own=()=>username(current());
 const scope=()=>new URL('./',location.href);
 let busy=false,reg=null;
 function state(){
  if(typeof call!=='undefined'&&call||typeof window.packGroupCallActive==='function'&&window.packGroupCallActive()||window.PackUnifiedInbox?.activeCall?.())return 'Leave your active call before switching accounts.';
  const ws=by('packWorkspace');if(ws&&!ws.hidden)return 'Close the open Pack tool or group call first.';
  return '';
 }
 async function wait(ms){return new Promise(resolve=>setTimeout(resolve,ms))}
 function timeout(p,ms,summary){let id;return Promise.race([p,new Promise((_,reject)=>{id=setTimeout(()=>reject(Error(summary)),ms)})]).finally(()=>clearTimeout(id))}
 async function getReg(){
  if(!('serviceWorker' in navigator)||typeof MessageChannel!=='function')throw Error('This browser cannot safely switch accounts. Sign out and sign back in instead.');
  const base=scope();
  if(!reg)reg=await timeout(navigator.serviceWorker.register(new URL('notify-sw.js',base).href,{scope:base.href,updateViaCache:'none'}),5000,'Could not verify open Pack tabs.');
  return reg;
 }
 async function askWorker(worker){
  if(!worker)return null;
  const ch=new MessageChannel();
  try{return await timeout(new Promise(resolve=>{
   ch.port1.onmessage=e=>resolve(typeof e.data?.safe==='boolean'?e.data.safe:null);
   worker.postMessage({type:'pack-device-accounts-check-v1'},[ch.port2]);
  }),650,'Could not verify open Pack tabs.')}catch{return null}finally{ch.port1.close()}
 }
 async function checkWindows(){
  const r=await getReg();let result=await askWorker(r.active);
  if(result===null){
   try{await timeout(r.update(),3000,'Could not refresh the account-switch check.')}catch{}
   for(let i=0;i<3&&result===null;i++){if(i)await wait(120);result=await askWorker(r.active)}
  }
  if(result===null)throw Error('Could not verify open Pack tabs. Reload The Pack and try again.');
  if(!result)throw Error('Close every other Pack tab or installed Pack window, including Groups, then try again.');
  return r;
 }
 async function cleanAlerts(r){
  if(typeof r?.pushManager?.getSubscription==='function'){
   const sub=await timeout(r.pushManager.getSubscription(),3000,'Could not check the previous account’s alerts.');
   if(sub)throw Error('This browser still has a notification subscription. Repair or disable notifications before switching.');
   local()?.removeItem('ch-push-owner');
  }
  if(typeof r?.getNotifications==='function'){
   const alerts=await timeout(r.getNotifications(),2000,'Could not clear the previous account’s alerts.');
   for(const n of alerts)n.close();
  }
 }
 async function change(next='',remove=''){
  if(busy||!own())return;
  const currentName=own(),currentId=current().id;
  if(next===currentName&&!remove)return;
  const blocked=state();if(blocked){setStatus(blocked);return}
  busy=true;render();
  try{
   if(typeof logout!=='function'||typeof packClient!=='function')throw Error('Account switching is not ready. Please reload.');
   const r=await checkWindows();
   if(current()?.id!==currentId)throw Error('Your account changed. Please reload.');
   const second=state();if(second)throw Error(second);
   if(!setPending(sessionBox(),next))throw Error('Device storage is unavailable. Sign out and sign back in instead.');
   setStatus('Signing out of this Pack session…');
   try{
    await logout({deviceAccountSwitch:true});
    const session=await packClient().auth.getSession();
    if(session.error||session.data?.session)throw Error('Could not confirm sign-out. Reload The Pack before switching.');
    await cleanAlerts(r);
    if(!save(local(),remove?'':currentName,remove))throw Error('Could not update remembered accounts on this device.');
   }catch(e){clearPending(sessionBox());throw e}
   const nextPage=new URL('index.html',scope());
   if(new URLSearchParams(location.search).get('maintenance-admin')==='1')nextPage.searchParams.set('maintenance-admin','1');
   location.replace(nextPage.href);
  }catch(e){setStatus(e.message||'Could not switch accounts. Try again.')}
  finally{busy=false;render()}
 }
 function close(){const d=by('packDeviceAccounts');if(d?.open&&!busy)d.close()}
 function ensure(){
  if(by('packDeviceAccounts'))return;
  const d=document.createElement('dialog');d.id='packDeviceAccounts';d.setAttribute('aria-labelledby','pdaTitle');
  const h=text('div','','pdaHead'),title=text('h2','Switch account');title.id='pdaTitle';h.append(title,mkButton('Close',close));
  const info=text('p','Remember more than one username on this device. Switching signs out of the current Pack session and asks for the other account’s password. Passwords are never saved by this switcher.');
  const roster=text('div','','pdaList');roster.id='pdaRoster';
  const row=text('div','','pdaActionRow'),add=mkButton('Add another account',()=>change());add.id='pdaAdd';row.append(add);
  const status=text('p','');status.id='pdaStatus';status.setAttribute('role','status');
  d.append(h,info,roster,row,status);d.addEventListener('cancel',e=>{if(busy)e.preventDefault()});document.body.append(d);
 }
 function render(){
  const box=by('pdaRoster');if(!box)return;
  box.replaceChildren();by('pdaAdd').disabled=busy||!own();
  const active=own(),entries=list(local());
  for(const name of [...new Set([active,...entries].filter(Boolean))]){
   const row=text('div','','pdaAccountRow');
   row.append(text('span',name===active?'@'+name+' · Signed in':'@'+name,'pdaAccountName'));
   if(name!==active){
    const sw=mkButton('Switch',()=>change(name));sw.disabled=busy;row.append(sw);
   }
   if(entries.includes(name)||name===active){
    const rm=mkButton('Remove',()=>{
     if(name===active){if(confirm('Sign this Pack session out and remove the remembered username from this device?'))void change('',name);return}
     if(!save(local(),'',name))setStatus('Could not update the remembered list.');
     else{setStatus('@'+name+' removed from this device.');render();fillLoginChoices()}
    });rm.disabled=busy;rm.setAttribute('aria-label','Remove @'+name+' from this device');row.append(rm);
   }
   box.append(row);
  }
 }
 function open(){
  if(!own())return;
  const profileDialog=by('genesisProfile');if(profileDialog?.open)profileDialog.close();
  const launcher=by('auroraLauncher');if(launcher?.open)launcher.close();
  ensure();setStatus('');render();const d=by('packDeviceAccounts');
  if(!d.open&&typeof d.showModal==='function')d.showModal();
 }
 function fillLoginChoices(){
  const groups=by('pdaLoginSaved'),sel=by('pdaLoginChoice');if(!groups||!sel)return;
  const entries=list(local());
  groups.hidden=!entries.length;sel.replaceChildren(text('option','Choose a remembered username'));sel.firstChild.value='';
  for(const name of entries){const o=text('option','@'+name);o.value=name;sel.append(o)}
 }
 function setup(){
  const profileButton=by('genesisProfileAccount');if(profileButton)profileButton.after(mkButton('Switch account',open));
  const f=by('loginForm'),field=by('email');
  if(!f||!field)return;
  const box=text('div','','pdaLoginSaved');box.id='pdaLoginSaved';box.hidden=true;
  const label=text('label','Saved accounts on this device'),sel=document.createElement('select');sel.id='pdaLoginChoice';label.htmlFor=sel.id;
  sel.onchange=()=>{if(valid(sel.value)){field.value=sel.value;by('password').focus()}};
  box.append(label,sel);f.append(box);fillLoginChoices();
  const p=pending(sessionBox());
  if(p){
   if(p.name)field.value=p.name;
   const note=text('p',p.name?'Enter your password to switch to @'+p.name+'.':'Sign in to another account. The previous username is remembered only if it was not removed.');note.id='pdaLoginHint';f.prepend(note);
   field.setAttribute('aria-describedby',note.id);
  }
 }
 async function beforeLogin(){
  if(pending(sessionBox()))await cleanAlerts(await checkWindows());
 }
 function afterApproved(u){
  if(!pending(sessionBox()))return;
  const n=username(u);if(n)save(local(),n);
  clearPending(sessionBox());fillLoginChoices();
 }
 root.PackDeviceAccounts={open,beforeLogin,afterApproved};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});else setup();
})(typeof window==='object'?window:null);
