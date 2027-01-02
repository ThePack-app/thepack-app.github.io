// Shared opt-out notification preferences. OS permission is requested only on a tap.
let chPushRegistration=null,chPushRegistrationJob=null,chPushLastCheck=0,chPushActive=false,chPushOwner=null,chPushPending=null,chPushDismissedUntil=0,chPushEpoch=0;
let chPushSignupOwner=null;
let chPushPrepared=null,chPushPreparing=null,chPushWorking=false,chPushError='',chPushStage='Not started',chPushWired=false,chPushTestReceipt=null,chPushTestRun=0,chPushTestBusy=false,chPushTestHasReceipt=false,chPushPreviewBusy=false,chPushAutoEpoch=-1;
const chPushChromebook=()=>/CrOS\b/i.test(navigator.userAgent||'');
const chPushDevice=()=>chPushSamsung()?'Samsung Internet':chPushChromebook()?'ChromeOS':'Browser';
const chPushSamsung=()=>/SamsungBrowser\//i.test(navigator.userAgent||'');
const chPushInstalled=()=>!!navigator.standalone||['standalone','minimal-ui','window-controls-overlay','fullscreen'].some(m=>window.matchMedia?.('(display-mode: '+m+')')?.matches);
function chPushStep(t){chPushStage=t;chPushStatus(t)}
function chPushFailure(e){const name=e?.name||'Error',msg=String(e?.message||e).replace(/https?:\/\/\S+/g,'[URL]').slice(0,220);chPushError=chPushStage+' — '+name+': '+msg;chPushActive=false;chPushStatus(chPushError+(chPushSamsung()?' · If this is the installed app, check Android notification permissions for both The Pack and Samsung Internet.':''));}
function chPushTimeout(p,ms,message){let t;return Promise.race([p,new Promise((_,reject)=>{t=setTimeout(()=>reject(Error(message)),ms)})]).finally(()=>clearTimeout(t))}
function chPushSupported(){return !window.packPhoneLabPreview&&window.isSecureContext!==false&&!!navigator.serviceWorker&&!!window.Notification&&(!!window.PushManager||!!window.ServiceWorkerRegistration?.prototype&&'pushManager'in window.ServiceWorkerRegistration.prototype)}
function chPushPreview(uid=chPushOwner){if(!uid)return false;try{const v=localStorage.getItem('pack-push-preview:'+uid);if(v!==null)return v==='yes';return JSON.parse(localStorage.getItem('connecthub:v3:'+uid)||'{}').preview===true}catch{return false}}
function chPushPreviewUI(){for(const el of document.querySelectorAll('[data-pack-preview]')){el.checked=chPushPreview();el.disabled=!chPushOwner||chPushPreviewBusy}}
async function chPushPreviewSet(enabled){const uid=chPushOwner,epoch=chPushEpoch;if(!uid)throw Error('Sign in first');if(chPushPreviewBusy)throw Error('Wait for the previous privacy setting to save.');chPushPreviewBusy=true;chPushPreviewUI();try{if(chPushSupported()&&chPushActive){const r=await chPushReg(),sub=await r.pushManager.getSubscription();if(!sub)throw Error('Notification subscription unavailable');if(uid!==chPushOwner||epoch!==chPushEpoch)throw Error('Account changed');await chPushAPI('preview',{endpoint:sub.endpoint,enabled:!!enabled},uid,epoch)}if(uid!==chPushOwner||epoch!==chPushEpoch)return;localStorage.setItem('pack-push-preview:'+uid,enabled?'yes':'no');chPushStatus(enabled?'Name, message and photo previews enabled on this device.':'Private notification previews enabled: message contents hidden.');}finally{chPushPreviewBusy=false;chPushPreviewUI()}}
function chPushOff(uid=chPushOwner){return !!uid&&localStorage.getItem('pack-push-off:'+uid)==='yes'}
async function chPushAPI(action,data={},uid=chPushOwner,epoch=chPushEpoch){const {data:{session},error}=await db.auth.getSession();if(error||!session||!uid||session.user?.id!==uid||uid!==chPushOwner||epoch!==chPushEpoch)throw Error('Sign in first or account changed');const r=await fetch(CONNECTHUB.url+'/functions/v1/connecthub-push',{method:'POST',headers:{'Content-Type':'application/json',apikey:CONNECTHUB.key,Authorization:'Bearer '+session.access_token},body:JSON.stringify({action,...data})});const result=await r.json();if(!r.ok){const e=Error(result.error||'Notification service unavailable');e.httpStatus=r.status;throw e}return result}
function chPushHint(){if(window.packPhoneLabPreview)return 'Push setup is disabled in Phone Lab. Use the actual device to enable notifications.';return /iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?'On iPhone or iPad: open Safari, Share → Add to Home Screen, then open The Pack from the Home Screen and enable alerts. Requires iOS/iPadOS 16.4 or newer.':'Use a supported browser and allow notifications.'}
// "Later" snoozes this setup affordance, not notifications or browser permissions.
const chPushSnoozeMs=24*60*60*1000;
const chPushSnoozeKey=uid=>'pack-push-setup-snooze:'+uid;
function chPushSnoozed(){
 if(!chPushOwner)return false;
 const now=Date.now();
 if(chPushDismissedUntil>now)return true;
 // Let a distinct signup flow display its own welcome prompt.
 if(chPushSignupOwner===chPushOwner)return false;
 try{return Number(localStorage.getItem(chPushSnoozeKey(chPushOwner)))>now}catch{return false}
}
function chPushLater(){
 if(!chPushOwner)return;
 chPushDismissedUntil=Date.now()+chPushSnoozeMs;
 try{localStorage.setItem(chPushSnoozeKey(chPushOwner),String(chPushDismissedUntil))}catch{}
 chPushBanner();
}
function chPushBanner(){
 const el=document.getElementById('packPushBanner');if(!el)return;
 el.hidden=!chPushOwner||chPushActive||chPushOff()||chPushSnoozed()||window.parent!==window;
 const newAccount=!!chPushOwner&&chPushSignupOwner===chPushOwner;
 const title=el.querySelector('strong');if(title)title.textContent=newAccount?'🔔 Set up notifications for your new account':'🔔 Stay connected';
 const text=el.querySelector('p'),enable=el.querySelector('[data-push-enable]');
 if(enable){
  enable.disabled=chPushWorking||!chPushSupported();
  enable.textContent=chPushWorking?'Connecting…':chPushStage.startsWith('Permission granted. Tap Finish setup')?'Finish setup':'Enable notifications';
 }
 if(!chPushSupported())text.textContent=chPushHint();
 else if(Notification.permission==='denied')text.textContent='Notifications are blocked. Allow The Pack in your browser or device settings, then tap Enable.';
 else if(chPushWorking||chPushError||chPushStage.startsWith('Permission granted. Tap Finish setup')||chPushStage.startsWith('Old connection removed')||chPushStage.startsWith('Automatic setup was blocked'))text.textContent=chPushError||chPushStage;
 else text.textContent=newAccount?'Get message and call alerts on this device. Tap Enable notifications to connect it.':'Get messages and incoming call alerts even when you are away from The Pack.';
}
function chPushStatus(t){chPushPreviewUI();const n=document.getElementById('pushStatus');if(n)n.textContent=t;const b=document.getElementById('packPushState');if(b)b.textContent=t;const d=document.getElementById('pushDisable'),test=document.getElementById('pushTest');if(d)d.disabled=!chPushOwner||chPushOff();if(test)test.disabled=!chPushOwner||chPushWorking||chPushTestBusy;for(const id of ['hubPermission','enableGroupAlerts','pushRepair','pushLocalTest']){const e=document.getElementById(id);if(e)e.disabled=chPushWorking||!chPushOwner}chPushBanner()}
// Wait for this registration, not for any worker that happens to control the page.
function chPushIsActive(reg){return !!reg?.active&&(!reg.active.state||reg.active.state==='activated')}
async function chPushWaitActive(reg,scope){
 if(reg.scope!==scope)throw Error('Incorrect service worker scope');
 for(let i=0;i<50;i++){
  if(chPushIsActive(reg))return reg;
  if(reg.installing?.state==='redundant')throw Error('Notification worker could not install');
  await new Promise(resolve=>setTimeout(resolve,180));
 }
 throw Error('Notification worker did not activate');
}
async function chPushReg(){
 if(!chPushSupported())throw Error(chPushHint());
 const scope=new URL('./',location.href).href,sw=navigator.serviceWorker;
 if(chPushIsActive(chPushRegistration)&&chPushRegistration.scope===scope&&chPushRegistration.pushManager)return chPushRegistration;
 if(chPushRegistrationJob?.scope===scope)return chPushRegistrationJob.promise;
 const promise=(async()=>{
  const reg=await chPushTimeout(sw.register(new URL('notify-sw.js',scope).href,{scope,updateViaCache:'none'}),15000,'Service worker registration timed out');
  const active=await chPushTimeout(chPushWaitActive(reg,scope),15000,'Service worker did not activate');
  if(!active.pushManager)throw Error('Browser does not provide a PushManager for this app');
  return (chPushRegistration=active);
 })();
 chPushRegistrationJob={scope,promise};
 try{return await promise}finally{if(chPushRegistrationJob?.promise===promise)chPushRegistrationJob=null}
}
async function chPushReadKey(uid,epoch){
 for(let attempt=0;attempt<2;attempt++){
  if(uid!==chPushOwner||epoch!==chPushEpoch)throw Error('Account changed');
  try{return await chPushTimeout(chPushAPI('key',{},uid,epoch),15000,'Notification server key request timed out')}
  catch(e){
   if(attempt>0||!(e?.name==='TypeError'||e?.message==='Notification server key request timed out'))throw e;
   chPushStep('Retrying the notification server connection…');
   await new Promise(resolve=>setTimeout(resolve,500));
  }
 }
}
function chPushKey(s){return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0))}
async function chPushPrepare(uid=chPushOwner){
 const epoch=chPushEpoch;if(!uid||uid!==chPushOwner)throw Error('Account changed');
 if(chPushPrepared?.uid===uid&&chPushPrepared.epoch===epoch&&chPushPrepared.reg.active)return chPushPrepared;
 if(chPushPreparing?.uid===uid&&chPushPreparing.epoch===epoch)return chPushPreparing.promise;
 const p=(async()=>{chPushStep('Preparing service worker…');const reg=await chPushReg();if(uid!==chPushOwner||epoch!==chPushEpoch)throw Error('Account changed');chPushStep('Checking notification server key…');const k=await chPushReadKey(uid,epoch);const key=chPushKey(k.publicKey);if(key.length!==65||key[0]!==4)throw Error('Invalid public notification key');if(uid!==chPushOwner||epoch!==chPushEpoch)throw Error('Account changed');return chPushPrepared={uid,epoch,reg,key}})();
 chPushPreparing={uid,epoch,promise:p};try{return await p}finally{if(chPushPreparing?.promise===p)chPushPreparing=null}
}
function chPushCurrent(uid,epoch){return uid===chPushOwner&&epoch===chPushEpoch&&!chPushOff(uid)}
function chPushSameKey(sub,key){const old=sub?.options?.applicationServerKey;if(!old)return true;const bytes=new Uint8Array(old);return bytes.length===key.length&&bytes.every((v,i)=>v===key[i])}
function chPushSerialize(sub){const j=typeof sub.toJSON==='function'?sub.toJSON():{};const encode=b=>b?btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''):'';const endpoint=j.endpoint||sub.endpoint,p256dh=j.keys?.p256dh||encode(sub.getKey?.('p256dh')),auth=j.keys?.auth||encode(sub.getKey?.('auth'));if(!endpoint||!p256dh||!auth)throw Error('Browser returned an incomplete subscription');return {endpoint,expirationTime:sub.expirationTime??null,keys:{p256dh,auth}}}
async function chPushRegister(sub,uid,epoch){if(!chPushCurrent(uid,epoch))return false;chPushStep('Registering this device with The Pack…');await chPushTimeout(chPushAPI('register',{subscription:chPushSerialize(sub),preview:chPushPreview(uid)},uid,epoch),15000,'Server registration timed out');if(!chPushCurrent(uid,epoch))return false;localStorage.setItem('ch-push-owner',uid);chPushLastCheck=Date.now();chPushActive=true;chPushError='';chPushStage='Connected';chPushStatus('Background notifications enabled on this device. Send a test notification.');return true}
async function chPushEnable(){
 if(!chPushOwner)throw Error('Sign in first');if(!chPushSupported())throw Error(chPushHint());if(chPushWorking)return false;
 const uid=chPushOwner,initialEpoch=chPushEpoch;let epoch=initialEpoch;chPushWorking=true;chPushError='';
 try{
  chPushStep('Checking notification permission…');
  const alreadyGranted=Notification.permission==='granted';const permission=alreadyGranted?'granted':await Notification.requestPermission();
  if(permission!=='granted')throw Error(chPushChromebook()?'Allow notifications for this Pack site in Chrome. Check ChromeOS Do Not Disturb and managed-browser policy if alerts still don’t appear.':'Allow notifications for this Pack site in your browser and device settings.');
  if(uid!==chPushOwner||epoch!==chPushEpoch)return false;localStorage.removeItem('pack-push-off:'+uid);
  // Continue on the original tap if the browser allows it. Some browsers
  // require a fresh gesture after their permission dialog or worker setup.
  const ready=chPushPrepared?.uid===uid&&chPushPrepared.epoch===epoch&&chPushPrepared.reg.active?chPushPrepared:null;
  const {reg,key}=ready||await chPushPrepare(uid);
  if(!chPushCurrent(uid,epoch))return false;
  const existing=await reg.pushManager.getSubscription();
  if(!chPushCurrent(uid,epoch))return false;
  if(existing&&(localStorage.getItem('ch-push-owner')!==uid||!chPushSameKey(existing,key))){
   chPushStep('Removing old browser subscription…');
   if(localStorage.getItem('ch-push-owner')===uid)try{await chPushAPI('disable',{endpoint:existing.endpoint},uid,epoch)}catch{}
   if(!chPushCurrent(uid,epoch))return false;
   if(!await existing.unsubscribe())throw Error('Browser could not remove old subscription. Try Repair.');
   if(!chPushCurrent(uid,epoch))return false;localStorage.removeItem('ch-push-owner');chPushStep('Old connection removed. Tap Enable notifications again.');return false
  }
  chPushStep('Creating browser push subscription…');
  let sub=existing;
  if(!sub)try{sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key})}
  catch(e){
   if(chPushCurrent(uid,epoch)&&Notification.permission==='granted'&&(!alreadyGranted||!ready)&&['NotAllowedError','InvalidStateError'].includes(e?.name)){
    chPushStep('Permission granted. Tap Finish setup to connect this browser.');
    return false;
   }
   throw e;
  }
  if(!chPushCurrent(uid,epoch))return false;
  // Keep the browser subscription on a transient server failure so a second tap can register it.
  localStorage.setItem('ch-push-owner',uid);
  return await chPushRegister(sub,uid,epoch)
 }catch(e){if(uid===chPushOwner&&epoch===chPushEpoch)chPushFailure(e);return false}finally{chPushWorking=false;if(uid===chPushOwner&&epoch===chPushEpoch)chPushStatus(chPushError|| (chPushActive?'Background notifications enabled on this device. Send a test notification.':chPushStage));else if(chPushOwner)chPushInit(chPushOwner).catch(()=>{})}
}
function chPushAfterSignup(uid){
 if(!uid||typeof user==='undefined'||user?.id!==uid||window.parent!==window||chPushOff(uid))return;
 chPushSignupOwner=uid;
 if(document.getElementById('app')?.hidden!==false)return;
 chPushWire();
 void chPushInit(uid).catch(()=>{});
 chPushBanner();
}
async function chPushInit(uid){
 if(!uid)return;
 if(chPushSignupOwner&&chPushSignupOwner!==uid)chPushSignupOwner=null;
 if(chPushOwner!==uid){chPushPending=null;chPushPrepared=null;chPushError='';chPushOwner=uid;chPushLastCheck=0;chPushResetTest();chPushActive=false;chPushDismissedUntil=0;chPushEpoch++}
 if(window.parent!==window||chPushWorking)return;
 if(chPushPending)return chPushPending;
 if(chPushActive&&Notification.permission==='granted'&&!chPushOff(uid)&&Date.now()-chPushLastCheck<60000){chPushStatus('Background notifications enabled on this device.');return}
 const epoch=chPushEpoch;
 const pending=(async()=>{if(!chPushSupported()){chPushStatus(chPushHint());return}try{
  const {reg,key}=await chPushPrepare(uid);const sub=await reg.pushManager.getSubscription();
  if(uid!==chPushOwner||epoch!==chPushEpoch||chPushWorking)return;
  if(chPushOff(uid)){chPushStatus('Background notifications disabled by you.');return}
  if(Notification.permission==='granted'&&sub&&localStorage.getItem('ch-push-owner')===uid&&chPushSameKey(sub,key)){await chPushRegister(sub,uid,epoch);return}
  if(Notification.permission==='granted'&&!sub&&chPushAutoEpoch!==epoch){
    // Already granted: try once per login generation without prompting for OS permission.
    chPushAutoEpoch=epoch;chPushWorking=true;chPushError='';
    try{
     chPushStep('Creating browser push subscription…');
     const fresh=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
     if(!chPushCurrent(uid,epoch))return;
     localStorage.setItem('ch-push-owner',uid);
     await chPushRegister(fresh,uid,epoch);
    }catch(e){if(chPushCurrent(uid,epoch)){
     if(chPushStage==='Creating browser push subscription…'&&['NotAllowedError','InvalidStateError'].includes(e?.name)&&Notification.permission==='granted'){
      chPushStep('Automatic setup was blocked by this browser. Tap Enable notifications to connect this device.');
     }else chPushFailure(e)
    }}
    finally{chPushWorking=false;if(chPushCurrent(uid,epoch))chPushStatus(chPushError||(chPushActive?'Background notifications enabled on this device. Send a test notification.':chPushStage));else if(chPushOwner&&chPushOwner!==uid)chPushInit(chPushOwner).catch(()=>{})}
    return;
   }
   chPushActive=false;if(chPushError)chPushStatus(chPushError);else if(!sub&&chPushAutoEpoch===epoch&&chPushStage.startsWith('Automatic setup was blocked'))chPushStatus(chPushStage);else chPushStep('Ready. Tap Enable notifications to connect this device.');
 }catch(e){if(uid===chPushOwner&&epoch===chPushEpoch&&!chPushWorking)chPushFailure(e)}})();
 chPushPending=pending;try{await pending}finally{if(chPushPending===pending)chPushPending=null}
}
async function chPushRepair(){
 if(!chPushOwner||chPushWorking)return;const uid=chPushOwner,epoch=++chPushEpoch;chPushResetTest();chPushAutoEpoch=epoch;chPushWorking=true;chPushActive=false;chPushError='';
 try{
  chPushStep('Refreshing the notification worker…');const r=await chPushReg();try{await chPushTimeout(r.update(),10000,'Worker update timed out')}catch{}
  if(uid!==chPushOwner||epoch!==chPushEpoch)return;
  const sub=await r.pushManager.getSubscription();if(uid!==chPushOwner||epoch!==chPushEpoch)return;
  if(sub){chPushStep('Removing stale subscription…');if(localStorage.getItem('ch-push-owner')===uid)try{await chPushAPI('disable',{endpoint:sub.endpoint},uid,epoch)}catch{}if(uid!==chPushOwner||epoch!==chPushEpoch)return;if(!await sub.unsubscribe())throw Error('Browser could not reset the subscription')}
  if(uid!==chPushOwner||epoch!==chPushEpoch)return;localStorage.removeItem('ch-push-owner');localStorage.removeItem('pack-push-off:'+uid);chPushPrepared=null;await chPushPrepare(uid);if(uid!==chPushOwner||epoch!==chPushEpoch)return;chPushStep('Repair ready. Tap Enable notifications to create a fresh subscription.')
 }catch(e){if(uid===chPushOwner&&epoch===chPushEpoch)chPushFailure(e)}finally{chPushWorking=false;if(uid===chPushOwner&&epoch===chPushEpoch)chPushStatus(chPushError||chPushStage);else if(chPushOwner)chPushInit(chPushOwner).catch(()=>{})}
}
async function chPushLocalTest(){if(Notification.permission!=='granted')throw Error('Allow notification permission first');const reg=await chPushReg();await reg.showNotification('The Pack · Local test',{body:'This device can display a local notification. The remote push test checks server delivery.',icon:'./same-room-mark-192.png?v=forest2027',tag:'pack-local-test'});chPushStatus('The browser accepted the local notification. Check your device’s notification panel; this does not test server delivery.')}
async function chPushDisable(remember=true){if(window.packPhoneLabPreview)return;if(chPushWorking&&remember)return;const uid=chPushOwner;chPushError='';chPushPrepared=null;chPushResetTest();if(remember&&uid)localStorage.setItem('pack-push-off:'+uid,'yes');const epoch=++chPushEpoch;chPushPending=null;chPushActive=false;chPushStatus('Background notifications disabled on this device.');if(!chPushSupported()||!uid)return;const r=await chPushReg(),sub=await r.pushManager.getSubscription();if(uid!==chPushOwner||epoch!==chPushEpoch)return;if(sub&&localStorage.getItem('ch-push-owner')===uid){try{await chPushAPI('disable',{endpoint:sub.endpoint},uid,epoch)}finally{if(uid===chPushOwner&&epoch===chPushEpoch&&localStorage.getItem('ch-push-owner')===uid){await sub.unsubscribe();if(uid===chPushOwner&&epoch===chPushEpoch&&localStorage.getItem('ch-push-owner')===uid)localStorage.removeItem('ch-push-owner')}}}}
async function chPushLogout(){chPushSignupOwner=null;const uid=chPushOwner;const p=chPushDisable(false);const epoch=chPushEpoch;try{await p}catch{}if(uid!==chPushOwner||epoch!==chPushEpoch)return;chPushPending=null;chPushOwner=null;chPushResetTest();chPushPrepared=null;chPushError='';chPushActive=false;chPushEpoch++;chPushBanner()}
async function chPushDiagnose(){if(!chPushSupported())throw Error(chPushHint());const uid=chPushOwner,epoch=chPushEpoch;const reg=await chPushReg(),sub=await reg.pushManager.getSubscription();const state=sub?await chPushTimeout(chPushAPI('status',{endpoint:sub.endpoint},uid,epoch),12000,'Notification status request timed out'):{registered:false};if(uid!==chPushOwner||epoch!==chPushEpoch)return state;const owned=!!sub&&localStorage.getItem('ch-push-owner')===uid, matches=!chPushPrepared||chPushSameKey(sub,chPushPrepared.key);chPushActive=!!(owned&&matches&&state.registered&&Notification.permission==='granted'&&!chPushOff(uid));
 if(chPushActive){chPushLastCheck=Date.now();chPushStage='Connected';chPushError='';}else if(chPushStage==='Connected')chPushStage='Not connected';let permission='unknown';try{if(chPushPrepared&&reg.pushManager.permissionState)permission=await reg.pushManager.permissionState({userVisibleOnly:true,applicationServerKey:chPushPrepared.key})}catch{}if(uid!==chPushOwner||epoch!==chPushEpoch)return state;chPushStatus(chPushDevice()+' · '+(chPushInstalled()?'Installed app':'Browser tab')+' · Permission: '+Notification.permission+' · Push permission: '+permission+' · Worker: '+(reg.active?'active':'inactive')+' · Subscription: '+(sub?'present':'missing')+' · Server: '+(state.registered?'registered':'not registered')+' · Opt-out: '+(chPushOff()?'on':'off')+(chPushError?' · Last error: '+chPushError:' · Setup: '+chPushStage)+(!chPushActive&&!chPushOff(uid)?' · Tap Enable notifications to connect; use Repair only if Enable fails.':''));return state}
const chPushTestIntro='Check browser permission, device registration and delivery. Only this browser receives the test.';
function chPushReceiptText(t){const e=typeof document==='undefined'?null:document.getElementById('packPushReceipt');if(e)e.textContent=t}
function chPushTestControls(){
 if(typeof document==='undefined')return;
 const t=document.getElementById('pushTest'),c=document.getElementById('pushCheckResult');
 if(t)t.disabled=!chPushOwner||chPushWorking||chPushTestBusy;
 if(c)c.hidden=!chPushTestHasReceipt||chPushTestBusy;
}
function chPushResetTest(){
 chPushTestRun++;chPushTestReceipt=null;chPushTestHasReceipt=false;chPushTestBusy=false;
 chPushReceiptText(chPushTestIntro);chPushTestControls();
}
const chPushTestDelay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function chPushTestCurrent(run,uid,epoch){return run===chPushTestRun&&chPushCurrent(uid,epoch)}
function chPushTestError(e,phase){
 if(e?.httpStatus===401||e?.httpStatus===403||e?.message==='Sign in first or account changed')return 'Account check: sign in again, then retry.';
 if(e?.httpStatus===503)return 'Server unavailable: The Pack’s notification service is not ready. Try later.';
 if(phase==='registration')return 'Server check unavailable: could not verify this device’s registration. Check your connection and retry.';
 if(e?.httpStatus===429)return 'Test limit: wait 15 seconds between tests.';
 if(e?.httpStatus===400&&e?.message==='Enable notifications first')return 'Device not registered: tap Enable background notifications, then test again.';
 if(e?.httpStatus===502){
  if(e?.message?.startsWith('Subscription expired'))return 'Delivery failed: the browser subscription expired. Tap Repair notification connection, then Enable.';
  if(e?.message?.startsWith('Push provider rate limit'))return 'Delivery declined: the push provider is rate-limiting tests. Try later.';
  if(e?.message?.startsWith('Push provider rejected credentials'))return 'Delivery rejected: the provider refused the device credentials or subscription. Tap Repair notification connection, then Enable.';
  if(/\(HTTP [45]\d\d\)/.test(e?.message||''))return 'Delivery failed: the provider returned an error. Try again later.';
  return 'Delivery not confirmed: the server could not verify that the push provider accepted the test. Check your tray before trying again.';
 }
 return 'Delivery not confirmed: The Pack did not receive a send result. Check your connection and wait before trying another test.';
}
async function chPushCheckReceipt(manual=true){
 const id=chPushTestReceipt,uid=chPushOwner,epoch=chPushEpoch,run=chPushTestRun;
 if(!id||!uid||chPushOff(uid)){if(manual)chPushReceiptText('Send a test notification first.');return false}
 try{
  const d=await chPushTimeout(chPushAPI('receipt_status',{receipt:id},uid,epoch),4000,'Receipt check timed out');
  if(!chPushTestCurrent(run,uid,epoch)||id!==chPushTestReceipt)return false;
  if(d.displayed===true){
   chPushTestHasReceipt=false;
   chPushReceiptText('Browser confirmed: the test reached this device and the notification was handed to Chrome or your browser. If it didn’t appear, check the device’s notification tray and Do Not Disturb.');
   chPushTestControls();
   return true;
  }
  if(manual)chPushReceiptText('Provider accepted the test, but browser display is not confirmed. Check the notification tray and your device’s notification settings.');
 }catch(e){
  if(!chPushTestCurrent(run,uid,epoch)||id!==chPushTestReceipt)return false;
  if(manual&&e?.httpStatus===404){chPushTestHasReceipt=false;chPushTestReceipt=null;chPushTestControls();chPushReceiptText('Test result expired. Send a new test to check this browser.')}
  else if(manual)chPushReceiptText('Could not check the result. The test may still have arrived. Check your tray or try Check test result again.');
 }
 return false;
}
async function chPushTest(){
 if(chPushWorking||chPushTestBusy)return false;
 const uid=chPushOwner,epoch=chPushEpoch;
 if(!uid){chPushReceiptText('Sign in to test this browser.');return false}
 if(chPushOff(uid)){chPushReceiptText('Notifications are off for this browser. Tap Enable background notifications to test.');return false}
 chPushResetTest();
 const run=chPushTestRun,current=()=>chPushTestCurrent(run,uid,epoch);
 const report=(text,inactive=false)=>{if(!current())return false;if(inactive){chPushActive=false;chPushLastCheck=0;chPushBanner()}chPushReceiptText(text);return false};
 chPushTestBusy=true;chPushTestControls();
 try{
  if(!chPushSupported())return report('Browser does not support Pack push here. '+chPushHint(),true);
  if(Notification.permission==='denied')return report('Browser blocked notifications: allow this site in browser settings. On a Chromebook, also check ChromeOS notifications and Do Not Disturb.',true);
  if(Notification.permission!=='granted')return report('Browser permission not granted. Tap Enable background notifications first.',true);
  chPushReceiptText('Checking this browser’s push connection…');
  let reg,sub,owned;
  try{
   reg=await chPushReg();
   sub=await chPushTimeout(reg.pushManager.getSubscription(),8000,'Subscription check timed out');
   owned=localStorage.getItem('ch-push-owner')===uid;
  }catch{return report('Browser connection unavailable: the notification worker or subscription could not be checked. Try Repair notification connection.',true)}
  if(!current())return false;
  if(!sub?.endpoint||!owned||(chPushPrepared&&!chPushSameKey(sub,chPushPrepared.key)))return report('Browser not connected for this account. Tap Enable background notifications; use Repair if Enable fails.',true);
  chPushReceiptText('Checking whether The Pack knows this device…');
  let state;
  try{state=await chPushTimeout(chPushAPI('status',{endpoint:sub.endpoint},uid,epoch),8000,'Registration check timed out')}
  catch(e){return report(chPushTestError(e,'registration'))}
  if(!current())return false;
  if(state?.registered!==true)return report('Device not registered with The Pack. Tap Enable background notifications, then test again.',true);
  if(Notification.permission!=='granted')return report('Browser permission changed. Allow notifications before testing again.',true);
  chPushActive=true;chPushLastCheck=Date.now();chPushStage='Connected';chPushError='';chPushBanner();
  chPushReceiptText('Device registered. Sending one test to this browser…');
  let result;
  try{result=await chPushTimeout(chPushAPI('test',{endpoint:sub.endpoint},uid,epoch),12000,'Test send timed out')}
  catch(e){return report(chPushTestError(e,'send'),e?.httpStatus===400||e?.message?.startsWith('Subscription expired'))}
  if(!current())return false;
  if(result?.ok!==true)return report('Delivery not confirmed: The Pack did not receive an accepted test result.');
  const receipt=result.receipt;
  if(typeof receipt!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(receipt))return report('Provider accepted the test, but a confirmation code was unavailable. Check your device’s notification tray.');
  chPushTestReceipt=receipt;chPushTestHasReceipt=true;
  chPushReceiptText('Provider accepted the test. Waiting for this browser to confirm…');
  for(const delay of [1000,2000,3000,3000]){
   await chPushTestDelay(delay);
   if(!current())return false;
   if(await chPushCheckReceipt(false))return true;
  }
  return report('Provider accepted the test, but this browser has not confirmed display. Check the notification tray, then try Check test result.');
 }finally{if(run===chPushTestRun&&uid===chPushOwner&&epoch===chPushEpoch){chPushTestBusy=false;chPushTestControls()}}
}
function chPushSubscriptionChanged(event){
 if(event.data?.type!=='pack-push-subscription-changed'||event.source?.scriptURL!==new URL('notify-sw.js',location.href).href||!chPushOwner||!chPushSupported()||chPushOff())return;
 chPushResetTest();chPushActive=false;chPushLastCheck=0;chPushAutoEpoch=-1;
 chPushStatus('Browser push connection changed. Checking this device…');
 chPushInit(chPushOwner).catch(()=>{});
}
function chPushWire(){if(chPushWired)return;chPushWired=true;try{navigator.serviceWorker?.addEventListener('message',chPushSubscriptionChanged)}catch{}const wrap=fn=>async()=>{try{await fn()}catch(e){chPushStatus(e.message);if(typeof notice==='function')notice(e.message);else if(typeof status==='function')status(e.message)}};for(const el of document.querySelectorAll('[data-pack-preview]'))el.onchange=async()=>{const wanted=el.checked;try{await chPushPreviewSet(wanted)}catch(e){chPushPreviewUI();chPushStatus(e.message);if(typeof notice==='function')notice(e.message)}};const enable=document.getElementById('hubPermission')||document.getElementById('enableGroupAlerts');if(enable){enable.type='button';enable.onclick=wrap(chPushEnable);}const d=document.getElementById('pushDisable'),t=document.getElementById('pushTest');if(t&&!document.getElementById('pushDiagnose')){const b=document.createElement('button');b.type='button';b.id='pushDiagnose';b.textContent='Check notification connection';b.onclick=wrap(chPushDiagnose);t.after(b);for(const [id,label,fn] of [['pushRepair','Repair notification connection',chPushRepair],['pushLocalTest','Test this device (local)',chPushLocalTest]]){const x=document.createElement('button');x.type='button';x.id=id;x.textContent=label;x.onclick=wrap(fn);b.after(x)}}if(d)d.onclick=wrap(()=>chPushDisable());if(t){t.onclick=wrap(chPushTest);chPushTestControls();if(!document.getElementById('packPushReceipt')){const p=document.createElement('p');p.id='packPushReceipt';p.setAttribute('role','status');p.textContent=chPushTestIntro;const c=document.createElement('button');c.type='button';c.id='pushCheckResult';c.hidden=true;c.textContent='Check test result';c.onclick=wrap(chPushCheckReceipt);t.after(p,c)}}if(!document.getElementById('packPushBanner')){const el=document.createElement('section');el.id='packPushBanner';el.hidden=true;el.setAttribute('aria-label','Notification setup');const title=document.createElement('strong');title.textContent='🔔 Stay connected';const p=document.createElement('p');p.setAttribute('role','status');const row=document.createElement('div');for(const [label,fn] of [['Enable notifications',wrap(chPushEnable)],['Later',chPushLater],['Turn off',wrap(()=>chPushDisable())]]){const b=document.createElement('button');b.type='button';b.textContent=label;if(label==='Enable notifications')b.dataset.pushEnable='';b.onclick=fn;row.append(b)}el.append(title,p,row);document.body.append(el)}const manage=document.getElementById('packPushManage');if(manage)manage.onclick=()=>document.getElementById('packPushDialog').showModal();const close=document.getElementById('packPushClose');if(close)close.onclick=()=>document.getElementById('packPushDialog').close();window.addEventListener('storage',e=>{if(chPushOwner&&e.key==='pack-push-preview:'+chPushOwner)chPushPreviewUI();if(chPushOwner&&e.key===chPushSnoozeKey(chPushOwner))chPushBanner();if(chPushOwner&&e.key==='pack-push-off:'+chPushOwner){if(chPushOff()) {chPushResetTest();chPushActive=false;chPushStatus('Background notifications disabled on this device.')}else chPushInit(chPushOwner)}});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&chPushOwner&&!chPushWorking){if(chPushSupported()&&Notification.permission!=='granted')chPushActive=false;else if(chPushSupported()&&!chPushOff()&&Notification.permission==='granted')chPushInit(chPushOwner).catch(()=>{});chPushBanner()}})}
