'use strict';
const $=id=>document.getElementById(id), db=window.supabase.createClient(CONNECTHUB.url,CONNECTHUB.key);
const icons=['💬','❤️','🎮','👥','🎉','📚','🏠','✨','🎵','🌎'], emojis=['❤️','👍','😂','😍','😮','😢','🔥','🎉','😊','✨','🙌','🎮','💕','👀','💯','🌙','☀️','🤗'];
let groupAudioStarted=0,groupAudioSeen=new Set(),groupAvailability='online';
function groupAudioMessage(m,g,active){if(groupAudioSeen.has(m.id))return;groupAudioSeen.add(m.id);if(groupAudioSeen.size>3000)groupAudioSeen.delete(groupAudioSeen.values().next().value);if(m.sender!==me.id&&!m.removed&&Date.parse(m.created_at)>groupAudioStarted&&!membership.get(g.id)?.muted)packIncoming(m,name(m.sender),g.name,active)}
let me,profiles=[],groups=[],membership=new Map(),unreads=new Map(),selected=null,rows=[],reactions=[],reply=null,loading=false,first=true,channel,noticeTimer,editing=null,signature='',lastNotified=new Map(),timer;
function check(r){if(r.error)throw Error(r.error.message);return r.data}
function show(id,on=true){$(id).hidden=!on}
function node(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e}
function notice(t){$('notice').textContent=t;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').textContent='',5000)}
function safe(fn){return (...a)=>Promise.resolve().then(()=>fn(...a)).catch(e=>notice(e.message||String(e)))}
function button(id,fn){$(id).onclick=safe(fn)}
function form(id,fn){$(id).onsubmit=e=>{e.preventDefault();safe(fn)()}}
function btn(t,fn){const b=node('button',t);b.type='button';b.onclick=safe(fn);return b}
function name(id){return profiles.find(p=>p.id===id)?.display_name||'Former member'}
function owns(){return selected?.owner_id===me?.id}
function visible(){return selected&&!document.hidden&&!$('groupChat').hidden&&!document.getElementById('team-chat')?.hidden}
function prefs(){try{return JSON.parse(localStorage.getItem('connecthub:v3:'+me.id)||'{}')}catch{return {}}}
const groupDraftFallback = new Map();
function draftKey(id) { return 'ch-group-draft:' + me.id + ':' + id; }
function readGroupDraft(id) {
  const key = draftKey(id);
  if (groupDraftFallback.has(key)) return groupDraftFallback.get(key);
  try { return localStorage.getItem(key) || ''; } catch { return ''; }
}
function saveGroupDraft(id, text) {
  const key = draftKey(id);
  try {
    if (text) localStorage.setItem(key, text);
    else localStorage.removeItem(key);
    groupDraftFallback.delete(key);
  } catch {
    groupDraftFallback.set(key, text);
  }
}
function setGroupSendStatus(text = '') {
  const status = $('groupSendStatus');
  status.textContent = text;
  status.hidden = !text;
}
function renderList(){const box=$('groupList');box.replaceChildren();for(const g of groups.filter(g=>g.name.toLowerCase().includes($('groupSearch').value.toLowerCase()))){const b=btn('',()=>openGroup(g.id));b.className='groupItem'+(selected?.id===g.id?' active':'');const label=node('div',undefined,'groupLabel');label.append(node('strong',g.name),node('small',membership.get(g.id)?.muted?'Muted':g.description||'Group conversation'));b.append(node('div',g.icon,'groupAvatar'),label);const n=unreads.get(g.id)||0;if(n)b.append(node('span',String(n>99?'99+':n),'groupBadge'));box.append(b)}if(!box.children.length)box.append(node('p',groups.length?'No matching groups.':'No groups yet. Create one to get started.'))}
async function getProfiles(){const [p,f]=await Promise.all([db.from('ch_profiles').select('id,display_name,avatar_path').order('display_name'),db.rpc('pack_friend50',{p_action:'list'})]);profiles=packSupportProfiles(check(p),check(f));photoPrune('pack-avatars',profiles.map(p=>p.avatar_path))}
async function loadGroups(){const inline=window.PackInlineGroup?.inline?window.PackInlineGroup.group:null;let memberQuery=db.from('ch_group_members').select('group_id,user_id,last_read_at,muted').eq('user_id',me.id);if(inline)memberQuery=memberQuery.eq('group_id',inline);const mem=check(await memberQuery);membership=new Map(mem.map(x=>[x.group_id,x]));let groupQuery=db.from('ch_groups').select('*').order('created_at',{ascending:false});groups=inline?(membership.has(inline)?check(await groupQuery.eq('id',inline)):[]):check(await groupQuery);if(selected){const newGroup=groups.find(g=>g.id===selected.id);if(!newGroup){closeGroup();notice('You no longer have access to this group.')}else{selected=newGroup;renderHeader()}}renderList()}
async function getUnread(){const results=await Promise.all(groups.map(async g=>{const m=membership.get(g.id);if(!m)return [g.id,0];const r=await db.from('ch_group_messages').select('id',{head:true,count:'exact'}).eq('group_id',g.id).neq('sender',me.id).eq('removed',false).gt('created_at',m.last_read_at);check(r);return[g.id,r.count||0]}));for(const [id,n] of results){const previous=lastNotified.get(id)||0;if(!first&&n>previous&&!(visible()&&selected.id===id)&&!membership.get(id)?.muted){const g=groups.find(x=>x.id===id);notice('New message in '+g.name);let fresh=[];if(!document.hidden||packAudioPrefs.backgroundRead||(!chPushActive&&!chPushOff())){fresh=check(await db.from('ch_group_messages').select('*').eq('group_id',id).neq('sender',me.id).eq('removed',false).gt('created_at',membership.get(id).last_read_at).order('created_at',{ascending:false}).limit(20));for(const m of [...fresh].reverse())groupAudioMessage(m,g,false)}if(!window.PackInlineGroup?.inline&&!chPushActive&&!chPushOff()&&document.hidden&&'Notification'in window&&Notification.permission==='granted'){try{const m=fresh[0],rich=chPushPreview(),sender=m&&profiles.find(p=>p.id===m.sender),uid=me.id;let icon='./pack-192.png';if(rich&&sender?.avatar_path){try{const s=await db.storage.from('pack-avatars').createSignedUrl(sender.avatar_path,900);if(!s.error)icon=s.data.signedUrl}catch{}}if(me?.id!==uid||chPushOff()||rich!==chPushPreview())continue;const title=rich&&sender?sender.display_name:'New group message',body=rich&&m?String(m.body||'Sent an attachment').replace(/^\[GIPHY:[A-Za-z0-9]+\]/,'Sent a GIF').slice(0,220):'Open The Pack to read the conversation.',opts={body,tag:'group-'+(m?.id||id),icon,data:{kind:'group',source:m?.id}};const registration=await navigator.serviceWorker?.getRegistration();if(registration?.active){try{await registration.showNotification(title,{...opts,actions:[{action:'reply',title:'Reply'}]})}catch{await registration.showNotification(title,opts)}}else{const fallback=new Notification(title,{body,tag:opts.tag,icon});fallback.onclick=()=>{const url=new URL('groups.html',location.href);url.searchParams.set('notification','group');if(m?.id)url.searchParams.set('source',m.id);url.searchParams.set('action','reply');location.href=url.href}}}catch{}}}lastNotified.set(id,n);unreads.set(id,n)}first=false;renderList();const total=[...unreads.values()].reduce((a,b)=>a+b,0);document.title=(total?'('+total+') ':'')+'The Pack • Groups'}
function renderHeader(){if(!selected)return;$('groupIcon').textContent=selected.icon;$('groupName').textContent=window.PackBelmontNative?.room===selected.id?'Team chat':selected.name;$('groupDescription').textContent=window.PackBelmontNative?.room===selected.id?'Members only':(selected.description||'Private group');const muted=membership.get(selected.id)?.muted;$('groupMute').textContent=muted?'🔕':'🔔';$('groupMute').title=muted?'Unmute group':'Mute group';const restricted=selected.announcement_only&&!owns();show('announcementBar',restricted);$('groupText').disabled=restricted;$('groupSendBtn').disabled=restricted||groupImageSending;$('groupEmoji').disabled=restricted;$('groupAttach').disabled=restricted;$('gifOpen').disabled=restricted}
function renderReply(){show('groupReply',!!reply);$('groupReplyText').textContent=reply?'Replying to '+name(reply.sender)+': '+(reply.removed?'Message removed':reply.body.slice(0,120)):''}
function openGroup(id) {
  const group = groups.find(g => g.id === id);
  if (!group) return;
  groupChatRequest++;
  if (selected) saveGroupDraft(selected.id, $('groupText').value);
  groupImageClear();
  setGroupSendStatus();
  photoPrune('pack-group-images', []);
  selected = group;
  bgApply();
  rows = [];
  reactions = [];
  signature = '';
  reply = null;
  renderReply();
  $('messageSearch').value = '';
  $('groupText').value = readGroupDraft(id);
  show('groupWelcome', false);
  show('groupChat');
  $('groupApp').classList.add('open');
  renderHeader();
  renderList();
  renderMessages();
  return loadChat(true);
}
function closeGroup(){groupImageClear();photoPrune('pack-group-images',[]);if($('groupPhotoDialog').open)$('groupPhotoDialog').close();if(selected)saveGroupDraft(selected.id,$('groupText').value);groupChatRequest++;setGroupSendStatus();selected=null;bgClear();rows=[];reactions=[];reply=null;signature='';show('groupChat',false);show('groupWelcome');$('groupApp').classList.remove('open');for(const id of ['membersDialog','settingsDialog','editGroupDialog','groupEmojiDialog'])if($(id).open)$(id).close();renderList()}
async function markRead(){if(!visible()||!rows.length)return;const id=selected.id;const newest=rows.reduce((a,b)=>a.created_at>b.created_at?a:b).created_at;const old=membership.get(id);if(old&&new Date(newest)<=new Date(old.last_read_at))return;check(await db.from('ch_group_members').update({last_read_at:newest}).eq('group_id',id).eq('user_id',me.id));if(old)old.last_read_at=newest;unreads.set(id,0);lastNotified.set(id,0);renderList()}
let groupChatRequest = 0;
async function loadChat(force = false) {
  if (!selected) return;
  const id = selected.id;
  const request = ++groupChatRequest;
  const result = await db.from('ch_group_messages').select('*').eq('group_id', id).order('created_at', {ascending: false}).limit(150);
  if (request !== groupChatRequest) return;
  const data = check(result).reverse();
  const ids = data.map(message => message.id);
  const pinnedId = selected.pinned_message;
  const [reactionResult, pinResult] = await Promise.all([
    ids.length ? db.from('ch_group_reactions').select('*').in('message_id', ids) : {data: []},
    pinnedId && !ids.includes(pinnedId)
      ? db.from('ch_group_messages').select('*').eq('id', pinnedId).maybeSingle()
      : {data: data.find(message => message.id === pinnedId)}
  ]);
  if (request !== groupChatRequest || selected.pinned_message !== pinnedId) return;
  const reacts = check(reactionResult);
  const pin = check(pinResult);
  if (reply && data.some(message => message.id === reply.id && message.removed)) {
    reply = null;
    renderReply();
  }
  const active = visible();
  for (const message of data) groupAudioMessage(message, selected, active);
  photoPrune('pack-group-images', data.filter(message => !message.removed).map(message => message.attachment_path));
  const nextSignature = JSON.stringify([data, reacts, pin, pinnedId]);
  if (force || nextSignature !== signature) {
    signature = nextSignature;
    rows = data;
    reactions = reacts;
    renderMessages();
    renderPin(pin);
  }
  await markRead();
}
function renderPin(m){const box=$('pinnedBar');box.replaceChildren();const visible=!!m&&!m.removed;show('pinnedBar',visible);if(!visible)return;box.append(node('strong','📌 Pinned: '),node('span',m.body.slice(0,240)));if(owns())box.append(btn('Unpin',async()=>{check(await db.from('ch_groups').update({pinned_message:null}).eq('id',selected.id));await loadGroups();await loadChat(true)}))}
function renderMessages(){const box=$('groupMessages');const oldTop=box.scrollTop,nearBottom=box.scrollHeight-oldTop-box.clientHeight<100;box.replaceChildren();const q=$('messageSearch').value.toLowerCase();let lastDate='';for(const m of rows.filter(x=>!q||(!x.removed&&x.body.toLowerCase().includes(q))||name(x.sender).toLowerCase().includes(q))){const date=new Date(m.created_at).toLocaleDateString();if(date!==lastDate){box.append(node('div',date,'groupDate'));lastDate=date}const mine=m.sender===me.id,row=node('div',undefined,'groupLine'+(mine?' mine':''));if(!mine){const sender=node('div',undefined,'packUserLine'),av=node('div',name(m.sender).slice(0,1),'avatar packSmallAvatar');photoAvatar(av,profiles.find(p=>p.id===m.sender));sender.append(av,node('div',name(m.sender),'groupSender'));row.append(sender)}const b=node('div',undefined,'bubble'+(m.removed?' removed':''));if(m.reply_to&&!m.removed){const quoted=rows.find(x=>x.id===m.reply_to);b.append(node('div','↪ '+(quoted?(quoted.removed?'Message removed':name(quoted.sender)+': '+quoted.body.slice(0,120)):'Earlier message'),'quote'))}const gif=!m.removed&&gifRender(m.body),music=!m.removed&&musicCard(m.body);if(m.removed)b.append(node('span','Message removed'));else if(gif||music)b.append(gif||music);else if(!m.attachment_path||m.body!=='Photo')b.append(node('span',m.body));if(!m.removed&&m.attachment_path)b.append(photoInline('pack-group-images',m.attachment_path,m.attachment_name,()=>groupPhotoOpen(m)));row.append(b,node('div',new Date(m.created_at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})+(m.edited_at&&!m.removed?' · Edited':''),'stamp'));if(!m.removed){const rs=reactions.filter(x=>x.message_id===m.id);if(rs.length){const line=node('div',undefined,'reactionLine');for(const e of new Set(rs.map(x=>x.emoji)))line.append(btn(e+' '+rs.filter(x=>x.emoji===e).length,()=>react(m,e)));row.append(line)}const a=node('div',undefined,'messageActions');a.append(packSpeakButton(m,name(m.sender),selected.name),btn('Reply',()=>{reply=m;renderReply();$('groupText').focus()}),btn('React',()=>emojiPicker(m)));if(mine)a.append(btn('Edit',()=>{editing=m.id;$('editGroupText').value=m.body;$('editGroupDialog').showModal()}),btn('Remove',async()=>{if(!confirm('Remove this message for the group?'))return;check(await db.from('ch_group_messages').update({removed:true}).eq('id',m.id));await loadChat(true)}));if(owns())a.append(btn('Pin',async()=>{check(await db.from('ch_groups').update({pinned_message:m.id}).eq('id',selected.id));await loadGroups();await loadChat(true)}));row.append(a)}row.dataset.pcTime=m.created_at;row.dataset.messageId=m.id;box.append(row)}if(!box.children.length)box.append(node('p',q?'No matching messages.':'Start the conversation!','empty'));box.scrollTop=nearBottom?box.scrollHeight:oldTop;updateGroupJump()}
function updateGroupJump() {
  const box = $('groupMessages');
  $('genesisJumpLatest').hidden = box.scrollHeight - box.scrollTop - box.clientHeight < 160;
}
async function send() {
  if (!selected || selected.announcement_only && !owns() || groupImageSending) return;
  const id = selected.id;
  const owner = me.id;
  const text = $('groupText');
  const draft = text.value;
  if (/^\/(?!\/)/.test(draft.trimStart())) return globalThis.PackCommands.submit();
  const body = draft.trim().replace(/^\/\//, '/');
  const file = groupImageFile;
  const originalReply = reply;
  if (!body && !file) return;

  saveGroupDraft(id, draft);
  if (navigator.onLine === false) {
    setGroupSendStatus('You are offline. Reconnect to send your message.');
    return;
  }

  const storage = file ? db.storage.from('pack-group-images') : null;
  const fields = {group_id: id, body: body || 'Photo', reply_to: originalReply?.id || null};
  groupImageSending = true;
  renderHeader();
  setGroupSendStatus(file ? 'Uploading photo…' : 'Sending…');
  try {
    if (file) {
      fields.attachment_path = owner + '/' + id + '/' + crypto.randomUUID();
      fields.attachment_name = file.name.slice(0, 180);
      fields.attachment_type = file.type;
      check(await storage.upload(fields.attachment_path, file, {contentType: file.type, upsert: false}));
      if (me?.id === owner && selected?.id === id) setGroupSendStatus('Sending photo…');
    }
    if (me?.id !== owner) return;
    const result = await db.from('ch_group_messages').insert(fields);
    // A connection failure can arrive after the insert commits. Keep the photo in that case.
    if (storage && result.error?.code && result.status >= 400 && result.status < 500 && ![408, 499].includes(result.status)) {
      await storage.remove([fields.attachment_path]).catch(() => {});
    }
    check(result);
  } catch (error) {
    if (me?.id === owner && selected?.id === id) {
      setGroupSendStatus('Send not confirmed. Check the conversation before retrying.');
    }
    throw error;
  } finally {
    groupImageSending = false;
    if (selected && me?.id === owner) renderHeader();
  }

  if (me?.id !== owner) return;
  if (selected?.id !== id) {
    if (readGroupDraft(id) === draft) saveGroupDraft(id, '');
    return;
  }
  if (text.value === draft) text.value = '';
  saveGroupDraft(id, text.value);
  if (file && groupImageFile === file) groupImageClear();
  if (reply === originalReply) {
    reply = null;
    renderReply();
  }
  setGroupSendStatus();
  await loadChat(true);
}
async function react(m,e){const existing=reactions.find(r=>r.message_id===m.id&&r.user_id===me.id);if(existing?.emoji===e)check(await db.from('ch_group_reactions').delete().eq('message_id',m.id).eq('user_id',me.id));else if(existing)check(await db.from('ch_group_reactions').update({emoji:e}).eq('message_id',m.id).eq('user_id',me.id));else check(await db.from('ch_group_reactions').insert({message_id:m.id,emoji:e}));await loadChat(true)}
function emojiPicker(m){$('groupEmojiTitle').textContent=m?'React to message':'Insert emoji';$('groupEmojiGrid').replaceChildren(...(m?emojis.slice(0,8):emojis).map(e=>btn(e,async()=>{$('groupEmojiDialog').close();if(m)await react(m,e);else{const t=$('groupText');t.setRangeText(e,t.selectionStart,t.selectionEnd,'end');t.dispatchEvent(new Event('input'));t.focus()}})));$('groupEmojiDialog').showModal()}
async function createDialog(){await getProfiles();$('createForm').reset();const box=$('newGroupPeople');box.replaceChildren();for(const p of profiles.filter(p=>p.id!==me.id)){const l=node('label',undefined,'checkRow'),i=document.createElement('input');i.type='checkbox';i.value=p.id;l.append(i,node('span',p.display_name));box.append(l)}if(!box.children.length)box.append(node('small','No other accounts yet. You can add members later.'));$('createDialog').showModal()}
async function createGroup(){const b=$('createSubmit');if(b.disabled)return;b.disabled=true;try{const name=$('newGroupName').value.trim();if(!name)throw Error('Enter a group name');const g=check(await db.from('ch_groups').insert({name,description:$('newGroupDesc').value.trim(),icon:$('newGroupIcon').value}).select().single());const members=[...$('newGroupPeople').querySelectorAll('input:checked')].map(i=>({group_id:g.id,user_id:i.value}));if(members.length){const r=await db.from('ch_group_members').insert(members);if(r.error)notice('Group created, but some members could not be added. Try the Members menu.')} $('createDialog').close();await loadGroups();await openGroup(g.id)}finally{b.disabled=false}}
async function membersDialog(){if(!selected)return;const id=selected.id;await getProfiles();const roster=check(await db.from('ch_group_members').select('user_id,joined_at').eq('group_id',id));if(selected?.id!==id)return;const list=$('memberList');list.replaceChildren();for(const m of roster){const row=node('div',undefined,'memberRow');row.append(node('span',name(m.user_id)+(m.user_id===selected.owner_id?' · Owner':' · Member')));if(owns()&&m.user_id!==me.id)row.append(btn('Remove',async()=>{if(!confirm('Remove '+name(m.user_id)+' from this group?'))return;check(await db.from('ch_group_members').delete().eq('group_id',id).eq('user_id',m.user_id));await membersDialog()}));list.append(row)}const opt=$('inviteSelect');opt.replaceChildren();for(const p of profiles.filter(p=>!roster.some(x=>x.user_id===p.id))){const o=node('option',p.display_name);o.value=p.id;opt.append(o)}show('inviteForm',owns()&&opt.options.length>0);if(!$('membersDialog').open)$('membersDialog').showModal()}
async function invite(){if(!owns())return;check(await db.from('ch_group_members').insert({group_id:selected.id,user_id:$('inviteSelect').value}));await membersDialog();notice('Member added')}
function settingsDialog(){if(!selected)return;show('settingsForm',owns());show('leaveGroup',!owns());$('settingsName').value=selected.name;$('settingsDesc').value=selected.description;$('settingsIcon').value=selected.icon;$('announcementOnly').checked=selected.announcement_only;$('settingsInfo').textContent=owns()?'You are the group owner. Manage members, appearance and announcement mode.':'You are a group member. You can leave this group at any time.';$('settingsDialog').showModal()}
async function settingsSave(){if(!owns())return;check(await db.from('ch_groups').update({name:$('settingsName').value.trim(),description:$('settingsDesc').value.trim(),icon:$('settingsIcon').value,announcement_only:$('announcementOnly').checked}).eq('id',selected.id));$('settingsDialog').close();await loadGroups();notice('Group settings saved')}
async function leave(){if(!selected||owns()||!confirm('Leave this group? You will lose access to its messages.'))return;check(await db.from('ch_group_members').delete().eq('group_id',selected.id).eq('user_id',me.id));$('settingsDialog').close();closeGroup();await loadGroups()}
async function mute(){if(!selected)return;const m=membership.get(selected.id);if(!m)return;check(await db.from('ch_group_members').update({muted:!m.muted}).eq('group_id',selected.id).eq('user_id',me.id));m.muted=!m.muted;renderHeader();renderList();notice(m.muted?'Group muted':'Group unmuted')}
function exportChat(){if(!selected)return;const text=selected.name+'\nRecent chat export\n\n'+rows.map(m=>'['+new Date(m.created_at).toLocaleString()+'] '+name(m.sender)+': '+(m.removed?'Message removed':m.body)).join('\n');const u=URL.createObjectURL(new Blob([text],{type:'text/plain'}));const a=document.createElement('a');a.href=u;a.download='connecthub-group-chat.txt';a.click();setTimeout(()=>URL.revokeObjectURL(u),30000)}
let groupRefreshTimer=null,groupRefreshPending=false;
function queueGroupRefresh(){groupRefreshPending=true;if(loading||groupRefreshTimer!==null)return;groupRefreshTimer=setTimeout(()=>{groupRefreshTimer=null;if(loading)return;groupRefreshPending=false;void refresh()},400)}
async function refresh(){if(!me||loading)return;loading=true;try{const a=check(await db.from('ch_accounts').select('active').eq('id',me.id).maybeSingle());if(!a?.active){clearInterval(timer);if(channel)await db.removeChannel(channel);await db.auth.signOut();location.href='./';return}const ownProfile=check(await db.from('ch_profiles').select('availability').eq('id',me.id).maybeSingle());groupAvailability=ownProfile?.availability||'online';await getProfiles();await loadGroups();await loadChat();await getUnread();$('syncStatus').textContent='● Synced'}catch(e){$('syncStatus').textContent='Sync interrupted';console.warn(e)}finally{loading=false;if(groupRefreshPending)queueGroupRefresh()}}
async function init(){const r=check(await db.auth.getUser());me=r.user;if(me)photoSession(me.id);if(!me)throw Error('Sign in to The Pack first.');await window.PackInlineGroup?.bind(me.id);const a=check(await db.from('ch_accounts').select('active').eq('id',me.id).maybeSingle());if(!a?.active)throw Error('Your account is not approved.');await getProfiles();packBootName(name(me.id));packBootStage('Loading your groups…');$('myName').textContent=name(me.id);document.documentElement.dataset.hubTheme=prefs().theme||'midnight';show('gate',false);show('groupApp');groupAudioStarted=Date.now();packLoad(me.id,prefs().sound);packAudioBusy=()=>groupAvailability==='busy';packAudioContacts=()=>profiles.filter(p=>p.id!==me.id);if(!window.PackInlineGroup?.inline)chPushInit(me.id);await refresh();await window.PackInlineGroup?.openSelected();const belmont=window.PackBelmontNative?.room;const roomFilter=belmont?{filter:'group_id=eq.'+belmont}:{};const groupFilter=belmont?{filter:'id=eq.'+belmont}:{};channel=db.channel('connecthub-groups-'+me.id+(belmont?'-belmont':'' )).on('postgres_changes',{event:'INSERT',schema:'public',table:'ch_group_messages',...roomFilter},queueGroupRefresh).on('postgres_changes',{event:'UPDATE',schema:'public',table:'ch_group_messages',...roomFilter},queueGroupRefresh).on('postgres_changes',{event:'*',schema:'public',table:'ch_groups',...groupFilter},queueGroupRefresh).subscribe();timer=setInterval(refresh,6500);await packBootDone();if(!belmont)await packRouteGroup()}
for(const id of ['newGroupIcon','settingsIcon'])for(const i of icons){const o=node('option',i);o.value=i;$(id).append(o)}
button('createGroup',createDialog);button('welcomeCreate',createDialog);button('cancelCreate',()=>$('createDialog').close());form('createForm',createGroup);button('groupBack',closeGroup);button('groupMembers',membersDialog);button('closeMembers',()=>$('membersDialog').close());form('inviteForm',invite);button('groupSettings',settingsDialog);button('closeGroupSettings',()=>$('settingsDialog').close());form('settingsForm',settingsSave);button('leaveGroup',leave);button('groupMute',mute);button('groupExport',exportChat);button('cancelGroupReply',()=>{reply=null;renderReply()});button('groupEmoji',()=>emojiPicker(null));button('closeGroupEmoji',()=>$('groupEmojiDialog').close());button('cancelEditGroup',()=>$('editGroupDialog').close());form('editGroupForm',async()=>{const body=$('editGroupText').value.trim();if(!body)return;check(await db.from('ch_group_messages').update({body}).eq('id',editing));$('editGroupDialog').close();await loadChat(true)});form('groupSend',send);$('groupText').oninput=()=>{if(selected)saveGroupDraft(selected.id,$('groupText').value)};$('groupText').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();if(!$('groupSendBtn').disabled)$('groupSend').requestSubmit()}};$('groupSearch').oninput=renderList;$('messageSearch').oninput=renderMessages;
$('groupMessages').addEventListener('scroll', updateGroupJump, {passive: true});
button('genesisJumpLatest', () => {
  const box = $('groupMessages');
  box.scrollTop = box.scrollHeight;
  updateGroupJump();
});
chPushWire();packWire();vaWire({canReply:m=>!!me&&!!groups.find(g=>g.id===m.group_id&&(!g.announcement_only||g.owner_id===me.id))&&!membership.get(m.group_id)?.muted,send:async(m,body,run)=>{const uid=me?.id;if(!vaValid(run)||!uid)throw Error('Session unavailable');const current=check(await db.from('ch_group_messages').select('id,group_id,removed').eq('id',m.id).maybeSingle());if(!vaValid(run)||me?.id!==uid||!current||current.removed)throw Error('Original message unavailable');check(await db.from('ch_group_messages').insert({group_id:current.group_id,body,reply_to:current.id}));if(selected?.id===current.group_id)await loadChat(true)}});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&me)refresh()});bgWire({context:()=>me&&selected?{uid:me.id,id:selected.id,type:'group'}:null,target:()=>$('groupMessages')});if(!document.documentElement.hasAttribute('data-belmont-native'))init().then(()=>packBootDone()).catch(e=>{window.PackInlineGroup?.error();packBootFail();$('gateText').textContent=e.message;$('gate').hidden=false});

let groupImageFile=null,groupImageSending=false;
function groupImageClear(){groupImageFile=null;$('groupFile').value='';$('groupAttachment').hidden=true;$('groupText').required=true;photoPreview($('groupAttachmentPreview'),null)}
function groupImageChoose(f){if(!f||!selected||selected.announcement_only&&!owns())return;groupImageFile=photoNamed(f);$('groupAttachment').hidden=false;$('groupAttachmentName').textContent=groupImageFile.name;$('groupText').required=false;photoPreview($('groupAttachmentPreview'),groupImageFile)}
async function groupPhotoOpen(m){const box=$('groupPhotoContent');box.replaceChildren(node('p','Loading…'));$('groupPhotoDialog').showModal();const blob=check(await db.storage.from('pack-group-images').download(m.attachment_path));if(!$('groupPhotoDialog').open)return;const u=URL.createObjectURL(blob),img=node('img');img.src=u;img.alt=m.attachment_name;img.className='packFullPhoto';const link=node('a','Download image','navLink');link.href=u;link.download=m.attachment_name;box.replaceChildren(img,link);$('groupPhotoDialog').addEventListener('close',()=>{URL.revokeObjectURL(u);box.replaceChildren()},{once:true})}
button('groupAttach',()=>$('groupFile').click());$('groupFile').onchange=safe(()=>groupImageChoose($('groupFile').files[0]));button('groupClearAttachment',groupImageClear);button('groupPhotoClose',()=>$('groupPhotoDialog').close());photoPaste($('groupText'),groupImageChoose);

gifWire({context:()=>me&&selected&&(!selected.announcement_only||owns())?{uid:me.id,id:selected.id}:null,send:async(c,body)=>{if(me?.id!==c.uid||selected?.id!==c.id||selected.announcement_only&&!owns())throw Error('Conversation changed');check(await db.from('ch_group_messages').insert({group_id:c.id,body}));await loadChat(true)}});
