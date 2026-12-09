const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
(async()=>{
const mod=(await import('@sparticuz/chromium')).default;
const browser=await chromium.launch({executablePath:await mod.executablePath(),args:mod.args,headless:true});
const root=process.cwd()+'/';
const html=readFileSync(root+'index.html','utf8');
assert.match(html,/pack-live-events\.js\?v=account-sync1.*app\.js\?v=live-events1/);
assert.match(readFileSync(root+'app.js','utf8'),/PackLiveEvents\?\.start\(\{client:db/);
for(const [name,width,height,owner,reduced,auto] of [['Chromebook',1366,768,true,false],['phone',360,740,false,true],['phone landscape',667,375,false,false],['autoplay phone',375,750,false,true,true],['autoplay Chromebook',1366,768,false,false,true]]){
 const page=await browser.newPage({viewport:{width,height},reducedMotion:reduced?'reduce':'no-preference'});
 page.setDefaultTimeout(5000);
 await page.route('**/*',route=> {
   const u=new URL(route.request().url()), path=u.pathname.split('/').pop();
   if(u.hostname!=='pack.test')return route.abort();
   if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,(s)=>/src="(?:pack-live-events\.js|aurora-ui\.js)\?/.test(s)?s:'')});
   if(/^[\w.-]+\.(css|js|png|svg)$/.test(path)){try {return route.fulfill({path:root+path});}catch{}}
   return route.fulfill({status:404});
 });
 await page.goto('https://pack.test/');
 await page.evaluate(async({owner,auto})=>{
  window.user={id:'fixture'};window.profile={display_name:'Test user'};
  for(const id of ['packBoot','auth','profileSetup','auroraMaintenance']) document.getElementById(id).hidden=true;
  document.getElementById('app').hidden=false;
  window.auroraStart();
  const hit=()=>({id:'synthetic-event',theme:auto?'spider':'glitch',sender_name:'Friend <b>not markup</b>',message:'<img src=x onerror=alert(1)> Read this!',expires_at:new Date(Date.now()+10000).toISOString()});
  window.calls=[];let enabled=false,autoplay=false,used=false;
  const client={async rpc(_fn,args){
    window.calls.push(args);
    if(args.p_action==='status')return{data:{owner,enabled,autoplay}};
    if(args.p_action==='preference'){enabled=args.p_enabled;return{data:{enabled,autoplay}};}
    if(args.p_action==='autoplay'){autoplay=args.p_enabled;return{data:{enabled,autoplay}};}
    if(args.p_action==='feed')return{data:{enabled,autoplay,events:enabled&&!used?[hit()]:[]}};
    if(args.p_action==='claim'){if(!autoplay||used)return{data:null};used=true;return{data:hit()};}
    if(args.p_action==='dismiss'){used=true;return{data:{}};}
    if(args.p_action==='send')return{data:{sent:1}};
    throw new Error();
  }};
  await window.PackLiveEvents.start({client,contacts:()=>[{id:'synthetic-contact',name:'Test contact'}],busy:()=>!document.getElementById('callPanel').hidden});
 },{owner,auto});
 await page.locator('.packAccountMenu summary').click();
 if(width>720) await page.locator('#auroraApps').getByRole('button',{name:'Live Events'}).click();
 else await page.locator('#packLiveEvents').click();
 if(owner){
   await page.getByLabel('Test contact').check();
   await page.getByLabel('Theme',{exact:true}).selectOption('glitch');
   await page.getByLabel('Your message').fill('I love you');
   await page.getByText('Preview on my screen').click();
   await page.getByRole('heading',{name:'Glitch Break'}).waitFor();
   const stage=page.locator('.pack-live-stage');
   assert.equal(await stage.isVisible(),true);
   assert.equal(await stage.getAttribute('aria-hidden'),'true');
   assert.match(await stage.textContent(),/LIVE EVENT · SIMULATION/);
   assert.equal(await page.getByRole('button',{name:'Skip intro'}).isVisible(),true);
   assert.equal(await page.locator('.pack-stage-side').evaluate(el=>getComputedStyle(el).animationName),'packStageDrop');
   assert.equal(await page.locator('.pack-stage-line').last().evaluate(el=>getComputedStyle(el).animationName),'packStageDrop');
   if(process.env.PACK_SCREENSHOTS)await page.locator('.pack-live-reveal').screenshot({path:process.env.PACK_SCREENSHOTS+'/stage-open.png'});
   await page.waitForFunction(()=> Number(getComputedStyle(document.querySelector('.pack-stage-side')).opacity)===0);
   assert.equal(await stage.isVisible(),true);
   await stage.waitFor({state:'hidden'});
   await page.getByRole('button',{name:'Skip intro'}).waitFor({state:'hidden'});
   assert.equal(await page.locator('#packLiveRevealText').textContent(),'I love you');
   assert.equal(await page.locator('.pack-live-surprise').isVisible(),true);
   assert.equal(await page.locator('.pack-live-burst .pack-live-piece:visible').count(),22);
   assert.equal(await page.locator('.pack-live-spider').isVisible(),false);
   await page.locator('.pack-live-card').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
   assert.ok(await page.locator('.pack-live-card').evaluate(el=>getComputedStyle(el).backgroundColor==='rgb(255, 243, 234)'));
   assert.equal(await page.locator('#packLiveRevealText').evaluate(el=>getComputedStyle(el).color),'rgb(49, 23, 64)');
   assert.equal(await page.locator('#packLiveBy').evaluate(el=>getComputedStyle(el).color),'rgb(102, 61, 101)');
   if(process.env.PACK_SCREENSHOTS)await page.locator('.pack-live-reveal').screenshot({path:process.env.PACK_SCREENSHOTS+'/fun-preview.png'});
   assert.equal(await page.evaluate(()=>calls.some(a=>a.p_action==='send')),false);
   await page.getByRole('button',{name:'Close reveal'}).click();
   await page.getByText('Preview on my screen').click();
   await stage.waitFor();
   await page.getByRole('button',{name:'Skip intro'}).click();
   await stage.waitFor({state:'hidden'});
   assert.equal(await page.locator('#packLiveRevealText').isVisible(),true);
   assert.equal(await page.getByRole('button',{name:'Close reveal'}).evaluate(el=>document.activeElement===el),true);
   await page.getByRole('button',{name:'Close reveal'}).click();
   await page.getByRole('button',{name:'Send event'}).click();
   await page.getByText('Sent 1 of 1 invitations.').waitFor();
   const send=await page.evaluate(()=>calls.find(a=>a.p_action==='send'));
   assert.equal(send.p_theme,'glitch');assert.deepEqual(send.p_targets,['synthetic-contact']);
 }else{
   assert.equal(await page.locator('#packLiveForm').isVisible(),false);
   await page.getByLabel('Receive Live Event invitations').check();
   assert.equal(await page.getByLabel('Autoplay Live Events').isChecked(),false);
   if(auto){
     await page.getByLabel('Autoplay Live Events').check();
     await page.getByText('Autoplay is on.').waitFor();
   }
   if(auto && !reduced){
     await page.evaluate(()=>document.getElementById('callPanel').hidden=false);
     await page.locator('.pack-live-dialog').waitFor({state:'hidden'});
     assert.equal(await page.locator('.pack-live-reveal').isVisible(),false);
     assert.equal(await page.evaluate(()=>calls.some(a=>a.p_action==='claim')),false);
     await page.evaluate(()=>document.getElementById('callPanel').hidden=true);
   }else await page.getByRole('button',{name:'Done'}).click();
   if(auto){
     const reveal=page.locator('.pack-live-reveal');
     await reveal.waitFor({timeout:10000});
     assert.equal(await reveal.getAttribute('data-theme'),'spider');
     assert.equal(await page.locator('.pack-live-spider').isVisible(),true);
     assert.equal(await page.locator('.pack-live-surprise').isVisible(),false);
     assert.equal(await page.locator('.pack-live-stage').isVisible(),false);
     assert.match(await page.locator('#packLiveRevealText').textContent(),/Read this/);
     assert.equal(await page.getByRole('button',{name:'Play reveal'}).isVisible(),false);
     assert.equal(await page.evaluate(()=>calls.filter(a=>a.p_action==='claim').length),1);
     if(reduced)assert.equal(await page.locator('.pack-live-spider').evaluate(el=>getComputedStyle(el).animationName),'none');
     await page.keyboard.press('Escape');
     await reveal.waitFor({state:'hidden'});
   } else {
   await page.getByRole('button',{name:'Play reveal'}).waitFor();
   assert.equal(await page.locator('.pack-live-reveal').isVisible(),false);
   await page.getByRole('button',{name:'Play reveal'}).click();
   const panel=page.locator('.pack-live-reveal');
   await panel.waitFor();
   const b=await panel.boundingBox(), c=await page.locator('#packLiveRevealClose').boundingBox();
   assert.ok(b.x>=0 && b.y>=0 && b.x+b.width<=width+1 && b.y+b.height<=height+1);
   assert.ok(c.x>=0 && c.y>=0 && c.x+c.width<=width+1 && c.y+c.height<=height+1);
   assert.equal(await page.locator('#packLiveRevealText img').count(),0);
   assert.match(await page.locator('#packLiveRevealText').textContent(),/<img src/);
   assert.equal(await page.locator('.pack-live-surprise').isVisible(),true);
   if(reduced){
     assert.equal(await page.locator('.pack-live-stage').isVisible(),false);
     assert.equal(await page.getByRole('button',{name:'Skip intro'}).isVisible(),false);
     assert.equal(await page.locator('.pack-live-piece').first().evaluate(el=>getComputedStyle(el).animationName),'none');
     assert.equal(await page.locator('.pack-live-card').evaluate(el=>getComputedStyle(el).animationName),'none');
   }
   await page.keyboard.press('Escape');
   await panel.waitFor({state:'hidden'});
   assert.equal(await page.getByRole('button',{name:'Play reveal'}).isVisible(),false);
   }
 }
 await page.evaluate(()=>window.PackLiveEvents.stop());
 assert.equal(await page.locator('#packLiveEvents').isVisible(),false);
 await page.close();
 console.log('Pass: '+name);
}
// Two actual browser contexts share one synthetic account service, with no local setting reuse.
const account={enabled:false,autoplay:false};
const preferenceBackend=({p_action,p_enabled})=>{
  if(p_action==='preference'){account.enabled=p_enabled;if(!p_enabled)account.autoplay=false;}
  if(p_action==='autoplay'&&account.enabled)account.autoplay=p_enabled;
  return {data:{...account,owner:false,events:[]}};
};
const modern=await browser.newPage();
await modern.exposeFunction('settingsBackend',preferenceBackend);
await modern.setContent('<button id="packLiveEvents" hidden>Live Events</button>');
await modern.addStyleTag({path:root+'pack-live-events.css'});
await modern.addScriptTag({path:root+'pack-live-events.js'});
await modern.evaluate(()=>window.PackLiveEvents.start({client:{rpc:(_name,p)=>window.settingsBackend(p)},contacts:()=>[]}));
await modern.locator('#packLiveEvents').click();
assert.equal(await modern.getByLabel('Autoplay Live Events').isChecked(),false);
await modern.getByRole('button',{name:'Done'}).click();

const lite=await browser.newPage();
for(const file of ['flip','console']){
  const html=readFileSync(root+file+'.html','utf8');
  assert.match(html,/pack-live-account-lite\.js\?v=1.*messages\.js\?v=live-account1/);
  assert.match(readFileSync(root+'pack-'+file+'-messages.js','utf8'),/PackLiveAccountLite\.mount\(v,function\(payload,cb\)\{rpc\('pack_live_event',payload,cb\)/);
}
await lite.exposeFunction('settingsBackend',preferenceBackend);
await lite.setContent('<main id="settings"></main>');
await lite.addScriptTag({path:root+'pack-live-account-lite.js'});
await lite.evaluate(()=>window.PackLiveAccountLite.mount(document.querySelector('main'),(p,cb)=>window.settingsBackend(p).then(r=>cb(null,r.data)),()=>true));
await lite.getByRole('button',{name:'Receive Live Events: Off',exact:true}).click();
await lite.getByRole('button',{name:'Autoplay Live Events: Off',exact:true}).click();
await lite.getByRole('button',{name:'Autoplay Live Events: On',exact:true}).waitFor();

await modern.bringToFront();
await modern.locator('#packLiveEvents').click();
await modern.waitForFunction(()=>document.getElementById('packLiveAutoplay').checked);
assert.equal(await modern.getByLabel('Receive Live Event invitations').isChecked(),true);
await modern.getByLabel('Receive Live Event invitations').uncheck();
await modern.getByText('Live Event invitations are off.').waitFor();
await lite.bringToFront();
await lite.getByRole('button',{name:'Refresh Live Event settings'}).click();
await lite.getByRole('button',{name:'Receive Live Events: Off',exact:true}).waitFor();
assert.equal(await lite.getByRole('button',{name:'Autoplay Live Events: Off',exact:true}).isDisabled(),true);
await lite.close();await modern.close();
console.log('Pass: two devices share current Live Event settings without reloading or local transmission.');
await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
