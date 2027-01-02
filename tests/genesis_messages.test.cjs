// Isolated tests of the actual production messaging functions.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const src=n=>fs.readFileSync(path.join(__dirname,'..',n),'utf8');
function fn(file, name) {
  const lines = src(file).split('\n');
  const start = lines.findIndex(line => line.startsWith('function ' + name + '(') || line.startsWith('async function ' + name + '('));
  assert.notEqual(start, -1, name);
  if (lines[start].endsWith('}')) return lines[start];
  const end = lines.indexOf('}', start + 1);
  assert.notEqual(end, -1, name);
  return lines.slice(start, end + 1).join('\n');
}
function deferred(){let resolve,reject;const promise=new Promise((r,j)=>{resolve=r;reject=j});return {promise,resolve,reject}}
function fixture(){const btn={disabled:false,setAttribute(){},removeAttribute(){}},el={message:{value:'first'},ngSilent:{checked:false},packTTL:{value:''},messageForm:{dataset:{},querySelector:()=>btn},genesisSendStatus:{hidden:true},filePicker:{value:''},ngDraftNotice:{hidden:true}};const f={user:{id:'me'},peer:{id:'a'},ngOwner:'me',ngRecentGeneration:0,ngPrefs:{drafts:{}},ngDraftPeer:'a',messageHistory:{before:null},extraFile:null,extraReply:null,navigator:{onLine:true},crypto:{randomUUID:()=> 'fixture'},$:(id)=>el[id],ng$:(id)=>el[id],ngStore(){},ngSaveDraft(){const p=f.ngDraftPeer;if(!p)return;if(el.message.value)f.ngPrefs.drafts[p]=el.message.value;else delete f.ngPrefs.drafts[p]},extraComposer(){},check:r=>{if(r.error)throw Error(r.error.message);return r.data},onMessage:m=>f.delivered.push(m),delivered:[],db:null,el,btn};vm.createContext(f);vm.runInContext(fn('pack-nextgen.js','ngSent')+'\n'+fn('extras.js','extraSend'),f);return f}
function sendDB(f,d){f.db={from:()=>({insert:fields=>{f.fields=fields;return {select:()=>({single:()=>d.promise})}}})}}
test('new text and attachment survive an older successful send',async()=>{const f=fixture(),d=deferred();sendDB(f,d);const p=f.extraSend();assert.equal(f.btn.disabled,true);f.el.message.value='new draft';f.extraFile={name:'new.png'};f.ngSaveDraft();d.resolve({data:{id:'sent'}});await p;assert.equal(f.el.message.value,'new draft');assert.equal(f.ngPrefs.drafts.a,'new draft');assert.equal(f.extraFile.name,'new.png');assert.equal(f.btn.disabled,false);assert.equal(f.delivered.length,1)});
test('a successful send clears only its matching draft',async()=>{const f=fixture(),d=deferred();sendDB(f,d);const p=f.extraSend();d.resolve({data:{id:'sent'}});await p;assert.equal(f.el.message.value,'');assert.equal(f.ngPrefs.drafts.a,undefined)});
test('failed send retains text and does not automatically retry',async()=>{const f=fixture(),d=deferred();sendDB(f,d);const p=f.extraSend();d.resolve({error:{message:'network failed'}});await assert.rejects(p,/network failed/);assert.equal(f.el.message.value,'first');assert.equal(f.ngPrefs.drafts.a,'first');assert.equal(f.delivered.length,0);assert.equal(f.btn.disabled,false)});
test('switching chats preserves a newer saved draft in the old chat',async()=>{const f=fixture(),d=deferred();sendDB(f,d);const p=f.extraSend();f.ngPrefs.drafts.a='changed before switching';f.peer={id:'b'};f.ngDraftPeer='b';f.el.message.value='other chat';d.resolve({data:{id:'sent'}});await p;assert.equal(f.ngPrefs.drafts.a,'changed before switching');assert.equal(f.el.message.value,'other chat')});
test('a response from an old login generation cannot change the current account draft',async()=>{const f=fixture(),d=deferred();sendDB(f,d);const p=f.extraSend();f.ngRecentGeneration++;f.el.message.value='new session';f.ngPrefs.drafts.a='new session';d.resolve({data:{id:'sent'}});await p;assert.equal(f.el.message.value,'new session');assert.equal(f.delivered.length,0)});
test('offline send leaves text intact without touching database',async()=>{const f=fixture();f.navigator.onLine=false;await assert.rejects(f.extraSend(),/offline/);assert.equal(f.el.message.value,'first');assert.equal(f.ngPrefs.drafts.a,'first')});
function historyFixture() {
  const d = deferred();
  const f = {
    user: {id: 'me'}, peer: {id: 'a'}, genesisMessageRequest: 0,
    genesisChatGeneration: 0, genesisMessageRevision: 0, messagePageSize: 100,
    messageHistory: {before: null, earlier: null, newer: [], loading: false},
    messages: new Map(), seenMessages: new Set(), unread: new Map(),
    visible: false, readCalls: 0, filters: [], order: [], limits: [],
    packDMDeleteAccess: null, extraReply: null, async packOppositeCheckMiss() {},
    extraReactions: [], extraAt: 0,
    elements: {messages: {dataset: {}, querySelectorAll: () => []}, chatSearch: {value: ''}},
    renderMessages() {}, paintMessageHistory() {}, ngRecentMessage() {}, hubOnIncoming() {},
    hubVisible: () => f.visible, hubMarkRead: async () => { f.readCalls++; },
    hubBadge() {}, renderContacts() {}, report() {}, extraLoad: async () => {},
    check: response => response.data,
    photoPrune() {}, $: id => f.elements[id]
  };
  const query = {
    select: () => query,
    or: filter => { f.filters.push(filter); return query; },
    order: column => { f.order.push(column); return query; },
    limit: count => { f.limits.push(count); return f.pending.promise; }
  };
  f.pending = d;
  f.db = {from: () => query};
  vm.createContext(f);
  vm.runInContext(fn('extras.js', 'packDMDeleteIsLocallyGone')+'\n'+['compareMessageOrder', 'messagePageFilter', 'loadMessages', 'openMessagePage', 'onMessage'].map(name => fn('app.js', name)).join('\n'), f);
  return {f, d};
}
const message=(id,seconds=0)=>({id,sender:'a',recipient:'me',body:id,created_at:new Date(1700000000000+seconds*1000).toISOString()});
test('realtime arrival is not erased by an earlier polling snapshot',async()=>{const {f,d}=historyFixture();const p=f.loadMessages();f.onMessage(message('new',1));d.resolve({data:[message('old')]});await p;assert.equal(f.messages.has('new'),true);assert.equal(f.readCalls,0);assert.equal(f.unread.get('a'),1);f.onMessage(message('new',1));assert.equal(f.unread.get('a'),1)});
test('visible conversation triggers read handling; removed messages do not',()=>{const {f}=historyFixture();f.visible=true;f.onMessage(message('live'));f.onMessage({...message('removed'),removed:true});assert.equal(f.readCalls,1);assert.equal(f.messages.has('removed'),false);assert.equal(f.unread.size,0)});
test('a response from a previous conversation selection is discarded',async()=>{const {f,d}=historyFixture();const p=f.loadMessages();f.genesisChatGeneration++;d.resolve({data:[message('old')]});await p;assert.equal(f.messages.size,0)});
test('recent preview refresh retains realtime messages received mid-query',async()=>{const d=deferred(),f={user:{id:'me'},ngOwner:'me',ngRecent:new Map(),ngPrefs:{},ngRecentAt:0,ngBusy:false,ngRecentGeneration:0,ngRecentPending:null,renderContacts(){},db:{from:()=>({select:()=>({or:()=>({eq:()=>({is:()=>({order:()=>({limit:()=>d.promise})})})})})})}};vm.createContext(f);vm.runInContext(fn('pack-nextgen.js','ngRecentMessage')+'\n'+fn('pack-nextgen.js','ngRefreshRecents'),f);const p=f.ngRefreshRecents(true);f.ngRecentMessage(message('latest',1));d.resolve({data:[message('old')]});await p;assert.equal(f.ngRecent.get('a').id,'latest');f.ngRecentMessage({...message('not mine',2),recipient:'other'});assert.equal(f.ngRecent.get('a').id,'latest')});

test('a direct edit survives an older sync response and unrelated rows stay out of the chat', async () => {
  const {f, d} = historyFixture();
  vm.runInContext(fn('app.js', 'applyMessageUpdate'), f);
  const original = message('existing');
  f.messages.set(original.id, original);
  const pending = f.loadMessages();
  f.applyMessageUpdate({...original, body: 'Edited', edited_at: original.created_at});
  f.applyMessageUpdate(message('unrelated'));
  d.resolve({data: [original]});
  await pending;
  assert.equal(f.messages.get(original.id).body, 'Edited');
  assert.equal(f.messages.has('unrelated'), false);
});

test('database errors retain their code for maintenance handling', () => {
  const f = vm.createContext({});
  vm.runInContext(fn('app.js', 'check'), f);
  assert.throws(() => f.check({error: {code: 'PT503', message: 'Maintenance'}}), {code: 'PT503'});
});

function groupSendFixture() {
  const pending = deferred();
  const values = new Map();
  const elements = {
    groupText: {value: ' First message '},
    groupSendStatus: {hidden: true},
    groupSendBtn: {disabled: false}
  };
  const f = {
    me: {id: 'member'}, selected: {id: 'one'}, groupImageSending: false,
    groupImageFile: null, reply: {id: 'reply'}, navigator: {onLine: true},
    crypto: {randomUUID: () => 'image-id'}, removed: [], inserts: [],
    $: id => elements[id],
    localStorage: {
      getItem: key => values.get(key),
      setItem: (key, value) => values.set(key, value),
      removeItem: key => values.delete(key)
    },
    renderHeader() { elements.groupSendBtn.disabled = f.groupImageSending; },
    renderReply() {},
    groupImageClear() { f.groupImageFile = null; },
    loadChat: async () => {},
    db: {
      from: () => ({insert: fields => { f.inserts.push(fields); return pending.promise; }}),
      storage: {from: () => ({
        upload: async () => ({data: {}}),
        remove: async paths => { f.removed.push(...paths); }
      })}
    }
  };
  vm.createContext(f);
  vm.runInContext('const groupDraftFallback = new Map();\n' +
    ['draftKey', 'readGroupDraft', 'saveGroupDraft', 'setGroupSendStatus', 'check', 'send'].map(name => fn('groups.js', name)).join('\n'), f);
  return {f, pending, elements};
}

test('a group send preserves newer text, attachments and replies', async () => {
  const {f, pending, elements} = groupSendFixture();
  const sending = f.send();
  elements.groupText.value = 'A new draft';
  f.groupImageFile = {name: 'next.png'};
  f.reply = {id: 'new-reply'};
  await f.send();
  pending.resolve({data: null});
  await sending;
  assert.equal(f.inserts.length, 1);
  assert.equal(f.inserts[0].body, 'First message');
  assert.equal(f.inserts[0].reply_to, 'reply');
  assert.equal(elements.groupText.value, 'A new draft');
  assert.equal(f.readGroupDraft('one'), 'A new draft');
  assert.equal(f.groupImageFile.name, 'next.png');
  assert.equal(f.reply.id, 'new-reply');
  assert.equal(elements.groupSendBtn.disabled, false);
});

test('a confirmed group send clears its original draft after switching groups', async () => {
  const {f, pending, elements} = groupSendFixture();
  const sending = f.send();
  f.selected = {id: 'two'};
  elements.groupText.value = 'Draft in another group';
  pending.resolve({data: null});
  await sending;
  assert.equal(f.readGroupDraft('one'), '');
  assert.equal(elements.groupText.value, 'Draft in another group');
});

test('an uncertain group send retains its photo and a rejected send cleans up the upload', async () => {
  for (const [result, deleted] of [
    [{error: {message: 'Connection lost'}, status: 0}, false],
    [{error: {message: 'Insert rejected', code: '42501'}, status: 403}, true]
  ]) {
    const {f, pending, elements} = groupSendFixture();
    f.groupImageFile = {name: 'photo.png', type: 'image/png'};
    const sending = f.send();
    pending.resolve(result);
    await assert.rejects(sending, {message: result.error.message});
    assert.equal(f.removed.length, deleted ? 1 : 0);
    assert.equal(f.groupImageFile.name, 'photo.png');
    assert.equal(f.readGroupDraft('one'), ' First message ');
    assert.match(elements.groupSendStatus.textContent, /not confirmed/);
  }
});

test('group drafts remain available when device storage is blocked', async () => {
  const {f, elements} = groupSendFixture();
  f.localStorage = new Proxy({}, {get() { throw Error('Storage blocked'); }});
  f.navigator.onLine = false;
  await f.send();
  assert.equal(f.inserts.length, 0);
  assert.equal(f.readGroupDraft('one'), elements.groupText.value);
  assert.match(elements.groupSendStatus.textContent, /offline/);
});

test('an older group history response cannot overwrite a newer refresh', async () => {
  const old = deferred();
  const current = deferred();
  const results = [old, current];
  const f = vm.createContext({
    selected: {id: 'one'}, groupChatRequest: 0, signature: '', rows: [], reactions: [], reply: null,
    visible: () => true, groupAudioMessage() {}, photoPrune() {}, renderMessages() {}, renderPin() {}, markRead: async () => {},
    db: {from: table => table === 'ch_group_messages'
      ? {select: () => ({eq: () => ({order: () => ({limit: () => results.shift().promise})})})}
      : {select: () => ({in: async () => ({data: []})})}}
  });
  vm.runInContext(fn('groups.js', 'check') + '\n' + fn('groups.js', 'loadChat'), f);
  const first = f.loadChat();
  const second = f.loadChat();
  current.resolve({data: [{id: 'new'}]});
  await second;
  old.resolve({data: [{id: 'old'}]});
  await first;
  assert.equal(f.rows[0].id, 'new');
});

test('history uses the row ID to split pages at a shared timestamp', async () => {
  const {f, d} = historyFixture();
  f.messagePageSize = 2;
  const initial = f.loadMessages();
  d.resolve({data: [message('c'), message('b'), message('a')]});
  assert.equal(await initial, true);
  assert.deepEqual([...f.messages.keys()], ['b', 'c']);
  assert.equal(f.messageHistory.earlier.id, 'b');

  f.pending = deferred();
  const older = f.openMessagePage({before: f.messageHistory.earlier, newer: [null]});
  assert.equal(await f.loadMessages(), false, 'polling should wait while a page changes');
  f.pending.resolve({data: [message('a')]});
  assert.equal(await older, true);
  assert.deepEqual([...f.messages.keys()], ['a']);
  assert.deepEqual(f.order, ['created_at', 'id', 'created_at', 'id']);
  assert.deepEqual(f.limits, [3, 3]);
  assert.match(f.filters[1], /created_at\.eq\.[^,]+,id\.lt\.b/);
  assert.equal(f.messageHistory.earlier, null);
});

test('opening an older search result includes the matching message and rejects a removed result', async () => {
  const {f, d} = historyFixture();
  const target = message('target', 4);
  const opening = f.openMessagePage({before: target, match: target.id, newer: [null]});
  d.resolve({data: [target, message('context', 3)]});
  assert.equal(await opening, true);
  assert.deepEqual([...f.messages.keys()], ['context', 'target']);
  assert.match(f.filters[0], /id\.lte\.target/);

  f.pending = deferred();
  const disappeared = f.openMessagePage({before: target, match: target.id, newer: [null]});
  f.pending.resolve({data: [{...target, removed: true}]});
  await assert.rejects(disappeared, /no longer available/);
  assert.deepEqual([...f.messages.keys()], ['context', 'target']);
  assert.equal(f.messageHistory.loading, false);
});

test('new arrivals remain unread in history and survive a racing return to the latest page', async () => {
  const {f, d} = historyFixture();
  f.visible = true;
  f.messageHistory.before = message('older');
  const latest = f.openMessagePage({before: null, newer: []});
  f.onMessage(message('incoming', 5));
  assert.equal(f.readCalls, 0);
  assert.equal(f.unread.get('a'), 1);
  assert.equal(f.messages.has('incoming'), false);
  d.resolve({data: [message('snapshot', 4)]});
  assert.equal(await latest, true);
  assert.deepEqual([...f.messages.keys()], ['snapshot', 'incoming']);
  assert.equal(f.readCalls, 1);
});

test('a reply resolves an older original through the current conversation', async () => {
  const {f, d} = historyFixture();
  const opened = [];
  f.openMessageMatch = async (contact, target) => opened.push([contact.id, target.id]);
  f.db = {from: () => ({select: () => ({eq: () => ({maybeSingle: () => d.promise})})})};
  vm.runInContext(fn('app.js', 'openReplyTarget'), f);
  const opening = f.openReplyTarget('original');
  d.resolve({data: message('original')});
  await opening;
  assert.deepEqual(opened, [['a','original']]);
});

test('a stale or unavailable reply target is never opened', async () => {
  for (const mode of ['changed conversation','removed','different participant']) {
    const {f, d} = historyFixture();
    f.openMessageMatch = () => assert.fail('unavailable reply target opened');
    f.db = {from: () => ({select: () => ({eq: () => ({maybeSingle: () => d.promise})})})};
    vm.runInContext(fn('app.js', 'openReplyTarget'), f);
    const opening = f.openReplyTarget('original');
    if (mode === 'changed conversation') f.genesisChatGeneration++;
    d.resolve({data: {...message('original'), removed: mode === 'removed', sender: mode === 'different participant' ? 'b' : 'a'}});
    if (mode === 'changed conversation') await opening;
    else await assert.rejects(opening, /original message is no longer available/);
  }
});


test('owner repeat composer respects the single-message bound',()=>{
  const f={};vm.createContext(f);vm.runInContext(fn('app.js','packOwnerFunText'),f);
  assert.equal(f.packOwnerFunText('Yayu',3),'Yayu\nYayu\nYayu');
  assert.equal(f.packOwnerFunText('Yayu',800).length,3999);
  assert.equal(f.packOwnerFunText('x',2000).length,3999);
  for(const count of [0,801,1000,1.5,Number.MAX_SAFE_INTEGER])assert.throws(()=>f.packOwnerFunText('Yayu',count));
  assert.throws(()=>f.packOwnerFunText('x'.repeat(1000),5),/4,000/);
});
test('Yayu only matches fresh, exact partner messages',()=>{
  const f={};vm.createContext(f);vm.runInContext(fn('app.js','packOwnerFunMatch'),f);
  const now=1700000000000,m={id:'1',sender:'bella',recipient:'owner',body:' Nuhu. ',created_at:new Date(now).toISOString()};
  const match=x=>f.packOwnerFunMatch(x,'owner','bella',now,now-1000);
  for(const body of ['Nuhu','nuhu','NUHU!',' nuhu. '])assert.equal(match({...m,body}),true);
  for(const x of [{body:'Yayu'},{body:'I said nuhu'},{sender:'other'},{recipient:'other'},{removed:true},{attachment_path:'file'},{expires_at:new Date(now+1000).toISOString()},{created_at:new Date(now-2000).toISOString()}])assert.equal(match({...m,...x}),false);
});
test('Yayu switch uses the server setting instead of a browser message sender',()=>{
  const toggle=fn('app.js','packOwnerFunToggle');
  assert.match(toggle,/pack_yayu_settings/);
  assert.doesNotMatch(toggle,/ch_messages|hubVisible|messageHistory/);
  const paint=fn('app.js','packOwnerFunPaint');
  assert.doesNotMatch(paint,/enabled\s*=\s*false/);
  assert.match(paint,/Always on/);
});
