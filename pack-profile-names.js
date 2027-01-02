/* Shared profile nickname reader. Fetch only nicknames for accepted contacts; RLS is the access boundary. */
(function(root){
'use strict';
function createLoader(options={}){
 const ttl=Math.max(1000,Number(options.ttlMs)||60000),clock=typeof options.now==='function'?options.now:()=>Date.now();
 let owner=null,loadedAt=0,known=new Set(),names=new Map(),inFlight=null;
 function reset(){owner=null;loadedAt=0;known=new Set();names=new Map();inFlight=null}
 async function load(client,ownerId,ids){
  if(typeof ownerId!=='string'||!ownerId)return new Map();
  if(owner!==ownerId){owner=ownerId;loadedAt=0;known=new Set();names=new Map();inFlight=null}
  const current=[...new Set((Array.isArray(ids)?ids:[]).filter(id=>typeof id==='string'&&id.length>0&&id.length<=128))].slice(0,500);
  if(!current.length)return new Map();
  const expired=!loadedAt||clock()-loadedAt>=ttl,requestIds=expired?current:current.filter(id=>!known.has(id));
  if(!requestIds.length)return new Map(names);
  if(inFlight){try{await inFlight}catch{}if(owner!==ownerId)return new Map();return load(client,ownerId,current)}
  if(!client||typeof client.from!=='function')return new Map(names);
  const fullRefresh=expired,requested=new Set(requestIds);
  const task=(async()=>{
   const result=await client.from('pack_profiles').select('user_id,nickname').in('user_id',requestIds);
   if(result?.error)throw new Error(result.error.message||'Profile nickname lookup failed.');
   if(owner!==ownerId)return;
   const next=fullRefresh?new Map():new Map(names);
   for(const id of requestIds)next.delete(id);
   for(const row of Array.isArray(result?.data)?result.data:[]){
    if(!row||!requested.has(row.user_id))continue;
    const nickname=Array.from(String(row.nickname??'').trim()).slice(0,40).join('');
    if(nickname)next.set(row.user_id,nickname);
   }
   names=next;if(fullRefresh)known=new Set(current);else for(const id of requestIds)known.add(id);
   loadedAt=clock();
  })();
  inFlight=task;
  try{await task}catch(_){if(owner===ownerId){for(const id of requestIds)known.add(id);loadedAt=clock()}}
  finally{if(inFlight===task)inFlight=null}
  return owner===ownerId?new Map(names):new Map();
 }
 function invalidate(ownerId){if(ownerId&&owner!==ownerId)return;loadedAt=0;known=new Set()}
 return{load,invalidate,reset};
}
const shared=createLoader(),api={createLoader,load:shared.load,invalidate:shared.invalidate,reset:shared.reset};
root.PackProfileNames=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='object'?window:globalThis);
