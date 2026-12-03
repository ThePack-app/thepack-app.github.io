// Responsive layout audit: isolated static fixtures, never connect to production.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..');
const pages=fs.readdirSync(root).filter(n=>n.endsWith('.html')).sort();
const viewports=[[320,568],[390,844],[430,932],[768,1024],[1024,768],[1366,768],[1920,1080]];
const states={
 'index.html':['auth','profileSetup','signup50Dialog','app','chat','callPanel','radioPanel','watchPanel','packWorkspace','auroraMaintenance'],
 'groups.html':['groupApp','groupChat','gc49Panel'], 'den.html':['denApp'],'admin.html':['adminContent'],'studio.html':['studioApp','vaultOpen'],'arena.html':['arenaApp','game'],'world.html':['worldLobby','worldPlay'],'bond.html':['bondApp'],'fun.html':['funApp'],'console.html':['app','pinPanel','mirrorPanel'],'dev.html':['workspace'],'test-lab.html':['labWorkspace'],'benchmark.html':['benchWorkspace'],'bunny-kingdom.html':['game']
};
const mime={'.html':'text/html','.css':'text/css','.js':'application/javascript','.svg':'image/svg+xml','.png':'image/png'};
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost'),f=path.resolve(root,'.'+u.pathname);
 if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');
 if(f.endsWith('.html'))return res.end(fs.readFileSync(f,'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,''));
 fs.createReadStream(f).pipe(res);
});
(async()=>{let browser;const rows=[];try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true});const ctx=await browser.newContext({serviceWorkers:'block'});await ctx.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());const page=await ctx.newPage();
 for(const name of pages){
  await page.goto(base+'/'+name);const dialogs=await page.locator('dialog[id]').evaluateAll(es=>es.map(e=>e.id).filter(id=>id!=='packIdle'));
  const variants=['initial',...new Set([...(states[name]||[]),...dialogs])];
  for(const [width,height] of viewports){
   await page.setViewportSize({width,height});
   for(const state of variants){
    // Reload fixtures to reset every DOM mutation. Never submit or reveal real data.
    await page.goto(base+'/'+name,{waitUntil:'load'});
    const row=await page.evaluate(({state,name,width,height})=>{
     const $=id=>document.getElementById(id);
     for(const id of ['packBoot','auroraMaintenance'])if($(id))$(id).hidden=true;
     document.documentElement.setAttribute('data-pack-tone','dark');
     document.documentElement.setAttribute('data-genesis-theme','genesis');document.documentElement.setAttribute('data-genesis-message-style','genesis');
     document.documentElement.setAttribute('data-aurora-tone','dark');
     let target=state==='initial'?document.body:$(state);
     if(!target)return null;
     if(state!=='initial'){
      if(target.tagName==='DIALOG'){try{target.showModal()}catch{return null}}
      else{
       for(const id of ['auth','profileSetup','gate','arenaGate','worldGate','studioGate','bondGate','funGate','labGate','benchGate','login','consoleAuth']){const e=$(id);if(e&&e!==target&&!e.contains(target))e.hidden=true}
       for(let e=target;e&&e!==document.body;e=e.parentElement)e.hidden=false;
       if(state==='chat'){$('app')?.classList.add('chatOpen');$('welcome').hidden=true;const f=$('messageForm');f.classList.add('genesis-compose');$('genesisComposerMore').hidden=false}
       if(state==='groupChat'){const app=$('groupApp');if(app)app.classList.add('open')}
       if(state==='app'&&name==='index.html')target.classList.add('auroraHome');
       if(state==='chat'){if($('peerName'))$('peerName').textContent='Example contact with a long display name';if($('peerPresence'))$('peerPresence').textContent='Online · private conversation'}
       if(state==='groupChat'&&$('groupName'))$('groupName').textContent='Example group with a long display name';
       if(state==='callPanel'){for(const id of ['activeControls','callDevices','packBackgroundControls'])if($(id))$(id).hidden=false;if($('callName'))$('callName').textContent='Example contact';if($('callStatus'))$('callStatus').textContent='Connected (layout fixture)'}
       if(state==='gc49Panel'){if($('gc49Title'))$('gc49Title').textContent='Example group call'}
       if(state==='signup50Dialog'){$('auth').hidden=false}

      }
     }
     const visible=e=>{const c=getComputedStyle(e),r=e.getBoundingClientRect();return c.display!=='none'&&c.visibility!=='hidden'&&r.width>0&&r.height>0};
     if(!visible(target))return {name,state,width,height,skipped:true};
     const root=document.documentElement;
     const overflow=Math.max(0,root.scrollWidth-root.clientWidth);
     const targetOverflow=Math.max(0,target.scrollWidth-target.clientWidth);
     const rect=target.getBoundingClientRect();
     const outside=target.tagName==='DIALOG'&& (rect.left< -2||rect.right>width+2||rect.top< -2||rect.bottom>height+2);
     const children=[...target.querySelectorAll('input,select,textarea,button,a,header,main,section,form,canvas,table')].filter(visible).filter(e=>{
      const r=e.getBoundingClientRect();if(r.right<=width+3&&r.left>=-3)return false;
      for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){const c=getComputedStyle(p);if(['auto','scroll','hidden','clip'].includes(c.overflowX)&&p.scrollWidth>p.clientWidth+2)return false}
      return true;
     }).slice(0,8).map(e=>({el:e.id||e.className?.toString().slice(0,70)||e.tagName,w:Math.round(e.getBoundingClientRect().width),right:Math.round(e.getBoundingClientRect().right)}));
     const checks=[];
     function control(id,minWidth){const e=$(id);if(!e||!visible(e))return;const r=e.getBoundingClientRect();if(r.width<minWidth||r.right>width+2||r.left< -2)checks.push({id,w:Math.round(r.width),right:Math.round(r.right),minWidth})}
     if(state==='chat'){control('message',width<=720?120:80);control('back',width<=720?32:0);for(const id of ['voice','video','ngContactOpen','attachBtn','emojiBtn'])control(id,30)}
     if(state==='groupChat'){control('groupText',width<=720?120:80);control('groupSendBtn',35)}
     if(state==='signup50Dialog'){for(const id of ['signup50Username','signup50Name','signup50Password','signup50Confirm'])control(id,160);control('signup50Submit',160)}
     if(state==='callPanel'){for(const id of ['mute','hangup','callMore'])control(id,50)}
     return {name,state,width,height,overflow,targetOverflow,outside,children,checks};
    },{state,name,width,height});
    if(row)rows.push(row);
    if(row&&!row.skipped&&[390,768,1366].includes(width)&&(state==='initial'||(states[name]||[]).includes(state))){
      const dir=path.join(root,'audit-output','screenshots');fs.mkdirSync(dir,{recursive:true});
      await page.screenshot({path:path.join(dir,name.replace('.html','')+'-'+state+'-'+width+'.png'),animations:'disabled',timeout:10000});
    }
   }
  }
 }
 await ctx.close();
 const issues=rows.filter(r=>!r.skipped&&(r.overflow>3||r.outside||(r.children||[]).length||(r.checks||[]).length));
 fs.mkdirSync(path.join(root,'audit-output'),{recursive:true});fs.writeFileSync(path.join(root,'audit-output','responsive.json'),JSON.stringify({pages,viewports,rows,issues},null,2));
 console.log('AUDIT SUMMARY '+JSON.stringify({pages:pages.length,views:rows.length,skipped:rows.filter(r=>r.skipped).length,issues:issues.length}));
 const groups={};for(const r of issues){const k=r.name+' / '+r.state;const a=groups[k]||(groups[k]={widths:[],maxOverflow:0,examples:[]});a.widths.push(r.width);a.maxOverflow=Math.max(a.maxOverflow,r.overflow,r.targetOverflow);if(a.examples.length<2)a.examples.push({children:r.children,checks:r.checks})}
 for(const [k,v] of Object.entries(groups))console.log('ISSUE '+k+' '+JSON.stringify(v));
 if(issues.length)process.exitCode=1;
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1});
