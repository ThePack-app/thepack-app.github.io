// The Next Generation: device-local chat organization, accessible shortcuts and call preparation.
const ng$=id=>document.getElementById(id);
let ngOwner=null,ngPrefs={},ngRecent=new Map(),ngFilter='all',ngRecentAt=0,ngBusy=false,ngDraftPeer=null,ngDraftTimer=0,ngContactsSignature='',ngPreflight=null,ngPreflightGeneration=0,ngMeterFrame=0,ngAudioContext=null,ngSearchRun=0,ngAnnouncementAt=0,ngRecentGeneration=0,ngRecentPending=null;
function ngDefaults(){return {pins:[],names:{},folders:{},drafts:{},accent:'silver',scale:'normal',motion:true,incomingJumpScare:true,lowData:false,shortcuts:['den.html','world.html','fun.html'],folderNames:['Close friends','Family','Other']}}
function ngKey(){return 'pack-nextgen:'+ngOwner}
function ngStore(){if(!ngOwner)return;try{localStorage.setItem(ngKey(),JSON.stringify(ngPrefs))}catch{notice('Device storage is full; preferences could not be saved.')}}
function ngApply(){const d=document.documentElement.dataset;d.ngAccent=ngPrefs.accent||'silver';d.ngScale=ngPrefs.scale||'normal';d.ngMotion=ngPrefs.motion===false?'off':'on';d.ngLowData=ngPrefs.lowData?'on':'off'}
function ngInit(uid){ngClearOverview();ngRecentGeneration++;ngRecentPending=null;ngBusy=false;ngOwner=uid;ngPrefs=ngDefaults();try{const p=JSON.parse(localStorage.getItem(ngKey())||'{}');ngPrefs={...ngPrefs,...p}}catch{}ngRecent.clear();ngRecentAt=0;ngAnnouncementAt=0;ng$('ngAnnouncement').hidden=true;ngFilter='all';ngContactsSignature='';ngDraftPeer=null;ngApply();ngDrawTabs();ngShortcuts();ngConnection();ngRefreshRecents(true).catch(()=>{})}
function ngReset(){ngClearOverview();ngRecentGeneration++;ngRecentPending=null;ngBusy=false;ngSaveDraft();ngStopTest();ngOwner=null;ngPrefs=ngDefaults();ngRecent.clear();ngRecentAt=0;ngDraftPeer=null;ngContactsSignature='';ngSearchRun++;ng$('ngAnnouncement').hidden=true;ng$('ngAnnouncement').replaceChildren();for(const id of ['ngPrefsDialog','ngContactDialog','ngSearchDialog','ngPreflightDialog','ngPrivacyDialog','ngToolsDialog'])if(ng$(id)?.open)ng$(id).close();for(const k of ['ngAccent','ngScale','ngMotion','ngLowData'])delete document.documentElement.dataset[k]}
function ngName(c){return c.support_contact?'Pack Support':ngPrefs.names?.[c.id]||c.display_name}
function ngRecentMessage(m){if(!ngOwner||m.removed||m.expires_at)return;const id=m.sender===ngOwner?m.recipient:m.sender;if(id===ngOwner||![m.sender,m.recipient].includes(ngOwner))return;if(ngRecentPending)ngRecentPending.push(m);const old=ngRecent.get(id);if(!old||Date.parse(m.created_at)>=Date.parse(old.created_at))ngRecent.set(id,m)}
async function ngRefreshRecents(force=false){if(!user||ngOwner!==user.id||ngBusy||(!force&&Date.now()-ngRecentAt<(ngPrefs.lowData?90000:30000)))return;const uid=user.id,gen=ngRecentGeneration,pending=[];ngRecentPending=pending;ngBusy=true;ngRecentAt=Date.now();try{const r=await db.from('ch_messages').select('id,sender,recipient,body,attachment_name,created_at,removed,expires_at,read_at').or('sender.eq.'+uid+',recipient.eq.'+uid).eq('removed',false).is('expires_at',null).order('created_at',{ascending:false}).limit(200);if(r.error||ngOwner!==uid||gen!==ngRecentGeneration)return;ngRecentPending=null;ngRecent.clear();for(const m of [...(r.data||[]),...pending])ngRecentMessage(m);renderContacts()}finally{if(gen===ngRecentGeneration){ngRecentPending=null;ngBusy=false}}}
function ngDraftText(id) {
  const draft = ngPrefs.drafts?.[id];
  return typeof draft === 'string' ? draft.trim() : '';
}

function ngRecentTime(id) {
  return Date.parse(ngRecent.get(id)?.created_at || '1970-01-01');
}

function ngFilterContacts(list) {
  const query = ng$('search').value.trim().toLowerCase();
  return list.filter(contact => {
    if (query && !ngName(contact).toLowerCase().includes(query) && !contact.display_name.toLowerCase().includes(query)) return false;
    if (ngFilter === 'unread') return unread.has(contact.id);
    if (ngFilter === 'pinned') return ngPrefs.pins?.includes(contact.id);
    if (ngFilter === 'drafts') return !!ngDraftText(contact.id);
    if (ngFilter === 'online') return hubPresence(contact).cls === 'online';
    if (ngFilter === 'archived') return ngPrefs.folders?.[contact.id] === 'Archived';
    if (ngFilter.startsWith('folder:')) return ngPrefs.folders?.[contact.id] === ngFilter.slice(7);
    return ngPrefs.folders?.[contact.id] !== 'Archived';
  }).sort((a,b) => Number((ngPrefs.priority || []).includes(b.id)) - Number((ngPrefs.priority || []).includes(a.id))
    || Number(ngPrefs.pins?.includes(b.id)) - Number(ngPrefs.pins?.includes(a.id))
    || Number((hubPrefs.favorites || []).includes(b.id)) - Number((hubPrefs.favorites || []).includes(a.id))
    || ngRecentTime(b.id) - ngRecentTime(a.id)
    || ngName(a).localeCompare(ngName(b)));
}

function ngSetFilter(filter) {
  ngFilter = filter;
  ngDrawTabs();
  renderContacts();
}
function ngDrawTabs() {
  const tabs = ng$('ngTabs');
  const folders = ng$('genesisFolderFilter');
  tabs.replaceChildren();
  const basic = [['all','All'],['unread','Unread'],['pinned','Pinned'],['drafts','Drafts']];
  const views = [['online','Online now'],...(ngPrefs.folderNames || []).map(folder => ['folder:' + folder, folder]),['archived','Archived']];
  if (folders) {
    folders.replaceChildren(new Option('Inbox','all'), ...views.map(([value,label]) => new Option(label,value)));
    folders.value = views.some(([value]) => value === ngFilter) ? ngFilter : 'all';
    folders.onchange = () => ngSetFilter(folders.value);
  }
  for (const [id,label] of folders ? basic : [...basic,...views]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.setAttribute('aria-pressed', String(ngFilter === id));
    button.onclick = () => {
      ngSetFilter(id);
      tabs.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    };
    tabs.append(button);
  }
}
function ngPreview(contact) {
  const draft = ngDraftText(contact.id);
  const recent = ngRecent.get(contact.id);
  if (draft && peer?.id !== contact.id) return {text: 'Draft: ' + draft.slice(0, 70), kind: 'draft'};
  if (recent) return {text: (recent.sender === ngOwner ? 'You: ' : '') + packPreviewText(recent), kind: 'recent'};
  return {text: '', kind: ''};
}

function ngContactDetails(contact, wrap, button) {
  const name = wrap.firstChild;
  const preview = wrap.lastChild;
  const pinned = ngPrefs.pins?.includes(contact.id);
  const favorite = (hubPrefs.favorites || []).includes(contact.id);
  const priority = (ngPrefs.priority || []).includes(contact.id);
  const label = document.createElement('span');
  label.className = 'genesisContactLabel';
  label.textContent = ngName(contact);
  name.replaceChildren(label);
  name.classList.add('genesisContactName');
  if (pinned || favorite || priority) {
    const tag = document.createElement('small');
    tag.className = 'genesisContactTag';
    tag.textContent = priority ? 'Priority' : pinned ? 'Pinned' : 'Favorite';
    name.append(tag);
  }
  const meta = document.createElement('div');
  meta.className = 'genesisContactMeta';
  button.append(meta);
  const summary = ngPreview(contact);
  if (summary.text) preview.textContent = summary.text;
  if (summary.kind === 'draft') preview.classList.add('ngContactDraft');
  if (summary.kind === 'recent') {
    const time = document.createElement('small');
    time.className = 'ngContactTime';
    const when = new Date(ngRecentTime(contact.id));
    time.textContent = when.toDateString() === new Date().toDateString()
      ? when.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})
      : when.toLocaleDateString([], {month:'short',day:'numeric'});
    meta.append(time);
  }
  button.classList.toggle('genesisUnread', !!unread.get(contact.id));
}
let ngResumeSignature = '';

function ngClearOverview() {
  ngResumeSignature = '';
  ng$('genesisResume').hidden = true;
  ng$('genesisResumeList').replaceChildren();
  ng$('contacts').replaceChildren();
  const active = ng$('ngActiveStrip');
  active.replaceChildren();
  delete active.dataset.signature;
}

function ngRenderResume() {
  const section = ng$('genesisResume');
  const box = ng$('genesisResumeList');
  const recent = contacts.filter(contact => ngPrefs.folders?.[contact.id] !== 'Archived'
    && (unread.get(contact.id) || ngDraftText(contact.id) || ngRecent.has(contact.id)))
    .sort((a,b) => Number(!!unread.get(b.id)) - Number(!!unread.get(a.id))
      || Number(!!ngDraftText(b.id)) - Number(!!ngDraftText(a.id))
      || ngRecentTime(b.id) - ngRecentTime(a.id))
    .slice(0,4);
  section.hidden = recent.length === 0;
  const cards = recent.map(contact => {
    const preview = ngPreview(contact);
    return {contact, caption: preview.text || 'Open conversation', kind: preview.kind, count: unread.get(contact.id) || 0};
  });
  const signature = JSON.stringify(cards.map(({contact,caption,kind,count}) => [contact.id,contact.avatar_path,ngName(contact),caption,kind,count]));
  if (signature === ngResumeSignature) return;
  ngResumeSignature = signature;
  const focused = box.contains(document.activeElement) ? document.activeElement.closest('button')?.dataset.contactId : null;
  box.replaceChildren();
  for (const {contact,caption,kind,count} of cards) {
    const button = document.createElement('button');
    const avatar = document.createElement('span');
    const copy = document.createElement('span');
    const name = document.createElement('strong');
    const preview = document.createElement('small');
    button.className = 'genesisResumeCard';
    button.type = 'button';
    button.dataset.contactId = contact.id;
    avatar.className = 'avatar';
    avatar.textContent = initials(contact.display_name);
    avatar.setAttribute('aria-hidden','true');
    photoAvatar(avatar,contact);
    copy.className = 'genesisResumeCopy';
    name.textContent = ngName(contact);
    preview.textContent = caption;
    if (kind === 'draft') preview.className = 'ngContactDraft';
    copy.append(name,preview);
    button.append(avatar,copy);
    if (count) {
      const badge = document.createElement('span');
      badge.className = 'genesisResumeUnread';
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.setAttribute('aria-label', count + ' unread messages');
      button.append(badge);
    }
    button.onclick = safe(() => selectPeer(contact));
    box.append(button);
    if (contact.id === focused) button.focus({preventScroll:true});
  }
}

function ngRenderSummary() {
  const active = contacts.filter(contact => hubPresence(contact).cls === 'online');
  const strip = ng$('ngActiveStrip');
  const signature = active.slice(0,12).map(contact => contact.id + ngName(contact) + contact.avatar_path).join('|');
  if (strip.dataset.signature !== signature) {
    strip.dataset.signature = signature;
    strip.replaceChildren();
    for (const contact of active.slice(0,12)) {
      const button = document.createElement('button');
      const avatar = document.createElement('div');
      const name = document.createElement('span');
      button.type = 'button';
      avatar.className = 'avatar';
      avatar.textContent = initials(contact.display_name);
      photoAvatar(avatar,contact);
      const fullName = ngName(contact);
      name.textContent = fullName.split(/\s+/)[0];
      button.setAttribute('aria-label', 'Open chat with ' + fullName);
      button.title = fullName;
      button.append(avatar,name);
      button.onclick = safe(() => selectPeer(contact));
      strip.append(button);
    }
  }
  ng$('ngOnlineCount').textContent = active.length;
  ng$('ngUnreadCount').textContent = [...unread.values()].reduce((total,count) => total + count,0);
  ng$('ngPinnedCount').textContent = (ngPrefs.pins || []).filter(id => contacts.some(contact => contact.id === id)).length;
  ng$('ngDraftCount').textContent = contacts.filter(contact => !!ngDraftText(contact.id)).length;
  ngRenderResume();
}
function ngContactSignature(list){return JSON.stringify([peer?.id,ngFilter,list.map(c=>[c.id,c.display_name,c.avatar_path,hubPresence(c).text,ngName(c),ngPrefs.pins?.includes(c.id),(ngPrefs.priority||[]).includes(c.id),hubPrefs.favorites?.includes(c.id),unread.get(c.id)||0,ngPrefs.drafts?.[c.id],ngRecent.get(c.id)?.id,ngRecent.get(c.id)?.body,ngRecent.get(c.id)?.attachment_name,ngRecent.get(c.id)?.read_at])])}
function ngSaveDraft(){if(!ngOwner||!ngDraftPeer)return;clearTimeout(ngDraftTimer);const text=ng$('message').value.slice(0,4000);ngPrefs.drafts=ngPrefs.drafts||{};if(text)ngPrefs.drafts[ngDraftPeer]=text;else delete ngPrefs.drafts[ngDraftPeer];ngStore()}
function ngLoadDraft(id){ngDraftPeer=id;ng$('message').value=ngPrefs.drafts?.[id]||'';ng$('ngDraftNotice').hidden=!ng$('message').value;ng$('ngDraftNotice').textContent='Draft restored from this device';ng$('messageForm').dataset.typing=String(!!ng$('message').value.trim())}
function ngSent(id,sentText){if(ngPrefs.drafts&&(sentText===undefined||ngPrefs.drafts[id]?.trim()===sentText))delete ngPrefs.drafts[id];ngStore();if(ngDraftPeer===id)ng$('ngDraftNotice').hidden=true}
function ngOpenContact(){if(!peer)return;const id=peer.id;ng$('ngContactDialog').dataset.peer=id;ng$('ngNick').value=ngPrefs.names?.[id]||'';ng$('ngPin').checked=ngPrefs.pins?.includes(id)||false;ng$('eclipsePriority').checked=(ngPrefs.priority||[]).includes(id);const sel=ng$('ngFolder');sel.replaceChildren(new Option('Inbox',''),...(ngPrefs.folderNames||[]).map(x=>new Option(x,x)),new Option('Archived','Archived'));sel.value=ngPrefs.folders?.[id]||'';ng$('ngContactDialog').showModal();window.PackContactPrivacy?.open(id)}
function ngSaveContact(){const id=ng$('ngContactDialog').dataset.peer;if(!contacts.some(c=>c.id===id))return;ngPrefs.names=ngPrefs.names||{};ngPrefs.folders=ngPrefs.folders||{};const nick=ng$('ngNick').value.trim().slice(0,40),folder=ng$('ngFolder').value;if(nick)ngPrefs.names[id]=nick;else delete ngPrefs.names[id];if(folder)ngPrefs.folders[id]=folder;else delete ngPrefs.folders[id];const p=new Set(ngPrefs.pins||[]);ng$('ngPin').checked?p.add(id):p.delete(id);ngPrefs.pins=[...p];const pri=new Set(ngPrefs.priority||[]);ng$('eclipsePriority').checked?pri.add(id):pri.delete(id);ngPrefs.priority=[...pri];ngStore();ng$('ngContactDialog').close();if(peer?.id===id)ng$('peerName').textContent=ngName(peer);renderContacts();notice('Conversation preferences saved on this device.')}
function ngMessageRow(m,row,stamp){row.dataset.messageId=m.id;const line=document.createElement('div');line.className='ngStampRow';stamp.replaceWith(line);line.append(stamp);if(!m.removed||row.querySelector('.messageActions')){const more=document.createElement('button');more.type='button';more.className='ngMessageMore';more.textContent='•••';more.setAttribute('aria-label','Message options');more.setAttribute('aria-expanded',String(row.classList.contains('ngActions')));const toggle=()=>{const open=row.classList.toggle('ngActions');more.setAttribute('aria-expanded',String(open))};more.onclick=toggle;line.append(more);let timer,x,y,swiped=false;const cancel=()=>{clearTimeout(timer)};row.addEventListener('pointerdown',e=>{if(e.target.closest('button,a,audio,video,input')||e.pointerType==='mouse')return;x=e.clientX;y=e.clientY;swiped=false;timer=setTimeout(()=>{row.classList.add('ngActions');more.setAttribute('aria-expanded','true')},500)});row.addEventListener('pointermove',e=>{if(x===undefined)return;const dx=e.clientX-x,dy=e.clientY-y;if(Math.abs(dx)>12||Math.abs(dy)>12)cancel();if(!swiped&&Math.abs(dx)>65&&Math.abs(dy)<35){swiped=true;extraReply=m;extraComposer();notice('Reply selected')}});for(const ev of ['pointerup','pointercancel','pointerleave'])row.addEventListener(ev,()=>{cancel();x=y=undefined});const actions=row.querySelector('.messageActions');if(actions&&!m.attachment_path&&!m.expires_at)actions.append(extraButton('Copy text',async()=>{await navigator.clipboard.writeText(m.body);notice('Copied')}));if(actions&&'Translator'in window&&!m.attachment_path&&!m.expires_at)actions.append(extraButton('Translate',async()=>{const language=prompt('Target language code (es, fr, de, en…)','es');if(!language||!/^[a-z]{2,3}(-[A-Z]{2})?$/.test(language))return;if(!('LanguageDetector'in window))throw Error('Browser language detection is unavailable');const d=await LanguageDetector.create();let translator;try{const detected=(await d.detect(m.body))[0]?.detectedLanguage;if(!detected||detected==='und')throw Error('Could not detect message language');translator=await Translator.create({sourceLanguage:detected,targetLanguage:language});const translated=await translator.translate(m.body);if(row.isConnected){const p=document.createElement('div');p.className='quote';p.textContent='Translation: '+translated;row.append(p)}}finally{d.destroy?.();translator?.destroy?.()}}))}}
function ngConnection(){const el=ng$('ngConnection');if(el){el.textContent=navigator.onLine?'Online':'Offline · drafts saved';el.dataset.offline=String(!navigator.onLine)}}
const ngDestinations=[['den.html','The Den'],['den.html#post','Moonlight Feed'],['world.html','Pack World'],['fun.html','Arcade'],['groups.html','Groups'],['studio.html','My Pack'],['index.html?watch=1','Watch parties'],['index.html?radio=1','Pack Radio'],['index.html?music=1','Pack Music']];
function ngShortcuts(){const el=ng$('ngQuickLinks');el.replaceChildren();for(const url of (ngPrefs.shortcuts||[])){const match=ngDestinations.find(x=>x[0]===url);if(!match)continue;const a=document.createElement('a');a.href=match[0];a.textContent=match[1]+' →';el.append(a)}}
function ngOpenPrefs(){ng$('ngAccent').value=ngPrefs.accent||'silver';ng$('ngScale').value=ngPrefs.scale||'normal';ng$('ngMotion').checked=ngPrefs.motion!==false;ng$('ngIncomingJumpScare').checked=ngPrefs.incomingJumpScare!==false;ng$('ngLowData').checked=!!ngPrefs.lowData;ng$('eclipseWords').value=(ngPrefs.highlightWords||[]).join(', ');ng$('ngFolderNames').value=(ngPrefs.folderNames||[]).join(', ');const el=ng$('ngShortcutChoices');el.replaceChildren();for(const [url,name] of ngDestinations){const l=document.createElement('label'),i=document.createElement('input');l.className='switchRow';i.type='checkbox';i.value=url;i.checked=(ngPrefs.shortcuts||[]).includes(url);l.append(document.createTextNode(name),i);el.append(l)}ng$('ngPrefsDialog').showModal()}
function ngSavePrefs(){ngPrefs.accent=ng$('ngAccent').value;ngPrefs.scale=ng$('ngScale').value;ngPrefs.motion=ng$('ngMotion').checked;ngPrefs.incomingJumpScare=ng$('ngIncomingJumpScare').checked;ngPrefs.lowData=ng$('ngLowData').checked;ngPrefs.highlightWords=[...new Set(ng$('eclipseWords').value.split(',').map(x=>x.trim().toLowerCase().slice(0,40)).filter(Boolean))].slice(0,12);ngPrefs.folderNames=[...new Set(ng$('ngFolderNames').value.split(',').map(x=>x.trim().slice(0,24)).filter(x=>x&&x!=='Archived'))].slice(0,6);for(const id of Object.keys(ngPrefs.folders||{})){const f=ngPrefs.folders[id];if(f!=='Archived'&&!ngPrefs.folderNames.includes(f))delete ngPrefs.folders[id]}ngPrefs.shortcuts=[...ng$('ngShortcutChoices').querySelectorAll('input:checked')].map(x=>x.value).slice(0,9);ngFilter='all';ngStore();ngApply();ngDrawTabs();ngShortcuts();renderContacts();ng$('ngPrefsDialog').close();notice('Preferences saved.')}
async function ngSearch(){const query=ng$('ngSearchText').value.trim(),box=ng$('ngSearchResults'),uid=user?.id,run=++ngSearchRun;box.replaceChildren();if(!uid||query.length<2){box.textContent='Enter at least two characters.';return}for(const c of contacts.filter(c=>ngName(c).toLowerCase().includes(query.toLowerCase())||c.display_name.toLowerCase().includes(query.toLowerCase()))){const b=extraButton(ngName(c),()=>{ng$('ngSearchDialog').close();return selectPeer(c)});b.className='ngSearchResult';box.append(b)}const r=await db.from('ch_messages').select('id,sender,recipient,body,created_at').or('sender.eq.'+uid+',recipient.eq.'+uid).eq('removed',false).is('expires_at',null).ilike('body','%'+query.replace(/[%_\\]/g,x=>'\\'+x)+'%').order('created_at',{ascending:false}).limit(40);if(run!==ngSearchRun||user?.id!==uid||!ng$('ngSearchDialog').open)return;if(r.error){box.append(document.createTextNode('Message search is unavailable.'));return}for(const m of r.data||[]){const other=m.sender===uid?m.recipient:m.sender,c=contacts.find(c=>c.id===other);if(!c)continue;const b=extraButton(ngName(c),()=>{ng$('ngSearchDialog').close();return openMessageMatch(c,m)});b.className='ngSearchResult';const s=document.createElement('small');s.textContent=m.body.slice(0,140);b.append(s);box.append(b)}if(!box.children.length)box.textContent='No matches.'}
function ngStopTest(){ngPreflightGeneration++;cancelAnimationFrame(ngMeterFrame);ngPreflight?.getTracks().forEach(t=>t.stop());ngPreflight=null;if(ngAudioContext){ngAudioContext.close().catch(()=>{});ngAudioContext=null}ng$('ngTestVideo').srcObject=null;ng$('ngMicMeter').style.width='0%'}
async function ngTestMedia(){if(call)throw Error('End the current call before testing devices.');ngStopTest();const gen=ngPreflightGeneration;ng$('ngTestStatus').textContent='Requesting camera and microphone…';const stream=await navigator.mediaDevices.getUserMedia({audio:stableAudioConstraints(''),video:stableVideoConstraints()});if(gen!==ngPreflightGeneration||!ng$('ngPreflightDialog').open||call){stream.getTracks().forEach(t=>t.stop());return}ngPreflight=stream;ng$('ngTestVideo').srcObject=stream;await ng$('ngTestVideo').play().catch(()=>{});if(gen!==ngPreflightGeneration||!ng$('ngPreflightDialog').open||call)return;ng$('ngTestStatus').textContent='Camera connected. Speak to check microphone level.';try{const A=window.AudioContext||window.webkitAudioContext;ngAudioContext=new A();await ngAudioContext.resume();if(gen!==ngPreflightGeneration)return;const a=ngAudioContext.createAnalyser();a.fftSize=256;ngAudioContext.createMediaStreamSource(stream).connect(a);const buf=new Uint8Array(a.fftSize);function tick(){if(gen!==ngPreflightGeneration)return;a.getByteTimeDomainData(buf);const rms=Math.sqrt(buf.reduce((s,x)=>s+((x-128)/128)**2,0)/buf.length);ng$('ngMicMeter').style.width=Math.min(100,rms*400)+'%';ngMeterFrame=requestAnimationFrame(tick)}tick()}catch{if(gen===ngPreflightGeneration&&ng$('ngPreflightDialog').open&&!call)ng$('ngTestStatus').textContent='Camera connected. Microphone meter not supported in this browser.'}}
async function ngPiP(){const v=ng$('remoteVideo');if(!call?.video||!v.srcObject||!v.srcObject.getVideoTracks().length)throw Error('Connect a video call first');if(document.pictureInPictureElement===v){await document.exitPictureInPicture();return}if(v.webkitPresentationMode==='picture-in-picture'){v.webkitSetPresentationMode('inline');return}if(v.requestPictureInPicture){await v.requestPictureInPicture();return}if(v.webkitSupportsPresentationMode?.('picture-in-picture')){v.webkitSetPresentationMode('picture-in-picture');return}packCallMinimize(true);notice('Browser picture-in-picture unavailable; using the in-app call dock.')}
function ngWire(){for(const shortcut of document.querySelectorAll('[data-chat-filter]'))shortcut.onclick=()=>{ng$('search').value='';ng$('auroraChatsBtn').click();ngSetFilter(shortcut.dataset.chatFilter);(ng$('ngTabs').querySelector('[aria-pressed=true]')||ng$('genesisFolderFilter')).focus({preventScroll:true})};const openTools=()=>{if(ng$('hubSettings').open)ng$('hubSettings').close();ng$('ngToolsDialog').showModal()};ng$('ngToolsOpen').onclick=openTools;ng$('ngMobileTools').onclick=openTools;for(const b of document.querySelectorAll('[data-ng-tool]'))b.onclick=()=>{ng$('ngToolsDialog').close();ng$(b.dataset.ngTool)?.click()};ng$('ngSettingsOpen').onclick=ngOpenPrefs;ng$('ngPrefsSave').onclick=ngSavePrefs;ng$('ngContactOpen').onclick=ngOpenContact;ng$('ngContactSave').onclick=ngSaveContact;ng$('ngSearchOpen').onclick=()=>{ng$('ngSearchDialog').showModal();ng$('ngSearchText').focus()};ng$('ngSearchForm').onsubmit=e=>{e.preventDefault();ngSearch().catch(err=>notice(err.message))};ng$('ngPreflightOpen').onclick=()=>{if(ng$('hubSettings').open)ng$('hubSettings').close();ng$('ngTestStatus').textContent='Camera and microphone stay off until you press Test.';ng$('ngPreflightDialog').showModal()};ng$('ngTestStart').onclick=safe(ngTestMedia);ng$('ngTestStop').onclick=()=>{ngStopTest();ng$('ngTestStatus').textContent='Devices released.'};ng$('ngPreflightDialog').addEventListener('close',ngStopTest);ng$('ngPiP').onclick=safe(ngPiP);ng$('ngPrivacyOpen').onclick=()=>ng$('ngPrivacyDialog').showModal();ng$('ngSignOutOthers').onclick=safe(async()=>{if(!confirm('Sign out other Pack sessions? Existing access tokens may remain valid briefly.'))return;check(await db.auth.signOut({scope:'others'}));notice('Other refresh sessions revoked.')});ng$('ngLock').onclick=safe(async()=>{if(confirm('Lock by signing out of this device? You will need your password again.'))await logout()});ng$('message').addEventListener('input',()=>{clearTimeout(ngDraftTimer);ngDraftTimer=setTimeout(ngSaveDraft,250);ng$('ngDraftNotice').hidden=true});window.addEventListener('pagehide',()=>{ngSaveDraft();ngStopTest()});window.addEventListener('online',()=>{ngConnection();poll()});window.addEventListener('offline',ngConnection);for(const b of document.querySelectorAll('[data-ng-close]'))b.onclick=()=>ng$(b.dataset.ngClose).close();document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&user&&!document.querySelector('dialog[open]')){e.preventDefault();ng$('ngSearchOpen').click()}})}

async function ngAnnouncements(){const uid=ngOwner;if(!uid||Date.now()-ngAnnouncementAt<60000)return;ngAnnouncementAt=Date.now();const r=await db.from('pack_announcements').select('id,title,body,expires_at').gt('expires_at',new Date().toISOString()).order('created_at',{ascending:false}).limit(5);if(r.error||uid!==ngOwner)return;const el=ng$('ngAnnouncement');el.replaceChildren();const rows=(r.data||[]).filter(x=>!(ngPrefs.dismissedAnnouncements||[]).includes(x.id));el.hidden=!rows.length;for(const x of rows){const d=document.createElement('details'),s=document.createElement('summary'),p=document.createElement('p'),b=document.createElement('button');s.textContent='📣 '+x.title;p.textContent=x.body;b.type='button';b.textContent='Dismiss';b.onclick=()=>{ngPrefs.dismissedAnnouncements=[...new Set([...(ngPrefs.dismissedAnnouncements||[]),x.id])].slice(-100);ngStore();d.remove();el.hidden=!el.children.length};d.append(s,p,b);el.append(d)}}
