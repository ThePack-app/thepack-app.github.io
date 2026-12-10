const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
function fixture(){const storage=new Map(),calls=[],reg={active:true,scope:'https://fixture.invalid/',pushManager:{getSubscription:async()=>null}};const f={URL,Uint8Array,atob,setTimeout,clearTimeout,location:{href:'https://fixture.invalid/index.html'},navigator:{serviceWorker:{}},window:{},Notification:{permission:'granted'},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},reg,calls};f.window.parent=f.window;vm.createContext(f);vm.runInContext(source('push.js'),f);vm.runInContext("chPushSupported=()=>true;chPushStatus=()=>{};chPushBanner=()=>{};chPushReg=async()=>reg;chPushAPI=async(action,data,uid,epoch)=>{calls.push({action,uid,epoch});return {publicKey:'BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'}};chPushOwner='a';",f);f.run=s=>vm.runInContext(s,f);return f}
test('stale prepare does not request a key for the next login',async()=>{const f=fixture(),d=deferred();f.wait=d.promise;f.run('chPushReg=()=>wait');const p=f.run('chPushPrepare()');f.run("chPushOwner='b';chPushEpoch++");d.resolve(f.reg);await assert.rejects(p,/Account changed/);assert.equal(f.calls.length,0)});
test('switching identity invalidates old pending init even while working',async()=>{const f=fixture();f.run('chPushWorking=true;chPushActive=true;chPushPending=Promise.resolve()');await f.run("chPushInit('b')");assert.equal(f.run('chPushOwner'),'b');assert.equal(f.run('chPushActive'),false);assert.equal(f.run('chPushPending'),null)});
test('logout cannot erase a newer login after awaiting subscription',async()=>{const f=fixture(),d=deferred();f.wait=d.promise;f.run("chPushReg=()=>wait;localStorage.setItem('ch-push-owner','a')");const p=f.run('chPushLogout()');f.run("chPushOwner='b';chPushEpoch++;localStorage.setItem('ch-push-owner','b')");let unsubscribed=0;d.resolve({pushManager:{getSubscription:async()=>({endpoint:'fixture',unsubscribe:async()=>{unsubscribed++;return true}})}});await p;assert.equal(f.run('chPushOwner'),'b');assert.equal(f.localStorage.getItem('ch-push-owner'),'b');assert.equal(unsubscribed,0);assert.equal(f.calls.length,0)});
test('a permission response cannot enable a later generation of same account',async()=>{const f=fixture(),d=deferred();f.Notification.permission='default';f.Notification.requestPermission=()=>d.promise;f.run("localStorage.setItem('pack-push-off:a','yes')");const p=f.run('chPushEnable()');f.run('chPushEpoch++;chPushOwner=null');d.resolve('granted');assert.equal(await p,false);assert.equal(f.localStorage.getItem('pack-push-off:a'),'yes');assert.equal(f.calls.length,0)});
test('notification route stops after identity changes during lookup',async()=>{const d=deferred();const f={URL,URLSearchParams,location:{href:'https://fixture.invalid/index.html?notification=message&source=12345678-1234-1234-1234-123456789abc',search:'?notification=message&source=12345678-1234-1234-1234-123456789abc'},history:{replaceState(){}},navigator:{serviceWorker:{addEventListener(){}}},user:{id:'a'},hubGeneration:1,check:x=>x,db:{from:()=>({select:()=>({eq:()=>({maybeSingle:()=>d.promise})})})},loadContacts:()=>{throw Error('must not load contacts')},notice:()=>{throw Error('must not display stale notice')}};vm.createContext(f);vm.runInContext(source('pack-notification-route.js'),f);const p=f.packRouteDirect();f.user={id:'b'};f.hubGeneration++;d.resolve({sender:'c',recipient:'a',removed:false});await p});

function routeFixture(kind = 'message') {
  const first = '12345678-1234-1234-1234-123456789abc';
  const second = '22345678-1234-1234-1234-123456789abc';
  const lookups = new Map([[first, deferred()], [second, deferred()]]);
  const state = {packChatView151: true};
  const actions = [];
  let href = 'https://fixture.invalid/index.html?desktop=1#inbox';
  const f = {
    URL, URLSearchParams,
    location: {get href() { return href; }, get search() { return new URL(href).search; }},
    history: {state, replaceState(value, title, url) { assert.equal(value, state); href = url; }},
    navigator: {serviceWorker: {addEventListener() {}}},
    user: {id: 'member'}, hubGeneration: 1, contacts: [{id: 'older'}, {id: 'newer'}], peer: null, call: null,
    me: {id: 'member'}, groups: [{id: 'older'}, {id: 'newer'}], selected: null,
    check: value => value,
    db: {from: () => ({select: () => ({eq: (column, id) => ({maybeSingle: () => lookups.get(id).promise})})})},
    loadContacts: async () => {},
    selectPeer: async contact => { actions.push(contact.id); f.peer = contact; },
    openGroup: async id => { actions.push(id); f.selected = {id}; },
    notice: text => { actions.push(text); },
    $: id => ({open: false, focus: () => actions.push(id)})
  };
  vm.createContext(f);
  vm.runInContext(source('pack-notification-route.js'), f);
  function open(id) {
    href = 'https://fixture.invalid/index.html?desktop=1&notification=' + kind + '&source=' + id + '&action=reply#inbox';
    return kind === 'group' ? f.packRouteGroup() : f.packRouteDirect();
  }
  return {first, second, lookups, actions, open, location: f.location};
}

test('the latest direct notification wins and preserves the phone navigation state', async () => {
  const {first, second, lookups, actions, open, location} = routeFixture();
  const old = open(first);
  const current = open(second);
  lookups.get(second).resolve({sender: 'newer', recipient: 'member'});
  await current;
  lookups.get(first).resolve({sender: 'older', recipient: 'member'});
  await old;
  assert.deepEqual(actions, ['newer', 'message']);
  assert.equal(location.href, 'https://fixture.invalid/index.html?desktop=1#inbox');
});

test('an expired direct notification cannot open the conversation', async () => {
  const {first, lookups, actions, open} = routeFixture();
  const pending = open(first);
  lookups.get(first).resolve({sender: 'older', recipient: 'member', expires_at: '2000-01-01T00:00:00Z'});
  await pending;
  assert.deepEqual(actions, ['Message no longer available']);
});

test('the latest group notification wins over a delayed older lookup', async () => {
  const {first, second, lookups, actions, open} = routeFixture('group');
  const old = open(first);
  const current = open(second);
  lookups.get(second).resolve({group_id: 'newer'});
  await current;
  lookups.get(first).resolve({group_id: 'older'});
  await old;
  assert.deepEqual(actions, ['newer', 'groupText']);
});

test('granted browser permission automatically connects once',async()=>{const f=fixture();let n=0;const sub={endpoint:'fixture',toJSON:()=>({keys:{p256dh:'abc',auth:'def'}})};f.reg.pushManager.subscribe=async()=>{n++;return sub};await f.run("chPushInit('a')");assert.equal(n,1);assert.equal(f.run('chPushActive'),true);assert.equal(f.localStorage.getItem('ch-push-owner'),'a');assert.deepEqual(f.calls.map(x=>x.action),['key','register']);await f.run("chPushInit('a')");assert.equal(n,1)});
test('automatic connection respects explicit opt out',async()=>{const f=fixture();let n=0;f.reg.pushManager.subscribe=async()=>{n++;throw Error('must not subscribe')};f.localStorage.setItem('pack-push-off:a','yes');await f.run("chPushInit('a')");assert.equal(n,0);assert.equal(f.run('chPushActive'),false)});
test('failed automatic connection is not repeated on every focus',async()=>{const f=fixture();let n=0;f.reg.pushManager.subscribe=async()=>{n++;throw Error('browser refused')};await f.run("chPushInit('a')");await f.run("chPushInit('a')");assert.equal(n,1);assert.match(f.run('chPushError'),/browser refused/)});

test('registration activation waits for exact scope, never another ready worker',async()=>{
 const f=fixture();f.proposed={scope:'https://fixture.invalid/connecthub/',active:{state:'activating'}};
 f.run("setTimeout(()=>proposed.active.state='activated',20)");
 assert.equal(await f.run("chPushWaitActive(proposed,'https://fixture.invalid/connecthub/')"),f.proposed);
 await assert.rejects(f.run("chPushWaitActive(proposed,'https://fixture.invalid/')"),/Incorrect service worker scope/);
});
test('Chromebook-facing diagnosis can restore server-confirmed connection without re-subscribing',async()=>{
 const f=fixture();const statuses=[];f.statuses=statuses;f.navigator.userAgent='Mozilla/5.0 (X11; CrOS x86_64 16433.0.0) Chromium/133';
 f.reg.pushManager.getSubscription=async()=>({endpoint:'fixture'});f.localStorage.setItem('ch-push-owner','a');
 f.run("chPushAPI=async(action)=>({registered:action==='status'});chPushStatus=t=>statuses.push(t);");
 await f.run('chPushDiagnose()');
 assert.equal(f.run('chPushActive'),true);
 assert.match(statuses.at(-1),/ChromeOS .*Server: registered.*Connected/);
 f.localStorage.setItem('ch-push-owner','b');
 await f.run('chPushDiagnose()');
 assert.equal(f.run('chPushActive'),false);
});
test('transient notification-key network outage retries read only once',async()=>{
 const f=fixture();
 f.run("chPushAPI=async(action)=>{calls.push(action);if(calls.length===1)throw new TypeError('Failed to fetch');return {publicKey:'BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'}}");
 const prepared=await f.run('chPushPrepare()');assert.equal(prepared.key.length,65);assert.deepEqual(f.calls,['key','key']);
});
