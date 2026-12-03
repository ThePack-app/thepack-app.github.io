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
// Tiny test-only PostgREST client facade. Auth identities are fixture JWTs, not Supabase sessions.
function fixtureClient(uid){
 const client={supabaseUrl:base,auth:{getUser:async()=>({data:{user:{id:uid}}})}};
 client.from=table=>{
  let method='GET',body,representation=false,single=false;const params=new URLSearchParams();
  const q={select(cols){params.set('select',cols);representation=true;return q},eq(k,v){params.append(k,'eq.'+v);return q},gt(k,v){params.append(k,'gt.'+v);return q},order(k,opts={}){params.set('order',k+(opts.ascending===false?'.desc':'.asc'));return q},limit(n){params.set('limit',n);return q},insert(data){method='POST';body=data;return q},update(data){method='PATCH';body=data;return q},delete(){method='DELETE';return q},single(){single=true;return q},then(resolve,reject){const query=params.size?'?'+params.toString():'';return request(uid,table,{method,query,body,returnRows:representation}).then(data=>{if(single){if(!Array.isArray(data)||data.length!==1)return{error:{message:'Expected one row'}};data=data[0]}return{data,error:null}},e=>({error:{message:e.message}})).then(resolve,reject)}};return q
 };return client
}

if(require.main===module)(async()=>{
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
 // Fixed local-only endpoint, bounded dataset and bounded bursts. No production credentials.
 await add(owner,'messages',Array.from({length:300},(_,i)=>({server_id:sid,channel_id:general.id,body:'Synthetic benchmark message '+i})),false);
 const workloads=[1,5,10,25,50,100,250,500];
 const metrics=[];let totalRequests=0;const budgetStart=performance.now();
 for(const concurrency of workloads){
  const times=[],start=performance.now(),rounds=concurrency>100?2:5;
  for(let i=0;i<rounds;i++){
   assert.ok(performance.now()-budgetStart<90000,'90-second benchmark budget exceeded');
   assert.ok(totalRequests+concurrency<=2455,'Request budget exceeded');totalRequests+=concurrency;
   const outcomes=await Promise.allSettled(Array.from({length:concurrency},async(_,j)=>{
    const t=performance.now();
    if(j%4===0){const rows=await get(member,'channels',q);assert.equal(rows.length,2)}
    else if(j%4===1){const rows=await get(outsider,'channels',q);assert.equal(rows.length,0)}
    else if(j%4===2){const rows=await get(owner,'messages',q+'&order=created_at.desc&limit=25');assert.equal(rows.length,25)}
    else{const rows=await get(member,'messages',q+'&channel_id=eq.'+priv.id);assert.equal(rows.length,0)}
    times.push(performance.now()-t)
   }));
   const errors=outcomes.filter(x=>x.status==='rejected');if(errors.length){console.error('GENESIS HTTP PERF ABORT',JSON.stringify({concurrency,attempted:totalRequests,errors:errors.length,first:String(errors[0].reason)}));throw Error('Benchmark aborted; no further load after failed batch')}
  }
  times.sort((a,b)=>a-b);const percentile=p=>Math.round(times[Math.ceil(times.length*p)-1]);const metric={concurrency,requests:times.length,p50_ms:percentile(.5),p95_ms:percentile(.95),p99_ms:percentile(.99),max_ms:Math.round(times.at(-1)),total_ms:Math.round(performance.now()-start),errors:0};metrics.push(metric);console.log('GENESIS HTTP PERF '+JSON.stringify(metric));
 }
 assert.equal(totalRequests,2455);
 console.log('GENESIS BOUNDED BENCHMARK PASSED '+JSON.stringify({requests:totalRequests,syntheticMessages:300,peakConcurrentRequests:500,metrics}));
 await del(owner,'members',q+'&user_id=eq.'+member);
 assert.equal((await get(member,'channels',q)).length,0);
  // Exercise the actual staging adapters using real HTTP responses.
 const {createStagingAdapter}=require('../../genesis-community.js'),{createPrivacyAdapter}=require('../../genesis-profile-privacy.js');
 const a=await createStagingAdapter(fixtureClient(owner),base),b=await createStagingAdapter(fixtureClient(member),base),c=await createStagingAdapter(fixtureClient(outsider),base);
 const id=await a.createServer('Adapter fixture','HTTP integration');
 const generalId=await a.createChannel(id,'general',false,false),privateId=await a.createChannel(id,'private',true,false);
 await a.invite(id,member);
 assert.equal((await b.list()).find(s=>s.id===id).invited,true);
 await assert.rejects(b.details(id),/Membership required/);
 await b.accept(id);assert.equal((await b.details(id)).channels.length,1);
 await assert.rejects(a.invite(id,member));
 assert.equal((await get(member,'invites','?server_id=eq.'+id)).length,0);
 await b.send(id,generalId,'Adapter message');
 assert.equal((await a.messages(id,generalId))[0].body,'Adapter message');
 assert.equal((await c.list()).some(s=>s.id===id),false);
 await a.setAcl(id,privateId,member,true);assert.equal((await b.details(id)).channels.length,2);
 await a.setAcl(id,privateId,member,false);assert.equal((await b.details(id)).channels.length,1);
 await a.send(id,generalId,'Report fixture');
 const msg=(await b.messages(id,generalId)).find(m=>m.body==='Report fixture');
 await b.report(id,generalId,msg.id,'spam');
 await assert.rejects(b.report(id,generalId,msg.id,'spam'));
 assert.equal((await c.reports(id)).length,0);
 const [report]=await a.reports(id);assert.equal(report.reason,'spam');
 await assert.rejects(b.review(id,report.id,'resolved'));
 await a.review(id,report.id,'resolved');
 assert.equal((await b.reports(id))[0].status,'resolved');
 await assert.rejects(a.review(id,report.id,'dismissed'));
 await a.remove(id,generalId,msg.id);
 assert.equal((await a.reports(id)).length,1);
 // Reports in private channels must not be visible to moderators without access.
 await a.setAcl(id,privateId,member,true);await a.send(id,privateId,'Private report fixture');
 const privateMsg=(await b.messages(id,privateId))[0];
 await b.report(id,privateId,privateMsg.id,'unsafe');
 await a.setRole(id,member,'moderator');await a.setAcl(id,privateId,member,false);
 assert.equal((await b.reports(id)).some(r=>r.message_id===privateMsg.id),false);
 assert.equal((await a.reports(id)).some(r=>r.message_id===privateMsg.id),true);
 await assert.rejects(b.report(id,privateId,privateMsg.id,'unsafe'));
 // A report cannot reference a different channel or self-authored message.
 await assert.rejects(b.report(id,generalId,privateMsg.id,'spam'));
 const ownMsg=(await b.messages(id,generalId)).find(m=>m.body==='Adapter message');
 await assert.rejects(b.report(id,generalId,ownMsg.id,'spam'));
 // A bounded burst verifies the per-reporter limit, including concurrent requests.
 const targets=[];for(let i=0;i<19;i++){await a.send(id,generalId,'Rate fixture '+i);targets.push((await b.messages(id,generalId)).find(m=>m.body==='Rate fixture '+i).id)}
 const burst=await Promise.allSettled(targets.map(mid=>b.report(id,generalId,mid,'other')));
 assert.equal(burst.filter(x=>x.status==='fulfilled').length,18);
 assert.equal(burst.filter(x=>x.status==='rejected').length,1);
 await a.kick(id,member);assert.equal((await b.list()).some(s=>s.id===id),false);
 await assert.rejects(b.accept(id));
 await a.invite(id,member);await b.accept(id);assert.equal((await b.details(id)).channels.length,1);
 await a.kick(id,member);await assert.rejects(b.accept(id));
 console.log('GENESIS REPORTS AND MODERATION PASSED');
 const pa=await createPrivacyAdapter(fixtureClient(owner),base),pb=await createPrivacyAdapter(fixtureClient(member),base);
 await pa.save('personal_status','Adapter private');assert.equal((await pb.read(owner)).length,0);
 await pa.grant('personal_status',member);assert.equal((await pb.read(owner))[0].value,'Adapter private');
 await pa.save('personal_status','Updated value');assert.equal((await pb.read(owner))[0].value,'Updated value');
 await pa.revoke('personal_status',member);assert.equal((await pb.read(owner)).length,0);
 await pa.clear('personal_status');
 console.log('GENESIS STAGING ADAPTERS PASSED');

 console.log('GENESIS HTTP RLS AND PROFILE PRIVACY PASSED');
})().catch(e=>{console.error(e);process.exitCode=1});

module.exports={request,fixtureClient,ids};
