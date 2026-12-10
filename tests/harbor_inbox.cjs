// Harbor inbox regression: real row renderer, entirely synthetic contacts and announcements.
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
    const $=id=>document.getElementById(id);
    function hubContactDecor(contact,avatar,name){const wrap=document.createElement('span');wrap.className='contactText';const preview=document.createElement('small');wrap.append(name,preview);return wrap;}
    ${fs.readFileSync(path.join(root,'app.js'),'utf8').split('\n').find(l=>l.startsWith('function renderContacts()'))}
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
  </script><script src="pack-surface151.js"></script><script src="pack-nextgen.js"></script><script src="aurora-ui.js"></script><script src="genesis-community.js"></script><script src="genesis-profile.js"></script><script src="genesis-profile-privacy.js"></script></body>`);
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
  await page.evaluate(()=>{
   const $=id=>document.getElementById(id);
   const details=document.createElement('details'),summary=document.createElement('summary'),p=document.createElement('p');
   details.open=true;summary.textContent='Downtime notice';p.textContent='The new Pack layout is going live during the scheduled window. '.repeat(12);
   details.append(summary,p);$('ngAnnouncement').append(details);$('ngAnnouncement').hidden=false;
   ngOwner=user.id;ngPrefs=ngDefaults();ngDrawTabs();
   contacts=Array.from({length:20},(_,i)=>({id:'contact-'+i,display_name:'Example Contact '+String(i).padStart(2,'0'),avatar_path:null}));
   for(const [i,c] of contacts.entries())ngRecent.set(c.id,{sender:c.id,body:'A sample recent message.',created_at:new Date(Date.now()-60000*i).toISOString()});
   unread.set('contact-0',3);
   renderContacts();
  });
  for(const [width,height] of [[1366,768],[1024,600],[960,500],[844,390],[390,844],[320,568]]){
   await page.setViewportSize({width,height});
   const b=await page.evaluate(()=>{
    const size=s=>{const e=document.querySelector(s),r=e?.getBoundingClientRect(),c=e&&getComputedStyle(e);return r?{y:Math.round(r.y),height:Math.round(r.height),bottom:Math.round(r.bottom),display:c.display,flex:c.flex,scrollH:e.scrollHeight,clientH:e.clientHeight,scrollTop:e.scrollTop}:null};
    return {app:size('#app'),aside:size('#app>aside'),outer:size('.desktopContacts'),region:size('#contacts'),row:size('#contacts .genesisContact'),announcement:size('#ngAnnouncement'),resume:!document.getElementById('genesisResume').hidden};
   });
   assert(b.resume,'Recent conversation fixture populated');
   assert.equal(await page.locator('#contacts [data-contact-id]').count(),20);
   assert(b.region.height>=74&&b.region.scrollTop===0&&b.region.scrollH>b.region.clientH,JSON.stringify({width,height,...b}));
   assert(b.row.y>=b.region.y&&b.row.bottom<=b.region.bottom&&b.row.bottom<=b.aside.bottom,JSON.stringify({width,height,...b}));
   await page.locator('#contacts [data-contact-id="contact-0"]').click();
   assert.equal(await page.locator('html').getAttribute('data-preview-contact'),'contact-0');
   console.log('Harbor inbox reachable with 20 contact rows and expanded notice at '+width+'x'+height);
  }

  await page.setViewportSize({width:1366,height:768});
  for(const palette of ['light','dark']){
   await page.evaluate(mode=>document.documentElement.setAttribute('data-harbor-tone',mode),palette);
   const row=page.locator('#contacts [data-contact-id="contact-0"]');
   await row.hover();
   const computed=await row.evaluate(e=>{
    const label=e.querySelector('.genesisContactLabel'),fg=getComputedStyle(label).webkitTextFillColor||getComputedStyle(label).color;
    const av=e.querySelector('.avatar'),avCSS=getComputedStyle(av);
    return {text:label.textContent.trim(),fg,bg:getComputedStyle(e).backgroundColor,rect:label.getBoundingClientRect().width,initials:av.textContent.trim(),avatarForeground:avCSS.webkitTextFillColor,avatarBackground:avCSS.backgroundColor};
   });
   const l=x=>[...x.matchAll(/[0-9.]+/g)].slice(0,3).reduce((sum,v,i)=>{
    const k=Number(v[0])/255;
    return sum+[.2126,.7152,.0722][i]*(k<=.04045?k/12.92:((k+.055)/1.055)**2.4);
   },0);
   const [a,b]=[l(computed.fg),l(computed.bg)].sort((a,b)=>b-a);
   assert(computed.text&&computed.rect>10&&(a+.05)/(b+.05)>=4.5,JSON.stringify({palette,...computed}));
   const [c,d]=[l(computed.avatarForeground),l(computed.avatarBackground)].sort((a,b)=>b-a);
   assert(computed.initials&&(c+.05)/(d+.05)>=4.5,JSON.stringify({palette,...computed}));
  }
  console.log('Harbor hover keeps real inbox names legible in Light and Dark');
  console.log('Inbox measured');
 } finally {if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1});
