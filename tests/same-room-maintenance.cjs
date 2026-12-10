const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const src=fs.readFileSync('aurora-maintenance.js','utf8');
const html=fs.readFileSync('index.html','utf8');
assert.match(html,/<section id="auroraMaintenance" hidden[^>]*><h1[^>]*>Maintenance mode<\/h1><\/section>/);
assert(!html.includes('auroraMaintenanceLogin'));
function boot(query='',flip=false) {
 const box={hidden:true};
 const window={location:{search:query},CONNECTHUB:{url:'https://example.invalid',key:'fixture'}};
 let requests=[]; let ticks=[];
 const doc={hidden:false,getElementById:()=>box,documentElement:{hasAttribute:()=>flip},addEventListener:(name,fn)=>ticks.push(fn)};
 class XHR {
    open(method,url){assert.equal(url,'https://example.invalid/rest/v1/rpc/pack_aurora_status'); assert.equal(method,'POST');}
    setRequestHeader(){} send(body){assert.equal(body,'{}');requests.push(this);}
 }
 vm.runInNewContext(src,{window,document:doc,XMLHttpRequest:XHR,setInterval:fn=>ticks.push(fn)});
 return {box,window,requests,ticks,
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
