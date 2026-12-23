const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const routeSource = read('pack-notification-route.js');
const css = read('pack-quick-reply.css');
const uuid = '12345678-1234-1234-1234-123456789abc';

function makeContext(search = '') {
  const classes = new Set();
  const listeners = {};
  const appended = [];
  const removed = [];
  const addNode = node => {
    appended.push(node);
    if (node.id) elements.set(node.id, node);
  };
  const header = { append: addNode };
  const groupHeader = { append: addNode };
  const elements = new Map();
  const body = {
    classList: {
      add: (...names) => names.forEach(name => classes.add(name)),
      remove: (...names) => names.forEach(name => classes.delete(name)),
      toggle: (name, enabled) => enabled ? classes.add(name) : classes.delete(name),
      contains: name => classes.has(name)
    }
  };
  const document = {
    body,
    querySelector: selector => selector === '#groupChat > header' ? groupHeader : header,
    getElementById: id => elements.get(id) || null,
    createElement: tag => ({
      tagName: tag.toUpperCase(),
      id: '',
      type: '',
      textContent: '',
      attributes: {},
      handlers: {},
      setAttribute(name, value) { this.attributes[name] = value; },
      addEventListener(name, fn) { this.handlers[name] = fn; },
      click() { this.handlers.click?.(); },
      remove() { removed.push(this.id); if (this.id) elements.delete(this.id); }
    })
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
    history: { replaceState: (_state, _title, url) => { context.lastCleanUrl = url; } },
    console,
    setTimeout,
    clearTimeout
  };
  vm.createContext(context);
  vm.runInContext(routeSource, context, { filename: 'pack-notification-route.js' });
  return { context, classes, appended, removed, header, groupHeader, elements };
}

test('notification assets are loaded by direct and group chat pages', () => {
  const index = read('index.html');
  const groups = read('groups.html');
  for (const page of [index, groups]) {
    assert.match(page, /pack-quick-reply\.css\?v=1/);
    assert.match(page, /pack-notification-route\.js\?v=quick-reply1/);
  }
});

test('direct and group reply routes have focused mobile composer styling', () => {
  assert.match(css, /body\.packQuickReplyMode #messageForm/);
  assert.match(css, /body\.packQuickReplyMode #groupSend/);
  assert.match(css, /#packQuickReplyExit/);
  assert.match(css, /#packQuickReplyGroupExit/);
  assert.match(css, /env\(safe-area-inset-bottom\)/);
  assert.match(css, /height: 100dvh/);
  assert.match(css, /@media \(min-width: 681px\)/);
});

test('quick reply mode exposes a Full Pack action and can be exited', () => {
  const f = makeContext();
  f.context.packQuickReplyMode(true);
  assert.equal(f.classes.has('packQuickReplyMode'), true);
  assert.equal(f.appended.length, 1);
  assert.equal(f.appended[0].textContent, 'Full Pack');
  f.appended[0].click();
  assert.equal(f.classes.has('packQuickReplyMode'), false);
});

test('group quick reply mode selects the group chat header', () => {
  const f = makeContext();
  f.context.packQuickReplyMode(true, true);
  assert.equal(f.classes.has('packQuickReplyMode'), true);
  assert.equal(f.classes.has('packQuickReplyGroupMode'), true);
  assert.equal(f.appended.length, 1);
  assert.equal(f.appended[0].id, 'packQuickReplyGroupExit');
});

async function runDirectMessageRoute(action) {
  const f = makeContext('?notification=message&source=' + uuid + '&action=' + action);
  const contact = { id: 'contact-id', display_name: 'Test contact' };
  let focused = false, dialogClosed = false, dialogShown = false;
  const dialog = {
    open: ['open', 'reply'].includes(action),
    close() { dialogClosed = true; this.open = false; },
    showModal() { dialogShown = true; this.open = true; }
  };
  f.elements.set('notificationActionDialog', dialog);
  f.elements.set('message', { focus() { focused = true; } });
  f.elements.set('notificationActionName', { textContent: '' });
  f.elements.set('notificationReply', { onclick: null });
  f.elements.set('notificationVoice', { onclick: null });
  f.elements.set('notificationVideo', { onclick: null });
  f.elements.set('notificationActionText', { textContent: '' });

  Object.assign(f.context, {
    user: { id: 'me' },
    hubGeneration: 1,
    contacts: [contact],
    peer: null,
    call: null,
    check: result => result?.data ?? result,
    db: {
      from: () => ({
        select() { return this; },
        eq() { return this; },
        maybeSingle: async () => ({
          data: { id: uuid, sender: contact.id, recipient: 'me', removed: false, expires_at: null },
          error: null
        })
      })
    },
    loadContacts: async () => {},
    selectPeer: async selected => { f.context.peer = selected; },
    notice: message => { throw Error(message); },
    safe: fn => fn
  });

  await f.context.packRouteDirect();
  return { ...f, focused, dialogClosed, dialogShown, dialog };
}

test('both body-tap and Reply notification actions open the focused direct-message composer', async () => {
  for (const action of ['open', 'reply']) {
    const result = await runDirectMessageRoute(action);
    assert.equal(result.focused, true, action + ' should focus the composer');
    assert.equal(result.classes.has('packQuickReplyMode'), true, action + ' should enter quick reply view');
    assert.equal(result.appended[0].textContent, 'Full Pack');
    assert.equal(result.dialogShown, false, action + ' should not show the old reply/call popup');
  }
});

test('Voice and Video notification actions retain the call confirmation dialog', async () => {
  for (const action of ['voice', 'video']) {
    const result = await runDirectMessageRoute(action);
    assert.equal(result.focused, false, action + ' should not switch to reply view');
    assert.equal(result.classes.has('packQuickReplyMode'), false);
    assert.equal(result.dialogShown, true, action + ' should show call confirmation');
    assert.match(result.elements.get('notificationActionText').textContent, new RegExp(action));
  }
});

async function runGroupMessageRoute(action) {
  const f = makeContext('?notification=group&source=' + uuid + '&action=' + action);
  let focused = false, openedId = null;
  f.elements.set('groupText', { focus() { focused = true; } });
  Object.assign(f.context, {
    me: { id: 'me' },
    groups: [{ id: 'group-id' }],
    selected: null,
    check: result => result?.data ?? result,
    db: {
      from: () => ({
        select() { return this; },
        eq() { return this; },
        maybeSingle: async () => ({ data: { group_id: 'group-id', removed: false }, error: null })
      })
    },
    openGroup: async id => { openedId = id; f.context.selected = { id }; },
    notice: message => { throw Error(message); }
  });
  await f.context.packRouteGroup();
  return { ...f, focused, openedId };
}

test('group notification body tap and Reply action open the focused group composer', async () => {
  for (const action of ['open', 'reply']) {
    const result = await runGroupMessageRoute(action);
    assert.equal(result.openedId, 'group-id');
    assert.equal(result.focused, true);
    assert.equal(result.classes.has('packQuickReplyMode'), true);
    assert.equal(result.classes.has('packQuickReplyGroupMode'), true);
    assert.equal(result.appended[0].textContent, 'Full Pack');
  }
});

test('group notification fallback offers Reply when service-worker actions are supported', () => {
  const source = read('groups.js');
  assert.match(source, /showNotification\(title,\{\.\.\.opts,actions:\[\{action:'reply',title:'Reply'\}\]\}\)/);
  assert.match(source, /catch\{await registration\.showNotification\(title,opts\)\}/);
  assert.match(source, /searchParams\.set\('notification','group'\)/);
  assert.match(source, /searchParams\.set\('action','reply'\)/);
});

test('plain browser direct-message notifications route their click to Quick Reply', async () => {
  const calls = [];
  const fakeWindow = { packPhoneLabPreview: false, Notification: FakeNotification, focus() { calls.push('focus'); } };
  function FakeNotification(title, options) {
    this.title = title;
    this.options = options;
    this.close = () => calls.push('close');
    FakeNotification.last = this;
  }
  FakeNotification.permission = 'granted';
  const hubSource = read('hub.js');
  const start = hubSource.indexOf('async function hubNotify');
  const end = hubSource.indexOf('function hubPresence', start);
  const functionSource = hubSource.slice(start, end).trim();
  const context = {
    window: fakeWindow,
    Notification: FakeNotification,
    document: { hidden: true },
    user: { id: 'me' },
    hubGeneration: 4,
    hubPrefs: { desktop: true },
    hubWorker: null,
    contacts: [],
    chPushActive: false,
    chPushOff: () => false,
    chPushPreview: () => false,
    db: { storage: { from: () => ({ createSignedUrl: async () => ({ error: true }) }) } },
    location: { href: 'https://thepack-app.github.io/', search: '' },
    history: { state: null, replaceState(_state, _title, href) {
      context.location.href = href;
      context.location.search = new URL(href).search;
    }},
    URL,
    packRouteDirect: async () => calls.push('route')
  };
  vm.createContext(context);
  vm.runInContext(functionSource + ';globalThis.runNotify=hubNotify;', context);
  await context.runNotify('A new message', 'Hello', 'message-' + uuid, 'sender');
  const notification = FakeNotification.last;
  assert.ok(notification);
  notification.onclick();
  assert.deepEqual(calls, ['focus', 'close', 'route']);
  const params = new URL(context.location.href).searchParams;
  assert.equal(params.get('notification'), 'message');
  assert.equal(params.get('source'), uuid);
  assert.equal(params.get('action'), 'reply');
  assert.ok(calls.includes('route'));
});
