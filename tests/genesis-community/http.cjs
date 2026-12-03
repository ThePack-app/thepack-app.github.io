// Exercise real RLS through a disposable PostgREST HTTP gateway; no hosted credentials.
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const base='http://127.0.0.1:3000', secret='genesis-ci-only-fixture-secret-32-bytes-minimum';
const ids=[1,2,3].map(n=>'00000000-0000-4000-8000-00000000000'+n);
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
function token(uid){const data=enc({alg:'HS256',typ:'JWT'})+'.'+enc({role:'authenticated',sub:uid,exp:Math.floor(Date.now()/1000)+600});return data+'.'+crypto.createHmac('sha256',secret).update(data).digest('base64url')}
async function request(uid,table,{method='GET',query='',body,expect,returnRows=true}={}){
 const headers={'Content-Type':'application/json',Prefer:returnRows?'return=representation':'return=minimal'};
 if(uid)headers.Authorization='Bearer '+token(uid);
 const r=await fetch(base+'/'+table+query,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(10000)});const raw=await r.text();let data;try{data=raw?JSON.parse(raw):null}catch{data=raw}
 if(expect){assert.ok(expect.includes(r.status),method+' '+table+' '+r.status+' '+raw);return data}
 assert.ok(r.ok,method+' '+table+' '+r.status+' '+raw);return data
}
const get=(u,t,q='')=>request(u,'pack_gen_'+t,{query:q});
const add=(u,t,body,returnRows=true)=>request(u,'pack_gen_'+t,{method:'POST',body,returnRows});
const edit=(u,t,q,body)=>request(u,'pack_gen_'+t,{method:'PATCH',query:q,body});
const del=(u,t,q)=>request(u,'pack_gen_'+t,{method:'DELETE',query:q});
const reject=(u,t,body)=>request(u,'pack_gen_'+t,{method:'POST',body,expect:[400,401,403,409]});
(async()=>{
 const [owner,member,outsider]=ids;
 const [s]=await add(owner,'servers',{name:'HTTP fixture server'}),sid=s.id,q='?server_id=eq.'+sid;
 const [general]=await add(owner,'channels',{server_id:sid,name:'general'});
 const [priv]=await add(owner,'channels',{server_id:sid,name:'private',private:true});
 const [ann]=await add(owner,'channels',{server_id:sid,name:'announcements',announcement_only:true});
 await add(owner,'messages',{server_id:sid,channel_id:priv.id,body:'private fixture'});
 assert.equal((await get(outsider,'channels',q)).length,0);
 await reject(outsider,'members',{server_id:sid});
 await add(owner,'invites',{server_id:sid,invitee:member});
 assert.equal((await get(member,'channels',q)).length,0);
 await add(member,'members',{server_id:sid},false);
 assert.equal((await get(member,'invites',q)).length,0);
 assert.equal((await get(member,'channels',q)).length,2);
 await reject(member,'messages',{server_id:sid,channel_id:priv.id,body:'denied'});
 await reject(member,'messages',{server_id:sid,channel_id:ann.id,body:'denied'});
 await reject(member,'messages',{server_id:sid,channel_id:general.id,sender:owner,body:'spoof'});
 assert.equal((await edit(member,'members',q+'&user_id=eq.'+member,{role:'moderator'})).length,0);
 await edit(owner,'members',q+'&user_id=eq.'+member,{role:'moderator'});
 await add(member,'messages',{server_id:sid,channel_id:ann.id,body:'moderator announcement'});
 await add(owner,'channel_acl',{server_id:sid,channel_id:priv.id,user_id:member});
 assert.equal((await get(member,'messages',q+'&channel_id=eq.'+priv.id)).length,1);
 await del(owner,'channel_acl',q+'&channel_id=eq.'+priv.id+'&user_id=eq.'+member);
 assert.equal((await get(member,'messages',q+'&channel_id=eq.'+priv.id)).length,0);
 await request(null,'pack_gen_servers',{expect:[401,403]});
 // New private fields never expose values through the legacy shared table.
 const p='?user_id=eq.'+owner;
 await add(owner,'profile_fields',{field:'interests',value:'fixture interests'});
 await add(owner,'profile_fields',{field:'about_extra',value:'private fixture biography'});
 assert.equal((await get(member,'profile_fields',p)).length,0);
 await add(owner,'profile_shares',{field:'interests',viewer_id:member});
 assert.deepEqual((await get(member,'profile_fields',p)).map(x=>x.field),['interests']);
 assert.equal((await get(outsider,'profile_fields',p)).length,0);
 await reject(member,'profile_shares',{user_id:owner,field:'interests',viewer_id:outsider});
 assert.equal((await edit(member,'profile_fields',p,{value:'spoof'})).length,0);
 await del(owner,'profile_shares',p+'&field=eq.interests&viewer_id=eq.'+member);
 assert.equal((await get(member,'profile_fields',p)).length,0);
 // Small bounded load against isolated runner only. No capacity claim for hosted service.
 for(const concurrency of [1,5,10]){
  const times=[];const start=performance.now();
  for(let i=0;i<3;i++)await Promise.all(Array.from({length:concurrency},async()=>{const t=performance.now();const rows=await get(member,'channels',q);assert.equal(rows.length,2);times.push(performance.now()-t)}));
  times.sort((a,b)=>a-b);console.log('GENESIS HTTP PERF '+JSON.stringify({concurrency,requests:times.length,p95_ms:Math.round(times[Math.ceil(times.length*.95)-1]),total_ms:Math.round(performance.now()-start),errors:0}));
 }
 await del(owner,'members',q+'&user_id=eq.'+member);
 assert.equal((await get(member,'channels',q)).length,0);
 console.log('GENESIS HTTP RLS AND PROFILE PRIVACY PASSED');
})().catch(e=>{console.error(e);process.exitCode=1});
