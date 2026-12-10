// Pack-owned workspace shell & real child markup, rendered with isolated account fixtures.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const original=read('index.html');
const section=original.match(/<section id="packWorkspace"[\s\S]*?<\/section>/)[0];
const script='<script src="pack-harbor-workspace.js?v=1"></script>';
const host='<!doctype html><html data-pack-skin data-harbor-tone="light"><link rel="stylesheet" href="style.css"><link rel="stylesheet" href="pack-harbor-workspace.css"><body>'+section+script+'</body>';
const foreign='<!doctype html><html data-pack-skin><body><iframe id="packWorkspaceFrame" data-pack-workspace-owner="pack-harbor-v1" data-pack-workspace-page="studio.html" src="studio.html?embedded=1"></iframe></body></html>';
const own=(f)=>read(f).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace('</body>',
 '<script>const $=id=>document.getElementById(id);for(const id of ["gate","studioGate","packBoot"])if($(id))$(id).hidden=true;for(const id of ["studioApp","denApp"])if($(id))$(id).hidden=false;const den=$("denApp");if(den){$("denMenu").onclick=()=>den.classList.toggle("navOpen");$("packPushManage").onclick=()=>den.dataset.alerts="opened";$("denReload").onclick=()=>den.dataset.refresh="done";$("denContent").textContent="Example notification-free dashboard";}</script>'+script+'</body>');
const cases={
 '/index.html':host,'/':host,'/foreign.html':foreign,'/studio.html':own('studio.html'),'/den.html':own('den.html'),
 '/groups.html':'<!doctype html><p>Group fixture <a href="den.html">Dashboard</a></p>',
 '/world.html':'<!doctype html><p>World voice fixture</p>'
};
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost'),rel=u.pathname.replace(/^\/connecthub(?=\/)/,'');
 if(cases[rel]){res.setHeader('Content-Type','text/html');return res.end(cases[rel]);}
 const file=path.resolve(root,'.'+rel);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
 const type={'.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'};
 res.setHeader('Content-Type',type[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,...(process.env.PACK_TEST_CHROMIUM?{executablePath:process.env.PACK_TEST_CHROMIUM,args:['--single-process','--no-zygote']}: {})});
 const page=await browser.newPage({viewport:{width:1366,height:768},serviceWorkers:'block'});
 await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 for(const base of ['/', '/connecthub/']){
  await page.goto(origin+base+'index.html');
  const frame=page.locator('#packWorkspaceFrame'),child=page.frameLocator('#packWorkspaceFrame');
  const open=async file=>{
   await page.evaluate(name=>{
    const f=document.getElementById('packWorkspaceFrame'),u=new URL(name,location.href);
    u.searchParams.set('embedded','1');
    if(!window.PackHarborWorkspace.configure(f,u))throw Error('Workspace route rejected');
    f.src=u.href;document.getElementById('packWorkspace').hidden=false;
   },file);
  };
  const permissions=()=>child.locator('html').evaluate(el=>{
   const policy=el.ownerDocument.permissionsPolicy||el.ownerDocument.featurePolicy;
   return ['camera','microphone','display-capture','geolocation'].map(x=>policy?.allowsFeature(x));
  });
  await open('studio.html');
  await child.locator('[data-harbor-embedded=studio]').waitFor();
  assert.equal(await child.locator('.studioHeader').isVisible(),false);
  assert.equal(await child.locator('.studioNav').isVisible(),true);
  assert.equal(await page.locator('#genesisWorkspaceHint').isVisible(),false);
  assert.deepEqual(await permissions(),[false,false,false,false]);
  assert.equal(await page.locator('#packWorkspaceTitle').textContent(),'Creative Studio');
  assert.equal(await page.locator('#genesisWorkspaceFull').getAttribute('href'),origin+base+'studio.html');
  await page.locator('#harborWorkspaceActions').getByRole('button',{name:'Dashboard'}).click();
  await child.locator('[data-harbor-embedded=dashboard]').waitFor();
  assert.equal(await child.locator('.denMain>header').isVisible(),false);
  assert.equal(await page.locator('#genesisWorkspaceHint').isVisible(),false);
  assert.deepEqual(await permissions(),[false,false,false,false]);
  await page.locator('#harborWorkspaceActions').getByRole('button',{name:'Refresh'}).click();
  assert.equal(await child.locator('#denApp').getAttribute('data-refresh'),'done');
  await page.locator('#harborWorkspaceActions').getByRole('button',{name:'Alerts'}).click();
  assert.equal(await child.locator('#denApp').getAttribute('data-alerts'),'opened');
  await page.setViewportSize({width:320,height:568});
  await page.locator('#harborWorkspaceActions').getByRole('button',{name:'Sections'}).click();
  await child.locator('#denApp.navOpen .denNav').waitFor();
  const h=await page.locator('#packWorkspace>header').boundingBox();assert(h&&h.height<128&&h.width<=321);
  await page.evaluate(()=>document.documentElement.dataset.harborTone='dark');
  await child.locator('html[data-harbor-tone=dark]').waitFor();
  assert.equal(await child.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(20, 43, 53)');
  await page.setViewportSize({width:1366,height:768});
  await open('groups.html');
  await child.getByText('Group fixture').waitFor();
  assert.equal(await page.locator('#genesisWorkspaceHint').isVisible(),true);
  assert.deepEqual(await permissions(),[true,true,true,false]);
  await child.getByRole('link',{name:'Dashboard'}).click();
  await child.locator('[data-harbor-embedded=dashboard]').waitFor();
  assert.deepEqual(await permissions(),[false,false,false,false]);
  assert.equal(await page.locator('#genesisWorkspaceHint').isVisible(),false);
  await open('world.html');
  await child.getByText('World voice fixture').waitFor();
  assert.deepEqual(await permissions(),[false,true,false,false]);
  assert.equal(await frame.getAttribute('allow'),"camera 'none'; microphone 'self'; display-capture 'none'; geolocation 'none'");
  assert.equal(await page.evaluate(()=>window.PackHarborWorkspace.configure(document.getElementById('packWorkspaceFrame'),'https://outside.invalid/studio.html')),false);
  console.log('Harbor child chrome, same-mode styling and exact media allowances passed at '+base);
 }
 await page.goto(origin+'/studio.html?embedded=1');
 assert.equal(await page.locator('.studioHeader').isVisible(),true);
 assert.equal(await page.locator('html').getAttribute('data-harbor-embedded'),null);
 await page.goto(origin+'/foreign.html');
 const invalid=page.frameLocator('iframe');
 await invalid.locator('.studioHeader').waitFor();
 assert.equal(await invalid.locator('html').getAttribute('data-harbor-embedded'),null);
 assert.deepEqual(errors,[]);
 console.log('Harbor leaves standalone and unrelated iframe chrome intact.');
}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1});
