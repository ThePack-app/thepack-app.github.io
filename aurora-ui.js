/* Aurora dashboard: local account-specific preferences, existing commands and links. */
(function(){
'use strict';const $=id=>document.getElementById(id),root=document.documentElement,app=$('app');let uid=null,prefs=null,questAllowed=false,questAccessAt=0,questAccessEpoch=0;
const catalog=[
['chats','💬','Messages','Communication','act','chats'],['connect','☎','Start a call','Communication','act','calls'],['communities','👥','Communities','Communication','act','groups'],['entertainment','✦','Entertainment hub','System','act','entertainment'],['calls','☎','Calls','Communication','button','hubHistory'],['groups','👥','Groups','Communication','url','groups.html'],['friends','＋','Friends','Communication','button','friend50Open'],['alerts','🔔','Notifications','Communication','button','hubNotifications'],['saved','☆','Saved messages','Communication','button','savedLibrary'],
['den','🐺','Dashboard','Personal','url','den.html'],['feed','🌙','Community Feed','Personal','url','den.html#post'],['studio','✦','Creative Studio','Personal','url','studio.html'],['repair-quests','🛠','Repair Quests','Personal','dock','repair-quests.html'],['location','📍','Location','Personal','button','locOpen'],['bond','💚','Private Space','Personal','bond','bond.html'],
['arena','◉','Games','Entertainment','url','arena.html'],['world','🏡','3D World','Entertainment','url','world.html'],['fun','🎮','Arcade','Entertainment','url','fun.html'],['radio','📻','Radio','Entertainment','button','radioOpen'],['music','♫','Music','Entertainment','button','musicOpen'],['watch','🍿','Watch party','Entertainment','button','watchOpen'],['bunny','🐰','Bunny Kingdom','Entertainment','url','bunny-kingdom.html'],
['profile','📷','Profile picture','Account','button','editPhoto'],['name','✎','Edit display name','Account','button','editName'],['password','🔑','Change password','Account','button','changePassword'],['liveevents','✦','Live Events','Account','button','packLiveEvents'],['signout','↪','Sign out','Account','button','logout'],['install','⬇','Install The Pack','System','button','packInstallLauncher'],['devices','🎧','Test camera and microphone','System','button','ngPreflightOpen'],['preferences','⚙','Notification & availability preferences','System','button','hubSettingsBtn'],['voice','🎙','Voice command','System','button','vaCommand'],['theme','◐','Appearance','System','act','theme'],['settings','⚙','Settings','System','button','ngSettingsOpen'],['privacy','🔒','Privacy & sessions','System','button','ngPrivacyOpen'],['host','▣','Console call host','System','button','packHostOpen'],['notify','🔔','Notification center','System','url','notifications.html'],['reach','✉','Contact & Support','System','url','reach.html'],['survey','☷','2.0 survey','System','url','survey.html'],['console','🎮','Console','System','url','console.html'],['dev','▥','Developer Center','System','admin','dev.html'],['admin','🛡','Administration','System','admin','admin.html']];
const navChoices=['chats','calls','groups','apps','profile','entertainment','dashboard','notifications','theme'];const defaultNav=['chats','calls','groups','apps','profile'];
const defaults=()=>({introSeen:false,experience:'personal',theme:'genesis',messageStyle:'genesis',nav:defaultNav.slice(),pins:['chats','calls','groups','friends','alerts','theme'],hidden:[],tone:'dark',accent:'#5eead4',radius:16,scale:100});
function current(){return typeof user!=='undefined'&&user&&typeof profile!=='undefined'&&profile&&!app.hidden?user.id:null}
function permitted(c){if(c[0]==='repair-quests')return questAllowed;if(c[0]==='liveevents')return !!$('packLiveEvents')&&!$('packLiveEvents').hidden;if(c[4]==='admin')return !!$('adminLink')&&!$('adminLink').hidden;if(c[4]==='bond')return !!document.querySelector('[data-bond-access]:not([hidden])');if(c[0]==='bunny')return !!document.querySelector('[data-bond-access]:not([hidden])');return true}
function contrast(hex){let h=hex.replace('#','');let rgb=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255).map(x=>x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4));return (.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2])>.179?'#172035':'#ffffff'}
function normalize(x){const d=defaults(),ids=catalog.map(c=>c[0]);if(!x||typeof x!=='object')return d;return {pins:Array.isArray(x.pins)?[...new Set(x.pins.filter(i=>ids.includes(i)))]:d.pins,hidden:Array.isArray(x.hidden)?[...new Set(x.hidden.filter(i=>ids.includes(i)&&!['chats','theme','settings'].includes(i)))]:[],introSeen:x.introSeen===true,experience:['personal','community','professional'].includes(x.experience)?x.experience:'personal',theme:window.packGenesis?.validTheme(x.theme||(x.tone==='light'?'porcelain':'genesis'))||'genesis',messageStyle:window.packGenesis?.validStyle(x.messageStyle)||'genesis',nav:normalizeNav(x.nav),tone:x.tone==='light'?'light':'dark',accent:/^#[0-9a-f]{6}$/i.test(x.accent||'')?x.accent:d.accent,radius:Math.min(28,Math.max(4,Number(x.radius)||16)),scale:Math.min(125,Math.max(85,Number(x.scale)||100))}}
function normalizeNav(v){const a=Array.isArray(v)?[...new Set(v.filter(x=>navChoices.includes(x)))]:defaultNav.slice();for(const x of ['chats','apps'])if(!a.includes(x))a.unshift(x);for(const x of defaultNav)if(a.length<5&&!a.includes(x))a.push(x);if(a.length>5){while(a.length>5){const i=a.map(x=>!['chats','apps'].includes(x)).lastIndexOf(true);a.splice(i,1)}}return a}
function load(){try{const current=localStorage.getItem('pack-aurora151:'+uid);if(current){const saved=JSON.parse(current);if(saved&&(!saved.theme||saved.theme==='genesis')&&['#77d9a7','#5865a8','#50b8ff','#91a7ff'].includes(String(saved.accent).toLowerCase()))saved.accent=saved.tone==='light'?'#3659d6':'#5eead4';if(saved?.theme==='sunset'&&String(saved.accent).toLowerCase()==='#ffb39f')saved.accent='#f49ac7';return normalize(saved)}const old=JSON.parse(localStorage.getItem('pack-aurora141:'+uid)||'null');if(old&&old.accent==='#5865a8'){old.accent='#5eead4';old.tone='dark'}return normalize(old)}catch{return defaults()}}
function apply(){const pg=window.packGenesis;if(pg){const p=pg.themes[prefs.theme];if(p){prefs.tone=p[1];if(['#91a7ff','#3659d6'].includes(prefs.accent)&&prefs.theme!=='genesis'&&prefs.theme!=='porcelain')prefs.accent=p[8];pg.set(prefs.theme,!!uid);pg.setStyle(prefs.messageStyle,!!uid)}}root.dataset.auroraTone=prefs.tone;if(window.packSurfaceTone)window.packSurfaceTone(prefs.tone);root.style.setProperty('--au-accent',prefs.accent);root.style.setProperty('--au-accent-text',contrast(prefs.accent));root.style.setProperty('--au-radius',prefs.radius+'px');root.style.setProperty('--au-scale',prefs.scale/100);renderGenesisNav();paintIntro()}
function save(){if(uid)try{localStorage.setItem('pack-aurora151:'+uid,JSON.stringify(prefs))}catch{}apply();dashboard()}
function close(){for(const id of ['auroraLauncher','auroraTheme','genesisGuide','genesisCommunity','genesisProfile','genesisConnect','genesisEntertainment','genesisServers','genesisPrivateProfile']){const d=$(id);if(d?.open)d.close()}}
function home(){launch(catalog.find(c=>c[0]==='den'))}
function chats(){close();app.classList.remove('auroraHome');if(app.classList.contains('chatOpen'))return;/* Avoid automatically raising the phone keyboard on navigation. */if(matchMedia('(min-width:721px)').matches)$('search').focus()}
function launch(c){if(!c||!permitted(c))return;if(c[4]==='dock'){launcher('','quests',document.activeElement);return}close();if(c[5]==='groups.html'&&window.PackUnifiedInbox?.showGroups())return;if(c[4]==='act'){openGenesisSection(c[5]);return}if(c[4]==='button'){const target=$(c[5]);if(target){if($('hubSettings')?.open)$('hubSettings').close();target.click()}else notice('This tool is unavailable on this device.');return}if(typeof call!=='undefined'&&call){if(c[5]==='groups.html'||c[5]==='den.html'){packWorkspaceOpen(c[5]);return}if(c[5]==='admin.html'){notice('End the call before opening administration.');return}window.open(c[5],'_blank','noopener');return}if(genesisWorkspace(c[5],c[2]))return;location.href=c[5]}
function node(tag,t){const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e}
const horizonGlyphs={'repair-quests':'M13 7a5 5 0 0 1 6-4l-3 3 2 2 3-3a5 5 0 0 1-6 6L7 20a2 2 0 0 1-3-3l9-8Z',"connect":"M4 6h16v12H4Z M10 9l5 3-5 3V9Z","communities":"M4 4h16v16H4zM8 8h8M8 12h8M8 16h5","entertainment":"M3 5h18v14H3z M10 9l5 3-5 3V9Z","liveevents":"M4 6h16v12H4Z M10 9l5 3-5 3V9Z M8 3h8 M8 21h8","chats":"M4 4h16v13H9l-5 4V4Z M8 9h8 M8 13h5","calls":"M7 3H4v5c0 6 6 12 12 12h4v-4l-5-2-2 2a13 13 0 0 1-5-5l2-2-3-6Z","groups":"M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M17 4a4 4 0 0 1 0 8 M20 21v-2a4 4 0 0 0-3-4","friends":"M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M3 21v-2a4 4 0 0 1 4-4h7 M19 14v8 M15 18h8","alerts":"M5 17h14l-2-3V9a5 5 0 0 0-10 0v5l-2 3Z M10 21h4","saved":"M6 3h12v18l-6-4-6 4V3Z","den":"M3 3h8v8H3z M13 3h8v5h-8z M3 13h8v8H3z M13 10h8v11h-8z","feed":"M4 4h16v16H4z M8 8h8 M8 12h8 M8 16h5","studio":"M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z M19 3v4 M17 5h4","location":"M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z","bond":"M12 21 4 13a5 5 0 0 1 8-6 5 5 0 0 1 8 6l-8 8Z","arena":"M7 7h10l4 4v7h-5l-3-3h-2l-3 3H3v-7l4-4Z M7 10v5 M4.5 12.5h5 M16 11h.1 M19 14h.1","world":"M12 3 3 8v9l9 5 9-5V8l-9-5Z M3 8l9 5 9-5 M12 13v9","fun":"M8 3h8v5h5v8h-5v5H8v-5H3V8h5V3Z","radio":"M4 8h16v13H4z M4 8l14-5 M8 12h5 M8 16h5 M16 12h1 M16 16h1","music":"M9 18V5l11-2v13 M9 18a3 3 0 1 1-3-3c2 0 3 1 3 3Z M20 16a3 3 0 1 1-3-3c2 0 3 1 3 3Z","watch":"M3 5h18v14H3z M10 9l5 3-5 3V9Z","bunny":"M8 12V5a2 2 0 0 1 4 0v6 M14 11V5a2 2 0 0 1 4 0v8c5 7-13 11-13 2l3-3Z M9 16h.1 M15 16h.1 M11 19h2","profile":"M4 5h4l2-2h4l2 2h4v16H4z M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z","name":"M4 20l4-1L21 6l-3-3L5 16l-1 4Z M15 6l3 3","password":"M14 3a5 5 0 1 1-3 9l-8 8v-4l8-8a5 5 0 0 1 3-5Z M16 7h.1","signout":"M10 4H4v16h6 M9 12h12 M17 8l4 4-4 4","install":"M12 3v12 M7 10l5 5 5-5 M4 17v4h16v-4","devices":"M3 14V11a9 9 0 0 1 18 0v3 M3 14h4v6H3z M17 14h4v6h-4z","preferences":"M5 4v16M12 4v16M19 4v16M2 8h6M9 15h6M16 10h6","voice":"M9 4a3 3 0 0 1 6 0v8a3 3 0 0 1-6 0V4Z M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M9 22h6","theme":"M12 3a9 9 0 1 0 9 9A9 9 0 0 0 12 3Z M12 3v18","settings":"M12 3v3 M12 18v3 M3 12h3 M18 12h3 M5.6 5.6l2.1 2.1 M16.3 16.3l2.1 2.1 M5.6 18.4l2.1-2.1 M16.3 7.7l2.1-2.1 M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z","privacy":"M12 3l8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z M9 12l2 2 4-4","host":"M3 4h18v13H3z M8 21h8 M12 17v4","notify":"M4 5h16v15H4z M7 9h10 M7 13h10 M7 17h6","reach":"M3 5h18v14H3z M3 5l9 8 9-8","survey":"M6 3h12v18H6z M9 8h6 M9 12h6 M9 16h4","console":"M6 7h12l3 5v5a2 2 0 0 1-3 2l-4-3h-4l-4 3a2 2 0 0 1-3-2v-5l3-5Z M7 10v5 M4.5 12.5h5 M16 11h.1 M19 14h.1","dev":"M8 6 2 12l6 6 M16 6l6 6-6 6 M14 3l-4 18","admin":"M12 3l8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z M12 8v6 M9 11h6"};
function horizonIcon(c){const ns='http://www.w3.org/2000/svg',wrap=node('span'),svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');wrap.className='auroraIcon horizonIcon';wrap.dataset.category=c[3].toLowerCase();wrap.setAttribute('aria-hidden','true');for(const [k,v] of Object.entries({'viewBox':'0 0 24 24','width':'24','height':'24','fill':'none','stroke':'currentColor','stroke-width':'1.65','stroke-linecap':'round','stroke-linejoin':'round'}))svg.setAttribute(k,v);p.setAttribute('d',horizonGlyphs[c[0]]||horizonGlyphs.settings);svg.appendChild(p);wrap.appendChild(svg);return wrap}
function tile(c){const b=node('button');b.type='button';b.append(horizonIcon(c),node('strong',c[2]),node('small',c[3]));b.onclick=()=>launch(c);return b}
function dashboard(){if(!uid||!prefs)return;$('auroraName').textContent='Welcome back, '+profile.display_name;$('auroraPinned').replaceChildren();for(const id of prefs.pins){const c=catalog.find(x=>x[0]===id);if(c&&permitted(c)&&!prefs.hidden.includes(id))$('auroraPinned').append(tile(c))}if(!$('auroraPinned').children.length)$('auroraPinned').append(node('p','Pin applications from the launcher.'))}
function button(t,fn){const b=node('button',t);b.type='button';b.onclick=fn;return b}
/* Same Room: reuse the existing catalog, permission gates and launch handlers. */
let dockMode='apps', dockReturn=null, allRoomPins=false;
const roomCategories=['Communication','Entertainment','Personal','System','Account'];
const settingsIds=['theme','settings','preferences','privacy','profile','name','password','host','install','dev','admin','signout'];
const roomMedia=matchMedia('(min-width:960px)');
function labelTool(b,c){b.classList.add('sameRoomToolRow');b.dataset.packTool=c[0];return b}
function dockView(mode){
 dockMode=mode;
 for(const [name,id] of Object.entries({apps:'sameRoomAppTools',chat:'sameRoomChatTools',settings:'sameRoomSettings',quests:'packQuestDock'}))$(id).hidden=name!==mode;
 for(const [name,id] of Object.entries({apps:'sameRoomAppsTab',chat:'sameRoomChatTab',settings:'sameRoomSettingsTab'}))$(id).setAttribute('aria-pressed',String(name===mode));
 if(mode==='chat')renderThisChat();
 if(mode==='settings'){const host=$('sameRoomSettingsLinks'),switcher=button('Switch or add account',openDeviceAccounts);switcher.id='sameRoomMobileAccount';host.replaceChildren(switcher,...settingsIds.map(id=>catalog.find(c=>c[0]===id)).filter(c=>c&&permitted(c)).map(c=>labelTool(tile(c),c)))}
 if(mode==='apps')renderLauncher(true);
 $('sameRoomToolsTitle').textContent=mode==='quests'?'Repair Quests':'Tools';
 const frame=$('packQuestFrame');
 if(mode==='quests'){if(!frame.hasAttribute('src'))frame.src='repair-quests.html?dock=1';else frame.contentWindow?.postMessage('pack-repair-refresh',location.origin);}
 $('sameRoomQuestButton').setAttribute('aria-expanded',String(mode==='quests'));
}
function renderThisChat(){
 const ready=app.classList.contains('chatOpen');
 $('sameRoomChatEmpty').hidden=ready;
 for(const el of [$('genesisChatTools'),document.querySelector('.packComposeOptions'),$('sameRoomChatProfile')])if(el)el.hidden=!ready;
}
function renderLauncher(searchOnly=false){
 const q=$('auroraAppSearch').value.toLowerCase().trim(),all=$('auroraShowHidden').checked,box=$('auroraApps');
 box.replaceChildren();const chosen=$('auroraAppGroup').value;
 if(!q&&!chosen&&!all){
   const pinned=catalog.filter(c=>permitted(c)&&!prefs.hidden.includes(c[0]));
   const byId=new Map(pinned.map(c=>[c[0],c]));
   const shortcuts=prefs.pins.map(id=>byId.get(id)).filter(Boolean).slice(0,allRoomPins?undefined:5);
   if(shortcuts.length){box.append(node('h3','Pinned'));const rows=node('div');rows.className='auroraAppGrid';shortcuts.forEach(c=>rows.append(labelTool(tile(c),c)));box.append(rows);if(prefs.pins.length>5)box.append(button(allRoomPins?'Show fewer pinned tools':'Show all pinned tools',()=>{allRoomPins=!allRoomPins;renderLauncher(true);document.querySelector('#auroraApps button')?.focus()}))}
   const categories=node('div');categories.className='sameRoomCategories';
   for(const group of roomCategories){const items=pinned.filter(c=>c[3]===group);if(!items.length)continue;
     const b=button(group,()=>{$('auroraAppGroup').value=group;renderLauncher(true);box.querySelector('button')?.focus()});
     b.append(node('small',' · '+items.length));categories.append(b);
   }
   box.append(node('h3','Browse by category'),categories);
 }else{
   for(const group of roomCategories){
    if(chosen&&group!==chosen)continue;
    const items=catalog.filter(c=>permitted(c)&&c[3]===group&&(all||!prefs.hidden.includes(c[0]))&&(c[2]+' '+c[3]+' '+c[0]+ ' '+({den:'the den',feed:'moonlight feed',studio:'my pack studio',bond:'our den',arena:'pack arena',world:'pack world',fun:'fun hub'}[c[0]]||'')).toLowerCase().includes(q));
    if(!items.length)continue;
    box.append(node('h3',group));const grid=node('div');grid.className='auroraAppGrid';items.forEach(c=>grid.append(labelTool(tile(c),c)));box.append(grid);
   }
   if(!box.children.length)box.append(node('p','No matching apps or tools. Try another search or category.'));
 }
 if(searchOnly)return;
 const pinBox=$('auroraPinList');pinBox.replaceChildren();
 for(const c of catalog.filter(permitted)){
  const id=c[0],row=node('div');row.className='auroraPinRow';row.append(node('strong',c[2]),button(prefs.pins.includes(id)?'Unpin':'Pin',()=>{prefs.pins=prefs.pins.includes(id)?prefs.pins.filter(x=>x!==id):[...prefs.pins,id];prefs.hidden=prefs.hidden.filter(x=>x!==id);save();renderLauncher()}));
  if(!['chats','theme','settings'].includes(id))row.append(button(prefs.hidden.includes(id)?'Show':'Hide',()=>{prefs.hidden=prefs.hidden.includes(id)?prefs.hidden.filter(x=>x!==id):[...prefs.hidden,id];save();renderLauncher()}));
  if(prefs.pins.includes(id))row.append(button('Move up',()=>{const i=prefs.pins.indexOf(id);if(i>0){[prefs.pins[i-1],prefs.pins[i]]=[prefs.pins[i],prefs.pins[i-1]];save();renderLauncher()}}));pinBox.append(row);
 }
}
function launcher(group='',mode='apps',trigger=null){
 if(!uid)return;
 const panel=$('auroraLauncher'),opening=!panel.open;
 if(opening){close();if($('hubSettings')?.open)$('hubSettings').close();dockReturn=trigger||document.activeElement;allRoomPins=false;$('auroraShowHidden').checked=false;}
 $('auroraAppSearch').value='';$('auroraAppGroup').value=typeof group==='string'?group:'';
 renderLauncher();dockView(mode);
 if(opening){if(roomMedia.matches&&typeof panel.show==='function')panel.show();else panel.showModal();app.classList.add('sameRoomDockOpen');}
 $('sameRoomDockApps').setAttribute('aria-expanded','true');
 $('auroraLauncherClose').focus();
}
function openDeviceAccounts(){close();if(window.PackDeviceAccounts?.open)window.PackDeviceAccounts.open();else openProfile()}
let harborProfileKey='';
function paintHarborAccount(){
 const avatar=$('harborAccountAvatar'),button=$('sameRoomAccount');
 if(!avatar||!button)return;
 const member=current()?profile:null,name=member?.display_name?.trim()||'';
 const key=(member?user.id:'')+'\u001f'+name+'\u001f'+(member?.avatar_path||'');
 if(key===harborProfileKey)return;
 harborProfileKey=key;
 avatar.textContent=name?name.split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]||'').join('').toUpperCase():'P';
 if(typeof photoAvatar==='function')photoAvatar(avatar,member);
 button.title=name?'Switch or manage account: '+name:'Open account tools';
}
function harborComposerIcons(){
 const ns='http://www.w3.org/2000/svg';
 const icons={
  attachBtn:'M18.5 12.8l-5.9 5.9a4 4 0 0 1-5.7-5.7l7.3-7.3a2.5 2.5 0 0 1 3.6 3.5l-7.4 7.4a1 1 0 0 1-1.4-1.4l6.1-6.1',
  voiceNote:'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zm-3 5a6 6 0 0 0 12 0m-6 6v4m-3 0h6',
  stop:'M8 8h8v8H8z M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20',
  eclipseStickerOpen:'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3m6 1v4m-2-2h4',
  eclipseDrawOpen:'M3 21l4.2-1 12-12a2.1 2.1 0 0 0-3-3l-12 12L3 21zm11.6-14.4 2.8 2.8',
  emojiBtn:'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18m-4 10a4 4 0 0 0 8 0M9 9h.03M15 9h.03'
 };
 function glyph(path){
  const svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
  for(const [key,value] of Object.entries({viewBox:'0 0 24 24',width:'20',height:'20',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'}))svg.setAttribute(key,value);
  p.setAttribute('d',path);svg.append(p);return svg;
 }
 for(const id of Object.keys(icons)){
  if(id==='stop'||id==='voiceNote')continue;
  const b=$(id);if(!b)continue;b.classList.add('harborComposeIcon');b.replaceChildren(glyph(icons[id]));
 }
 const gif=$('gifOpen');if(gif){const badge=node('span','GIF');badge.className='harborGifBadge';gif.classList.add('harborComposeIcon');gif.replaceChildren(badge)}
 const voice=$('voiceNote');if(!voice)return;
 voice.classList.add('harborComposeIcon');
 function paintVoice(recording){
  voice.classList.toggle('harborVoiceRecording',recording);
  const label=recording?'Stop recording voice note':'Record a voice note';
  voice.title=label;voice.setAttribute('aria-label',label);voice.setAttribute('aria-pressed',String(recording));
  voice.replaceChildren(glyph(recording?icons.stop:icons.voiceNote));
 }
 new MutationObserver(()=>{
  // The existing recorder uses textContent for its state. Only consume that
  // text mutation; our own SVG update is ignored.
  if(voice.firstChild?.nodeType===3)paintVoice(voice.textContent.trim().endsWith('Stop'));
 }).observe(voice,{childList:true});
 paintVoice(false);
}
function setupQuestChatRow(){
 const list=$('contacts'),search=$('search'),tool=catalog.find(c=>c[0]==='repair-quests');
 if(!list||!search||!tool)return;
 const row=button('',()=>{if(current()&&!app.hidden&&!list.hidden)launcher('','quests',row)});
 row.id='packQuestChatRow';
 row.className='contact genesisContact';
 row.setAttribute('aria-label','Repair Quests');
 row.setAttribute('aria-haspopup','dialog');
 row.setAttribute('aria-controls','auroraLauncher');
 const avatar=node('span'),text=node('span'),name=node('span'),label=node('span','Repair Quests');
 avatar.className='avatar';avatar.setAttribute('aria-hidden','true');avatar.append(horizonIcon(tool));
 text.className='contactText';name.className='genesisContactName';label.className='genesisContactLabel';
 name.append(label);text.append(name,node('small','Help desk · Quick entry'));row.append(avatar,text);
 function render(){
  const query=search.value.trim().toLowerCase();
  const inbox=typeof ngFilter==='undefined'||ngFilter==='all';
  if(!questAllowed||app.hidden||list.hidden||!current()||!inbox||
     !['repair quests','help desk','quick entry','ticket log'].some(term=>term.includes(query))){
   row.remove();return;
  }
  // Keep the existing Belmont shortcut first; neither row moves the other.
  const club=list.querySelector(':scope > #packDebateChatRow');
  if(club){if(club.nextElementSibling!==row)club.after(row);}
  else if(list.firstElementChild!==row)list.prepend(row);
 }
 new MutationObserver(render).observe(list,{childList:true,attributes:true,attributeFilter:['hidden']});
 new MutationObserver(render).observe(app,{attributes:true,attributeFilter:['hidden']});
 search.addEventListener('input',render);
 $('ngTabs')?.addEventListener('click',()=>queueMicrotask(render));
 $('genesisFolderFilter')?.addEventListener('change',()=>queueMicrotask(render));
 render();
 return render;
}
let refreshQuestChatRow;
function sameRoomSetup(){
 const panel=$('auroraLauncher'),header=$('chat').querySelector('header'),rail=node('nav');
 rail.className='sameRoomRail';rail.setAttribute('aria-label','Pack tools');
 function action(id,label,text,open){const b=button(text,()=>open(b));b.id=id;b.setAttribute('aria-label',label);b.title=label;return b}
 const apps=action('sameRoomDockApps','Open apps and tools','Apps',b=>{if(panel.open&&dockMode==='apps')panel.close();else launcher('','apps',b)});
 apps.setAttribute('aria-controls','auroraLauncher');apps.setAttribute('aria-expanded','false');
 const chat=action('sameRoomDockChat','Open conversation tools','Chat',b=>launcher('','chat',b));
 const settings=action('sameRoomDockSettings','Open settings','Settings',b=>launcher('','settings',b));
 const me=action('sameRoomAccount','Open account tools','Profile',()=>openDeviceAccounts());me.dataset.packAccountSwitcher='true';
 const accountAvatar=node('span','P');accountAvatar.id='harborAccountAvatar';accountAvatar.className='avatar';accountAvatar.setAttribute('aria-hidden','true');
 me.prepend(accountAvatar);
 for(const [target,id] of [[apps,'den'],[chat,'chats'],[settings,'settings']])target.prepend(horizonIcon(catalog.find(c=>c[0]===id)));
 const quests=action('sameRoomQuestButton','Open Repair Quests','Quests',b=>{if(!questAllowed)return;if(panel.open&&dockMode==='quests')panel.close();else launcher('','quests',b)});
 quests.hidden=true;quests.setAttribute('aria-controls','auroraLauncher');quests.setAttribute('aria-expanded','false');
 quests.prepend(horizonIcon(catalog.find(c=>c[0]==='repair-quests')));
 rail.append(me,apps,chat,quests,settings);app.append(panel,rail);refreshQuestChatRow=setupQuestChatRow();
 // Keep the existing private entrance and permissions, but give the button a
 // non-floating slot. On phones the same control lives inside Tools → Apps.
 const lion=$('lionEntrance'),lionRoom=$('lionRoom');
 if(lion&&lionRoom){
  const lionWide=matchMedia('(min-width:721px)'),lionSlot=node('div');
  lionSlot.className='harborLionTool';
  $('sameRoomAppTools').prepend(lionSlot);
  function parkLion(){
   const wide=lionWide.matches;
   (wide?rail:lionSlot).append(lion);
   lion.classList.toggle('harborLionInRail',wide);
   lion.classList.toggle('harborLionInTools',!wide);
  }
  if(lionWide.addEventListener)lionWide.addEventListener('change',parkLion);else lionWide.addListener(parkLion);
  new MutationObserver(()=>{
   if(lionRoom.hidden||!panel.open||lionWide.matches)return;
   panel.close();requestAnimationFrame(()=>{if(!lionRoom.hidden)$('lionInput')?.focus()});
  }).observe(lionRoom,{attributes:true,attributeFilter:['hidden']});
  parkLion();
 }
 const inboxHeading=app.querySelector('.ngContactTitle'),brand=node('div');brand.className='harborInboxBrand';
 const mark=node('img');mark.src='same-room-mark-32.png';mark.width=32;mark.height=32;mark.alt='';mark.decoding='async';
 const lockup=node('div');lockup.append(node('strong','The Pack'),node('small','HARBOR'));
 brand.append(mark,lockup);inboxHeading.before(brand);
 const mobile=action('sameRoomMobileApps','Open apps and tools','Tools',b=>launcher('','apps',b));
 const peer=$('ngContactOpen');peer.classList.add('sameRoomLegacyPeerButton');header.insertBefore(mobile,peer);
 const inbox=$('ngMobileTools');if(inbox){inbox.textContent='Tools';inbox.setAttribute('aria-label','Open apps and tools')}
 const details=$('genesisChatTools'),options=document.querySelector('.packComposeOptions'),host=$('sameRoomChatTools');
 const empty=node('p','Open a conversation to see its tools.');empty.id='sameRoomChatEmpty';
 const profileAction=action('sameRoomChatProfile','Open conversation settings','Contact and conversation settings',()=>{close();peer.click()});
 host.append(empty,profileAction,details,options);details.open=true;
 // The optional welcome guide stays available without displacing the inbox.
 $('sameRoomSettings').prepend($('genesisIntroBanner'));
 new MutationObserver(()=>{if(app.hidden&&panel.open)panel.close();if(panel.open&&dockMode==='chat')renderThisChat();paintHarborAccount()}).observe(app,{attributes:true,attributeFilter:['class','hidden']});
 const closeBtn=$('auroraLauncherClose');closeBtn.onclick=()=>panel.close();
 $('sameRoomAppsTab').onclick=()=>dockView('apps');$('sameRoomChatTab').onclick=()=>dockView('chat');$('sameRoomSettingsTab').onclick=()=>dockView('settings');
 panel.addEventListener('close',()=>{
  app.classList.remove('sameRoomDockOpen');apps.setAttribute('aria-expanded','false');quests.setAttribute('aria-expanded','false');
  const target=dockReturn;dockReturn=null;
  if(!document.querySelector('dialog[open]')&&target?.isConnected&&target.getClientRects().length&&(panel.contains(document.activeElement)||document.activeElement===document.body))target.focus();
 });
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&panel.open&&panel.contains(document.activeElement)){e.preventDefault();panel.close();}});
 const onResize=()=>{if(panel.open)panel.close()};
 if(roomMedia.addEventListener)roomMedia.addEventListener('change',onResize);else roomMedia.addListener(onResize);
 harborComposerIcons();app.classList.add('sameRoom','harbor');
}
function theme(){if(!uid)return;close();horizonPerfPaint();paintGenesisSettings();$('auroraTone').value=prefs.tone;$('auroraAccent').value=prefs.accent;$('auroraRadius').value=prefs.radius;$('auroraScale').value=prefs.scale;$('auroraTheme').showModal()}
function update(){const tone=$('auroraTone').value;if(tone!==prefs.tone){chooseGenesisTheme(tone==='light'?'porcelain':'genesis');return}prefs=normalize({...prefs,tone,accent:$('auroraAccent').value,radius:$('auroraRadius').value,scale:$('auroraScale').value});save()}
function horizonPerfPaint(){const el=$('horizonPerformance'),status=$('horizonPerformanceStatus');if(!el||!status||!window.packPerformance)return;el.value=window.packPerformance.get();const actual=window.packPerformance.effective();status.textContent='Active: '+actual.charAt(0).toUpperCase()+actual.slice(1)+' visual mode.';}

const mobileIds=['auroraMobileChats','auroraMobileCalls','auroraMobileHome','auroraMobileApps','auroraMobileMe'];
const navMeta={chats:['chats','Chats'],calls:['calls','Calls'],groups:['groups','Groups'],apps:['den','Apps'],profile:['profile','Profile'],entertainment:['arena','Play'],dashboard:['den','Home'],notifications:['alerts','Alerts'],theme:['theme','Theme']};
function openGenesisSection(id){if(!uid)return;switch(id){case'chats':if(window.PackUnifiedInbox?.direct()!==false)chats();break;case'calls':openConnect();break;case'groups':genesisDialog('genesisCommunity');break;case'apps':launcher('');break;case'profile':openProfile();break;case'entertainment':openEntertainment();break;case'dashboard':home();break;case'notifications':$('hubNotifications').click();break;case'theme':theme();break}}
function renderGenesisNav(){if(!prefs)return;const nav=document.querySelector('.packMobileNav');if(!nav)return;for(let i=0;i<mobileIds.length;i++){const el=$(mobileIds[i]);if(!el)continue;const id=prefs.nav[i]||defaultNav[i],meta=navMeta[id],c=catalog.find(x=>x[0]===meta[0]);const icon=horizonIcon(c);icon.className='horizonNavIcon';el.replaceChildren(icon,document.createTextNode(meta[1]));el.dataset.genesisDestination=id;el.setAttribute('aria-label',meta[1]);el.onclick=()=>openGenesisSection(id);nav.append(el)}const friends=$('auroraMobileFriends');if(friends){friends.setAttribute('aria-label','Friends and requests');friends.onclick=()=>$('friend50Open').click();nav.append(friends)}}
function chooseGenesisTheme(id){const pg=window.packGenesis;if(!pg||!Object.prototype.hasOwnProperty.call(pg.themes,id))return;const p=pg.themes[id];prefs=normalize({...prefs,theme:id,tone:p[1],accent:p[8]});save();if($('auroraTheme').open){$('auroraTone').value=prefs.tone;$('auroraAccent').value=prefs.accent;paintGenesisSettings()}}
function paintGenesisSettings(){const pg=window.packGenesis;if(!pg||!prefs)return;const selector=$('genesisTheme'),swatches=$('genesisThemeSwatches'),editor=$('genesisNavEditor');selector.value=prefs.theme;$('genesisExperience').value=prefs.experience;$('genesisMessageStyle').value=prefs.messageStyle;swatches.replaceChildren();for(const [id,p] of Object.entries(pg.themes)){const b=button(p[0],()=>chooseGenesisTheme(id));b.dataset.theme=id;const mark=node('span');mark.style.background=p[9];b.prepend(mark);b.setAttribute('aria-pressed',String(prefs.theme===id));swatches.append(b)}editor.replaceChildren();for(let i=0;i<5;i++){const label=node('label','Position '+(i+1)),select=node('select');select.setAttribute('aria-label','Navigation position '+(i+1));for(const id of navChoices){const o=node('option',navMeta[id][1]);o.value=id;select.append(o)}select.value=prefs.nav[i];select.onchange=()=>{const v=select.value,a=prefs.nav.slice(),old=a[i],other=a.indexOf(v);if(other>=0)a[other]=old;else if(['chats','apps'].includes(old)){notice('Chats and Apps must stay in the navigation.');paintGenesisSettings();return}a[i]=v;prefs.nav=normalizeNav(a);save();paintGenesisSettings()};label.append(select);editor.append(label)}}

const workspacePages=new Set(['groups.html','den.html','studio.html','arena.html','world.html','fun.html','bond.html','bunny-kingdom.html','notifications.html','reach.html','survey.html','email.html','connect-four.html']);
function genesisWorkspace(path,title){if(!uid||typeof path!=='string')return false;let u;try{u=new URL(path,location.href)}catch{return false}const name=u.pathname.split('/').pop(),base=new URL('./',location.href);if(u.origin!==base.origin||u.pathname!==new URL(name,base).pathname||!workspacePages.has(name))return false;if(typeof call!=='undefined'&&call)return false;const frame=$('packWorkspaceFrame'),panel=$('packWorkspace'),full=$('genesisWorkspaceFull');if(!frame||!panel||!full)return false;close();full.href=u.href;full.hidden=false;$('packWorkspaceTitle').textContent=title||'The Pack';u.searchParams.set('embedded','1');window.PackHarborWorkspace?.configure(frame,u);frame.src=u.href;panel.hidden=false;return true}
function openLegacyPage(path,title){if(genesisWorkspace(path,title))return;close();if(typeof call!=='undefined'&&call){window.open(path,'_blank','noopener');return}location.href=path}
function genesisDialog(id){if(!uid)return;close();$(id).showModal()}
function paintIntro(){const e=$('genesisIntroBanner');if(e)e.hidden=!uid||!prefs||prefs.introSeen}
function finishIntro(){if(!uid)return;prefs.introSeen=true;save();close()}
function guide(){genesisDialog('genesisGuide')}
function openProfile(){if(!uid)return;const name=profile.display_name||'Your profile',av=$('genesisProfileAvatar');$('genesisProfileName').textContent=name;av.textContent=name.slice(0,1).toUpperCase();if(typeof photoAvatar==='function')photoAvatar(av,profile);$('genesisProfilePresence').textContent=typeof hubPresence==='function'?hubPresence(profile).text:'Your account';genesisDialog('genesisProfile');window.packGenesisProfile?.open()}
function renderConnect(){const list=$('genesisCallContacts'),query=$('genesisCallSearch').value.trim().toLowerCase();list.replaceChildren();const all=typeof contacts!=='undefined'&&Array.isArray(contacts)?contacts:[];const matches=all.filter(c=>String(typeof ngName==='function'?ngName(c):c.display_name||'').toLowerCase().includes(query));for(const c of matches){const label=typeof ngName==='function'?ngName(c):c.display_name,b=button(label,()=>{const currentContact=(typeof contacts!=='undefined'?contacts:[]).find(x=>x.id===c.id);if(!currentContact||typeof selectPeer!=='function'){notice('This contact is unavailable.');return}close();Promise.resolve(selectPeer(currentContact)).catch(e=>notice(e.message))});b.className='genesisCallContact';const av=node('span',String(label||'?').slice(0,1).toUpperCase());av.className='genesisCallInitial';b.prepend(av);list.append(b)}if(!matches.length)list.append(node('p',query?'No matching contacts.':'Add friends to start a call.'))}
function openConnect(){if(!uid)return;if(typeof call!=='undefined'&&call){close();if(typeof packCallMinimize==='function')packCallMinimize(false);return}$('genesisCallSearch').value='';renderConnect();genesisDialog('genesisConnect')}
function openEntertainment(){if(!uid)return;const list=$('genesisEntertainmentGrid');list.replaceChildren();for(const c of catalog.filter(c=>c[3]==='Entertainment'&&permitted(c)&&!prefs.hidden.includes(c[0]))){const b=button(c[2],()=>launch(c));b.className='genesisEntertainmentTile';b.prepend(horizonIcon(c));list.append(b)}if(!list.children.length)list.append(node('p','No entertainment apps are enabled.'));genesisDialog('genesisEntertainment')}
function wireGenesisGuide(){const wire=(id,fn)=>{const e=$(id);if(e)e.onclick=fn};
wire('genesisIntroOpen',guide);wire('genesisWelcomeGuide',guide);wire('genesisIntroDismiss',finishIntro);wire('genesisGuideClose',finishIntro);wire('genesisGuideDone',()=>{finishIntro();chats()});
wire('genesisGuideAppearance',()=>{finishIntro();theme()});wire('genesisGuideProfile',()=>{finishIntro();openGenesisSection('profile')});wire('genesisGuideNotifications',()=>{finishIntro();$('hubSettingsBtn').click()});
wire('genesisConnectClose',close);wire('genesisConnectHistory',()=>{close();$('hubHistory').click()});wire('genesisConnectDevices',()=>{close();$('ngPreflightOpen').click()});$('genesisCallSearch').oninput=renderConnect;wire('genesisEntertainmentClose',close);wire('genesisProfileAppearance',theme);
wire('genesisCommunityClose',close);wire('genesisCommunityPreviewOpen',()=>{close();if(window.packGenesisCommunity)window.packGenesisCommunity.openDemo();else notice('Community preview unavailable.')});wire('genesisCommunityGroups',()=>{if(window.PackUnifiedInbox?.showGroups())close();else openLegacyPage('groups.html','Group conversations')});wire('genesisCommunityChannels',()=>openLegacyPage('den.html#channel','Community channels'));wire('genesisProfileClose',close);wire('genesisProfilePhoto',()=>{close();$('editPhoto').click()});wire('genesisProfileNameEdit',()=>{close();$('editName').click()});wire('genesisProfileDetails',()=>{if(window.packGenesisProfile)window.packGenesisProfile.edit();else openLegacyPage('den.html#profiles','My profile')});wire('genesisProfilePrivacy',()=>{close();$('ngPrivacyOpen').click()});wire('genesisPrivatePreview',()=>{close();window.packGenesisPrivacyCandidate?.openPrivacyWorkspace()});wire('genesisProfileAccount',()=>launcher('Account'));
wire('genesisCheckUpdates',async()=>{const status=$('genesisUpdateStatus');if(!navigator.serviceWorker){status.textContent='Installed app update checks are not supported in this browser.';return}if(typeof call!=='undefined'&&call){status.textContent='Finish your call before checking for updates.';return}try{const r=await navigator.serviceWorker.getRegistration();if(r){await r.update();status.textContent='Update check requested. The browser manages installed icon updates and may ask for approval.'}else{status.textContent='Web content updates when you reopen The Pack. This browser has no registered service worker.'}}catch(e){status.textContent='Could not check updates. Reopen The Pack when online.'}});
wire('genesisApplyPreset',()=>{const v=$('genesisExperience').value, presets={personal:['chats','calls','groups','apps','profile'],community:['chats','groups','notifications','apps','profile'],professional:['chats','calls','notifications','apps','theme']};if(!presets[v])return;prefs.experience=v;prefs.nav=presets[v].slice();save();paintGenesisSettings();notice('Navigation preset applied.')});
const frame=$('packWorkspaceFrame');if(frame)frame.addEventListener('load',()=>{try{const u=new URL(frame.contentWindow.location.href),base=new URL('./',location.href);if(u.origin!==base.origin)return;const main=new URL('index.html',base);if((u.pathname===base.pathname||u.pathname===main.pathname)&&!u.search&&!u.hash&&!$('packWorkspace').hidden){if(typeof packWorkspaceClose==='function')packWorkspaceClose();else{$('packWorkspace').hidden=true;frame.removeAttribute('src')}return}const full=$('genesisWorkspaceFull');if(workspacePages.has(u.pathname.split('/').pop())){u.searchParams.delete('embedded');full.href=u.href;full.hidden=false}}catch(e){}});
}

function wireGenesis(){wireGenesisGuide();for(const [id,action] of Object.entries({genesisCallsBtn:'calls',genesisGroupsBtn:'groups',genesisEntertainmentBtn:'entertainment',genesisOpenGroups:'groups',genesisAllApps:'apps'})){const e=$(id);if(e)e.onclick=()=>openGenesisSection(action)}$('genesisFindFriends').onclick=()=>$('friend50Open').click();$('genesisTheme').onchange=()=>chooseGenesisTheme($('genesisTheme').value);$('genesisMessageStyle').onchange=()=>{prefs.messageStyle=window.packGenesis.validStyle($('genesisMessageStyle').value);save()};const form=$('messageForm'),more=$('genesisComposerMore'),msg=$('message');if(form&&more&&msg){form.classList.add('genesis-compose');more.hidden=false;const refresh=()=>{form.dataset.typing=String(!!msg.value.trim())};msg.addEventListener('input',refresh);more.onclick=()=>{const open=form.classList.toggle('genesis-tools-open');more.setAttribute('aria-expanded',String(open));more.textContent=open?'−':'+'};form.addEventListener('submit',()=>{form.classList.remove('genesis-tools-open');more.setAttribute('aria-expanded','false');more.textContent='+';setTimeout(refresh,0)});refresh()}}

function horizonNav(){const map={genesisCallsBtn:['calls','Calls'],genesisGroupsBtn:['groups','Communities'],genesisEntertainmentBtn:['arena','Entertainment'],auroraHomeBtn:['den','Home'],auroraChatsBtn:['chats','Chats'],auroraAppsBtn:['den','Apps'],auroraThemeBtn:['theme','Appearance'],auroraMobileHome:['den','Home'],auroraMobileChats:['chats','Chats'],auroraMobileCalls:['calls','Calls'],auroraMobileApps:['den','Apps'],auroraMobileMe:['theme','Me'],auroraMobileAlerts:['alerts','Notifications']};for(const [id,pair] of Object.entries(map)){const el=$(id);if(!el)continue;const c=catalog.find(x=>x[0]===pair[0]);if(!c)continue;const icon=horizonIcon(c);icon.className='horizonNavIcon';el.replaceChildren(icon,document.createTextNode(pair[1]));}}
function questGate(value){questAllowed=value;const shortcut=$('sameRoomQuestButton');if(shortcut)shortcut.hidden=!value;refreshQuestChatRow?.();if(!value&&dockMode==='quests'&&$('auroraLauncher').open)$('auroraLauncher').close();if(value&&$('auroraLauncher').open&&dockMode==='apps')renderLauncher();}
async function verifyQuestOwner(owner){
 if(!owner||$('adminLink')?.hidden||typeof db==='undefined'||!db?.rpc||Date.now()-questAccessAt<60000)return;
 questAccessAt=Date.now();const token=questAccessEpoch;
 try{const r=await db.rpc('pack_repair_quests',{p_account:owner,p_action:'access'});if(token===questAccessEpoch&&current()===owner)questGate(!r.error&&r.data?.ok===true);}
 catch{if(token===questAccessEpoch&&current()===owner)questGate(false);}
}
function tick(){const next=current();paintHarborAccount();if(next===uid){if(uid&&prefs){void verifyQuestOwner(uid);dashboardIfChanged();}return}uid=next;questAccessAt=0;questAccessEpoch++;questGate(false);close();void verifyQuestOwner(uid);prefs=uid?load():defaults();apply();if(uid){app.classList.remove('auroraHome');dashboard();renderGenesisNav();paintIntro();$('genesisTheme').value=prefs.theme}}
let lastSig='';function dashboardIfChanged(){const sig=profile.display_name+':'+catalog.filter(permitted).map(c=>c[0]).join(',');if(sig!==lastSig){lastSig=sig;dashboard()}}
for(const id of ['auroraHomeBtn','auroraMobileHome'])$(id).onclick=home;for(const id of ['auroraChatsBtn','auroraMobileChats'])$(id).onclick=chats;for(const id of ['auroraAppsBtn','auroraMobileApps','auroraCustomize'])$(id).onclick=launcher;for(const id of ['auroraThemeBtn','auroraMobileMe'])$(id).onclick=theme;$('auroraMobileCalls').onclick=()=>$('hubHistory').click();$('auroraMobileAlerts').onclick=()=>$('hubNotifications').click();$('auroraThemeClose').onclick=close;$('auroraAppSearch').oninput=()=>renderLauncher(true);$('auroraAppGroup').onchange=()=>renderLauncher(true);const legacy=$('auroraLegacyTools');legacy.classList.add('auroraToolsReady');legacy.querySelector('summary').onclick=e=>{e.preventDefault();launcher('')};for(const id of ['ngMobileTools','ngToolsOpen']){const b=$(id);if(b)b.onclick=()=>launcher('')}const accountMenu=document.querySelector('.packAccountMenu');if(accountMenu){const summary=accountMenu.querySelector('summary');summary.onclick=e=>{if(matchMedia('(min-width:721px)').matches){e.preventDefault();accountMenu.open=false;launcher('Account')}};}$('auroraShowHidden').onchange=()=>renderLauncher(true);for(const id of ['auroraTone','auroraAccent','auroraRadius','auroraScale'])$(id).oninput=update;$('auroraReset').onclick=()=>{prefs=defaults();save();theme()};$('contacts').addEventListener('click',()=>app.classList.remove('auroraHome'),true);$('back').addEventListener('click',()=>app.classList.remove('auroraHome'));window.auroraStart=tick;prefs=defaults();horizonNav();wireGenesis();sameRoomSetup();apply();horizonPerfPaint();if($('horizonPerformance'))$('horizonPerformance').onchange=()=>{if(window.packPerformance)window.packPerformance.set($('horizonPerformance').value);horizonPerfPaint()};setInterval(()=>{if(!document.hidden)tick()},1000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()});tick();
})();