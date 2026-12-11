const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const uid='10000000-0000-4000-8000-000000000001', room='10000000-0000-4000-8000-000000000002', other='10000000-0000-4000-8000-000000000003';
const fixture=`
(()=>{
let mode=new URLSearchParams(location.search).get('fixture')||'owner',authChange,log=[],created=0,sends=0,team=null,contact='available';
const pairId='10000000-0000-4000-8000-000000000004';
if(sessionStorage.getItem('fixtureSignedOut'))mode='out';
const uid='${uid}',rid='${room}',other='${other}',now=new Date().toISOString();
const group={id:rid,name:'Debate Club',owner_id:mode==='member'?other:uid,description:'Private team',icon:'💬',announcement_only:false};
const members=[{group_id:rid,user_id:uid,last_read_at:'2000-01-01',muted:false}];
const profiles=[{id:uid,display_name:'Fixture account',avatar_path:null},{id:other,display_name:'Allowed teammate'}];
let messages=[{id:'fixture-msg',group_id:rid,sender:other,body:'Existing team message',created_at:now,removed:false}];
function result(data){return {data,error:null}}
function from(table){
 let filters=[],op='select',single=false,payload,count=false;
 const q={select(cols,opt){count=!!opt?.head;return q;},eq(k,v){filters.push([k,v]);return q;},in(){return q;},neq(){return q;},gt(){return q;},order(){return q;},limit(){return q;},maybeSingle(){single=true;return q;},
  insert(data){op='insert';payload=data;return q;},update(data){op='update';payload=data;return q;},delete(){op='delete';return q;},then(ok,err){
   return Promise.resolve().then(()=>{
    log.push([table,op,filters]);
    if(op==='insert'&&table==='ch_group_messages'){sends++;messages=[{id:'sent-'+sends,sender:uid,created_at:new Date().toISOString(),removed:false,...payload},...messages];return result(null);}
    if(op!=='select')return result(null);
    let d={ch_accounts:[{id:uid,active:true}],ch_profiles:profiles,ch_groups:[group,{...group,id:other,name:'Unrelated'}],ch_group_members:members,ch_group_messages:messages,ch_group_reactions:[]}[table]||[];
    d=d.filter(obj=>filters.every(([k,v])=>obj[k]===v));
    return count?{...result([]),count:0}:result(single?d[0]||null:d);
   }).then(ok,err);
  }};
 return q;
}
window.CONNECTHUB={url:location.origin,key:'fixture'};
window.supabase={createClient:()=>({
 auth:{getUser:async()=>result({user:mode==='out'?null:{id:uid}}),getSession:async()=>result({session:mode==='out'?null:{user:{id:uid},access_token:'fixture'}}),onAuthStateChange:fn=>{authChange=fn;return {data:{subscription:{unsubscribe(){}}}}},signOut:async()=>{}},
 from,channel(){return {on(){return this},subscribe(){return this}}},removeChannel:async()=>{},storage:{from:()=>({createSignedUrl:async()=>result(null)})},
 rpc:async(name,args)=>{
  log.push(['rpc',name]);
  if(name==='pack_debate_club'){if(args.p_create){mode='owner';created++;}return result(mode==='setup'?{state:'setup'}:mode==='invite'?{state:'invite_required'}:{state:'member',room:rid,manage:mode==='owner'});}
  if(name==='pack_belmont_teams'){
   if(args.p_action==='invite')team={id:pairId,status:'pending',inviter:uid,invitee:other};
   if(args.p_action==='accept')team={...team,status:'active'};
   if(['cancel','decline','leave'].includes(args.p_action))team=null;
   if(args.p_action==='contact')contact='outgoing';
   return result({ok:true,members:[{id:other,display_name:'Allowed teammate',can_pair:true,contact}],pair:team});
  }
  if(name==='pack_belmont_debate_schedule')return result([{label:'Round 1',when:'Fixture qualifier',where:'Fixture',junior:'Topic',senior:'Topic',coach:'Fixture'},{label:'Round 3 and semifinals',when:'Fixture semifinals',where:'Fixture',junior:'One',senior:'Two'},{label:'Finals',when:'Fixture final',where:'Fixture',junior:'Three',senior:'Four'},{label:'Fixture tournament',when:'Tomorrow',where:'Fixture',junior:'Topic',senior:'Topic'}]);
  return result([]);
 }
})};
window.fixtureTest={log,rid,incoming(){team={id:pairId,status:'pending',inviter:other,invitee:uid}},get sent(){return sends},get created(){return created},signOut(){authChange('SIGNED_OUT',null)}};
})();
`;
const server=http.createServer((req,res)=>{
 const p=new URL(req.url,'http://local').pathname;
 if(p==='/config.js'){res.setHeader('content-type','text/javascript; charset=utf-8');return res.end(fixture);}
 const f=path.resolve(root,'.'+p);
 if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end();}
 res.setHeader('content-type',p.endsWith('.js')?'text/javascript; charset=utf-8':p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.css')?'text/css; charset=utf-8':p.endsWith('.webp')?'image/webp':'application/octet-stream');
 fs.createReadStream(f).pipe(res);
});
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,...(process.env.PACK_TEST_CHROMIUM?{executablePath:process.env.PACK_TEST_CHROMIUM,args:['--single-process','--no-zygote']}: {})});
 const page=await browser.newPage();page.setDefaultTimeout(7500);
 await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.request().url().includes('supabase-js@')?r.fulfill({body:'',contentType:'text/javascript'}):r.abort());
 const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error('Page error:',e.message)});
 for(const width of [1366,390,320]){
  await page.setViewportSize({width,height:780});
  for(const state of ['out','invite']){
   await page.goto(base+'/debate.html?fixture='+state+'&conversation='+other);
   await page.getByRole('heading',{name:state==='out'?'Sign in to continue':'Invite required'}).waitFor();
   assert.equal(await page.getByText('Existing team message').count(),0);
   assert.equal(await page.getByRole('link',{name:'Teams',exact:true}).isVisible(),false);
  }
  await page.goto(base+'/debate.html?fixture=setup');
  await page.getByRole('button',{name:'Create debate room'}).click();
  await page.getByText('Existing team message').waitFor();
  assert.equal(await page.locator('iframe').count(),0);assert.equal(await page.locator('#groupApp aside').isVisible(),false);
  assert.equal(await page.evaluate(()=>fixtureTest.created),1);
  await page.getByRole('button',{name:'Manage members'}).click();
  await page.locator('#membersDialog').waitFor({state:'visible'});
  await page.locator('#closeMembers').click();
  const input=page.locator('#groupText');
  await input.fill('Hello from native chat');await page.locator('#groupSendBtn').click();
  await page.getByText('Hello from native chat',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>fixtureTest.sent),1);
  assert.equal(await page.evaluate(()=>fixtureTest.log.filter(x=>x[0]==='ch_group_messages'&&x[1]==='select').every(x=>x[2].some(([key,id])=>key==='group_id'&&id===fixtureTest.rid))),true);
  if(process.env.BELMONT_NATIVE_SCREENSHOT)await page.screenshot({path:'native-'+width+'.png'});
  await page.getByRole('link',{name:'Tournaments'}).click();
  await page.getByText('Fixture tournament').waitFor();
  await page.locator('.bb-semis').getByText('Seed #4',{exact:true}).waitFor();
  await page.locator('.bb-finals').getByText('Winner of Semifinal B',{exact:true}).waitFor();
  assert.equal(await page.getByText('Fixture semifinals',{exact:false}).count(),2);
  if(process.env.BELMONT_LAYOUT_SCREENSHOT)await page.screenshot({path:'bracket-'+width+'.png'});
  assert.equal(await page.locator('#groupChat').isVisible(),false);
  await page.getByRole('link',{name:'Teams',exact:true}).click();
  await page.getByRole('button',{name:'Request partner'}).click();
  await page.getByText('Waiting for Allowed teammate to accept.').waitFor();
  await page.getByRole('button',{name:'Cancel request'}).click();
  await page.getByText('Partner request canceled.').waitFor();
  await page.evaluate(()=>fixtureTest.incoming());
  await page.getByRole('button',{name:'Refresh',exact:true}).click();
  await page.getByRole('button',{name:'Accept partner'}).click();
  await page.getByRole('heading',{name:'Your team of two'}).waitFor();
  await page.getByRole('button',{name:'Send contact request'}).first().click();
  await page.getByText('Contact request pending').first().waitFor();
  await page.getByRole('link',{name:'Resources',exact:true}).click();
  assert.equal(await page.locator('.bison-resource-pane:visible').count(),1);
  await page.getByRole('button',{name:'Matchup prep',exact:true}).click();
  await page.getByText('Scout the argument, not the school').waitFor();
  await page.getByRole('button',{name:'Schools',exact:true}).click();await page.getByText('Stivers School for the Arts',{exact:true}).click();await page.getByText('DPS theatre program guide',{exact:true}).waitFor();
  assert.equal(await page.locator('.bison-resource-pane:visible').count(),1);
  await page.getByRole('button',{name:'Read full guide',exact:true}).click();assert.equal(await page.locator('.bison-resource-pane:visible').count(),5);
  await page.getByRole('button',{name:'Show one section',exact:true}).click();assert.equal(await page.locator('.bison-resource-pane:visible').count(),1);
  await page.getByRole('link',{name:'Timer',exact:true}).click();await page.locator('#round-clock').waitFor();
  assert.equal(await page.locator('#round-lineup-list button').count(),11);
  assert.equal(await page.locator('#practice .workbench-heading').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
  if(process.env.BELMONT_LAYOUT_SCREENSHOT)await page.screenshot({path:'timer-'+width+'.png'});
  await page.getByRole('button',{name:/First crossfire/}).click();assert.equal(await page.locator('#round-clock').innerText(),'3:00');
  await page.locator('#round-start').click();await page.getByRole('button',{name:'Pause',exact:true}).waitFor();
  await page.locator('#round-start').click();await page.getByRole('button',{name:'Resume',exact:true}).waitFor();
  await page.locator('#round-next').click();assert.equal(await page.locator('#round-clock').innerText(),'4:00');
  await page.getByRole('link',{name:'Toolkit',exact:true}).click();await page.getByRole('button',{name:'Scorecard',exact:true}).click();await page.getByText('Practice judge scorecard',{exact:true}).waitFor();assert.equal(await page.locator('.bison-tool-pane:visible').count(),1);
  const tracks=await page.locator('.kit-scores').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(/ +/).length);
  assert.equal(tracks,width>900?5:2);
  await page.getByRole('link',{name:'Chat',exact:true}).click();await page.getByText('Hello from native chat',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.evaluate(()=>{sessionStorage.setItem('fixtureSignedOut','1');fixtureTest.signOut();});
  await page.getByRole('heading',{name:'Sign in to continue'}).waitFor();
  assert.equal(await page.getByText('Existing team message').count(),0);
  await page.evaluate(()=>sessionStorage.removeItem('fixtureSignedOut'));
  await page.goto(base+'/debate.html?fixture=member&conversation='+other);
  await page.getByText('Existing team message').waitFor();
  assert.equal(await page.getByRole('button',{name:'Manage members'}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Copy room link'}).isVisible(),false);
  assert.deepEqual(errors,[]);
  console.log(width+': native room, past chat, sending, tabs, membership gates and account reset passed');
 }
}finally{await browser?.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
