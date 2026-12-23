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

test('a direct-message Reply notification opens the authenticated composer', async () => {
  const f = makeContext('?notification=message&source=' + uuid + '&action=reply');
  const contact = { id: 'contact-id', display_name: 'Test contact' };
  let focused = false;
  const dialog = { open: false, close() {}, showModal() {} };
  const messageInput = { focus() { focused = true; } };
  f.elements.set('notificationActionDialog', dialog);
  f.elements.set('message', messageInput);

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
  assert.equal(focused, true);
  assert.equal(f.classes.has('packQuickReplyMode'), true);
  assert.equal(f.appended[0].textContent, 'Full Pack');
});
