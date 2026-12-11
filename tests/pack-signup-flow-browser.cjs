const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'app.js'),'utf8');
const realFunctions=[
 source.match(/function check\(result\) \{[\s\S]+?\n\}/)[0],
 source.match(/^function packClient\(\).*$/m)[0],
 source.match(/^async function openSession\(u\).*$/m)[0]
].join('\n');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace('</body>',`<script>
const $=id=>document.getElementById(id);
const show=(id,on=true)=>{ $(id).hidden=!on };
$('packBoot').hidden=true;
$('auroraMaintenance').hidden=true;
window.CONNECTHUB={url:location.origin,key:'fixture'};
const cfg=CONNECTHUB;
let db, user, profile, packLoginStage;
let before=0, after=0, signIns=0, gates=0, blocked=false, failAuth=false;
let signupPush=[];
function chPushAfterSignup(id){signupPush.push([id,$('signup50Dialog').open,$('app').hidden]);}
const mock={auth:{
 async signInWithPassword({email,password}){signIns++;
  if(email!=='newdebater@connecthub.example.com'||password!=='mysafepassword123')throw Error('Wrong credentials passed to sign-in');
  if(failAuth)return {error:{message:'Sign-in unavailable'}};
  return {data:{user:{id:'account-fixture'}}};
 },
 async signOut(){},
},rpc(name){gates++;if(name!=='pack_aurora_status')throw Error('Unexpected RPC');return {data:{locked:blocked,allowed:!blocked}};},
from(table){return {select(){return this},eq(){return this},maybeSingle(){return {data:table==='ch_accounts'?{active:true,role:'member'}:{display_name:'My Debater'}}}}}};
window.supabase={createClient:()=>mock};
window.PackDeviceAccounts={beforeLogin:async()=>{before++},afterApproved:()=>{after++}};
function packBootStage(){}
async function packBootDone(){}
async function packOwnerFunInit(){}
function packLoginError(){show('auth');show('profileSetup',false);show('app',false)}
async function startApp(){show('auth',false);show('app');$('me').textContent=profile.display_name;}
${realFunctions}
</script><script src="pack-signup50.js"></script></body>`);
let calls=0,failSignup=false;
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(html);}
 if(url.pathname==='/functions/v1/pack-signup50'){
  calls++;let data='';for await (const chunk of req)data+=chunk;
  assert.deepEqual(JSON.parse(data),{username:'newdebater',display_name:'My Debater',password:'mysafepassword123'});
  res.writeHead(failSignup?409:200,{'Content-Type':'application/json'});
  return res.end(JSON.stringify(failSignup?{ok:false,error:'Username taken'}:{ok:true}));
 }
 if(url.pathname==='/pack-signup50.js'){res.setHeader('Content-Type','text/javascript');return res.end(fs.readFileSync(path.join(root,'pack-signup50.js')));}
 res.writeHead(404);res.end();
});
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,...(process.env.PACK_TEST_CHROMIUM?{executablePath:process.env.PACK_TEST_CHROMIUM,args:['--single-process','--no-zygote']}: {})});
 const page=await browser.newPage(); const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 for(const width of [1366,390,320]){
  calls=0;failSignup=true;
  await page.setViewportSize({width,height:768});await page.goto(origin);
  await page.locator('#signup50Open').click();
  await page.locator('#signup50Username').fill('NewDebater');
  await page.locator('#signup50Name').fill('My Debater');
  await page.locator('#signup50Password').fill('mysafepassword123');
  await page.locator('#signup50Confirm').fill('mismatch123');
  await page.locator('#signup50Submit').click();
  await page.getByText('Passwords do not match.').waitFor();assert.equal(calls,0);
  await page.locator('#signup50Confirm').fill('mysafepassword123');
  await page.locator('#signup50Submit').click();
  await page.getByText('Username taken').waitFor();
  assert.equal(await page.locator('#signup50Dialog').evaluate(d=>d.open),true);
  assert.equal(await page.locator('#signup50Username').inputValue(),'NewDebater');assert.equal(await page.locator('#signup50Name').inputValue(),'My Debater');assert.equal(await page.locator('#signup50Password').inputValue(),'mysafepassword123');
  assert.equal(await page.evaluate(()=>signIns),0);
  failSignup=false;
  await page.evaluate(()=>{failAuth=true});
  await page.locator('#signup50Submit').click();
  await page.getByText('Account created, but sign-in couldn’t finish. Sign-in unavailable',{exact:true}).waitFor();
  assert.equal(calls,2);assert.equal(await page.evaluate(()=>signupPush.length),0);assert.equal(await page.locator('#signup50Dialog').evaluate(d=>d.open),true);
  assert.equal(await page.locator('#signup50Submit').textContent(),'Retry sign-in');
  await page.evaluate(()=>{failAuth=false;blocked=true});
  await page.locator('#signup50Submit').click();
  await page.getByText('Account created, but sign-in couldn’t finish. The Pack is updating. Administrator access only.',{exact:true}).waitFor();
  assert.equal(await page.locator('#signup50Dialog').evaluate(d=>d.open),true);
  assert.equal(await page.locator('#app').isVisible(),false);assert.equal(calls,2);
  await page.evaluate(()=>{blocked=false});
  await page.locator('#signup50Submit').click();
  await page.locator('#signup50Dialog').waitFor({state:'hidden'});
  assert.equal(await page.locator('#app').isVisible(),true);
  assert.deepEqual(await page.evaluate(()=>signupPush),[['account-fixture',false,false]]);
  assert.equal(await page.locator('#me').textContent(),'My Debater');assert.equal(calls,2);
  assert.equal(await page.locator('#signup50Password').inputValue(),'');
  assert.equal(await page.locator('#password').inputValue(),'');
  assert.deepEqual(await page.evaluate(()=>({before,after,signIns,gates})),{before:3,after:1,signIns:3,gates:2});
  console.log(width+': inline validation and server errors, preserved fields, account-create-once login retry, maintenance gate, and automatic Chats handoff passed');
 }
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
