// Real browser layout + production room UI against isolated synthetic signaling and a painted canvas.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const fixture=fs.readFileSync(path.join(root,'groups.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace('</body>',`<script>
let selected={id:'room',name:'Weekend Crew'},me={id:'fixture'};
const CONNECTHUB={iceServers:[]},check=r=>r.data,fixtureMembers=[{id:'a',name:'Ari'},{id:'b',name:'Moe'}];
let groupsStatus={active:false},lastVideo=false;const calls=[];
const notice=msg=>calls.push(['notice',msg]);
const db={auth:{getSession:async()=>({data:{session:null}})},rpc:async(n,p)=>{
 if(n!=='pack_gc49')throw Error(n);calls.push([p.p_action,p.p_video]);
 if(p.p_action==='state')return {data:{ok:true,...groupsStatus}};
 if(p.p_action==='join'){lastVideo=p.p_video;return {data:{ok:true,join:'z',video:p.p_video,members:fixtureMembers,signals:[]}}}
 return {data:{ok:true,video:lastVideo,members:fixtureMembers,signals:[]}};
}};
const fakeMedia=async ({video})=>{
 const stream=new MediaStream();
 if(video){
  const canvas=document.createElement('canvas');canvas.width=64;canvas.height=48;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#705079';ctx.fillRect(0,0,64,48);
  const c=canvas.captureStream(10);stream.addTrack(c.getVideoTracks()[0]);
  setTimeout(()=>{ctx.fillStyle='#506020';ctx.fillRect(0,0,64,48)},10);
 }
 return stream;
};
Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:fakeMedia});
window.RTCPeerConnection=class {
 constructor(){this.connectionState='connected';this.iceConnectionState='connected';this.signalingState='stable';this.senders=[];}
 addTrack(track){this.senders.push({track,getParameters:()=>({encodings:[]})});}
 getSenders(){return this.senders}
 getStats(){return Promise.resolve(new Map([['audio',{type:'inbound-rtp',kind:'audio',audioLevel:.12}]]))}
 close(){this.connectionState='closed';this.signalingState='closed'}
};
for(const id of ['gate','auth','packBoot']){const e=document.getElementById(id);if(e)e.hidden=true;}
for(const id of ['groupApp','groupChat']){const e=document.getElementById(id);if(e){e.hidden=false;e.classList.add('open');}}
</script><script src="pack-group-call-hyperlink7.js"></script></body>`);
const direct=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
const server=http.createServer((req,res)=>{
 const route=new URL(req.url,'http://localhost').pathname;
 if(route==='/'||route==='/direct'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(route==='/'?fixture:direct);}
 const target=path.resolve(root,'.'+route);if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()){res.writeHead(404);return res.end();}
 const mime={'.js':'application/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'};
 res.setHeader('Content-Type',mime[path.extname(target)]||'application/octet-stream');fs.createReadStream(target).pipe(res);
});
(async()=>{let b;
 try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+server.address().port;
  b=await chromium.launch({headless:true,...(process.env.PACK_TEST_CHROMIUM?{executablePath:process.env.PACK_TEST_CHROMIUM,args:['--single-process','--no-zygote']}: {})});
  const p=await b.newPage({viewport:{width:1280,height:800},serviceWorkers:'block'});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await p.goto(origin+'/');
  for(const [width,height] of [[1280,800],[1024,600],[390,844],[320,568],[844,390]]) {
   await p.setViewportSize({width,height});
   for(const mode of ['voice','video']){
    await p.locator(mode==='voice'?'#gc49Voice':'#gc49Video').evaluate(e=>e.click());
    await p.locator('#gc49Panel[data-same-room-mode='+mode+']').waitFor();
    await p.waitForFunction(()=>document.querySelectorAll('#gc49Peers .gc49Card').length===3);
    assert.equal(await p.locator('#sameRoomGroupView').isVisible(),mode==='video');
    assert.equal(await p.locator('#gc49Peers .gc49Card.sameRoomSpeaking').count(),1);
    const panels=await p.locator('#gc49Panel').boundingBox(),leave=await p.locator('#gc49Leave').boundingBox();
    assert(panels&&leave&&leave.y+leave.height<=height+1&&leave.x+leave.width<=width+1);
    assert.equal(await p.locator('#gc49Panel').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
    if(mode==='video'){
     await p.locator('#sameRoomGroupFocus').selectOption('a');
     assert.equal(await p.locator('.sameRoomFocused strong').innerText(),'Ari');
     await p.locator('#sameRoomGallery').click();
     assert.equal(await p.locator('.sameRoomFocused').count(),0);
     await p.evaluate(()=>{document.querySelector('#gc49Panel').classList.add('gcChatOpen');document.querySelector('#gcChatDrawer').hidden=false});
     const chat=await p.locator('#gcChatDrawer').boundingBox();
     assert(chat&&chat.height>=90&&chat.y+chat.height<=leave.y+1, JSON.stringify({chat,leave,width,height}));
     await p.evaluate(()=>{document.querySelector('#gc49Panel').classList.remove('gcChatOpen');document.querySelector('#gcChatDrawer').hidden=true});
    }
    await p.locator('#gc49Leave').click();
    await p.locator('#gc49Panel').waitFor({state:'hidden'});
    assert.equal(await p.locator('#gc49Peers .gc49Card').count(),1);
   }
   console.log('Same Room group voice + video and call controls passed at '+width+'x'+height);
  }
  for(const [width,height] of [[1366,768],[390,844],[320,640]]) {
   await p.setViewportSize({width,height});await p.goto(origin+'/direct');
   await p.evaluate(()=>{
    const e=id=>document.getElementById(id);document.documentElement.dataset.genesisTheme='genesis';
    for(const id of ['auth','packBoot','auroraMaintenance','welcome','incomingControls']){if(e(id)) e(id).hidden=true;}
    for(const id of ['app','chat','callPanel','activeControls'])e(id).hidden=false;
    e('app').classList.add('chatOpen','sameRoom');e('callName').textContent='Ari';e('callStatus').textContent='Connected';
   });
   let full=await p.locator('#callPanel .callWindow').boundingBox();
   assert(full&&full.x>=0&&full.x+full.width<=width+1&&full.y+full.height<=height+1);
   for(const id of ['mute','camera','hangup'])assert.equal(await p.locator('#'+id).isVisible(),true);
   await p.evaluate(()=>{document.body.classList.add('packCallDocked');document.getElementById('callPanel').classList.add('callMini');});
   const mini=await p.locator('#callPanel .callWindow').boundingBox(),compose=await p.locator('#messageForm').boundingBox();
   assert(mini&&mini.height<65&&compose&&mini.x>=0&&mini.x+mini.width<=width+1,JSON.stringify({mini,compose,width,height}));
   assert(mini.y+mini.height<=compose.y+1||mini.y>=compose.y+compose.height-1,JSON.stringify({mini,compose,width,height}));
   console.log('Same Room direct call stage + compact call layout passed at '+width+'x'+height);
  }
  assert.deepEqual(errors,[]);
 }finally{if(b)await b.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});
