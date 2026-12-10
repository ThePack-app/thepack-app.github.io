const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const pageHtml=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace('</body>',`<script>
 document.getElementById('packBoot').hidden=true;
 document.getElementById('auroraMaintenance').hidden=true;
 const f=document.getElementById('loginForm'),hint=document.createElement('p');
 hint.id='pdaLoginHint';hint.textContent='Sign in to another account. The previous username is remembered only if it was not removed.';f.prepend(hint);
 document.getElementById('authError').textContent='Test-only sign-in message';
 </script></body>`);
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(pageHtml);}
 const f=path.resolve(root,'.'+u.pathname);
 if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end();}
 res.setHeader('Content-Type',({'.css':'text/css','.svg':'image/svg+xml','.png':'image/png'})[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res);
});
function luma(rgb){return rgb.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((a,v,i)=>a+[.2126,.7152,.0722][i]*v,0);}
function contrast(a,b){const hi=Math.max(luma(a),luma(b)),lo=Math.min(luma(a),luma(b));return (hi+.05)/(lo+.05);}
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,...(process.env.PACK_TEST_CHROMIUM?{executablePath:process.env.PACK_TEST_CHROMIUM,args:['--no-zygote','--single-process']}: {})});
 const page=await browser.newPage({serviceWorkers:'block'});
 await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 for(const [width,height] of [[1366,768],[586,874],[390,844],[320,568]]){
  await page.setViewportSize({width,height});await page.goto(origin+'/?maintenance-admin=1');
  for(const tone of ['light','dark']){
   await page.evaluate(t=>{document.documentElement.dataset.harborTone=t;document.documentElement.dataset.auroraTone=t;},tone);
   // First visit can lack a persisted Genesis setting. Then exercise explicit Harbor.
   for(const explicit of [false,true]){
    await page.evaluate(x=>{if(x)document.documentElement.dataset.genesisTheme='genesis';else delete document.documentElement.dataset.genesisTheme;},explicit);
    const results=await page.evaluate(()=>{
     const s=x=>getComputedStyle(document.querySelector(x)),a=s('#loginForm').backgroundColor;
     const ink=['#pdaLoginHint','#loginForm h1','#loginForm label','.ngLoginFooter span','#loginForm a','#authError'].map(x=>[x,s(x).color,a]);
     ink.push(...['#email','#password','#loginForm .primary','#signup50Open'].map(x=>[x,s(x).color,s(x).backgroundColor]));
     return {ink,a,width:document.documentElement.scrollWidth};
    });
    assert.equal(results.a,tone==='light'?'rgb(255, 253, 246)':'rgb(32, 59, 69)');
    assert.equal(results.width,width);
    for(const [selector,a,b] of results.ink)assert.ok(contrast(a,b)>=4.5,JSON.stringify({width,tone,explicit,selector,a,b}));
    const submit=page.locator('#loginForm .primary');await submit.hover();
    const [fg,bg]=await submit.evaluate(el=>{const s=getComputedStyle(el);return [s.color,s.backgroundColor];});
    assert.ok(contrast(fg,bg)>=4.5);
   }
  }
 }
 console.log('Harbor login: Switch Account hint, labels, footer, controls, links and errors passed contrast in both tones and four sizes.');
}finally{await browser?.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
