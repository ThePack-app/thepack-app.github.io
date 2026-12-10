const {test}=require('node:test');
const assert=require('node:assert/strict');
const x=require('../pack-harbor-mode.js');
function local(h,m=0){return new Date(2026,11,10,h,m,0);}
test('manual Light and Dark override any auto schedule',()=>{
 assert.equal(x.tone({mode:'dark'},local(12)),'dark');
 assert.equal(x.tone({mode:'light'},local(1)),'light');
});
test('auto fallback is a device-local 6am to 6pm schedule',()=>{
 assert.equal(x.tone({},local(5,59)),'dark');
 assert.equal(x.tone({},local(6)),'light');
 assert.equal(x.tone({},local(17,59)),'light');
 assert.equal(x.tone({},local(18)),'dark');
});
test('coordinates are range-checked and reduced to an approximate device region',()=>{
 assert.deepEqual(x.clean({mode:'weird',position:{latitude:91,longitude:0}}),{mode:'auto',position:null});
 assert.deepEqual(x.clean({mode:'auto',position:{latitude:39.75894,longitude:-84.19012}}).position,{latitude:39.8,longitude:-84.2});
});
test('optional dawn/dusk follows local solar elevation rather than the device fallback',()=> {
 const opts={mode:'auto',position:{latitude:39.8,longitude:-84.2}};
 assert.equal(x.tone(opts,new Date('2026-12-10T11:50Z')),'dark');
 assert.equal(x.tone(opts,new Date('2026-12-10T12:45Z')),'light');
 assert.equal(x.tone(opts,new Date('2026-12-10T22:55Z')),'dark');
 assert.equal(x.tone(opts,new Date('2026-06-10T23:00Z')),'light');
 assert(Number.isFinite(x.solarAltitude(new Date('2026-12-10T23:00Z'),90,0)));
});
