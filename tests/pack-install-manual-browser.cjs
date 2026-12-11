const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const js=fs.readFileSync(path.resolve(__dirname,'../pack-install-guide.js'),'utf8');
const html='<!doctype html><button data-pack-install-guide>Open install guide</button><script src="/pack-install-guide.js"></script>';
const server=http.createServer((req,res)=>{const script=req.url==='/pack-install-guide.js';res.setHeader('Content-Type',script?'text/javascript':'text/html');res.end(script?js:html)});
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({headless:true,...(process.env.PACK_TEST_CHROMIUM?{executablePath:process.env.PACK_TEST_CHROMIUM,args:['--single-process','--no-zygote']}: {})});
 const page=await browser.newPage();
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.waitForTimeout(850); // The old auto-open interval was 500 ms.
 const dialog=page.locator('#packInstallGuide');await dialog.waitFor({state:'attached'});
 assert.equal(await dialog.evaluate(d=>d.open),false);
 const prevented=await page.evaluate(()=>{
  window.promptCalls=0; const event=new Event('beforeinstallprompt',{cancelable:true});
  event.prompt=()=>{promptCalls++;};event.userChoice=Promise.resolve({outcome:'accepted'});
  window.dispatchEvent(event);return event.defaultPrevented;
 });
 assert.equal(prevented,true);assert.equal(await dialog.evaluate(d=>d.open),false);
 assert.equal(await page.evaluate(()=>promptCalls),0);
 await page.getByRole('button',{name:'Open install guide'}).click();
 await dialog.waitFor({state:'visible'});
 await page.getByRole('button',{name:'Install now'}).click();
 await dialog.waitFor({state:'hidden'});
 assert.equal(await page.evaluate(()=>promptCalls),1);
 await page.getByRole('button',{name:'Open install guide'}).click();
 await page.getByRole('button',{name:'Close',exact:true}).click();
 await dialog.waitFor({state:'hidden'});
 assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Open install guide');
 console.log('No startup or native install popup; explicit menu, native action, and dismiss passed');
}finally{await browser?.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
