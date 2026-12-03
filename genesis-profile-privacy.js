/* Candidate API for isolated staging only. Never connected to production UI. */
(function(root){
'use strict';
const fields=['interests','about_extra','personal_status','pronouns'];
const requireValue=(x,msg)=>{if(!x)throw Error(msg);return x};
async function createPrivacyAdapter(client,expectedOrigin){
 const origin=new URL(client.supabaseUrl).origin;
 requireValue(origin===new URL(expectedOrigin).origin&&origin!=='https://fcefqdjjhmkwmavtrbop.supabase.co','A separate staging project is required.');
 const identity=async()=>{const r=await client.auth.getUser();return requireValue(!r.error&&r.data?.user?.id,'Staging sign-in required.')};
 const me=await identity(),from=t=>client.from('pack_gen_profile_'+t),checkField=f=>requireValue(fields.includes(f),'Unsupported private profile field.');
 async function query(q){requireValue(await identity()===me,'Staging session changed.');const r=await q;if(r.error)throw Error(r.error.message||'Request failed');return r.data}
 const filter=(q,owner,field)=>q.eq('user_id',owner).eq('field',field);
 return {
  identity:()=>me,fields:fields.slice(),
  async read(owner=me){return query(from('fields').select('user_id,field,value').eq('user_id',owner).order('field').limit(4))},
  async shares(){return query(from('shares').select('field,viewer_id').eq('user_id',me).limit(200))},
  async save(field,value){checkField(field);value=String(value??'').trim();requireValue(Array.from(value).length<=500,'Maximum 500 characters.');const rows=await query(filter(from('fields').select('field'),me,field));const data=rows.length?await query(filter(from('fields').update({value}),me,field).select('user_id,field').single()):await query(from('fields').insert({field,value}).select('user_id,field').single());requireValue(data?.user_id===me&&data.field===field,'Save identity not verified.');return data},
  async grant(field,viewer){checkField(field);requireValue(viewer&&viewer!==me,'Select another account.');await query(from('shares').insert({field,viewer_id:viewer}))},
  async revoke(field,viewer){checkField(field);await query(filter(from('shares').delete(),me,field).eq('viewer_id',viewer))},
  async clear(field){checkField(field);await query(filter(from('fields').delete(),me,field))}
 };
}
const out={createPrivacyAdapter,fields};if(typeof module==='object'&&module.exports)module.exports=out;else root.packGenesisPrivacyCandidate=out;
})(typeof window==='object'?window:globalThis);
