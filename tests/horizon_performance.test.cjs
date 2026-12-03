const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'..','pack-surface151.js'),'utf8');
function fixture({memory,cores,ua='',reduced=false,stored={},deny=false}={}){
 const attrs={},data={...stored},listeners=[];
 const localStorage={getItem(k){if(deny)throw Error('storage unavailable');return data[k]??null},setItem(k,v){if(deny)throw Error('storage unavailable');data[k]=v}};
 const mq={matches:reduced,addEventListener(k,fn){listeners.push(fn)}};
 const window={matchMedia(){return mq}};
 vm.runInNewContext(code,{window,document:{documentElement:{setAttribute(k,v){attrs[k]=v}}},navigator:{deviceMemory:memory,hardwareConcurrency:cores,userAgent:ua},localStorage});
 return {window,attrs,data,mq,listeners};
}
test('automatic mode chooses Lite on constrained hardware',()=>{for(const opts of [{memory:2},{cores:2},{ua:'PlayStation 4'},{reduced:true}])assert.equal(fixture(opts).attrs['data-pack-performance'],'lite')});
test('automatic mode does not assume Ultra or missing hardware data',()=>{assert.equal(fixture().attrs['data-pack-performance'],'balanced');assert.equal(fixture({memory:8,cores:8}).attrs['data-pack-performance'],'balanced')});
test('explicit choices persist and survive reload',()=>{const f=fixture({memory:2});assert.equal(f.window.packPerformance.set('ultra'),'ultra');assert.equal(f.data['pack-horizon-performance'],'ultra');assert.equal(fixture({stored:f.data}).attrs['data-pack-performance'],'ultra');assert.equal(f.window.packPerformance.set('invalid'),'lite');assert.equal(f.window.packPerformance.get(),'auto')});
test('blocked storage does not disable appearance or mode controls',()=>{const f=fixture({deny:true});assert.equal(f.window.packPerformance.set('lite'),'lite');f.window.packSurfaceTone('light');assert.equal(f.attrs['data-pack-tone'],'light')});
test('system reduced-motion change updates automatic mode',()=>{const f=fixture();f.mq.matches=true;f.listeners.forEach(fn=>fn());assert.equal(f.attrs['data-pack-performance'],'lite')});

test('Genesis themes validate, persist and restore',()=>{const f=fixture();assert.equal(Object.keys(f.window.packGenesis.themes).length,10);for(const id of Object.keys(f.window.packGenesis.themes)){assert.equal(f.window.packGenesis.set(id,true),id);assert.equal(f.attrs['data-genesis-theme'],id);assert.equal(f.attrs['data-pack-tone'],f.window.packGenesis.themes[id][1]);assert.equal(fixture({stored:f.data}).attrs['data-genesis-theme'],id)}assert.equal(f.window.packGenesis.set('__proto__',true),'genesis');f.window.packGenesis.setStyle('compact',true);assert.equal(fixture({stored:f.data}).attrs['data-genesis-message-style'],'compact');assert.equal(f.window.packGenesis.setStyle('bad',true),'genesis')});
