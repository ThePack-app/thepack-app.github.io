const {readFileSync:read}=require('node:fs');
const {equal,match}=require('node:assert/strict');
const g=read('pack-group-call-hyperlink7.js','utf8'),p=read('push.js','utf8');
function fakeElements(){const nodes=new Map();return id=>{if(!nodes.has(id))nodes.set(id,{hidden:true,textContent:'',disabled:false});return nodes.get(id);};}
async function groupTest(mic,cam,embedded,blocked,button){
 const el=fakeElements();const doc={getElementById:el,permissionsPolicy:{allowsFeature:k=>k==='microphone'?mic:cam},addEventListener(){}};
 const w={addEventListener(){},isSecureContext:true};w.top=embedded?{}:w;
 let capture=0;
 const nav={mediaDevices:{async getUserMedia(){capture++;return {getTracks:()=>[{kind:'audio',readyState:'live',stop(){}}]};}},permissions:{query:async()=>({state:'granted'})}};
 new Function('window','document','navigator','setInterval','selected','me',g)(w,doc,nav,()=>0,{id:'group'},{id:'user'});
 await el(button).onclick();equal(el('gc49OpenDirect').hidden,!blocked);equal(capture,blocked?0:1);
 if(blocked)match(el('gc49Permission').textContent,/Open Groups in its own browser tab/);
}
async function pushTest(state){
 const el=fakeElements();const doc={getElementById:id=>id==='packPushBanner'?null:el(id),querySelectorAll:()=>[]};
 const w={Notification:{permission:'granted'},PushManager:{}};w.parent=w;
 const entries=new Map();const store={getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)};
 const key=new Uint8Array(65);key[0]=4;
 const c={requests:0,subscribe:0};
 const reg={active:true,pushManager:{getSubscription:async()=>state==='unregistered'?{endpoint:'synthetic'}:null,async subscribe(){c.subscribe++;const error=new Error('gesture needed');error.name=state==='not-allowed'?'NotAllowedError':'AbortError';throw error;}}};
 const output=[];
 const harness=`\nreturn (async()=>{chPushOwner='user';chPushPrepare=async()=>({reg,key});chPushReg=async()=>reg;chPushAPI=async()=>{counts.requests++;return {registered:false}};
 const render=chPushStatus;chPushStatus=t=>{output.push(t);render(t)};
 if(state==='stale'||state==='unregistered'){chPushActive=true;chPushStage='Connected';await chPushDiagnose();return}
 await chPushInit(chPushOwner);await chPushInit(chPushOwner);})();`;
 await new Function('window','document','navigator','Notification','localStorage','reg','key','state','counts','output',p+harness)(w,doc,{serviceWorker:{},userAgent:'Chrome',platform:'Linux'},w.Notification,store,reg,key,state,c,output);
 if(state==='stale'||state==='unregistered'){
  equal(c.requests,state==='stale'?0:1);equal(el('pushTest').disabled,true);match(output.at(-1),/Not connected.*Tap Enable notifications/);
 }else{equal(c.subscribe,1);equal(c.requests,0);match(output.at(-1),state==='not-allowed'?/Automatic setup was blocked.*Tap Enable notifications/:/AbortError/);}
}
async function main(){
 match(read('groups.html','utf8'),/id="gc49OpenDirect" href="groups.html" target="_blank" rel="noopener" hidden/);
 match(read('groups.html','utf8'),/pack-group-call-hyperlink7\.js\?v=media-help1/);
 for(const page of ['index.html','groups.html'])match(read(page,'utf8'),/push\.js\?v=push-recovery2/);
 await groupTest(false,false,true,true,'gc49TestVideo');
 await groupTest(false,false,true,true,'gc49Voice');
 await groupTest(true,false,true,false,'gc49TestMic');
 await groupTest(false,false,false,false,'gc49TestVideo');
 for(const state of ['not-allowed','other','stale','unregistered'])await pushTest(state);
 console.log('8 Pack browser recovery scenarios and cache/link checks passed');
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
