const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
(async()=>{
const mod=(await import('@sparticuz/chromium')).default;
const browser=await chromium.launch({executablePath:await mod.executablePath(),args:mod.args,headless:true});
const root=process.cwd()+'/';
const html=readFileSync(root+'index.html','utf8');
assert.match(html,/pack-live-events\.js\?v=1.*app\.js\?v=live-events1/);
assert.match(readFileSync(root+'app.js','utf8'),/PackLiveEvents\?\.start\(\{client:db/);
for(const [name,width,height,owner,reduced] of [['Chromebook',1366,768,true,false],['phone',360,740,false,true],['phone landscape',667,375,false,false]]){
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
 await page.evaluate(async({owner})=>{
  window.user={id:'fixture'};window.profile={display_name:'Test user'};
  for(const id of ['packBoot','auth','profileSetup','auroraMaintenance']) document.getElementById(id).hidden=true;
  document.getElementById('app').hidden=false;
  window.auroraStart();
  const hit=()=>({id:'synthetic-event',theme:'glitch',sender_name:'Friend <b>not markup</b>',message:'<img src=x onerror=alert(1)> Read this!',expires_at:new Date(Date.now()+10000).toISOString()});
  window.calls=[];let enabled=false,used=false;
  const client={async rpc(_fn,args){
    window.calls.push(args);
    if(args.p_action==='status')return{data:{owner,enabled}};
    if(args.p_action==='preference'){enabled=args.p_enabled;return{data:{enabled}};}
    if(args.p_action==='inbox')return{data:enabled&&!used?[hit()]:[]};
    if(args.p_action==='dismiss'){used=true;return{data:{}};}
    if(args.p_action==='send')return{data:{sent:1}};
    throw new Error();
  }};
  await window.PackLiveEvents.start({client,contacts:()=>[{id:'synthetic-contact',name:'Test contact'}],busy:()=>!document.getElementById('callPanel').hidden});
 },{owner});
 await page.locator('.packAccountMenu summary').click();
 if(owner) await page.locator('#auroraApps').getByRole('button',{name:'Live Events'}).click();
 else await page.locator('#packLiveEvents').click();
 if(owner){
   await page.getByLabel('Test contact').check();
   await page.getByLabel('Theme',{exact:true}).selectOption('glitch');
   await page.getByLabel('Your message').fill('The glass gave way.');
   await page.getByText('Preview on my screen').click();
   await page.getByRole('heading',{name:'Glitch Break'}).waitFor();
   assert.equal(await page.locator('#packLiveRevealText').textContent(),'The glass gave way.');
   assert.equal(await page.evaluate(()=>calls.some(a=>a.p_action==='send')),false);
   await page.getByRole('button',{name:'Close reveal'}).click();
   await page.getByRole('button',{name:'Send event'}).click();
   await page.getByText('Sent 1 of 1 invitations.').waitFor();
   const send=await page.evaluate(()=>calls.find(a=>a.p_action==='send'));
   assert.equal(send.p_theme,'glitch');assert.deepEqual(send.p_targets,['synthetic-contact']);
 }else{
   assert.equal(await page.locator('#packLiveForm').isVisible(),false);
   await page.getByLabel('Receive Live Event invitations').check();
   await page.getByRole('button',{name:'Done'}).click();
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
   if(reduced)assert.equal(await page.locator('.pack-live-glass').evaluate(el=>getComputedStyle(el).animationName),'none');
   await page.keyboard.press('Escape');
   await panel.waitFor({state:'hidden'});
   assert.equal(await page.getByRole('button',{name:'Play reveal'}).isVisible(),false);
 }
 await page.evaluate(()=>window.PackLiveEvents.stop());
 assert.equal(await page.locator('#packLiveEvents').isVisible(),false);
 await page.close();
 console.log('Pass: '+name);
}
await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
