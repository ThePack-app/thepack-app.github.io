// Genesis dev.21: preserve existing worker path, scope and subscription identity.
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
// The backend intentionally sends test and maintenance alerts without chat routing.
const kinds=['message','group','group_call','call','missed','feed','survey','announcement','maintenance','test'];
const directKinds=['message','call','missed'];
const validId=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const record=p=>p&&typeof p==='object'&&!Array.isArray(p)?p:{};
const safeKind=k=>kinds.includes(k)?k:'';
const allowedActions=k=>k==='group'?[{action:'reply',title:'Reply'}]:directKinds.includes(k)?[{action:'reply',title:'Reply'},{action:'voice',title:'Call'},{action:'video',title:'Video'}]:[];
const iconPath='./same-room-mark-192.png?v=forest2027';
self.addEventListener('push',e=>{
 let p={};try{p=record(e.data?.json())}catch{}
 e.waitUntil((async()=>{
  const kind=safeKind(p.kind),source=validId(p.source)?p.source:'';
  const ring=kind==='group_call',group=validId(p.group)?p.group:'',expiresAt=ring?Date.parse(p.expires_at):0;
  if(ring&&(!source||!group||p.belmont!==true||!Number.isFinite(expiresAt)||Date.now()>=expiresAt))return;
  const title=typeof p.title==='string'?p.title.slice(0,100):'The Pack';
  const body=typeof p.body==='string'?p.body.slice(0,300):'You have a new notification.';
  let icon=iconPath;try{const u=new URL(p.icon);if(u.origin==='https://fcefqdjjhmkwmavtrbop.supabase.co'&&u.pathname.startsWith('/storage/v1/object/sign/pack-avatars/'))icon=u.href}catch{}
  const opts={body,icon,badge:'./same-room-mark-badge.png?v=forest2027',tag:typeof p.tag==='string'?p.tag.slice(0,128):'connecthub',data:ring?{kind,source,group,belmont:p.belmont===true,expiresAt}:{kind,source}};
  const max=typeof Notification!=='undefined'?Number(Notification.maxActions)||0:0;
  const actions=source&&max>0?allowedActions(kind).slice(0,max):[];
  if(actions.length)opts.actions=actions;
  try{await self.registration.showNotification(title,opts)}catch{delete opts.actions;opts.icon=iconPath;await self.registration.showNotification(title,opts)}
  if(source&&['message','group','call','missed'].includes(kind)){
   try{for(const c of await self.clients.matchAll({type:'window',includeUncontrolled:true})){
    if(!inScope(c.url))continue;
    if(['message','group'].includes(kind))try{c.postMessage({type:'pack-read-incoming',kind,source})}catch{}
    if(mainTab(c.url))try{c.postMessage({type:'pack-push-delivered',kind,source})}catch{}
   }}catch{}
  }
  if(typeof p.receipt==='string'&&p.receipt.length>0&&p.receipt.length<=2048)try{await fetch('https://fcefqdjjhmkwmavtrbop.supabase.co/functions/v1/connecthub-push',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'receipt',receipt:p.receipt})})}catch{}
 })());
});
function inScope(raw){try{const u=new URL(raw),scope=new URL(self.registration.scope);return u.origin===scope.origin&&u.pathname.startsWith(scope.pathname)}catch{return false}}
self.addEventListener('pushsubscriptionchange',e=>{
 e.waitUntil((async()=>{try{
  for(const c of await self.clients.matchAll({type:'window',includeUncontrolled:true})){
   if(inScope(c.url))try{c.postMessage({type:'pack-push-subscription-changed'})}catch{}
  }
 }catch{}})());
});
function mainTab(raw){try{const u=new URL(raw),base=new URL('./',self.registration.scope);return u.pathname===base.pathname||u.pathname===new URL('index.html',base).pathname}catch{return false}}
self.addEventListener('notificationclick',e=>{
 e.notification.close();
 e.waitUntil((async()=>{
  const p=record(e.notification.data),kind=safeKind(p.kind),source=validId(p.source)?p.source:'';
  if(kind==='group_call'){
   const group=validId(p.group)?p.group:'';
   if(!group||p.belmont!==true)return;
   // Open a page, never let a notification click answer or capture media.
   const u=new URL('debate.html',self.registration.scope);
   for(const tab of await self.clients.matchAll({type:'window',includeUncontrolled:true})){
    if(inScope(tab.url)&&new URL(tab.url).pathname===u.pathname)try{await tab.focus();return}catch{}
   }
   await self.clients.openWindow(u.href);
   return;
  }
  const u=new URL(kind==='survey'?'survey.html':kind==='feed'?'den.html#post':kind==='group'?'groups.html':'index.html',self.registration.scope);
  const routable=!!(kind&&kind!=='announcement'&&kind!=='maintenance'&&kind!=='test'&&source);
  const action=allowedActions(kind).some(a=>a.action===e.action)?e.action:'open';
  if(routable){u.searchParams.set('notification',kind);u.searchParams.set('source',source);u.searchParams.set('action',action)}
  const cs=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).filter(c=>inScope(c.url));
  for(const c of cs.filter(c=>c.url===u.href)){try{await c.focus();return}catch{}}
  const root=new URL('./',self.registration.scope).pathname;
  const canReuse=routable&&(directKinds.includes(kind)||kind==='group');
  if(canReuse){
   for(const c of cs.filter(c=>{const x=new URL(c.url);return x.pathname===u.pathname||(directKinds.includes(kind)&&x.pathname===root)})){
    try{await c.focus();c.postMessage({type:'pack-notification-route',kind,source,action});return}catch{}
   }
  }else if(!routable&&u.pathname===new URL('index.html',self.registration.scope).pathname){
   for(const c of cs.filter(c=>{const x=new URL(c.url);return (x.pathname===root||x.pathname===u.pathname)&&!x.search&&!x.hash})){try{await c.focus();return}catch{}}
  }
  await self.clients.openWindow(u.href);
 })());
});

if(typeof importScripts==='function')importScripts('./pack-account-window-check.js?v=1');
