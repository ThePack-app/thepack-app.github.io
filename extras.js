// ConnectHub 4: private attachments, reactions, saved messages, replies and screen sharing.
let extraReply=null,extraFile=null,extraReactions=[],extraSaved=new Set(),extraAt=0,extraBusy=false,extraRecord=null,extraRecordStream=null,extraRecordTimer=null;
const extraEmoji=['❤️','👍','😂','😍','😮','😢','🔥'];
const extraTypes=['image/jpeg','image/png','image/webp','image/gif','application/pdf','audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav','video/mp4','video/webm','text/plain'];
function extraButton(t,fn){const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=safe(fn);return b}
function extraSummary(m){return m.removed?'Message removed':m.attachment_name?(m.body==='Attachment'?'':m.body+' · ')+m.attachment_name:m.body}
function extraComposer(){show('replyBar',!!extraReply);$('replyText').textContent=extraReply?'Replying to '+(extraReply.sender===user?.id?'yourself':nameFor(extraReply.sender))+': '+extraSummary(extraReply).slice(0,110):'';show('attachmentBar',!!extraFile);$('attachmentText').textContent=extraFile?extraFile.name+' · '+Math.max(1,Math.round(extraFile.size/1024))+' KB':'';$('message').required=!extraFile;photoPreview($('attachmentPreview'),extraFile);}
function extraReset(){extraReply=null;extraFile=null;$('filePicker').value='';extraComposer()}
function extraChoose(f){if(!f)return;const type=f.type.split(';')[0];if(!extraTypes.includes(type))throw Error('Choose a supported photo, video, audio, PDF or text file.');if(f.size>10485760)throw Error('Maximum attachment size is 10 MB.');extraFile=f;extraComposer()}
async function extraSend(){
 if(!peer||!user)return;
 const dest=peer.id,me=user.id,session=ngRecentGeneration,draft=$('message').value.trim(),body=draft.replace(/^\/\//,'/'),file=extraFile,reply=extraReply,silent=$('ngSilent').checked,ttl=$('packTTL').value;
 if(!body&&!file)return;
 const btn=$('messageForm').querySelector('button[type=submit]'),status=$('genesisSendStatus');
 if(btn.disabled)return;
 if(navigator.onLine===false){ngSaveDraft();throw Error('You are offline. Your text remains in the composer; reconnect to send.')}
 btn.disabled=true;btn.setAttribute('aria-busy','true');
 const paint=t=>{if(user?.id===me&&ngRecentGeneration===session&&peer?.id===dest&&status){status.textContent=t;status.hidden=!t}};
 const nova=typeof window!=='undefined'?window.PackNova:null;
 const retry=nova?.retry||((task)=>task());
 const transient=nova?.isTransient||(()=>false);
 const failure=error=>{const out=new Error(error?.message||'Message service request failed');out.code=error?.code;out.status=error?.status;out.statusCode=error?.statusCode;return out};
 ngSaveDraft();paint(file?'Preparing attachment…':'Sending…');
 try{
  let fields={recipient:dest,body:body||'Attachment',silent};
  if(ttl)fields.ttl_seconds=Number(ttl);
  if(reply)fields.reply_to=reply.id;
  if(file){
   const path=me+'/'+dest+'/'+crypto.randomUUID(),type=file.type.split(';')[0];
   await retry(async()=>{
    if(user?.id!==me||ngOwner!==me||session!==ngRecentGeneration)throw Error('Session changed');
    const result=await db.storage.from('ch-media').upload(path,file,{contentType:type,upsert:false});
    if(result.error){const status=Number(result.error.statusCode||result.error.status);if(status!==409&&!/already exists|resource exists/i.test(result.error.message||''))throw failure(result.error);return {recovered:true}}
    return result.data;
   },{retries:2,baseDelay:400,maxDelay:1600,onRetry:n=>paint('Connection is slow. Retrying attachment '+n+'/2…')});
   fields={...fields,attachment_path:path,attachment_name:file.name.slice(0,180),attachment_type:type};
   paint('Sending attachment…');
  }
  if(user?.id!==me||ngOwner!==me||session!==ngRecentGeneration)throw Error('Session changed');
  const messageId=crypto.randomUUID();
  const persist=async()=>{
   if(user?.id!==me||ngOwner!==me||session!==ngRecentGeneration)throw Error('Session changed');
   const result=await db.from('ch_messages').insert({...fields,id:messageId}).select().single();
   if(!result.error)return result.data;
   // A request may reach the database while its response is lost. Reuse the same
   // UUID and check it before retrying so a slow connection cannot double-send.
   if(transient(result.error)||result.error.code==='23505'){
    const known=await db.from('ch_messages').select('*').eq('id',messageId).maybeSingle();
    if(!known.error&&known.data)return known.data;
   }
   throw failure(result.error);
  };
  const m=await retry(persist,{retries:3,baseDelay:300,maxDelay:1800,onRetry:n=>paint('Connection slowed. Nova is retrying your message '+n+'/3…')});
  if(user?.id!==me||ngOwner!==me||session!==ngRecentGeneration)return;
  ngSent(dest,draft);
  if(peer?.id===dest){
   if($('message').value.trim()===draft)$('message').value='';
   if(extraFile===file){extraFile=null;$('filePicker').value=''}
   if(extraReply===reply)extraReply=null;
   extraComposer();
   if($('ngSilent').checked===silent)$('ngSilent').checked=false;
   ngSaveDraft();
   $('messageForm').dataset.typing=String(!!$('message').value.trim());
  }
  onMessage(m);paint(messageHistory.before?'Sent.':'');
 }catch(e){
  paint('Send not confirmed. Your draft is still here; check the conversation before retrying.');
  if(user?.id===me&&ngRecentGeneration===session&&peer?.id===dest)ngSaveDraft();
  throw e;
 }finally{btn.disabled=false;btn.removeAttribute('aria-busy')}
}
async function extraLoad(force=false){if(!user||!peer||extraBusy||(!force&&Date.now()-extraAt<6000))return;extraBusy=true;extraAt=Date.now();const me=user.id,id=peer.id,history=messageHistory,page=history.before;try{const ids=[...messages.keys()];const [r,s]=await Promise.all([ids.length?db.from('ch_reactions').select('message_id,user_id,emoji').in('message_id',ids):Promise.resolve({data:[]}),db.from('ch_saved').select('message_id').eq('user_id',me).limit(1000)]);if(user?.id!==me||peer?.id!==id||history!==messageHistory||page!==history.before)return;const next=check(r),saved=new Set(check(s).map(x=>x.message_id));const changed=JSON.stringify(next)!==JSON.stringify(extraReactions)||JSON.stringify([...saved])!==JSON.stringify([...extraSaved]);extraReactions=next;extraSaved=saved;if(changed)renderMessages()}finally{extraBusy=false}}
async function extraReact(m,emoji){const old=extraReactions.find(x=>x.message_id===m.id&&x.user_id===user.id);if(old?.emoji===emoji)check(await db.from('ch_reactions').delete().eq('message_id',m.id).eq('user_id',user.id));else if(old)check(await db.from('ch_reactions').update({emoji}).eq('message_id',m.id).eq('user_id',user.id));else check(await db.from('ch_reactions').insert({message_id:m.id,emoji}));extraReactions=extraReactions.filter(x=>!(x.message_id===m.id&&x.user_id===user.id));if(old?.emoji!==emoji)extraReactions.push({message_id:m.id,user_id:user.id,emoji});renderMessages();extraLoad(true).catch(()=>{})}
async function extraSave(m){if(extraSaved.has(m.id)){check(await db.from('ch_saved').delete().eq('message_id',m.id).eq('user_id',user.id));extraSaved.delete(m.id);notice('Removed from saved messages')}else{check(await db.from('ch_saved').insert({message_id:m.id}));extraSaved.add(m.id);notice('Message saved')}renderMessages()}
async function extraDownload(m){const blob=check(await db.storage.from('ch-media').download(m.attachment_path));const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=m.attachment_name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)}
async function extraPreview(m){const box=$('mediaContent');box.replaceChildren();$('mediaTitle').textContent=m.attachment_name;$('mediaDialog').showModal();const blob=check(await db.storage.from('ch-media').download(m.attachment_path));if(!$('mediaDialog').open)return;const type=m.attachment_type;let node;if(type.startsWith('image/')){node=document.createElement('img');node.alt=m.attachment_name}else if(type.startsWith('audio/')){node=document.createElement('audio');node.controls=true}else if(type.startsWith('video/')){node=document.createElement('video');node.controls=true;node.playsInline=true}else{box.append(extraButton('Download file',()=>extraDownload(m)));return}const url=URL.createObjectURL(blob);node.src=url;box.append(node);$('mediaDialog').addEventListener('close',()=>{node.removeAttribute('src');URL.revokeObjectURL(url)},{once:true})}
function extraDecorate(m,row,b,t){if(m.reply_to&&!m.removed){const quoted=messages.get(m.reply_to);const text=quoted?extraSummary(quoted).slice(0,150):'Earlier message';const q=quoted?.removed?document.createElement('div'):extraButton(text,()=>openReplyTarget(m.reply_to));q.className='quote genesisReplyQuote';q.textContent=text;if(q.tagName==='BUTTON')q.setAttribute('aria-label','Go to original message: '+text);b.prepend(q)}if(m.removed){b.classList.add('removed');const actions=document.createElement('div');actions.className='messageActions';packDMDeleteButtons(m,actions);if(actions.childElementCount)row.append(actions);return}if(m.edited_at)t.append(' · Edited');if(m.expires_at)t.append(' · Disappears '+new Date(m.expires_at).toLocaleString());if(m.attachment_path){const file=document.createElement('div');file.className='fileCard';file.append(document.createTextNode('📎 '+m.attachment_name),extraButton('Open',()=>extraPreview(m)),extraButton('Download',()=>extraDownload(m)));if(m.attachment_type?.startsWith('image/'))b.append(photoInline('ch-media',m.attachment_path,m.attachment_name,()=>extraPreview(m)));b.append(file)}const reactions=extraReactions.filter(x=>x.message_id===m.id);if(reactions.length){const line=document.createElement('div');line.className='reactionLine';for(const emoji of [...new Set(reactions.map(x=>x.emoji))]){line.append(extraButton(emoji+' '+reactions.filter(x=>x.emoji===emoji).length,()=>extraReact(m,emoji)))}row.append(line)}const actions=document.createElement('div');actions.className='messageActions';actions.append(packSpeakButton(m,m.sender===user.id?profile.display_name:nameFor(m.sender)),extraButton('↩ Reply',()=>{extraReply=m;extraComposer();$('message').focus()}),extraButton('☺ React',()=>{const el=$('reactionGrid');el.replaceChildren(...extraEmoji.map(e=>extraButton(e,async()=>{$('reactionDialog').close();await extraReact(m,e)})));$('reactionDialog').showModal()}),extraButton(extraSaved.has(m.id)?'★ Saved':'☆ Save',()=>extraSave(m)));if(!m.attachment_path&&!m.expires_at)actions.append(extraButton('Forward',()=>packForward(m)));if(m.sender===user.id){actions.append(extraButton('Edit',()=>{ $('editMessageValue').value=m.body;$('editMessageDialog').dataset.id=m.id;$('editMessageDialog').showModal()}),extraButton('Remove',async()=>{if(!confirm('Remove this message for both participants?'))return;const r=check(await db.from('ch_messages').update({removed:true}).eq('id',m.id).select().single());applyMessageUpdate(r)}))}packDMDeleteButtons(m,actions);row.append(actions)}
async function extraLibrary(kind){const me=user.id,d=$('libraryDialog'),box=$('libraryList');$('libraryTitle').textContent=kind==='saved'?'Saved messages':'Shared files';box.replaceChildren();d.showModal();let rows;if(kind==='saved'){const refs=check(await db.from('ch_saved').select('message_id').order('created_at',{ascending:false}).limit(100));rows=refs.length?check(await db.from('ch_messages').select('*').in('id',refs.map(x=>x.message_id)).eq('removed',false).order('created_at',{ascending:false})):[]}else if(peer){const id=peer.id;rows=check(await db.from('ch_messages').select('*').or('and(sender.eq.'+me+',recipient.eq.'+id+'),and(sender.eq.'+id+',recipient.eq.'+me+')').not('attachment_path','is',null).eq('removed',false).order('created_at',{ascending:false}).limit(100))}else rows=[];if(user?.id!==me||!d.open)return;for(const m of rows){const row=document.createElement('div');row.className='libraryRow';const t=document.createElement('strong');t.textContent=extraSummary(m);const sub=document.createElement('small');sub.textContent=new Date(m.created_at).toLocaleString();row.append(t,sub);if(m.attachment_path)row.append(extraButton('Open attachment',()=>{d.close();return extraPreview(m)}));row.append(extraButton('Open conversation',async()=>{const id=m.sender===me?m.recipient:m.sender;const c=contacts.find(x=>x.id===id);if(!c)throw Error('Contact not available');d.close();await selectPeer(c)}));box.append(row)}if(!rows.length)box.textContent='Nothing here yet.'}
async function extraRecordVoice(){if(extraRecord){extraRecord.stop();return}if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error('Voice recording is not supported by this browser');const dest=peer?.id,me=user?.id;const stream=await navigator.mediaDevices.getUserMedia({audio:true});if(!peer||peer.id!==dest||user?.id!==me){stream.getTracks().forEach(t=>t.stop());return}extraRecordStream=stream;let rec;try{rec=new MediaRecorder(stream)}catch(e){stream.getTracks().forEach(t=>t.stop());throw e}const chunks=[];extraRecord=rec;rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};rec.onstop=()=>{clearTimeout(extraRecordTimer);stream.getTracks().forEach(t=>t.stop());extraRecord=null;extraRecordStream=null;$('voiceNote').textContent='🎙';if(peer?.id!==dest||user?.id!==me||!chunks.length)return;try{const type=(rec.mimeType||chunks[0].type).split(';')[0],ext=type.includes('mp4')?'m4a':type.includes('ogg')?'ogg':'webm';extraChoose(new File(chunks,'voice-note-'+Date.now()+'.'+ext,{type}));notice('Voice note ready. Press Send to share.')}catch(e){report(e)}};rec.start();$('voiceNote').textContent='⏹ Stop';extraRecordTimer=setTimeout(()=>{if(rec.state==='recording')rec.stop()},60000)}
function extraStopRecord(){if(extraRecord?.state==='recording'){extraRecord.onstop=null;extraRecord.stop()}extraRecordStream?.getTracks().forEach(t=>t.stop());clearTimeout(extraRecordTimer);extraRecord=null;extraRecordStream=null;$('voiceNote').textContent='🎙'}
function extraScreenDraw(context, video, x, y, width, height) {
  const scale = Math.min(width / video.videoWidth, height / video.videoHeight);
  const frameWidth = video.videoWidth * scale;
  const frameHeight = video.videoHeight * scale;
  context.drawImage(video, x + (width - frameWidth) / 2, y + (height - frameHeight) / 2, frameWidth, frameHeight);
}

function extraScreenComposite(source, cameraTrack) {
  // Decode the already-authorized camera independently of the self-view layout.
  // Minimizing or hiding that preview must not interrupt the outgoing video.
  if (!cameraTrack || cameraTrack.readyState !== 'live') return null;
  const canvas = document.createElement('canvas');
  if (typeof canvas.captureStream !== 'function') return null;
  const context = canvas.getContext('2d', {alpha: false});
  if (!context) return null;
  const camera = document.createElement('video');
  camera.className = 'packShareCameraSource';
  camera.setAttribute('aria-hidden', 'true');
  camera.muted = true;
  camera.playsInline = true;
  let output, timer, stopped = false;
  const stop = () => {
    stopped = true;
    clearInterval(timer);
    output?.getTracks().forEach(track => track.stop());
    camera.pause();
    camera.srcObject = null;
    camera.remove();
  };
  try {
    document.body.append(camera);
    camera.srcObject = new MediaStream([cameraTrack]);
    camera.play().catch(() => {}); // Never ask for devices or turn the camera on here.
    canvas.width = 1280;
    canvas.height = 720;
    const paint = () => {
      if (stopped || source.readyState < 2 || !source.videoWidth || !source.videoHeight) return;
      context.fillStyle = '#101820';
      context.fillRect(0, 0, canvas.width, canvas.height);
      extraScreenDraw(context, source, 0, 0, canvas.width, canvas.height);
      if (!cameraTrack.enabled || cameraTrack.muted || cameraTrack.readyState !== 'live' || !camera.videoWidth || !camera.videoHeight || camera.readyState < 2) return;
      const width = 256, height = 144, inset = 20;
      const x = canvas.width - width - inset, y = canvas.height - height - inset;
      context.fillStyle = '#101820';
      context.fillRect(x - 3, y - 3, width + 6, height + 6);
      context.strokeStyle = '#dce9de';
      context.lineWidth = 2;
      context.strokeRect(x - 3, y - 3, width + 6, height + 6);
      extraScreenDraw(context, camera, x, y, width, height);
    };
    paint();
    output = canvas.captureStream(20);
    const track = output.getVideoTracks()[0];
    if (!track) throw Error('Could not prepare the shared video');
    try { track.contentHint = 'detail'; } catch {}
    timer = setInterval(paint, 50);
    return {track, stop};
  } catch (error) {
    stop();
    return null;
  }
}

function extraScreenUnavailable() {
  if (!window.isSecureContext) return 'Screen sharing requires HTTPS.';
  if (typeof navigator.mediaDevices?.getDisplayMedia === 'function') return '';
  if (/SamsungBrowser/i.test(navigator.userAgent)) {
    return 'Samsung Internet can view shared screens. To share yours, join from a computer, such as a Chromebook.';
  }
  return 'To share your screen, join from a browser with screen capture, such as Chrome on a computer.';
}

function extraScreenStatus(text) {
  const status = $('screenShareStatus');
  status.textContent = text;
  status.hidden = !text;
}

function extraScreenPresentation(enabled) {
  const preview = $('screenPreview'), remote = $('remoteVideo');
  if (!preview || !remote) return;
  if (enabled) {
    Object.assign(preview.style, {position:'absolute', inset:'0', width:'100%', height:'100%', objectFit:'contain'});
    Object.assign(remote.style, {position:'absolute', top:'auto', right:'10px', bottom:'10px', left:'auto', width:'clamp(68px,24%,220px)', height:'clamp(55px,32%,150px)', maxWidth:'none', objectFit:'cover', zIndex:'3'});
  } else {
    for (const name of ['position','inset','top','right','bottom','left','width','height','max-width','object-fit','z-index']) {
      preview.style.removeProperty(name); remote.style.removeProperty(name);
    }
  }
}

function extraScreenClearPreview(screen) {
  const preview = $('screenPreview');
  if (screen && preview.srcObject === screen) {
    preview.srcObject = null;
    preview.hidden = true;
    extraScreenPresentation(false);
    $('callPanel').classList.remove('callSharing');
  }
}

function extraScreenRelease(c) {
  c.screenComposite?.stop();
  extraScreenClearPreview(c.share);
  for (const track of c.share?.getTracks() || []) {
    track.onended = null;
    track.stop();
  }
  c.screenComposite = null;
  c.screenSender = null;
  c.share = null;
}

function extraScreenButton(sharing) {
  const control = $('screenShare');
  control.textContent = sharing ? 'Stop sharing' : 'Share screen';
  control.setAttribute('aria-pressed', String(sharing));
}

async function extraScreen() {
  const c = call;
  if (!c?.video) return;
  if (c.share) return extraScreenStop(c);
  const unsupported = extraScreenUnavailable();
  extraScreenStatus(unsupported);
  if (unsupported) return;
  if (!stableConnected(c)) throw Error('Connect a video call first');
  if (c.recovery.mediaBusy) throw Error('Another media change is in progress');
  const camera = c.stream?.getVideoTracks()[0];
  const sender = c.pc.getSenders().find(item => item.track === camera);
  if (!sender) throw Error('No video track');

  c.recovery.mediaBusy = true;
  let screen, composite;
  try {
    try {
      screen = await navigator.mediaDevices.getDisplayMedia({video: true, audio: false});
    } catch (error) {
      if (call !== c) return;
      if (error.name === 'NotAllowedError') {
        extraScreenStatus('Screen sharing was canceled or blocked. Your call is still active.');
        return;
      }
      if (error.name === 'NotSupportedError' || error.name === 'NotReadableError') {
        extraScreenStatus('This browser could not share the selected screen. Try another source or join from a computer.');
        return;
      }
      throw error;
    }
    if (call !== c) return;
    const track = screen.getVideoTracks()[0];
    if (!track || track.readyState !== 'live') return;
    const preview = $('screenPreview');
    preview.srcObject = screen;
    preview.hidden = false;
    $('callPanel').classList.add('callSharing');
    extraScreenPresentation(true);
    preview.play().catch(() => {});
    const remote = $('remoteVideo');
    if (remote?.srcObject && remote.paused) remote.play().catch(() => {});
    composite = extraScreenComposite(preview, camera);
    try {
      await sender.replaceTrack(composite?.track || track);
    } catch (error) {
      if (call !== c || !composite || error.name !== 'InvalidModificationError') throw error;
      // Some older negotiated sessions accept a display track but not a canvas track.
      composite.stop();
      composite = null;
      await sender.replaceTrack(track);
    }
    if (call !== c) return;
    c.share = screen;
    c.screenComposite = composite;
    c.screenSender = sender;
    track.onended = () => extraScreenStop(c).catch(report);
    extraScreenButton(true);
    extraScreenStatus(composite
      ? 'Your screen is shared. Your camera appears in the corner only while it is on.'
      : 'Your screen is shared without your camera on this browser.');
    if (track.readyState !== 'live') await extraScreenStop(c);
  } finally {
    if (c.share !== screen) {
      composite?.stop();
      extraScreenClearPreview(screen);
      screen?.getTracks().forEach(track => track.stop());
    }
    c.recovery.mediaBusy = false;
  }
}

async function extraScreenStop(c) {
  if (!c.share || c.screenStopping) return;
  c.screenStopping = true;
  c.recovery.mediaBusy = true;
  try {
    if (call === c) await c.screenSender?.replaceTrack(c.stream?.getVideoTracks()[0] || null);
  } finally {
    extraScreenRelease(c);
    c.screenStopping = false;
    c.recovery.mediaBusy = false;
    if (call === c) {
      extraScreenButton(false);
      extraScreenStatus('');
      c.recovery.lastMode = null;
      stableQuality(c).catch(() => {});
    }
  }
}
function extraWire(){extraWireForward();photoPaste($('message'),extraChoose);button('attachBtn',()=>$('filePicker').click());$('filePicker').onchange=safe(()=>extraChoose($('filePicker').files[0]));button('clearAttachment',()=>{extraFile=null;$('filePicker').value='';extraComposer()});button('cancelReply',()=>{extraReply=null;extraComposer()});button('voiceNote',extraRecordVoice);button('savedLibrary',()=>extraLibrary('saved'));button('sharedLibrary',()=>extraLibrary('files'));for(const [id,d] of [['closeLibrary','libraryDialog'],['closeMedia','mediaDialog'],['closeReact','reactionDialog'],['cancelEditMessage','editMessageDialog']])button(id,()=>$(d).close());form('editMessageForm',async()=>{
 const id=$('editMessageDialog').dataset.id,body=$('editMessageValue').value.trim();
 const actor=user?.id,contact=peer?.id,generation=ngRecentGeneration;
 if(!actor||!contact)throw Error('Open a conversation before editing a message.');
 if(!body)throw Error('A message cannot be empty.');
 if(body.length>4000)throw Error('Messages can contain up to 4,000 characters.');
 const original=messages.get(id);
 if(!original||original.sender!==actor||original.recipient!==contact||original.removed||(original.expires_at&&Date.parse(original.expires_at)<=Date.now()))throw Error('This message is no longer available to edit.');
 const result=await db.from('ch_messages').update({body}).eq('id',id).eq('sender',actor).eq('recipient',contact).eq('removed',false).select().single();
 const saved=check(result);
 if(user?.id!==actor||peer?.id!==contact||ngRecentGeneration!==generation)return;
 if(saved.sender!==actor||saved.recipient!==contact)throw Error('The message identity could not be verified.');
 applyMessageUpdate(saved);
 if($('editMessageDialog').open&&$('editMessageDialog').dataset.id===id)$('editMessageDialog').close();
});button('screenShare',extraScreen)}

let packForwardText='';
function packForward(m){if(!contacts.length)throw Error('No contacts available');packForwardText=m.body;const s=$('forwardContact');s.replaceChildren(...contacts.map(c=>new Option(c.display_name,c.id)));$('forwardPreview').textContent=m.body;$('forwardDialog').showModal()}
function extraWireForward(){
if($('forwardCancel'))$('forwardCancel').onclick=()=>$('forwardDialog').close();
if($('forwardForm'))$('forwardForm').onsubmit=e=>{e.preventDefault();safe(async()=>{const dest=$('forwardContact').value;if(!contacts.some(c=>c.id===dest)||!packForwardText)throw Error('Contact unavailable');const row=check(await db.from('ch_messages').insert({recipient:dest,body:('Forwarded message:\n'+packForwardText).slice(0,4000)}).select().single());$('forwardDialog').close();packForwardText='';notice('Message forwarded');onMessage(row)})()};
}

/* Explicit, server-authorized direct-message removal. */
var packDMDeleteAccess;
function packDMDeleteRights() {
  const actor = user?.id, generation = ngRecentGeneration;
  if (!actor) return false;
  if (!packDMDeleteAccess || packDMDeleteAccess.actor !== actor || packDMDeleteAccess.generation !== generation) {
    packDMDeleteAccess = {actor, generation, allowed:false, retryAt:0, pending:false, removed:new Set()};
  }
  const state = packDMDeleteAccess;
  if (!state.pending && Date.now() >= state.retryAt) {
    state.pending = true;
    state.retryAt = Date.now()+120000;
    Promise.resolve(db.rpc('pack_dm_delete_v1',{p_mode:'status'})).then(result => {
      if (packDMDeleteAccess !== state || user?.id !== actor || ngRecentGeneration !== generation) return;
      const allowed = !result.error && result.data === true;
      if (allowed !== state.allowed) {
        state.allowed = allowed;
        if (peer) renderMessages();
      }
      if (result.error) state.retryAt = Date.now()+30000;
    }).catch(()=>{state.retryAt = Date.now()+30000}).finally(()=>{state.pending=false});
  }
  return state.allowed;
}
function packDMDeleteIsLocallyGone(message) {
  return !!packDMDeleteAccess && packDMDeleteAccess.actor === user?.id && packDMDeleteAccess.generation === ngRecentGeneration
    && packDMDeleteAccess.removed?.has(message.id);
}
function packDMDeleteButtons(message, actions) {
  if (!packDMDeleteRights()) return;
  const actor = user.id, generation = ngRecentGeneration;
  if (message.sender !== actor && message.recipient !== actor) return;
  const operation = async mode => {
    const choice = mode === 'both'
      ? 'Permanently delete this message from both Pack chat histories? This cannot be undone. Copies already sent in notifications, forwarded, downloaded, or saved outside this chat may still exist.'
      : 'Remove this message from your Pack chat on all your devices? The other person keeps their copy. You cannot undo this in The Pack.';
    if (!confirm(choice) || user?.id !== actor || ngRecentGeneration !== generation) return;
    const result = await db.rpc('pack_dm_delete_v1',{p_mode:mode,p_message:message.id});
    if (user?.id !== actor || ngRecentGeneration !== generation) return;
    if (result.error || result.data !== true) { notice('Deletion not confirmed. Refresh the conversation before retrying.'); return; }
    const gone = packDMDeleteAccess.removed;
    if (gone.size >= 256) gone.delete(gone.values().next().value);
    gone.add(message.id);
    genesisMessageRevision++;
    messageHistory.latestArrivals?.delete(message.id);
    messages.delete(message.id);
    if (extraReply?.id === message.id) { extraReply = null; extraComposer(); }
    extraSaved.delete(message.id);
    extraReactions = extraReactions.filter(item=>item.message_id!==message.id);
    const contact = message.sender === actor ? message.recipient : message.sender;
    if (ngRecent.get(contact)?.id === message.id) ngRecent.delete(contact);
    renderContacts();
    if (peer?.id === contact) renderMessages();
    ngRefreshRecents(true).catch(()=>{});
    hubInbox().catch(()=>{});
    notice(mode === 'both' ? 'Deleted from both Pack chats.' : 'Removed from your chat.');
  };
  if (message.sender === actor) actions.append(extraButton('Permanently delete for both',()=>operation('both')));
  actions.append(extraButton('Remove from my chat',()=>operation('mine')));
}
