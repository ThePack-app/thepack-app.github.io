const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.png': 'image/png',
};
const firstMessage = {
  id: 'message-1',
  sender: 'jordan',
  recipient: 'alex',
  body: 'Welcome! 😀 ❤️ ⭐',
  created_at: '2025-01-01T00:00:00Z',
  read_at: '2025-01-01T00:00:01Z',
};
const contacts = [{ id: 'jordan', display_name: 'Jordan', last_seen: new Date().toISOString() }];

async function checkConsole(browser, base, brokenEmoji) {
  const origin = new URL(base).origin;
  const prefix = new URL(base).pathname;
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (PlayStation 4 12.50) AppleWebKit/537.73 (KHTML, like Gecko)',
    viewport: { width: 1280, height: 720 },
    serviceWorkers: 'block',
  });
  const messages = [firstMessage];
  let reaction;
  const live={enabled:false,autoplay:false};
  const api = {
    '/auth/v1/token': { access_token: 'fixture', refresh_token: 'fixture', expires_in: 3600, user: { id: 'alex' } },
    '/rest/v1/rpc/pack_aurora_status': { locked: false },
    '/rest/v1/ch_accounts': [{ id: 'alex', active: true, role: 'member' }],
    '/rest/v1/ch_profiles': [{ id: 'alex', display_name: 'Alex' }],
    '/rest/v1/rpc/pack_contact_hub393': { contacts, direct: { jordan: 2 }, groups: {}, favorites: ['jordan'] },
    '/rest/v1/rpc/pack_friend50': { contacts: [] },
    '/rest/v1/rpc/pack_console_call39': { online: true, enabled: true, phase: 'idle' },
  };
  await context.addInitScript(() => {
    window.fetch = undefined;
    window.RTCPeerConnection = undefined;
    window.webkitRTCPeerConnection = undefined;
    window.HTMLDialogElement.prototype.showModal = undefined;
    localStorage.setItem('pack-install-guide-v1', 'yes');
  });
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin && url.pathname.startsWith(prefix)) {
      const filename = url.pathname.slice(prefix.length) || 'index.html';
      if (brokenEmoji && filename === 'console-assets/emoji/1f600.png') return route.abort();
      const type = contentTypes[path.extname(filename)];
      if (!type) return route.abort();
      const body = await fs.readFile(path.join(root, filename)).catch(() => null);
      return body ? route.fulfill({ contentType: type, body }) : route.fulfill({ status: 404 });
    }
    if (url.origin !== 'https://fcefqdjjhmkwmavtrbop.supabase.co') return route.abort();
    const headers = { 'access-control-allow-origin': origin };
    if (request.method() === 'OPTIONS') {
      headers['access-control-allow-methods'] = 'GET, POST, PATCH, DELETE, OPTIONS';
      headers['access-control-allow-headers'] = 'authorization, apikey, content-type, prefer';
      return route.fulfill({ status: 204, headers });
    }
    let result = api[url.pathname] || [];
    if (url.pathname === '/rest/v1/rpc/pack_live_event') {
      assert.equal(request.headers().authorization, 'Bearer fixture');
      const d=request.postDataJSON();
      if(d.p_action==='preference'){live.enabled=d.p_enabled;if(!live.enabled)live.autoplay=false;}
      if(d.p_action==='autoplay'&&live.enabled)live.autoplay=d.p_enabled;
      result={...live,owner:false};
    }
    if (url.pathname === '/rest/v1/ch_messages') {
      if (request.method() === 'POST') {
        messages.unshift({ ...firstMessage, ...request.postDataJSON(), id: 'message-2', sender: 'alex' });
      }
      result = messages;
    }
    if (url.pathname === '/rest/v1/ch_reactions') {
      if (request.method() === 'POST') reaction = request.postDataJSON();
      result = reaction ? [reaction] : [];
    }
    return route.fulfill({ headers, json: result });
  });

  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + '?from=bookmark#top');
    await page.waitForURL(base + 'console.html?from=bookmark#top');
    await page.locator('#auroraMaintenance').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('#device').textContent(), 'PlayStation 4');

    await page.getByRole('button', { name: 'Bookmark guide' }).click();
    await page.locator('#packInstallGuide[open]').waitFor();
    await page.getByRole('button', { name: 'Skip for now' }).click();
    await page.locator('#packInstallGuide').waitFor({ state: 'hidden' });
    await page.locator('#loginForm').getByLabel('Username', { exact: true }).fill('alex');
    await page.getByLabel('Password', { exact: true }).fill('test-password');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    const home = page.getByRole('button', { name: 'Home', exact: true });
    await page.waitForFunction(() => document.querySelector('[data-page=home]').getAttribute('aria-current') === 'page');
    assert.equal(await page.locator('#directUnread').textContent(), '2');

    await page.getByRole('button',{name:'Settings / PIN'}).click();
    await page.getByRole('button',{name:'Receive Live Events: Off'}).click();
    await page.getByRole('button',{name:'Autoplay Live Events: Off'}).click();
    await page.getByRole('button',{name:'Autoplay Live Events: On'}).waitFor();
    assert.deepEqual(live,{enabled:true,autoplay:true});
    await home.click();


    await home.focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-page')), 'direct');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: /Jordan/ }).click();
    const original = page.locator('#messages .bubble').first();
    await original.waitFor();
    await page.waitForFunction(() => Array.prototype.every.call(
      document.querySelectorAll('#messages .emojiimg'), image => image.complete && image.naturalWidth === 72));
    assert.deepEqual(await original.locator(':scope > div:first-of-type .emojiimg').evaluateAll(images => images.map(image => image.alt)),
      brokenEmoji ? ['Red heart', 'Star'] : ['Smile', 'Red heart', 'Star']);
    if (brokenEmoji) await original.getByText('[Smile]', { exact: true }).waitFor();

    await page.getByRole('button', { name: 'Emoji keyboard' }).click();
    const picker = page.locator('#composer .emoji-picker');
    assert.equal(await picker.getByRole('button').count(), 33);
    await page.waitForFunction(() => Array.prototype.every.call(
      document.querySelectorAll('#composer .emojiimg'), image => image.complete && image.naturalWidth === 72));
    await picker.getByRole('button', { name: 'Green heart', exact: true }).click();
    assert.equal(await page.locator('#message').inputValue(), '💚');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('#status').textContent === 'Message sent');
    assert.equal(messages[0].body, '💚');

    await page.locator('#message').fill('x 👩‍💻 🇺🇸 y');
    assert.match(await page.locator('#draftPreview').textContent(), /x \[Emoji\] \[Emoji\] y/);
    await original.getByRole('button', { name: 'React', exact: true }).click();
    await original.getByRole('button', { name: 'Thumbs up', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('#messages .actions img[alt="Thumbs up"]'));
    assert.equal(reaction.emoji, '👍');

    const iconResponse = page.waitForResponse(response => response.url() === base + 'console-assets/navigation.png');
    await page.goto(base + 'console-check.html');
    assert.equal((await iconResponse).status(), 200);
    await page.getByRole('row').filter({ hasText: 'Pack PNG iconsAvailable' }).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    await checkConsole(browser, 'https://thepack-app.github.io/', false);
    await checkConsole(browser, 'https://wyattggg2009.github.io/connecthub/', true);
    console.log('Console smoke passed on both hosting paths: PS4 redirect, legacy API fallback, focus, PNGs, chat and reactions.');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
