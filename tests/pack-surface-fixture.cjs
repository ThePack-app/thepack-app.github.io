const {readFileSync:read}=require('node:fs');
const assert=require('node:assert/strict');
const entry = 'assignments.html';
class Element {
 constructor(tag='div',name=''){this.tagName=tag.toUpperCase();this.textContent=name;this.value='';this.children=[];this.events={};this.dataset={};}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 addEventListener(name,fn){this.events[name]=fn;}
 contains(){return false}
 get lastChild(){return this.children.at(-1)}
}
function find(node,match){if(!node)return null;if(match(node))return node;for(const child of node.children??[]){const result=find(child,match);if(result)return result}return null;}
function noteField(root){return find(root,e=>e.tagName==='LABEL'&&e.textContent==='Notes')?.lastChild;}
async function exerciseTracker(html){
 const m=html.match(/<script>[\s\S]*?<\/script>/);assert.ok(m);
 const els=new Map();
 const get=id=>{if(!els.has(id)){els.set(id,new Element());if(id==='filter')els.get(id).value='all';if(id==='order')els.get(id).value='course';}return els.get(id);};
 const r={id:1,owner_id:'fixture-student',section:'Course Orientation',assignment:'Office Skills Assessment Exam',status:'working',earned:1,possible:2,note:'',extra_credit:false};
 let ready,finishSave,finishRefresh,waitRefresh=false;
 const document={getElementById:get,createElement:tag=>new Element(tag),activeElement:new Element(),addEventListener:(event,cb)=>{if(event==='DOMContentLoaded')ready=cb;}};
 const db={
  auth:{getUser:async()=>({data:{user:{id:'fixture-student'}}}),onAuthStateChange(){}},
  from: table=>({
   select:()=>table==='pack_cit105_tracker'?{order:()=>waitRefresh?new Promise(resolve=>{const stale={...r};finishRefresh=()=>resolve({data:[stale]});waitRefresh=false;}):Promise.resolve({data:[{...r}]})}:{eq:()=>({maybeSingle:async()=>({data:null})})},
   update:fields=>({eq:()=>({select:()=>({single:()=>new Promise(resolve=>{finishSave=()=>{Object.assign(r,fields);resolve({data:{...r}});};})})})})
  })
 };
 new Function('window','document','supabase','CONNECTHUB','setInterval',m[0].slice(8,-9))(document,document,{createClient:()=>db},{url:'fixture',key:'fixture'},()=>0);
 await ready();
 let form=find(get('list'),e=>e.tagName==='FORM');assert.ok(form);
 waitRefresh=true;const refresh=get('refresh').onclick();assert.equal(typeof finishRefresh,'function');
 let field=noteField(form);assert.ok(field);
 field.value='First fixture note';form.events.input();const save=form.onsubmit({preventDefault(){}});assert.equal(typeof finishSave,'function');
 field.value='New fixture note during save';form.events.input();finishSave();await save;
 assert.equal(noteField(get('list')).value,'New fixture note during save','typing during save must survive');
 assert.match(get('sync').textContent,/unsaved changes/);
 finishRefresh();await refresh;
 assert.equal(noteField(get('list')).value,'New fixture note during save','stale refresh must not replace the draft');
 form=find(get('list'),e=>e.tagName==='FORM');const saveAgain=form.onsubmit({preventDefault(){}});finishSave();await saveAgain;
 assert.equal(r.note,'New fixture note during save');
 assert.match(get('sync').textContent,/Saved to both devices/);
}
async function main(){
 const pages=['arena.html','fun.html','notifications.html','studio.html'];
 for(const name of pages){
  const html=read(name,'utf8');
  assert.match(html,/<a class="packGateSignIn" href="index\.html">/);
  assert.match(html,/pack-responsive152\.css\?v=pack-audit1/);
 }
 assert.match(read('pack-responsive152.css','utf8'),/body a\.packGateSignIn\s*\{\s*text-decoration: underline;/);
 await exerciseTracker(read(entry,'utf8'));
 console.log('Pack sign-in link and fixture tracker regression checks passed');
}
void main().catch(error=>{console.error(error);process.exitCode=1;});