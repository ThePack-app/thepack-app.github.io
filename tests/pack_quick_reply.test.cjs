const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const routeSource = read('pack-notification-route.js');
const uuid = '12345678-1234-1234-1234-123456789abc';

function makeContext(search = '', dialogOpen = false) {
  const listeners = {};
  const elements = new Map();
  const dialog = {
    open: dialogOpen,
    shown: false,
    closed: false,
    close() { this.closed = true; this.open = false; },
    showModal() { this.shown = true; this.open = true; }
  };
  const document = {
    getElementById: id => elements.get(id) || null
  };
  const context = {
    URL,
    URLSearchParams,
    navigator: { serviceWorker: { addEventListener: (name, fn) => { listeners[name] = fn; } } },
    document,
    $: id => elements.get(id) || null,
    location: {
      href: 'https://thepack-app.github.io/' + search,
      search
    },
    history: { replaceState: (_state, _title, url) => {
      context.lastUrl = url;
      context.location.href = url;
      context.location.search = new URL(url).search;
    }},
    console
  };
  elements.set('notificationActionDialog', dialog);
  for (const id of ['notificationActionName', 'notificationActionText']) elements.set(id, {textContent:''});
  elements.set('notificationReply', {onclick:null});
  elements.set('notificationVoice', {onclick:null});
  elements.set('notificationVideo', {onclick:null});
  elements.set('message', {focused:false,focus(){this.focused=true;}});
  elements.set('groupText', {focused:false,focus(){this.focused=true;}});
  vm.createContext(context);
  vm.runInContext(routeSource, context, { filename: 'pack-notification-route.js' });
  return {context,dialog,elements};
}

async function runDirectMessageRoute(action) {
  const f = makeContext('?notification=message&source=' + uuid + '&action=' + action, ['open','reply'].includes(action));
  const contact = {id:'contact-id',display_name:'Test contact'};
  Object.assign(f.context, {
    user:{id:'me'}, hubGeneration:1, contacts:[contact], peer:null, call:null,
    check: result => result?.data ?? result,
    db:{from:()=>({
      select(){return this;}, eq(){return this;},
      maybeSingle:async()=>({data:{id:uuid,sender:contact.id,recipient:'me',removed:false,expires_at:null},error:null})
    })},
    loadContacts:async()=>{},
    selectPeer:async selected=>{f.context.peer=selected;},
    notice:message=>{throw Error(message);},
    safe:fn=>fn
  });
  await f.context.packRouteDirect();
  return f;
}

test('main and group pages load the normal conversation notification router only',()=>{
  const index=read('index.html'), groups=read('groups.html');
  for(const page of [index,groups]){
    assert.match(page,/pack-notification-route\.js\?v=conversationroute1/);
    assert.doesNotMatch(page,/pack-quick-reply\.css/);
  }
  assert.doesNotMatch(routeSource,/packQuickReplyMode|packQuickReplyExit/);
});

test('tapping a direct-message notification opens the ordinary conversation without a popup',async()=>{
  const f=await runDirectMessageRoute('open');
  assert.equal(f.context.peer?.id,'contact-id');
  assert.equal(f.dialog.closed,true);
  assert.equal(f.dialog.shown,false);
  assert.equal(f.elements.get('message').focused,false);
});

test('the direct-message Reply action focuses the normal composer in the conversation',async()=>{
  const f=await runDirectMessageRoute('reply');
  assert.equal(f.context.peer?.id,'contact-id');
  assert.equal(f.dialog.shown,false);
  assert.equal(f.elements.get('message').focused,true);
});

test('Voice and Video notification actions retain their call confirmation behavior',async()=>{
  for(const action of ['voice','video']){
    const f=await runDirectMessageRoute(action);
    assert.equal(f.dialog.shown,true);
    assert.match(f.elements.get('notificationActionText').textContent,new RegExp(action));
  }
});

async function runGroupMessageRoute(action){
  const f=makeContext('?notification=group&source='+uuid+'&action='+action);
  let openedId=null;
  Object.assign(f.context,{
    me:{id:'me'}, groups:[{id:'group-id'}], selected:null,
    check:result=>result?.data??result,
    db:{from:()=>({
      select(){return this;},eq(){return this;},
      maybeSingle:async()=>({data:{group_id:'group-id',removed:false},error:null})
    })},
    openGroup:async id=>{openedId=id;f.context.selected={id};},
    notice:message=>{throw Error(message);}
  });
  await f.context.packRouteGroup();
  return {...f,openedId};
}

test('tapping a group notification opens the regular group conversation without a popup or mini-screen',async()=>{
  const f=await runGroupMessageRoute('open');
  assert.equal(f.openedId,'group-id');
  assert.equal(f.elements.get('groupText').focused,false);
  assert.equal(f.dialog.shown,false);
});

test('the group Reply action focuses the normal group composer',async()=>{
  const f=await runGroupMessageRoute('reply');
  assert.equal(f.openedId,'group-id');
  assert.equal(f.elements.get('groupText').focused,true);
  assert.equal(f.dialog.shown,false);
});

test('group notifications offer Reply when supported and fall back without unsupported actions',()=>{
  const source=read('groups.js');
  assert.match(source,/showNotification\(title,\{\.\.\.opts,actions:\[\{action:'reply',title:'Reply'\}\]\}\)/);
  assert.match(source,/catch\{await registration\.showNotification\(title,opts\)\}/);
  assert.match(source,/searchParams\.set\('notification','group'\)/);
  assert.match(source,/searchParams\.set\('action','reply'\)/);
});

test('plain browser notification clicks navigate directly to the normal conversation route',async()=>{
  const calls=[];
  function FakeNotification(title,options){
    this.title=title; this.options=options; this.close=()=>calls.push('close');
    FakeNotification.last=this;
  }
  FakeNotification.permission='granted';
  const hubSource=read('hub.js');
  const start=hubSource.indexOf('async function hubNotify');
  const end=hubSource.indexOf('function hubPresence',start);
  const functionSource=hubSource.slice(start,end).trim();
  const fakeWindow={packPhoneLabPreview:false,Notification:FakeNotification,focus(){calls.push('focus');}};
  const context={
    window:fakeWindow,Notification:FakeNotification,document:{hidden:true},
    user:{id:'me'},hubGeneration:4,hubPrefs:{desktop:true},hubWorker:null,contacts:[],
    chPushActive:false,chPushOff:()=>false,chPushPreview:()=>false,
    db:{storage:{from:()=>({createSignedUrl:async()=>({error:true})})}},
    location:{href:'https://thepack-app.github.io/',search:''},
    history:{state:null,replaceState(_state,_title,href){context.location.href=href;context.location.search=new URL(href).search;}},
    URL,packRouteDirect:async()=>calls.push('route')
  };
  vm.createContext(context);
  vm.runInContext(functionSource+';globalThis.runNotify=hubNotify;',context);
  await context.runNotify('New message','Hello','message-'+uuid,'sender');
  FakeNotification.last.onclick();
  const params=new URL(context.location.href).searchParams;
  assert.equal(params.get('notification'),'message');
  assert.equal(params.get('source'),uuid);
  assert.equal(params.get('action'),'reply');
  assert.deepEqual(calls,['focus','close','route']);
});
