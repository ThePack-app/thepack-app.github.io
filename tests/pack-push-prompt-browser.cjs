const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const script=fs.readFileSync(path.join(__dirname,'../push.js'));
const key=Buffer.from([4,...Array(64).fill(0)]).toString('base64url');
const html=`<!doctype html><button id="hubPermission">Enable from settings</button><p id="pushStatus"></p><div id="app"></div>
<script>
let behavior='success', denied=false, registrationCalls=0, requested=0, subscriptions=0, allowRegistration, browserSubscription=null;
const db={auth:{getSession:async()=>({data:{session:{user,access_token:'fixture'}}})}};
const CONNECTHUB={url:location.origin,key:'fixture'};
let user={id:'fixture'};
Object.defineProperty(window,'Notification',{value:{permission:'default',async requestPermission(){requested++;return this.permission=denied?'denied':'granted'}}});
const worker={scope:location.origin+'/',active:{state:'activated'},pushManager:{
 async getSubscription(){return browserSubscription},
 async subscribe(){subscriptions++;if(behavior==='fresh-tap'&&subscriptions===1)throw new DOMException('Browser needs a fresh tap','NotAllowedError');
 return (browserSubscription={endpoint:'https://push.example/sub',toJSON:()=>({keys:{p256dh:'key',auth:'auth'}}),unsubscribe:async()=>true})}
}};
Object.defineProperty(navigator,'serviceWorker',{value:{register:async()=>worker,addEventListener(){}}});
const webFetch=window.fetch.bind(window);
window.fetch=async (url,options)=>{
 const payload=JSON.parse(options.body);
 if(payload.action==='register'){
  registrationCalls++;
  if(behavior==='server-wait')await new Promise(r=>{allowRegistration=r});
  if(behavior==='server-error')return new Response(JSON.stringify({error:'Registration unavailable'}),{status:503});
  return new Response(JSON.stringify({ok:true}));
 }
 return webFetch(url,options);
};
</script><script src="/push.js"></script><script>chPushWire();chPushInit('fixture');</script>`;
const server=http.createServer(async(req,res)=>{
 if(req.url==='/'){res.setHeader('content-type','text/html; charset=utf-8');return res.end(html)}
 if(req.url==='/push.js'){res.setHeader('content-type','text/javascript; charset=utf-8');return res.end(script)}
 if(req.url==='/functions/v1/connecthub-push'){res.setHeader('content-type','application/json');return res.end(JSON.stringify({publicKey:key}))}
 res.writeHead(404);res.end();
});
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,...(process.env.PACK_TEST_CHROMIUM?{executablePath:process.env.PACK_TEST_CHROMIUM,args:['--single-process','--no-zygote']}: {})});
 const page=await browser.newPage(), errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(5000);
 const popup=page.locator('#packPushBanner'),enable=popup.locator('[data-push-enable]');
 for(const width of [1366,390]){
  await page.setViewportSize({width,height:768});
  const load=async()=>{await page.goto(url);await page.waitForFunction(()=>chPushPrepared!==null)};
  const open=async code=>{await load();await page.evaluate(code);await popup.waitFor()};
  await load();await page.evaluate(()=>{localStorage.clear();chPushBanner()});
  await open("behavior='server-wait'");
  await page.evaluate(()=>chPushAfterSignup('fixture'));
  await popup.getByText('Set up notifications for your new account',{exact:false}).waitFor();
  assert.deepEqual(await page.evaluate(()=>[requested,subscriptions,registrationCalls]),[0,0,0]);
  await enable.click();
  await popup.getByText('Registering this device with The Pack…',{exact:true}).waitFor();
  assert.equal(await popup.isVisible(),true);assert.equal(await enable.isDisabled(),true);
  await page.evaluate(()=>allowRegistration());
  await popup.waitFor({state:'hidden'});
  assert.deepEqual(await page.evaluate(()=>[requested,subscriptions,registrationCalls]),[1,1,1]);

  await open("behavior='fresh-tap'");
  await enable.click();await popup.getByRole('button',{name:'Finish setup'}).waitFor();
  assert.equal(await popup.isVisible(),true);assert.equal(await page.evaluate(()=>registrationCalls),0);
  await enable.click();await popup.waitFor({state:'hidden'});
  assert.deepEqual(await page.evaluate(()=>[requested,subscriptions,registrationCalls]),[1,2,1]);

  await open('denied=true');
  await enable.click();await popup.getByText('Notifications are blocked.',{exact:false}).waitFor();
  assert.equal(await page.evaluate(()=>registrationCalls),0);
  await popup.getByRole('button',{name:'Later'}).click();await popup.waitFor({state:'hidden'});
  await load();assert.equal(await popup.isVisible(),false);
  assert.equal(await page.evaluate(()=>{const until=Number(localStorage.getItem(chPushSnoozeKey(user.id)));return until>Date.now()+86380000&&until<=Date.now()+86400000}),true);
  await page.evaluate(async()=>{user={id:'different-account'};await chPushInit(user.id)});
  await popup.waitFor();
  await load();assert.equal(await popup.isVisible(),false);
  await page.evaluate(()=>chPushAfterSignup('fixture'));
  await popup.getByText('Set up notifications for your new account',{exact:false}).waitFor();
  await popup.getByRole('button',{name:'Later'}).click();await popup.waitFor({state:'hidden'});
  await load();assert.equal(await popup.isVisible(),false);
  await page.locator('#hubPermission').click();
  await page.waitForFunction(()=>chPushActive);
  assert.deepEqual(await page.evaluate(()=>[requested,subscriptions,registrationCalls]),[1,1,1]);
  // An expired snooze allows the reminder again without changing opt-out.
  await load();await page.evaluate(()=>{localStorage.setItem(chPushSnoozeKey(user.id),String(Date.now()-1000));chPushBanner()});
  await popup.waitFor();
  await load();assert.equal(await popup.isVisible(),true);

  await open("behavior='server-error'");
  await enable.click();await popup.getByText('Registration unavailable',{exact:false}).waitFor();
  assert.equal(await popup.isVisible(),true);
  await page.evaluate(()=>{behavior='success'});
  await enable.click();await popup.waitFor({state:'hidden'});
  assert.deepEqual(await page.evaluate(()=>[requested,subscriptions,registrationCalls]),[1,1,2]);
  await open("Notification.permission='granted'");
  await page.evaluate(async()=>{while(chPushPending)await chPushPending;chPushAfterSignup('fixture');});
  await popup.waitFor({state:'hidden'});
  assert.deepEqual(await page.evaluate(()=>[requested,subscriptions,registrationCalls]),[0,1,1]);
  console.log(width+': one-tap dismissal after successful setup, fresh-gesture fallback, blocked permission, and retryable server error, scoped 24h snooze, and manual Settings enable passed');
 }
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
