// Browser-only smoke checks with a simulated account; no Supabase or real user traffic.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const root = path.resolve(__dirname,'..');
const type = {'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const fixture = fs.readFileSync(path.join(root,'index.html'),'utf8')
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
  .replace('</body>',`<script>
    let user={id:'horizon-smoke'},profile={display_name:'Test account'},call=null,peer=null,contacts=[],unread=new Map(),hubPrefs={};
    let fixtureProfile={nickname:'Fixture profile',bio:'Example biography',status:'Available',badge:'⭐',banner:'forest'};
    let db={auth:{getUser:async()=>({data:{user:{id:user.id}}})},from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:fixtureProfile})})}),update:data=>({eq:()=>({select:()=>({single:async()=>({data:{... (fixtureProfile={...data}),user_id:user.id}})})})})})};
    function renderContacts(){}
    function initials(name){return name.split(' ').map(part=>part[0]).join('')}
    function photoAvatar(){}
    function hubPresence(){return {cls:'off'}}
    function packPreviewText(message){return message.body}
    function safe(fn){return (...args)=>fn(...args)}
    function selectPeer(contact){document.documentElement.dataset.previewContact=contact.id}
    function notice(message){document.documentElement.dataset.testNotice=message}
    function packWorkspaceClose(){const f=document.getElementById('packWorkspaceFrame');document.getElementById('packWorkspace').hidden=true;f.removeAttribute('src')}
    document.getElementById('packWorkspaceClose').onclick=packWorkspaceClose;
    for(const id of ['auth','packBoot','auroraMaintenance','adminLink']){const e=document.getElementById(id);if(e)e.hidden=true}
    document.getElementById('app').hidden=false;
    document.querySelectorAll('[data-bond-access]').forEach(e=>e.hidden=true);
  </script><script src="pack-surface151.js"></script><script src="pack-nextgen.js"></script><script src="pack-harbor-workspace.js"></script><script src="aurora-ui.js"></script><script src="genesis-community.js"></script><script src="genesis-profile.js"></script><script src="genesis-profile-privacy.js"></script></body>`);
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/'){res.writeHead(200,{'Content-Type':type['.html']});return res.end(fixture)}
  if(url.searchParams.get('embedded')==='1'&&['/groups.html','/den.html','/arena.html'].includes(url.pathname)){res.writeHead(200,{'Content-Type':'text/html'});return res.end('<!doctype html><title>Isolated workspace fixture</title><main>Workspace fixture</main>')}
  const file=path.resolve(root,'.'+url.pathname);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
  res.writeHead(200,{'Content-Type':type[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
});
(async()=>{
 let browser;
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,...(process.env.PACK_TEST_CHROMIUM?{executablePath:process.env.PACK_TEST_CHROMIUM,args:['--single-process','--no-zygote']}: {})});
  const context=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
  await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/');
  await page.locator('#genesisWelcome').waitFor();
  await page.evaluate(()=>{ngOwner=user.id;ngPrefs=ngDefaults();ngDrawTabs()});
  assert.equal(await page.locator('#ngTabs button').count(),4);
  await page.locator('#genesisFolderFilter').selectOption('archived');
  assert.equal(await page.evaluate(()=>ngFilter),'archived');
  await page.locator('#ngTabs button').filter({hasText:/^All$/}).click();
  assert.equal(await page.evaluate(()=>ngFilter),'all');
  await page.evaluate(()=>{
    contacts=[{id:'pending',display_name:'Draft Contact'},{id:'unread',display_name:'Unread Contact'},{id:'archive',display_name:'Archived Contact'}];
    ngPrefs.drafts={pending:'A saved thought',archive:'Archived draft'};
    ngPrefs.folders={archive:'Archived'};
    ngRecent.set('unread',{sender:'unread',body:'Latest preview',created_at:new Date().toISOString()});
    unread.set('unread',2);
    ngRenderSummary();
  });
  assert.deepEqual(await page.locator('#genesisResumeList button strong').allTextContents(),['Unread Contact','Draft Contact']);
  await page.getByRole('button',{name:'Drafts',exact:true}).first().click();
  assert.deepEqual(await page.evaluate(()=>ngFilterContacts(contacts).map(contact=>contact.id)),['archive','pending']);
  await page.locator('#genesisResumeList button').filter({hasText:'Draft Contact'}).click();
  assert.equal(await page.locator('html').getAttribute('data-preview-contact'),'pending');
  await page.evaluate(()=>{contacts=[];ngPrefs=ngDefaults();unread.clear();ngRecent.clear();ngRenderSummary();ngSetFilter('all')});
  assert.equal(await page.locator('#app').evaluate(e=>e.classList.contains('auroraHome')),false);
  await page.locator('#sameRoomDockSettings').click();
  await page.locator('#genesisIntroOpen').click();
  await page.locator('#genesisGuide[open]').waitFor();
  await page.locator('#genesisGuideDone').click();
  assert.equal(await page.locator('#genesisIntroBanner').isVisible(),false);
  await page.locator('#genesisGroupsBtn').evaluate(e=>e.click());
  await page.locator('#genesisCommunity[open]').waitFor();
  await page.locator('#genesisCommunityPreviewOpen').click();
  await page.locator('#genesisServers[open]').waitFor();
  await page.locator('#genesisServersContent button').filter({hasText:'Genesis community'}).click();
  await page.locator('#genesisServersContent').getByText('Your role: owner').waitFor();
  await page.getByLabel('Simulated account').selectOption('demo-guest');
  await page.locator('#genesisServersContent button').filter({hasText:'Genesis community'}).click();
  await page.getByRole('button',{name:'Accept invitation',exact:true}).click();
  await page.locator('#genesisServersContent').getByText('Your role: member').waitFor();
  assert.equal(await page.locator('#genesisServersContent button').filter({hasText:'private-team'}).count(),0);
  await page.getByLabel('Channel message').fill('Fixture message');
  await page.getByRole('button',{name:'Send demo message',exact:true}).click();
  await page.locator('#genesisServersContent').getByText('Fixture message',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Report message',exact:true}).first().click();
  await page.locator('#genesisServersContent').getByText('My reports',{exact:true}).click();
  await page.locator('#genesisServersContent').getByText('harassment · open',{exact:true}).waitFor();
  await page.locator('#genesisServersClose').click();
  await page.locator('#genesisGroupsBtn').evaluate(e=>e.click());
  await page.locator('#genesisCommunityGroups').click();
  await page.locator('#packWorkspace').waitFor();
  assert.match(await page.locator('#packWorkspaceFrame').getAttribute('src'),/groups\.html\?embedded=1/);
  const frame = page.locator('#packWorkspaceFrame');
  const workspacePolicy = (await frame.getAttribute('allow')).split(';').map(value=>value.trim()).filter(Boolean).sort();
  assert.deepEqual(workspacePolicy, ["camera 'self'", "display-capture 'self'", "geolocation 'none'", "microphone 'self'"]);
  await page.frameLocator('#packWorkspaceFrame').getByText('Workspace fixture').waitFor();
  const permissions = await page.frameLocator('#packWorkspaceFrame').locator('html').evaluate(html=>{
    const doc = html.ownerDocument;
    const policy = doc.permissionsPolicy || doc.featurePolicy;
    return ['camera','microphone','display-capture','geolocation'].map(feature=>policy?.allowsFeature(feature));
  });
  assert.deepEqual(permissions,[true,true,true,false]);
  await page.locator('#packWorkspaceClose').click();
  await page.locator('#packWorkspace').waitFor({state:'hidden'});
  await page.locator('#genesisCallsBtn').evaluate(e=>e.click());
  await page.locator('#genesisConnect[open]').waitFor();
  assert.match(await page.locator('#genesisCallContacts').innerText(),/Add friends/);
  await page.locator('#genesisConnectClose').click();
  await page.locator('#genesisEntertainmentBtn').evaluate(e=>e.click());
  await page.locator('#genesisEntertainment[open]').waitFor();
  assert.equal(await page.locator('#genesisEntertainmentGrid button').count(),6);
  await page.locator('#genesisEntertainmentClose').click();
  await page.locator('#sameRoomDockApps').click();
  await page.locator('#auroraLauncher[open]').waitFor();
  assert.equal(await page.locator('#auroraLauncher').evaluate(e=>e.matches(':modal')),false);
  const dock=await page.locator('#auroraLauncher').boundingBox(),main=await page.locator('#app>main').boundingBox();
  assert(dock&&main&&dock.x>=main.x+main.width-1&&dock.x+dock.width<1280,'Desktop Tools occupy the right grid column without covering chat');
  await page.locator('#sameRoomChatTab').click();
  await page.getByText('Open a conversation to see its tools.',{exact:true}).waitFor();
  await page.locator('#sameRoomAppsTab').click();
  assert.equal(await page.locator('#welcome .ngWelcomeStats').isVisible(),false);
  assert.equal(await page.locator('#auroraApps .sameRoomToolRow').count(),5);
  assert.equal(await page.locator('#auroraApps .sameRoomCategories button').count(),0);assert.deepEqual(await page.locator('#auroraAppGroup option').allTextContents(),['All tools','Communication','Explore','Account & system']);
  await page.locator('#auroraShowHidden').check();
  assert.equal(await page.locator('#auroraApps .horizonIcon svg').count(),35);
  assert.equal(await page.locator('#auroraApps button').filter({hasText:'Administration'}).count(),0);
  assert.equal(await page.locator('#auroraApps button').filter({hasText:'Private Space'}).count(),0);
  await page.locator('#auroraAppSearch').fill('moonlight feed');
  assert.equal(await page.locator('#auroraApps button').count(),1);
  assert.match(await page.locator('#auroraApps button').innerText(),/Community Feed/);
  await page.locator('#auroraAppSearch').fill('no such tool');
  assert.match(await page.locator('#auroraApps').innerText(),/No matching apps/);
  await page.locator('#auroraLauncherClose').click();
  await page.locator('#sameRoomDockApps[aria-expanded=false]').waitFor();
  assert.equal(await page.locator('#sameRoomDockApps').getAttribute('aria-expanded'),'false');
  await page.locator('#sameRoomDockSettings').click();
  await page.locator('#sameRoomMobileAccount').waitFor();
  await page.locator('#sameRoomSettingsLinks').getByRole('button',{name:/^Appearance System$/}).click();
  await page.locator('#horizonPerformance').selectOption('lite');
  assert.equal(await page.locator('html').getAttribute('data-pack-performance'),'lite');
  await page.locator('#auroraTone').selectOption('light');
  assert.equal(await page.locator('html').getAttribute('data-pack-tone'),'light');
  assert.equal(await page.locator('#genesisTheme option').count(),10);
  await page.locator('#genesisExperience').selectOption('community');
  await page.locator('#genesisApplyPreset').click();
  assert.deepEqual(await page.locator('.packMobileNav button').evaluateAll(es=>es.map(e=>e.dataset.genesisDestination)),['chats','groups','notifications','apps','profile']);
  await page.locator('#genesisExperience').selectOption('personal');
  await page.locator('#genesisApplyPreset').click();
  for(const id of ['genesis','porcelain','cobalt','amethyst','titanium','ocean','forest','sunset','obsidian','cloud']){
    await page.locator('#genesisTheme').selectOption(id);
    assert.equal(await page.locator('html').getAttribute('data-genesis-theme'),id);
  }
  await page.locator('#genesisMessageStyle').selectOption('compact');
  assert.equal(await page.locator('html').getAttribute('data-genesis-message-style'),'compact');
  await page.locator('#genesisNavEditor').evaluate(e=>e.closest('details').open=true);
  await page.getByLabel('Navigation position 3').selectOption('notifications');
  assert.deepEqual(await page.locator('.packMobileNav button').evaluateAll(es=>es.map(e=>e.dataset.genesisDestination)),['chats','calls','notifications','apps','profile']);
  await page.locator('#auroraThemeClose').click();
  await page.reload();
  await page.locator('#genesisWelcome').waitFor();
  assert.equal(await page.locator('html').getAttribute('data-pack-performance'),'lite');
  assert.equal(await page.locator('html').getAttribute('data-pack-tone'),'light');
  assert.equal(await page.locator('html').getAttribute('data-genesis-theme'),'cloud');
  assert.equal(await page.locator('html').getAttribute('data-genesis-message-style'),'compact');
  assert.equal(await page.locator('.packMobileNav button').nth(2).getAttribute('data-genesis-destination'),'notifications');
  await page.setViewportSize({width:390,height:844});
  await page.locator('.packMobileNav button[data-genesis-destination=profile]').click();
  await page.locator('#genesisProfileName').getByText('Fixture profile',{exact:true}).waitFor();
  await page.locator('#genesisProfileDetails').click();
  await page.locator('#genesisProfileNick').fill('Updated profile');
  await page.locator('#genesisProfileBannerEdit').selectOption('night');
  await page.locator('#genesisProfileSave').click();
  await page.locator('#genesisProfileStatus').getByText('Profile saved.',{exact:true}).waitFor();
  assert.equal(await page.locator('#genesisProfileName').innerText(),'Updated profile');
  assert.equal(await page.locator('#genesisProfile .genesisProfileBanner').getAttribute('data-banner'),'night');
  await page.locator('#genesisPrivatePreview').click();
  await page.getByLabel('Interests',{exact:true}).fill('Fixture interest');
  await page.getByRole('button',{name:'Save Interests',exact:true}).click();
  await page.getByRole('button',{name:'Share Interests',exact:true}).click();
  await page.getByRole('button',{name:'Revoke Interests from Jordan',exact:true}).waitFor();
  await page.getByLabel('Privacy demo account').selectOption('demo-b');
  await page.getByLabel('Profile to view').selectOption('demo-a');
  await page.locator('#genesisPrivateContent').getByText('Fixture interest',{exact:true}).waitFor();
  await page.getByLabel('Privacy demo account').selectOption('demo-c');
  await page.getByLabel('Profile to view').selectOption('demo-a');
  await page.locator('#genesisPrivateContent').getByText('No private fields shared with you.',{exact:true}).waitFor();
  await page.locator('#genesisPrivateClose').click();
  await page.locator('#auroraMobileApps').evaluate(e=>e.click());
  await page.locator('#auroraLauncher[open]').waitFor();
  assert.equal(await page.locator('#auroraMobileApps svg').count(),1);
  assert.equal(await page.locator('#auroraLauncher').evaluate(e=>e.matches(':modal')),true);
  await page.locator('#auroraLauncherClose').click();
  await page.evaluate(()=>{document.getElementById('app').classList.add('chatOpen');document.getElementById('welcome').hidden=true;document.getElementById('chat').hidden=false});
  await page.locator('#sameRoomMobileApps').click();
  await page.locator('#sameRoomChatTab').click();
  assert.equal(await page.locator('#genesisChatTools').isVisible(),true);
  await page.locator('#sameRoomSettingsTab').click();
  await page.locator('#sameRoomMobileAccount').waitFor();
  await page.locator('#auroraLauncherClose').click();
  await page.locator('#genesisComposerMore').click();
  assert.equal(await page.locator('#genesisComposerMore').getAttribute('aria-expanded'),'true');
  await page.locator('#gifOpen').waitFor();
  await page.locator('#genesisComposerMore').click();
  await page.locator('#message').fill('Example draft');
  assert.equal(await page.locator('#messageForm').getAttribute('data-typing'),'true');
  assert.equal(await page.locator('#voiceNote').isVisible(),false);
  assert.deepEqual(errors,[]);
  const signedOut = await browser.newContext({serviceWorkers:'block'});
  try {
   await signedOut.route('**/*',route=>{
    const url = new URL(route.request().url());
    if (url.hostname==='cdn.jsdelivr.net' && /\/supabase-js@[^/]+\/dist\/umd\/supabase\.js$/.test(url.pathname)) {
      return route.fulfill({contentType:type['.js'],body:'window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null}}),getUser:async()=>({data:{user:null}}),onAuthStateChange(){}}})};'});
    }
    if (url.origin!==origin) return route.abort();
    if (url.pathname==='/config.js') return route.fulfill({contentType:type['.js'],body:'window.CONNECTHUB={url:location.origin,key:"fixture",iceServers:[]};'});
    if (url.pathname==='/rest/v1/rpc/pack_aurora_status') return route.fulfill({json:{locked:false}});
    return route.continue();
   });
   const gate = await signedOut.newPage();
   for (const [width,height] of [[1280,800],[390,844],[844,390]]) {
    await gate.setViewportSize({width,height});
    await gate.goto(origin+'/index.html');
    await gate.locator('#email').waitFor();
    assert.equal(await gate.locator('#email').evaluate(el=>el.getBoundingClientRect().right<=window.innerWidth),true,'Sign-in email input is horizontally reachable');
    assert.equal(await gate.locator('#packYayuReverseToggle').evaluate(el=>el.hidden&&el.disabled),true,'Reverse replies are hidden when signed out');
    for (const name of ['arena','fun','notifications','studio']) {
     await gate.goto(origin+'/'+name+'.html');
     const signIn = gate.locator('.packGateSignIn');
     await signIn.waitFor();
     assert.equal(await signIn.getAttribute('href'),'index.html');
     assert.ok(await signIn.evaluate(el=>getComputedStyle(el).textDecorationLine.includes('underline')));
     assert.equal(await signIn.evaluate(el=>{const rect=el.getBoundingClientRect();return rect.left>=0&&rect.right<=window.innerWidth;}),true,'Sign-in link is horizontally reachable');
    }
    console.log('Rendered sign-in and four app gates at '+width+'x'+height);
   }
   await gate.setViewportSize({width:390,height:844});
   await gate.goto(origin+'/index.html');
   await gate.locator('#email').waitFor();
   await gate.evaluate(async ()=>{
    user={id:'fixture-owner'};
    profile={display_name:'Fixture owner'};
    peer={id:'fixture-partner'};
    contacts=[peer,{id:'fixture-other'}];
    window.__replyFixture={forward:true,reverse:false,writes:[]};
    db={rpc:async (name,payload)=>{
      const f=window.__replyFixture;
      if(name==='pack_dev_snapshot151')return {data:{database:{},accounts:{},hourly:[]}};
      if(name==='pack_bond_access')return {data:true};
      if(name==='pack_bond_peer')return {data:'fixture-partner'};
      if(name==='pack_yayu_settings'||name==='pack_yayu_reverse_settings'){
        const direction=name==='pack_yayu_settings'?'forward':'reverse';
        if(payload){f.writes.push([direction,payload.p_enabled]);f[direction]=payload.p_enabled;}
        return {data:f[direction]};
      }
      throw Error('Unexpected fixture request '+name);
    }};
    await packOwnerFunInit(false);
    if(!document.getElementById('packYayuReverseToggle').hidden)throw Error('Ordinary accounts must not see the reverse setting');
    await packOwnerFunInit(true);
    for(const id of ['auth','auroraMaintenance','packBoot','welcome']){const el=document.getElementById(id);if(el)el.hidden=true;}
    document.getElementById('app').hidden=false;
    document.getElementById('app').classList.add('chatOpen');
    document.getElementById('chat').hidden=false;
    document.getElementById('genesisChatTools').open=true;
    if(window.auroraStart)window.auroraStart();
   });
   await gate.locator('#sameRoomMobileApps').click();
   await gate.locator('#sameRoomChatTab').click();
   const reverse=gate.locator('#packYayuReverseToggle'),forward=gate.locator('#packYayuToggle');
   await reverse.waitFor();
   assert.equal(await reverse.getAttribute('aria-pressed'),'false');
   assert.equal(await forward.getAttribute('aria-pressed'),'true');
   assert.equal(await reverse.evaluate(el=>{const b=el.getBoundingClientRect();return el.closest('#genesisChatTools')?.open&&b.left>=0&&b.right<=innerWidth}),true);
   gate.once('dialog',dialog=>dialog.dismiss());
   await reverse.click();
   assert.deepEqual(await gate.evaluate(()=>window.__replyFixture.writes),[]);
   gate.once('dialog',dialog=>dialog.accept());
   await reverse.click();
   await gate.waitForFunction(()=>document.getElementById('packYayuReverseToggle').getAttribute('aria-pressed')==='true');
   assert.equal(await forward.getAttribute('aria-pressed'),'true');
   await reverse.click();
   await gate.waitForFunction(()=>document.getElementById('packYayuReverseToggle').getAttribute('aria-pressed')==='false');
   assert.deepEqual(await gate.evaluate(()=>window.__replyFixture.writes),[['reverse',true],['reverse',false]]);
   await gate.evaluate(()=>{peer=contacts[1];packOwnerFunPaint();});
   assert.equal(await reverse.evaluate(el=>el.hidden&&el.disabled),true);
   await gate.evaluate(()=>{user=null;packOwnerFunReset();});
   assert.equal(await reverse.evaluate(el=>el.hidden&&el.disabled),true);
   console.log('Owner reverse auto-reply: signed-out and ordinary-account hidden; phone toggle, consent, independent settings and contact scope passed.');
  } finally { await signedOut.close().catch(e=>{if(!process.env.PACK_TEST_CHROMIUM) throw e}); }
  console.log('Browser smoke passed: communication-first start, ten themes, message style, navigation persistence, composer, scoped iframe permissions, launcher and signed-out routes.');
  await context.close();
 } finally {if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1});
