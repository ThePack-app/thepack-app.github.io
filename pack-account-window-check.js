/* Loaded by notify-sw.js. Only answer yes/no to the Pack page initiating a local account switch. */
self.addEventListener('message',e=>{
 if(e.data?.type!=='pack-device-accounts-check-v1'||!e.ports?.[0]||!e.source?.id)return;
 const port=e.ports[0],source=e.source,scope=new URL(self.registration.scope);
 const isPack=client=>{try{const u=new URL(client.url);return u.origin===scope.origin&&u.pathname.startsWith(scope.pathname)}catch{return false}};
 const isMain=client=>{try{const u=new URL(client.url);return isPack(client)&&(u.pathname===scope.pathname||u.pathname===new URL('index.html',scope).pathname)}catch{return false}};
 if(!isMain(source))return;
 e.waitUntil((async()=>{
  try{
   const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
   const safe=windows.some(x=>x.id===source.id)&&!windows.some(x=>x.id!==source.id&&isPack(x));
   port.postMessage({safe});
  }catch{port.postMessage({safe:false})}
 })());
});
