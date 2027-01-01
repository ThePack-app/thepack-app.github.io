// The Pack: explicit, recipient-specific location sharing. No background tracking.
let locOwner=null,locRows=[],locContacts=[],locWatch=null,locPulse=null,locEpoch=0,locWorking=false,locLastWrite=0,locRefreshAt=0,locLoading=false,locShareBusy=false,locArmed=false,locFix=null,locRefreshAgain=false;
const loc$=id=>document.getElementById(id);
function locCheck(r){if(r.error)throw Error(r.error.message);return r.data}
function locNode(tag,t,cls){const n=document.createElement(tag);if(t!==undefined)n.textContent=t;if(cls)n.className=cls;return n}
function locStatus(t){loc$('locStatus').textContent=t}
function locButton(t,fn){const b=locNode('button',t);b.type='button';b.onclick=async()=>{try{await fn()}catch(e){locStatus(e.message||String(e));notice(e.message||String(e))}};return b}
function locName(id){return locContacts.find(c=>c.id===id)?.display_name||'Unavailable contact'}
function locValid(r){return !r.expires_at||Date.parse(r.expires_at)>Date.now()}
function locOutgoing(){return locRows.filter(r=>r.owner_id===locOwner&&locValid(r))}
function locLive(){return locOutgoing().filter(r=>r.mode==='live'&&locContacts.some(c=>c.id===r.recipient_id))}
function locActive(){return locArmed&&locWatch!==null&&!document.hidden&&locLive().length>0}
function locIndicator(){const n=locOutgoing().length,live=locLive().length;let t=n?(locActive()?'📍 Sharing location · '+n:live?'📍 Location sharing paused · '+n:'📍 Shared location · '+n):'📍 Location sharing';loc$('locOpen').textContent=t;loc$('locChatOpen').textContent=locActive()?'📍 Live':'📍 Location';loc$('locBanner').hidden=!n;loc$('locBannerText').textContent=n?(locActive()?'Live GPS updates enabled':live?'Location updates paused — last known location may still be visible':'Snapshot shared')+' · '+n+' contact'+(n===1?'':'s'):'';loc$('locStopAll').disabled=!n;loc$('locResume').disabled=!live||locActive();loc$('locPause').disabled=!locArmed}
function locAgo(value){
 const ms=Math.max(0,Date.now()-Date.parse(value||""));
 if(!Number.isFinite(ms))return "Update time unavailable";
 if(ms<60000)return "Updated just now";
 if(ms<3600000)return "Updated "+Math.floor(ms/60000)+" min ago";
 if(ms<86400000)return "Updated "+Math.floor(ms/3600000)+" hr ago";
 return "Updated "+Math.floor(ms/86400000)+" days ago";
}
function locExpiry(value){
 if(!value)return "Until you stop sharing";
 const time=Date.parse(value);
 if(!Number.isFinite(time))return "Expiry unavailable";
 if(time<=Date.now())return "Expired";
 return "Ends "+new Date(time).toLocaleString();
}
function locGeoMessage(e){
 if(e?.code===1)return "Location permission is blocked. Allow location access for this site in your browser settings, then try again.";
 if(e?.code===2)return "Your device could not determine a location. Turn on device location services and check your GPS or network connection.";
 if(e?.code===3)return "The location request timed out. Try again somewhere with a clearer GPS or network signal.";
 return e?.message||"Location is unavailable. Check your browser's location permission and try again.";
}
function locShowOnPackMap(id){
 const s=loc$("locMapContact");
 if(!s||![...s.options].some(o=>o.value===id))throw Error("That shared location is no longer available.");
 s.value=id;loc$('locMapPanel').scrollIntoView?.({behavior:"smooth",block:"nearest"});locMapLoad().catch(e=>locStatus(e.message));
}
function locGoogleMapsLink(row){
 const link=locNode("a","Open in Google Maps","locExternalLink");
 link.href="https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(row.latitude+","+row.longitude);
 link.target="_blank";link.rel="noopener noreferrer";
 link.addEventListener("click",event=>{if(!confirm("Open this shared location in Google Maps? Its coordinates will be sent to Google."))event.preventDefault()});
 return link;
}
function locRender(){
 locIndicator();locMapSync();if(!loc$("locDialog").open)return;
 const box=loc$("locList");box.replaceChildren();
 const own=locRows.filter(r=>r.owner_id===locOwner&&locValid(r));
 const incoming=locRows.filter(r=>r.recipient_id===locOwner&&locValid(r)&&locContacts.some(c=>c.id===r.owner_id));
 const section=(heading,description,list,out)=>{
  const wrap=locNode("section",undefined,"locSection"),top=locNode("div",undefined,"locSectionTop"),copy=locNode("div",undefined,"locSectionCopy");
  copy.append(locNode("h3",heading),locNode("p",description));top.append(copy,locNode("span",String(list.length),"locCount"));wrap.append(top);
  if(!list.length)wrap.append(locNode("div",out?"No active shares.":"No one has shared a location with you yet.","locEmpty"));
  for(const r of list){
   const card=locNode("article",undefined,"locCard"),who=out?r.recipient_id:r.owner_id,head=locNode("div",undefined,"locCardHeading");
   const avatar=locNode("span",(locName(who).trim().charAt(0)||"?").toUpperCase(),"locAvatar"),identity=locNode("div",undefined,"locIdentity");
   identity.append(locNode("strong",locName(who)),locNode("small",out?"Recipient":"Shared with you"));
   head.append(avatar,identity,locNode("span",r.mode==="live"?"LIVE":"PIN","locModePill "+(r.mode==="live"?"isLive":"")));card.append(head);
   const meta=locNode("div",undefined,"locMeta");meta.append(locNode("span",r.mode==="live"?"Live location":"One-time location"),locNode("span",r.precision_mode==="approximate"?"Approximate":"Precise"));card.append(meta);
   const fresh=locNode("div",undefined,"locFreshness");fresh.append(locNode("strong",locAgo(r.updated_at)),locNode("small",locExpiry(r.expires_at)));card.append(fresh);
   const actions=locNode("div",undefined,"locCardActions");
   if(!out){
    card.append(locNode("p","Reported accuracy: about "+Math.max(1,Math.round(Number(r.accuracy_m)||0))+" m","locAccuracy"));
    const map=locButton("Show on map",()=>locShowOnPackMap(r.id));map.className="primary";actions.append(map);
    actions.append(locGoogleMapsLink(r));
   }else actions.append(locButton("Stop sharing",async()=>{if(confirm("Stop sharing your location with "+locName(who)+"?"))await locRevoke(r.id)}));
   card.append(actions);wrap.append(card);
  }
  box.append(wrap);
 };
 section("Shared with you","Locations your contacts have chosen to share.",incoming,false);
 section("Your shares","People who can currently see your location.",own,true);
}
async function locRefresh(force=false){if(!locOwner||(!force&&Date.now()-locRefreshAt<10000))return;if(locLoading){if(force)locRefreshAgain=true;return;}locLoading=true;const owner=locOwner;locRefreshAt=Date.now();try{const data=locCheck(await db.from('pack_location_shares').select('*').order('updated_at',{ascending:false}));if(locOwner!==owner)return;locRows=data;if(!locLive().length)locPause();locRender()}catch(e){if(locOwner===owner)locStatus('Unable to refresh sharing status. '+e.message)}finally{locLoading=false;if(locRefreshAgain){locRefreshAgain=false;locRefresh(true)}}}
function locSetContacts(cs){locContacts=cs.slice();const s=loc$('locContact'),old=s.value;s.replaceChildren(new Option('Choose a contact',''),...cs.map(c=>new Option(c.display_name,c.id)));if(cs.some(c=>c.id===old))s.value=old;locRender()}
function locPause(disarm=true){locEpoch++;if(locWatch!==null)navigator.geolocation?.clearWatch(locWatch);locWatch=null;clearInterval(locPulse);locPulse=null;locFix=null;if(disarm)locArmed=false;locIndicator()}
function locStopSession(){locPause();clearInterval(locInboxPulse);locInboxPulse=null;locOwner=null;locRows=[];locContacts=[];locLastWrite=locRefreshAt=0;loc$('locList').replaceChildren();if(loc$('locDialog').open)loc$('locDialog').close();locIndicator()}
function locInit(uid,cs){locStopSession();locOwner=uid;locSetContacts(cs);try{loc$('locAutoResume').checked=localStorage.getItem('pack-location-resume:'+uid)==='yes'}catch{loc$('locAutoResume').checked=false}locRefresh(true).then(()=>{if(locOwner===uid&&loc$('locAutoResume').checked&&locLive().length&&!document.hidden){locArmed=true;locStartWatch()}})}
function locGetPosition(precise){if(!window.isSecureContext)throw Error('Location sharing requires a secure HTTPS connection. Open The Pack using its HTTPS address.');if(!navigator.geolocation)throw Error('This browser does not provide location access. Try an updated browser with location permission enabled.');return new Promise((res,rej)=>navigator.geolocation.getCurrentPosition(res,e=>rej(Error(locGeoMessage(e))),{enableHighAccuracy:precise,timeout:25000,maximumAge:0}))}
function locCoordinates(p,precision){const digits=precision==='approximate'?2:6,lat=Number(p.coords.latitude.toFixed(digits)),lng=Number(p.coords.longitude.toFixed(digits)),acc=Math.min(20000000,Math.max(precision==='approximate'?1600:0,Math.ceil(p.coords.accuracy||0)));return{latitude:lat,longitude:lng,accuracy_m:acc}}
async function locPublish(p,epoch){if(epoch!==locEpoch||!locActive()||locWorking||Date.now()-locLastWrite<20000)return;if(Date.now()-p.timestamp>90000)return;locWorking=true;locLastWrite=Date.now();try{for(const row of locLive()){if(epoch!==locEpoch||!locActive()||!locValid(row))break;const data=locCoordinates(p,row.precision_mode);let query=db.from('pack_location_shares').update(data).eq('id',row.id).eq('owner_id',locOwner).eq('mode','live');if(row.expires_at)query=query.gt('expires_at',new Date().toISOString());const r=await query.select('*');if(r.error)throw r.error;if(r.error)throw r.error;if(epoch!==locEpoch)break;if(r.data?.length)locRows=locRows.map(x=>x.id===row.id?r.data[0]:x);else locRows=locRows.filter(x=>x.id!==row.id)}if(epoch===locEpoch){locStatus('Location updated '+new Date().toLocaleTimeString());locRender();if(!locLive().length)locPause()}}catch(e){if(epoch===locEpoch){locStatus('Location update failed. '+e.message);locPause()}}finally{locWorking=false}}
function locStartWatch(){if(!locArmed||document.hidden||!locOwner||!locLive().length||locWatch!==null)return;if(!navigator.geolocation){locStatus('Location is not available.');return}const ep=++locEpoch;const precise=locLive().some(r=>r.precision_mode==='precise');const success=p=>{if(ep!==locEpoch||document.hidden)return;locFix=p;locPublish(p,ep)};const error=e=>{if(ep!==locEpoch)return;locStatus('Live updates paused. '+locGeoMessage(e));locPause()};locLastWrite=0;locWatch=navigator.geolocation.watchPosition(success,error,{enableHighAccuracy:precise,timeout:25000,maximumAge:0});locPulse=setInterval(()=>{if(ep!==locEpoch||document.hidden)return;navigator.geolocation.getCurrentPosition(success,()=>{}, {enableHighAccuracy:precise,timeout:20000,maximumAge:0})},60000);locStatus('Live updates enabled while The Pack is visible.');locIndicator()}
async function locRevoke(id){const owner=locOwner;const result=locCheck(await db.from('pack_location_shares').delete().eq('id',id).eq('owner_id',owner).select('id'));if(!result.length)throw Error('Share could not be stopped; refresh and try again.');locRows=locRows.filter(r=>r.id!==id);if(!locLive().length)locPause();locRender();locStatus('Sharing stopped.');await locRefresh(true)}
async function locRevokeAll(){if(!locOwner)return;if(!confirm('Stop sharing your location with every contact?'))return;locAutoOff();locPause();const owner=locOwner;locCheck(await db.from('pack_location_shares').delete().eq('owner_id',owner));locRows=locRows.filter(r=>r.owner_id!==owner);locRender();locStatus('All outgoing location shares stopped.');await locRefresh(true)}
async function locShare(){if(locShareBusy||!locOwner)return;const owner=locOwner,recipient=loc$('locContact').value,mode=loc$('locMode').value,precision=loc$('locPrecision').value,duration=Number(loc$('locDuration').value);if(!recipient||!locContacts.some(c=>c.id===recipient))throw Error('Choose a permitted contact.');if(mode==='snapshot'&&duration===0)throw Error('A snapshot must have a time limit.');const label=loc$('locDuration').selectedOptions[0].textContent;if(!confirm('Share your '+precision+' location with '+locName(recipient)+' for '+label+'? '+(mode==='live'?'Updates happen only while The Pack is visible. ':'This sends one location fix. ')+'They may save the location separately.'))return;locShareBusy=true;loc$('locShare').disabled=true;let inserted=false;try{locStatus('Waiting for your device location…');const p=await locGetPosition(precision==='precise');if(owner!==locOwner||document.hidden)throw Error('Return to the app and try again.');const fields=locCoordinates(p,precision);locCheck(await db.from('pack_location_shares').delete().eq('owner_id',owner).eq('recipient_id',recipient));const row=locCheck(await db.from('pack_location_shares').insert({recipient_id:recipient,mode,precision_mode:precision,duration_minutes:duration,...fields}).select('*').single());inserted=true;if(owner!==locOwner)return;locRows=locRows.filter(r=>!(r.owner_id===owner&&r.recipient_id===recipient));locRows.push(row);if(mode==='live'){locPause(false);locArmed=true;locStartWatch()}else if(!locLive().length)locPause();locRender();locStatus('Location shared with '+locName(recipient)+'.');if(loc$('locNotify').checked){const r=await db.from('ch_messages').insert({recipient,body:'📍 I shared my location with you. Open Location sharing in The Pack to view it. No coordinates are included in this message.'});if(r.error)locStatus('Location shared; the chat notice could not be sent.')}await locRefresh(true)}catch(e){if(!inserted)locStatus('Location not shared: '+e.message);throw e}finally{locShareBusy=false;loc$('locShare').disabled=false}}
function locPermissionHint(){try{if(!navigator.permissions?.query)return;navigator.permissions.query({name:'geolocation'}).then(p=>{if(!locOwner||!loc$('locDialog').open)return;if(p.state==='denied')locStatus('Location permission is blocked for this site. Allow it in your browser settings before sharing.');else if(p.state==='prompt')locStatus('Your browser will ask before The Pack can access your location.')}).catch(()=>{})}catch{}}
function locOpen(recipient){if(!locOwner)return;if(recipient&&locContacts.some(c=>c.id===recipient))loc$('locContact').value=recipient;if(!loc$('locDialog').open)loc$('locDialog').showModal();locRender();locRefresh(true);locPermissionHint();clearInterval(locInboxPulse);locInboxPulse=setInterval(()=>{if(locOwner&&loc$('locDialog').open&&!document.hidden)locRefresh(true)},15000)}
function locWire(){loc$('locOpen').onclick=()=>locOpen();loc$('locChatOpen').onclick=()=>locOpen(peer?.id);loc$('locClose').onclick=()=>loc$('locDialog').close();loc$('locBannerOpen').onclick=()=>locOpen();loc$('locMode').onchange=()=>{const o=loc$('locDuration').querySelector('option[value="0"]');o.disabled=loc$('locMode').value==='snapshot';if(o.disabled&&o.selected)loc$('locDuration').value='60'};loc$('locForm').onsubmit=e=>{e.preventDefault();locShare().catch(err=>{locStatus(err.message);notice(err.message)})};loc$('locStopAll').onclick=()=>locRevokeAll().catch(e=>locStatus(e.message));loc$('locPause').onclick=()=>{locAutoOff();locPause();locStatus('Live updates paused. Last shared location remains visible until expiration or Stop sharing.');locRender()};loc$('locResume').onclick=async()=>{if(!locLive().length)return;if(!confirm('Resume live location updates for all existing live shares on this device?'))return;locArmed=true;locStartWatch()};document.addEventListener('visibilitychange',()=>{if(document.hidden)locPause(false);else if(locOwner){locRefresh(true).then(()=>{if(locArmed)locStartWatch()})}});window.addEventListener('pagehide',()=>locPause());window.addEventListener('pageshow',()=>{if(locOwner)locRefresh(true)});}

let locMapId=null,locMapKey=null,locInboxPulse=null;
function locMapClear(){locMapId=locMapKey=null;const box=loc$('locMapBox');box.replaceChildren();const ph=locNode('div',undefined,'locMapPlaceholder');ph.append(locNode('span','⌖'),locNode('strong','Your shared map'),locNode('small','A map loads only after you choose a location.'));box.append(ph)}
function locMapSync(){const s=loc$('locMapContact');if(!s)return;const selected=s.value,rows=locRows.filter(r=>r.recipient_id===locOwner&&locValid(r)&&locContacts.some(c=>c.id===r.owner_id));s.replaceChildren(new Option('Select a contact',''),...rows.map(r=>new Option(locName(r.owner_id)+' · '+(r.precision_mode==='approximate'?'approximate':'precise'),r.id)));if(rows.some(r=>r.id===selected))s.value=selected;if(locMapId&&!rows.some(r=>r.id===locMapId))locMapClear();else if(locMapId){const r=rows.find(r=>r.id===locMapId);const key=r.latitude+','+r.longitude;if(key!==locMapKey){locMapId=locMapKey=null;const box=loc$('locMapBox');box.replaceChildren(locNode('p','New location available. Tap Show on map to refresh.','locMapPlaceholder'));}}}
async function locMapLoad(){const id=loc$('locMapContact').value,owner=locOwner;if(!id||!owner)throw Error('Choose a contact with a shared location.');if(!confirm('Load this location on OpenStreetMap? Coordinates will be sent to the map service.'))return;const r=locCheck(await db.from('pack_location_shares').select('*').eq('id',id).eq('recipient_id',owner).maybeSingle());if(owner!==locOwner||!loc$('locDialog').open||!r||!locValid(r))throw Error('Location no longer available.');const lat=Number(r.latitude),lng=Number(r.longitude),d=r.precision_mode==='approximate'?.035:.008;const frame=locNode('iframe');frame.title='Shared location of '+locName(r.owner_id);frame.referrerPolicy='no-referrer';frame.sandbox='allow-scripts allow-same-origin';frame.src='https://www.openstreetmap.org/export/embed.html?bbox='+encodeURIComponent([Math.max(-180,lng-d),Math.max(-85,lat-d),Math.min(180,lng+d),Math.min(85,lat+d)].join(','))+'&layer=mapnik&marker='+encodeURIComponent(lat+','+lng);const note=locNode('small','Last known location: '+new Date(r.updated_at).toLocaleString()+' · '+r.precision_mode+' · Map data © OpenStreetMap contributors');locMapId=id;locMapKey=lat+','+lng;loc$('locMapBox').replaceChildren(frame,note)}
loc$('locMapLoad').onclick=()=>locMapLoad().catch(e=>locStatus(e.message));loc$('locMapClose').onclick=locMapClear;loc$('locDialog').addEventListener('close',()=>{locMapClear();clearInterval(locInboxPulse);locInboxPulse=null});

function locAutoOff(){try{if(locOwner)localStorage.removeItem('pack-location-resume:'+locOwner)}catch{}loc$('locAutoResume').checked=false}
loc$('locAutoResume').onchange=()=>{if(!locOwner)return;if(loc$('locAutoResume').checked){if(!confirm('Automatically resume existing live location shares when you reopen the visible messaging page on this device? This does not enable new shares or background GPS.')){loc$('locAutoResume').checked=false;return}try{localStorage.setItem('pack-location-resume:'+locOwner,'yes')}catch{locStatus('This browser cannot save the resume preference. Live sharing can still run in this tab.')}if(locLive().length){locArmed=true;locStartWatch()}}else{try{localStorage.removeItem('pack-location-resume:'+locOwner)}catch{}}};
