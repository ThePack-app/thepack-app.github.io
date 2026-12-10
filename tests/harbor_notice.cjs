// Exercise Pack's own notice() with fictional text; do not use accounts, push or real messages.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const boot={
 'index.html':fs.readFileSync(path.join(root,'app.js'),'utf8').match(/^function notice\(s\)\{[^\n]+/m)[0],
 'groups.html':fs.readFileSync(path.join(root,'groups.js'),'utf8').match(/function notice\(t\)\{[^\n]+/)[0]
};
const server=http.createServer((req,res)=>{
 const relative=path.basename(new URL(req.url,'http://localhost').pathname);
 if(relative in boot){const fixture=fs.readFileSync(path.join(root,relative),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace('</body>',`<script>const $=id=>document.getElementById(id);let noticeTimer;${boot[relative]}</script></body>`);
  res.setHeader('Content-Type','text/html');return res.end(fixture);}
 if(!relative.endsWith('.css')){res.writeHead(404);return res.end();}
 const file=path.join(root,relative);
 if(!fs.existsSync(file)){res.writeHead(404);return res.end();}
 res.setHeader('Content-Type','text/css');fs.createReadStream(file).pipe(res);
});
function lightness(a){return a.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((a,v,i)=>a+[.2126,.7152,.0722][i]*v,0);}
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,...(process.env.PACK_TEST_CHROMIUM?{executablePath:process.env.PACK_TEST_CHROMIUM,args:['--no-zygote','--single-process']}: {})});
 const page=await browser.newPage({serviceWorkers:'block'});
 await page.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());
 for(const file of Object.keys(boot)){
  for(const width of [1366,320]){
   await page.setViewportSize({width,height:650});
   await page.goto(origin+'/'+file);
   const node=page.locator('#notice');assert.equal(await node.isVisible(),false);
   for(const tone of ['light','dark']){
    await page.evaluate(t=>{document.documentElement.dataset.genesisTheme='genesis';document.documentElement.dataset.harborTone=t;notice('New message from Sample Sender');},tone);
    await node.waitFor({state:'visible'});assert.match(await node.innerText(),/Sample Sender/);
    assert.equal(await node.getAttribute('role'),'status');
    const {fg,bg,bounds}=await node.evaluate(e=>({fg:getComputedStyle(e).color,bg:getComputedStyle(e).backgroundColor,bounds:e.getBoundingClientRect().toJSON()}));
    const b=lightness(bg),f=lightness(fg);
    assert.ok((Math.max(b,f)+.05)/(Math.min(b,f)+.05)>=4.5,JSON.stringify({file,width,tone,bg,fg}));
    assert.equal(bg,tone==='light'?'rgb(255, 253, 246)':'rgb(32, 59, 69)');
    assert.ok(bounds.left>=0&&bounds.right<=width&&bounds.bottom<650);
   }
   await page.evaluate(()=>{notice('');});assert.equal(await node.isVisible(),false);
  }
 }
 console.log('Pack message notices: cream and Harbor blue, accessible contrast, no page overflow or empty popup.');
}finally{await browser?.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
