const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const src=fs.readFileSync('aurora-maintenance.js','utf8');
const html=fs.readFileSync('index.html','utf8');
assert.match(html,/<section id="auroraMaintenance" hidden[^>]*><h1[^>]*>Maintenance mode<\/h1><div id="auroraMaintenanceCountdown" hidden/);
assert(!html.includes('auroraMaintenanceLogin'));
function boot(query='',flip=false,now=Date.UTC(2026,11,10,15,40)) {
 const box={hidden:true}, countdown={hidden:true}, clock={};
 const fixedDate={UTC:Date.UTC,parse:Date.parse,now:()=>now};
 const timers=[];
 const window={location:{search:query},CONNECTHUB:{url:'https://example.invalid',key:'fixture'}};
 let requests=[]; let ticks=[];
 const doc={hidden:false,getElementById:id=>({auroraMaintenance:box,auroraMaintenanceCountdown:countdown,auroraMaintenanceClock:clock})[id],documentElement:{hasAttribute:()=>flip},addEventListener:(name,fn)=>ticks.push(fn)};
 class XHR {
    open(method,url){assert.equal(url,'https://example.invalid/rest/v1/rpc/pack_aurora_status'); assert.equal(method,'POST');}
    setRequestHeader(){} send(body){assert.equal(body,'{}');requests.push(this);}
 }
 vm.runInNewContext(src,{window,document:doc,XMLHttpRequest:XHR,Date:fixedDate,setTimeout:fn=>{timers.push(fn);return timers.length},clearTimeout:()=>{},setInterval:fn=>ticks.push(fn)});
 return {box,window,requests,ticks,countdown,clock,timers,
  receive(result,status=200){const q=requests.shift(); assert(q);q.status=status;q.responseText=typeof result==='string'?result:JSON.stringify(result);q.onload();}
 };
}
const p=boot(); assert.equal(p.box.hidden,true); p.receive({locked:false}); assert.equal(p.box.hidden,true);
p.ticks[0]();p.receive({locked:true});assert.equal(p.box.hidden,false);
p.ticks[0]();p.receive('',500);assert.equal(p.box.hidden,false);
p.ticks[0]();p.receive({locked:false});assert.equal(p.box.hidden,true);
p.ticks[0]();p.window.packAuroraDeny();p.receive({locked:false});assert.equal(p.box.hidden,false,'stale public response cannot undo authenticated denial');
const owner=boot('?maintenance-admin=1');owner.receive({locked:true});assert.equal(owner.box.hidden,true);owner.window.packAuroraDeny();assert.equal(owner.box.hidden,false);
const unavailable=boot();unavailable.receive('bad json');assert.equal(unavailable.box.hidden,true);
const flip=boot('',true);assert.equal(flip.ticks.length,1,'no interval on flip phone');
flip.receive({locked:true});assert.equal(flip.box.hidden,false);flip.ticks[0]();flip.receive({locked:false});assert.equal(flip.box.hidden,true);
console.log('Passed: hidden while unknown/open, static confirmed lock, network errors and stale responses fail safely, authenticated denial, admin sign-in route, flip recheck.');

const scheduled=boot();scheduled.receive({locked:true,changed_at:'2026-12-10T15:07:43Z'});assert.equal(scheduled.countdown.hidden,false);assert.equal(scheduled.clock.textContent,'05:00');
const other=boot();other.receive({locked:true,changed_at:'2026-12-09T15:07:43Z'});assert.equal(other.countdown.hidden,true);
const zero=boot('',true,Date.UTC(2026,11,10,15,45));zero.receive({locked:true,changed_at:'2026-12-10T15:07:43Z'});assert.equal(zero.box.hidden,false);assert.equal(zero.clock.textContent,'Waiting for reopening confirmation…');zero.timers.at(-1)();zero.receive({locked:true,changed_at:'2026-12-10T15:07:43Z'});assert.equal(zero.box.hidden,false);zero.timers.at(-1)();zero.receive({locked:false});assert.equal(zero.box.hidden,true);assert.equal(zero.countdown.hidden,true);
console.log('Passed: scheduled window counts down; hitting zero never unlocks locally.');
