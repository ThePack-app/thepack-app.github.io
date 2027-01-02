const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'..','notify-sw.js'),'utf8');
const id='12345678-1234-1234-1234-123456789abc';
function fixture(scope='https://fixture.invalid/connecthub/',max=3){
 const events={},shown=[],opened=[],posted=[],focused=[],receipts=[],windows=[];
 const self={addEventListener:(n,f)=>events[n]=f,skipWaiting:async()=>{},registration:{scope,showNotification:async(t,o)=>shown.push({t,o:JSON.parse(JSON.stringify(o))})},clients:{claim:async()=>{},matchAll:async()=>windows,openWindow:async u=>opened.push(u)}};
 vm.runInNewContext(code,{self,URL,Notification:{maxActions:max},fetch:async(u,o)=>receipts.push({u,o})});
 function client(url,fail=false){windows.push({url,focus:async()=>{if(fail)throw Error('closed');focused.push(url)},postMessage:p=>posted.push({url,p})})}
 async function event(n,e={}){let p;events[n]({...e,waitUntil:v=>p=v});assert.ok(p);await p}
 return {self,shown,opened,posted,focused,receipts,client,event,push:p=>event('push',{data:{json:()=>p}}),click:(data,action='')=>event('notificationclick',{notification:{data,close(){}},action})};
}
test('worker lifecycle and malformed payload defaults',async()=>{const f=fixture();await f.event('install');await f.event('activate');for(const p of [null,undefined,[],false,'text',42])await f.push(p);await f.event('push',{data:{json(){throw Error('invalid JSON')}}});assert.equal(f.shown.length,7);assert.ok(f.shown.every(x=>x.t==='The Pack'&&!x.o.actions));assert.equal(f.receipts.length,0)});
test('notification fallback strips unsupported actions and remote icon',async()=>{const f=fixture();let tries=0,original=f.self.registration.showNotification;f.self.registration.showNotification=async(t,o)=>{if(++tries===1)throw Error('unsupported');return original(t,o)};await f.push({kind:'message',source:id,icon:'https://attacker.invalid/avatar',title:'x'.repeat(101),body:'y'.repeat(301),receipt:'fixture'});assert.equal(tries,2);assert.equal(f.shown[0].o.actions,undefined);assert.equal(f.shown[0].o.icon,'./same-room-mark-192.png?v=forest2027');assert.equal(f.shown[0].t.length,100);assert.equal(f.shown[0].o.body.length,300);assert.equal(f.receipts.length,1)});
test('group and browser action capability limits',async()=>{for(const max of [0,1,2,3]){const f=fixture(undefined,max);await f.push({kind:'group',source:id});await f.push({kind:'message',source:id});await f.push({kind:'feed',source:id});assert.equal(f.shown[0].o.actions?.length||0,Math.min(max,1));assert.equal(f.shown[1].o.actions?.length||0,max);assert.equal(f.shown[2].o.actions,undefined)}});
test('worker routes badges only to main app tabs and never broadcasts text or receipts',async()=>{
 const f=fixture(),main='https://fixture.invalid/connecthub/index.html',root='https://fixture.invalid/connecthub/',aux='https://fixture.invalid/connecthub/groups.html';
 f.client(main);f.client(root);f.client(aux);f.client('https://fixture.invalid/other/');f.client('https://evil.invalid/connecthub/index.html');
 await f.push({kind:'message',source:id,title:'private',body:'private body',receipt:'private receipt',icon:'https://evil.invalid/image'});
 assert.deepEqual(f.posted.filter(x=>x.p.type==='pack-push-delivered').map(x=>x.url),[main,root]);
 assert.deepEqual(f.posted.filter(x=>x.p.type==='pack-read-incoming').map(x=>x.url),[main,root,aux]);
 for(const {p} of f.posted){assert.deepEqual(Object.keys(p).sort(),['kind','source','type']);assert.equal(p.source,id)}
});
test('test or mistyped pushes do not light up the tab',async()=>{
 const f=fixture();f.client('https://fixture.invalid/connecthub/');
 await f.push({kind:'message',source:'no-source'});await f.push({kind:'test',source:id});await f.push({kind:'announcement',source:id});
 assert.equal(f.posted.length,0);
});
test('changed browser subscription alerts only same-scope clients; no endpoint is shared',async()=>{
 const f=fixture(),main='https://fixture.invalid/connecthub/index.html';f.client(main);f.client('https://fixture.invalid/other/');
 await f.event('pushsubscriptionchange',{oldSubscription:{endpoint:'private-old'},newSubscription:{endpoint:'private-new'}});
 assert.equal(f.posted.length,1);assert.equal(f.posted[0].url,main);assert.equal(f.posted[0].p.type,'pack-push-subscription-changed');assert.deepEqual(Object.keys(f.posted[0].p),['type']);
});
test('both hosting paths preserve notification click routes',async()=>{for(const base of ['https://fixture.invalid/','https://fixture.invalid/connecthub/']){const f=fixture(base);for(const [kind,page,action] of [['message','index.html','reply'],['call','index.html','video'],['group','groups.html','open'],['feed','den.html','open'],['survey','survey.html','open']]){await f.click({kind,source:id},kind==='group'?'video':kind==='feed'?'voice':action);const u=new URL(f.opened.at(-1));assert.equal(u.pathname,new URL(page,base).pathname);assert.equal(u.searchParams.get('source'),id);assert.equal(u.searchParams.get('action'),action);if(kind==='feed')assert.equal(u.hash,'#post')}}});
test('reuses only a valid app client and falls back when it disappears',async()=>{const f=fixture();f.client('https://evil.invalid/connecthub/index.html');f.client('https://fixture.invalid/connecthub/',true);f.client('https://fixture.invalid/connecthub/index.html');await f.click({kind:'message',source:id},'reply');assert.equal(f.focused.length,1);assert.equal(f.posted.length,1);assert.equal(f.opened.length,0);const g=fixture();g.client('https://fixture.invalid/connecthub/index.html',true);await g.click({kind:'call',source:id});assert.equal(g.opened.length,1)});
test('invalid source and announcement never dispatch a route message',async()=>{const f=fixture();f.client('https://fixture.invalid/connecthub/');await f.click({kind:'announcement',source:id},'video');await f.click({kind:'message',source:'https://evil.invalid/'});assert.equal(f.posted.length,0);assert.equal(f.focused.length,2);const g=fixture();await g.click(null);assert.equal(g.opened[0],'https://fixture.invalid/connecthub/index.html')});
test('failed display never reports receipt',async()=>{const f=fixture();f.self.registration.showNotification=async()=>{throw Error('display failed')};await assert.rejects(f.push({receipt:'fixture'}),/display failed/);assert.equal(f.receipts.length,0)});

test('test and maintenance pushes display and open the app without chat routing',async()=>{const f=fixture();await f.push({kind:'test',source:id,title:'Pack test',body:'Notifications are connected.'});await f.push({kind:'maintenance',source:id,title:'Maintenance update',body:'The service is available.'});assert.equal(f.shown.length,2);assert.deepEqual(f.shown.map(x=>x.o.data.kind),['test','maintenance']);assert.ok(f.shown.every(x=>x.o.data.source===id));await f.click(f.shown[0].o.data);await f.click(f.shown[1].o.data);assert.equal(f.opened.length,2);assert.ok(f.opened.every(raw=>{const u=new URL(raw);return u.pathname.endsWith('/index.html')&&!u.search}))});
