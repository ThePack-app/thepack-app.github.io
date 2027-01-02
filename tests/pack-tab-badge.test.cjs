const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'..','pack-tab-badge.js'),'utf8');
const id='12345678-1234-1234-1234-123456789abc';
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
function fixture(base='https://fixture.invalid/connecthub/'){
 const clean=new URL('same-room-mark-32.png?v=forest2027',base).href,alert=new URL('same-room-mark-alert.svg?v=forest2027',base).href;
 const icon={href:clean,getAttribute:()=>clean},handlers={};
 const document={hidden:true,getElementById:n=>n==='packTabIcon'?icon:null,addEventListener:(n,f)=>handlers[n]=f};
 const window={}, navigator={serviceWorker:{addEventListener:(n,f)=>handlers[n]=f}};
 vm.runInNewContext(code,{URL,location:{href:base},window,navigator,document});
 const push=(kind='message',source=id,scriptURL=new URL('notify-sw.js',base).href)=>handlers.message({source:{scriptURL},data:{type:'pack-push-delivered',kind,source}});
 return {clean,alert,icon,push,window,document,handlers,badge:window.PackTabBadge};
}
test('authorized unread stays badged across attention clearing, then returns to neutral when read',()=>{
 const f=fixture();f.badge.start({uid:'a',verify:async()=>true});f.badge.setUnread('a',2);assert.equal(f.icon.href,f.alert);
 f.document.hidden=false;f.handlers.visibilitychange();assert.equal(f.icon.href,f.alert);
 f.badge.setUnread('b',0);assert.equal(f.icon.href,f.alert);
 f.badge.setUnread('a',0);assert.equal(f.icon.href,f.clean);
});
test('badge requires trusted scoped worker and authorized account lookup',async()=>{
 for(const base of ['https://fixture.invalid/','https://fixture.invalid/connecthub/']){
  const f=fixture(base),calls=[];
  f.badge.start({uid:'a',verify:async(k,s)=>{calls.push([k,s]);return k==='group'}});
  await f.push('group',id,'https://fixture.invalid/other/notify-sw.js');
  await f.push('group','nonsense');await f.push('announcement');assert.equal(calls.length,0);
  await f.push('message');assert.equal(f.icon.href,f.clean);
  await f.push('group');assert.equal(f.icon.href,f.alert);
  f.document.hidden=false;f.handlers.visibilitychange();assert.equal(f.icon.href,f.clean);
 }
});
test('late delivery cannot leave a badge on a new or logged-out account',async()=>{
 const f=fixture(),d=deferred();
 f.badge.start({uid:'a',verify:()=>d.promise});const p=f.push('call');
 f.badge.stop();f.badge.start({uid:'b',verify:async()=>false});d.resolve(true);
 await p;assert.equal(f.icon.href,f.clean);
 await f.push('call');assert.equal(f.icon.href,f.clean);
});
test('same event is coalesced and synthetic device preview receives no updates',async()=>{
 const f=fixture(),d=deferred();let seen=0;
 f.badge.start({uid:'a',verify:()=>{seen++;return d.promise}});
 const p=f.push('group');await f.push('group');assert.equal(seen,1);
 d.resolve(true);await p;
 f.badge.clearTabAlerts();f.window.packPhoneLabPreview=true;await f.push('group');assert.equal(seen,1);assert.equal(f.icon.href,f.clean);
});
