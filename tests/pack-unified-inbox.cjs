const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {valid,normalize,filter,fetchGroups}=require('../pack-unified-inbox.js');
const uid='11111111-1111-1111-1111-111111111111',other='22222222-2222-2222-2222-222222222222',id='31111111-1111-1111-1111-111111111111',privateId='32222222-2222-2222-2222-222222222222';
const safeGroup={id,name:'Team <safe>',icon:'🙌',created_at:'2026-12-10'};
const privateGroup={id:privateId,name:'Wrong account',created_at:'2026-12-09'};
const all=[safeGroup,privateGroup,safeGroup];
let identity=uid,accounts=uid,extraFilters=[],authHandler;
function fakeClient(){
 return {auth:{getSession:async()=>({data:{session:{user:{id:accounts}}}}),onAuthStateChange:fn=>{authHandler=fn;return{data:{subscription:{}}}}},
  from:table=>{
  const q={select:k=>{assert(!k.includes('*'));return q},eq:(k,v)=>{extraFilters.push([k,v]);return q},order:()=>q,limit:n=>{assert.equal(n,241);return Promise.resolve({data:[{group_id:id,muted:true}]})},in:(k,v)=>{assert.equal(table,'ch_groups');assert.deepEqual(Array.from(v),[id]);return Promise.resolve({data:all})}};
  return q;
 }};
}
class E{
 constructor(tag,attrs={}){Object.assign(this,attrs);this.tag=tag;this.children=[];this.dataset={};this.classSet=new Set();this.classList={toggle:(k,v)=>v?this.classSet.add(k):this.classSet.delete(k),add:k=>this.classSet.add(k),remove:k=>this.classSet.delete(k)};this.attrs={};}
 append(...items){this.children.push(...items);for(const el of items)el.parentElement=this;}
 before(...n){let parent=this.parentElement;parent.children.splice(parent.children.indexOf(this),0,...n);for(const el of n)el.parentElement=parent;}
 after(...n){let parent=this.parentElement;parent.children.splice(parent.children.indexOf(this)+1,0,...n);for(const el of n)el.parentElement=parent;}
 replaceChildren(...items){this.children=[];this.append(...items);}
 setAttribute(k,v){this.attrs[k]=v}
 addEventListener(k,v){this[k]=v}
 remove(){let p=this.parentElement;p?.children.splice(p.children.indexOf(this),1)}
 querySelectorAll(){return this.children}
}
const body=new E('body'),app=new E('div',{id:'app'}),main=new E('main'),aside=new E('aside');
const contacts=new E('div',{id:'contacts'}),search=new E('input',{id:'search',value:'',placeholder:'Find chats'}),welcome=new E('section',{id:'welcome'}),chat=new E('section',{id:'chat'});
body.append(app);app.append(aside,main);aside.append(search,contacts);main.append(welcome,chat);
function find(elem,key){if(elem.id===key)return elem;for(const c of elem.children){const m=find(c,key);if(m)return m}}
let callActive=false,msgs=[],handlers={},notices=[];
let frameWindow={PackInlineGroup:{inCall:()=>callActive},postMessage:(...p)=>msgs.push(p)};
const d={createElement:tag=>new E(tag,tag==='iframe'?{contentWindow:frameWindow}:{}),getElementById:key=>find(body,key),readyState:'complete',documentElement:{dataset:{packTone:'light',genesisTheme:'harbor'}},addEventListener(){}};
const loc={href:'https://example.test/connecthub/',origin:'https://example.test'};
const w={addEventListener:(e,cb)=>handlers[e]=cb};
let forceClosed=0;
const ctx={document:d,location:loc,window:w,db:fakeClient(),get user(){return {id:identity}},packCloseChat:()=>forceClosed++,notice:x=>notices.push(x),setInterval:()=>0,setTimeout:()=>0,clearTimeout:()=>{},URL};
const drain=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
 assert(valid(uid));assert(!valid('bogus'));
 const testAllowed=new Map([[id,true]]);
 assert.equal(normalize(all,testAllowed).length,1);
 assert.equal(filter(normalize(all,testAllowed),' SAFE ').length,1);
 await assert.rejects(fetchGroups(fakeClient(),'invalid'),/current account/);
 const fetched=await fetchGroups(fakeClient(),uid);
 assert.equal(fetched.groups[0].muted,true);assert.equal(fetched.groups.length,1);assert.deepEqual(extraFilters[0],['user_id',uid]);
 vm.runInNewContext(fs.readFileSync(require.resolve('../pack-unified-inbox.js'),'utf8'),ctx);
 w.PackUnifiedInbox.watchAuth();
 assert(w.PackUnifiedInbox.showGroups());await drain();
 const box=find(body,'packInboxGroups');
 assert.equal(box.children.length,2);assert.equal(box.children[0].children[0].dataset.groupRow,id);
 assert.equal(contacts.hidden,true);assert(!JSON.stringify(box.children[0],(k,v)=>k==='parentElement'?undefined:v).includes('Wrong account'));
 search.value='wrong';search.input();assert.equal(box.children[0].textContent,'No matching groups.');
 search.value='';search.input();box.children[0].children[0].onclick();
 const pane=find(body,'packInlineGroupPane');const frame=pane.children.find(x=>x.tag==='iframe');
 assert(!pane.hidden);assert(app.classSet.has('chatOpen'));assert.equal(chat.hidden,true);
 assert.equal(new URL(frame.src).searchParams.get('conversation'),id);assert(!frame.src.includes(uid));
 assert.match(frame.attrs.allow,/camera 'self'/);
 handlers.message({source:frameWindow,origin:'https://wrong.test',data:{type:'pack-inline-group-request',group:id}});assert.equal(msgs.length,0);
 handlers.message({source:frameWindow,origin:loc.origin,data:{type:'pack-inline-group-request',group:id}});assert.equal(msgs.length,1);assert.equal(msgs[0][0].account,uid);
 callActive=true;assert.equal(w.PackUnifiedInbox.direct(),false);assert.match(notices[0],/Leave the group call/);
 callActive=false;assert(w.PackUnifiedInbox.direct());assert(pane.hidden);assert(!contacts.hidden);
 w.PackUnifiedInbox.showGroups();await drain();box.children[0].children[0].onclick();authHandler('SIGNED_IN',{user:{id:other}});
 assert(pane.hidden);assert(!contacts.hidden);assert(!w.PackUnifiedInbox.active());
 assert(forceClosed>0);
 console.log('Pass: membership-only group rows, shared search, scoped active session, safe iframe handshake, call guard, and account-switch cleanup.');
})().catch(e=>{console.error(e);process.exitCode=1});
