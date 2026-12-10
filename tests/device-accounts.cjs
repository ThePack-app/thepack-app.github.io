const assert=require('node:assert/strict');
const fs=require('node:fs'), vm=require('node:vm');
const names=require('../pack-device-accounts.js');
const store=()=>{const a=new Map();return {a,getItem:k=>a.get(k)??null,setItem:(k,v)=>a.set(k,v),removeItem:k=>a.delete(k)}};
const local=store(),session=store();
assert.equal(names.username({email:'ALPHA@connecthub.example.com'}),'alpha');
assert.equal(names.username({email:'alpha@example.org'}),'');
assert.equal(names.username({email:'invalid@connecthub.example.com.attack'}),'');
assert.equal(names.save(local,'alpha'),true);
assert.equal(names.save(local,'beta'),true);
assert.deepEqual(names.list(local),['beta','alpha']);
assert.equal(names.save(local,'<bad>'),false);
assert(names.setPending(session,'beta'));assert.deepEqual(Object.keys(names.pending(session)).sort(),['at','name']);
assert(!session.getItem(names.pendingKey).includes('access_token'));
names.clearPending(session);assert.equal(names.pending(session),null);
assert(names.save(local,'','alpha'));assert.deepEqual(names.list(local),['beta']);
assert.equal(names.save(null,'alpha'),false);
// Worker sends a boolean only, scoped to root/index Pack windows, not other origins, URLs or document IDs.
const listeners={};let windows;
const self={registration:{scope:'https://example.test/connecthub/'},addEventListener:(name,fn)=>listeners[name]=fn,clients:{matchAll:async x=>{assert.equal(x.type,'window');assert.equal(x.includeUncontrolled,true);return windows}}};
vm.runInNewContext(fs.readFileSync(require.resolve('../pack-account-window-check.js'),'utf8'),{self,URL});
const main={id:'main',url:'https://example.test/connecthub/index.html'},other={id:'other',url:'https://example.test/connecthub/groups.html'};
async function ask(rows,source=main){
 windows=rows;let reply,p;
 listeners.message({data:{type:'pack-device-accounts-check-v1'},ports:[{postMessage:x=>reply=JSON.parse(JSON.stringify(x))}],source,waitUntil:x=>p=x});
 await p;return reply;
}
(async()=>{
 assert.deepEqual(await ask([main]),{safe:true});
 assert.deepEqual(await ask([main,other]),{safe:false});
 assert.deepEqual(await ask([main,{id:'unrelated',url:'https://example.test/other/' }]),{safe:true});
 assert.deepEqual(await ask([main],other),undefined);
 assert.deepEqual(await ask([other]),{safe:false});
 console.log('Pass: username-only storage, remembered entry removal, and scoped single-window verification.');
})().catch(e=>{console.error(e);process.exitCode=1});
