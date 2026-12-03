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

// The preview uses independent, ephemeral data; it never reads actual contacts.
const demoPeople=[{id:'demo-a',display_name:'Alex'},{id:'demo-b',display_name:'Jordan'},{id:'demo-c',display_name:'Taylor'}];
function createDemoPrivacy(){
 let me=demoPeople[0].id;const data=new Map(),grants=new Set();
 const key=(u,f)=>u+'|'+f,share=(u,f,v)=>key(u,f)+'|'+v;
 const field=f=>requireValue(fields.includes(f),'Unsupported private field.');
 const person=u=>requireValue(demoPeople.some(p=>p.id===u),'Unknown demo contact.');
 return {mode:'demo',people:demoPeople.map(p=>({...p})),fields:fields.slice(),identity:()=>me,
 as(u){person(u);me=u},
 async read(owner=me){person(owner);return fields.filter(f=>data.has(key(owner,f))&&(owner===me||grants.has(share(owner,f,me)))).map(f=>({user_id:owner,field:f,value:data.get(key(owner,f))}))},
 async shares(){return [...grants].map(x=>x.split('|')).filter(([u])=>u===me).map(([,field,viewer_id])=>({field,viewer_id}))},
 async save(f,v){field(f);v=String(v??'').trim();requireValue(Array.from(v).length<=500,'Maximum 500 characters.');data.set(key(me,f),v);return {user_id:me,field:f}},
 async grant(f,v){field(f);person(v);requireValue(v!==me&&data.has(key(me,f)),'Save the field and choose another account first.');grants.add(share(me,f,v))},
 async revoke(f,v){field(f);grants.delete(share(me,f,v))},
 async clear(f){field(f);data.delete(key(me,f));for(const x of grants)if(x.startsWith(key(me,f)+'|'))grants.delete(x)}
 };
}
const labels={interests:'Interests',about_extra:'Additional biography',personal_status:'Personal status',pronouns:'Pronouns'};
function openPrivacyWorkspace(api=createDemoPrivacy(),people=api.people||[]){
 const dialog=document.getElementById('genesisPrivateProfile'),mount=document.getElementById('genesisPrivateContent'),status=document.getElementById('genesisPrivateStatus');if(!dialog||dialog.open)return;
 const demo=api.mode==='demo';let busy=false,generation=0,view=api.identity();
 const node=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
 const select=(items,label)=>{const s=node('select');s.setAttribute('aria-label',label);for(const [v,t] of items){const o=node('option',t);o.value=v;s.append(o)}return s};
 const name=id=>people.find(p=>p.id===id)?.display_name||'Contact';
 const button=(t,fn)=>{const b=node('button',t);b.type='button';b.onclick=()=>run(fn);return b};
 const run=async fn=>{if(busy||!dialog.open)return;busy=true;status.textContent='';mount.setAttribute('aria-busy','true');mount.inert=true;try{await fn();if(dialog.open)await render()}catch(e){if(dialog.open)status.textContent=e.message||'Action failed.'}finally{busy=false;mount.removeAttribute('aria-busy');mount.inert=false}};
 const render=async()=>{const g=++generation,me=api.identity(),own=view===me,rows=await api.read(view),shares=own?await api.shares():[];if(!dialog.open||generation!==g)return;
 const wrap=node('div');wrap.className='genesisPrivateGrid';
 if(demo){const actor=select(people.map(p=>[p.id,p.display_name]),'Privacy demo account');actor.value=me;actor.onchange=()=>run(()=>{api.as(actor.value);view=api.identity()});wrap.append(node('strong','Simulated account'),actor)}
 const who=select([[me,'My private fields'],...people.filter(p=>p.id!==me).map(p=>[p.id,'View '+p.display_name])],'Profile to view');who.value=view;who.onchange=()=>run(()=>{view=who.value});wrap.append(who,node('p',own?'Fields are visible only to you until you explicitly share them.':'Only fields this person has shared with you appear below.'));
 if(!own){for(const r of rows){const c=node('section');c.append(node('strong',labels[r.field]),node('p',r.value));wrap.append(c)}if(!rows.length)wrap.append(node('p','No private fields shared with you.'));mount.replaceChildren(wrap);return}
 for(const f of fields){const current=rows.find(r=>r.field===f),granted=shares.filter(s=>s.field===f),card=node('section'),heading=node('h3',labels[f]),label=node('p',granted.length?'Shared with '+granted.length+' selected contact(s)':'Only me'),value=node('textarea');value.maxLength=500;value.rows=2;value.value=current?.value||'';value.setAttribute('aria-label',labels[f]);card.append(heading,label,value,button('Save '+labels[f],()=>api.save(f,value.value)));
 if(current){card.append(button('Clear '+labels[f],()=>{if(window.confirm('Remove this field and its sharing grants?'))return api.clear(f)}));const options=people.filter(p=>p.id!==me&&!granted.some(s=>s.viewer_id===p.id));if(options.length){const target=select(options.map(p=>[p.id,p.display_name]),'Share '+labels[f]+' with');card.append(target,button('Share '+labels[f],()=>api.grant(f,target.value)))}for(const s of granted)card.append(button('Revoke '+labels[f]+' from '+name(s.viewer_id),()=>api.revoke(f,s.viewer_id)))}
 wrap.append(card)}
 mount.replaceChildren(wrap)};
 document.getElementById('genesisPrivateClose').onclick=()=>dialog.close();dialog.querySelector('.genesisDemoNotice').textContent=demo?'Development preview — simulated data only. Existing profile fields remain unchanged.':'Isolated staging — these extra fields are separate from the existing shared profile.';
 dialog.addEventListener('close',()=>{generation++;mount.replaceChildren();status.textContent=''}, {once:true});dialog.showModal();run(()=>{});
}

const out={createPrivacyAdapter,fields,createDemoPrivacy,openPrivacyWorkspace};if(typeof module==='object'&&module.exports)module.exports=out;else root.packGenesisPrivacyCandidate=out;
})(typeof window==='object'?window:globalThis);
