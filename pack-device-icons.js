(function(){
'use strict';
var root=document.documentElement,ua=(navigator.userAgent||'');
var device=root.hasAttribute('data-flip')?'flip':root.hasAttribute('data-pack-console')?(/PlayStation\s*4|PS4\b/i.test(ua)?'ps4':'console'):/CrOS/i.test(ua)?'chromebook':(/iPad|Tablet|PlayBook|Silk/i.test(ua)&&!/Mobile/i.test(ua))?'tablet':(Math.max(screen.width||0,screen.height||0)>0&&Math.min(screen.width||0,screen.height||0)>=600&&Math.min(screen.width||0,screen.height||0)<=1100&&('ontouchstart'in window))?'tablet':(/Android|iPhone|iPod|Mobile/i.test(ua)||(screen.width||999)<=720)?'phone':'desktop';
root.setAttribute('data-pack-device',device);
var paths={
home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
messages:'<path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H7l-4 2v-5.5A7.5 7.5 0 1 1 20 11.5Z"/><path d="M8 11h.01M12 11h.01M16 11h.01"/>',
groups:'<path d="M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20"/><circle cx="9.5" cy="7" r="3.5"/><path d="M17 11a3.5 3.5 0 0 0 0-7M21 20v-1.5a4 4 0 0 0-3-3.87"/>',
saved:'<path d="M6 3.5h12a1 1 0 0 1 1 1V21l-7-4-7 4V4.5a1 1 0 0 1 1-1Z"/>',
calls:'<path d="M6.5 3.5h3l1.5 4-2 1.7a15 15 0 0 0 5.8 5.8l1.7-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2Z"/>',
alerts:'<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
friends:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M18 8v6M15 11h6"/>',
settings:'<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.5 2.6-1.7-.7a8 8 0 0 1-2 .9l-.3 1.8h-3l-.3-1.8a8 8 0 0 1-2-.9l-1.7.7-1.5-2.6 1.4-1.1a8 8 0 0 1 0-2.2l-1.4-1.1 1.5-2.6 1.7.7a8 8 0 0 1 2-.9l.3-1.8h3l.3 1.8a8 8 0 0 1 2 .9l1.7-.7 1.5 2.6-1.4 1.1a8 8 0 0 1 0 2.2Z"/>',
download:'<path d="M12 3v12m-5-5 5 5 5-5"/><path d="M4 17v3h16v-3"/>',
lock:'<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
signout:'<path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5"/><path d="M14 16l4-4-4-4m4 4H8"/>',
host:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>',
video:'<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3z"/>',
support:'<path d="M4 13v-2a8 8 0 0 1 16 0v2"/><path d="M4 13H3v4h4v-5H4m16 1h1v4h-4v-5h3m-2 7a7 7 0 0 1-6 2"/>',
location:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
voice:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v3m-4 0h8"/>',
profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
apps:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
entertainment:'<path d="m12 3 2.4 5.5L20 11l-5.6 2.5L12 19l-2.4-5.5L4 11l5.6-2.5L12 3Z"/><path d="m19 16 .9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16Z"/>',
install:'<path d="M12 3v12m-5-5 5 5 5-5"/><path d="M4 17v3h16v-3"/>',
camera:'<path d="M4 7h3l1.5-2h7L17 7h3v12H4z"/><circle cx="12" cy="13" r="3.5"/>',
studio:'<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z"/>',
dashboard:'<path d="M4 19a9 9 0 1 1 16 0"/><path d="m12 13 4-4m-9 10h10"/>',
feed:'<path d="M5 5h14M5 10h14M5 15h9M5 20h7"/>',
games:'<path d="M7 9h10a4 4 0 0 1 3.8 5l-1 3a2 2 0 0 1-3.2 1l-2-2H9l-2 2a2 2 0 0 1-3.2-1l-1-3A4 4 0 0 1 7 9Z"/><path d="M8 12v4m-2-2h4m6-1h.01M18 15h.01"/>',
console:'<rect x="2.5" y="3.5" width="19" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>',
world:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
arcade:'<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>',
refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 9a7 7 0 0 1 12-2L20 12M4 12l2.5 5a7 7 0 0 0 12-2"/>',
search:'<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/>',
plus:'<path d="M12 5v14M5 12h14"/>',
close:'<path d="m5 5 14 14M19 5 5 19"/>',
attach:'<path d="m8 12 7-7a4 4 0 0 1 6 6l-9 9a6 6 0 0 1-8-8l9-9"/>',
send:'<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
emoji:'<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 3 4 3 4-3 4-3M9 9h.01M15 9h.01"/>',
wand:'<path d="m4 20 12-12m-3-3 5 5m1-9 .7 2.3L22 4l-2.3.7L19 7l-.7-2.3L16 4l2.3-.7L19 1Z"/>',
arrowLeft:'<path d="M19 12H5m7 7-7-7 7-7"/>',
arrowDown:'<path d="M12 4v16m-7-7 7 7 7-7"/>',
phoneOff:'<path d="M5 5c-.9 1.1-1.4 2.3-1.2 3.5.7 5.4 7.3 12 12.7 12.7 1.2.2 2.4-.3 3.5-1.2M8 4l2.4 4.2-1.8 1.8m6.9 4.9 2.2-1.8L22 15.5"/><path d="m3 3 18 18"/>',
speaker:'<path d="M4 10v4h4l5 4V6l-5 4H4Z"/><path d="M17 9a5 5 0 0 1 0 6m2.5-9a9 9 0 0 1 0 12"/>',
microphone:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v3m-4 0h8"/>',
pause:'<path d="M8 5v14M16 5v14"/>',
screenShare:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4m-3-9 3-3 3 3m-3-3v6"/>',
keypad:'<circle cx="7" cy="6" r="1"/><circle cx="12" cy="6" r="1"/><circle cx="17" cy="6" r="1"/><circle cx="7" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="17" cy="12" r="1"/><circle cx="7" cy="18" r="1"/><circle cx="12" cy="18" r="1"/><circle cx="17" cy="18" r="1"/>',
more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
star:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
maximize:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
minimize:'<path d="M4 12h16"/>',
eye:'<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>',
activity:'<path d="M3 12h4l3-8 4 16 3-8h4"/>',
survey:'<path d="M6 3h12v18H6z"/><path d="M9 8h6m-6 4h6m-6 4h4"/>'
};
function svg(name){return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(paths[name]||paths.apps)+'</g></svg>'}
function put(el,name){if(!el||!name)return;el.innerHTML=svg(name);el.setAttribute('aria-hidden','true')}
function buttonIcon(el,name,strip){if(!el||el.getAttribute('data-pack-icon-ready'))return;for(var i=0;i<el.children.length;i++){if(el.children[i].getAttribute('aria-hidden')==='true'){el.removeChild(el.children[i]);break}}if(strip){var n=el.firstChild;if(n&&n.nodeType===3)n.nodeValue=n.nodeValue.replace(/^\s*[^A-Za-z0-9]+/,'')}var s=document.createElement('span');s.className='packVectorIcon';put(s,name);el.insertBefore(s,el.firstChild);el.setAttribute('data-pack-icon-ready','1')}
function init(){
var consoleIcons=document.querySelectorAll('.consoleIcon[data-icon]');for(var i=0;i<consoleIcons.length;i++)put(consoleIcons[i],consoleIcons[i].getAttribute('data-icon'));
var rail={'auroraHomeBtn':'home','auroraChatsBtn':'messages','genesisCallsBtn':'calls','genesisGroupsBtn':'groups','genesisEntertainmentBtn':'entertainment','auroraAppsBtn':'apps','auroraThemeBtn':'profile','packInstallLauncher':'install'};
for(var id in rail)buttonIcon(document.getElementById(id),rail[id],true);
var mobile={'auroraMobileHome':'home','auroraMobileChats':'messages','auroraMobileCalls':'calls','auroraMobileApps':'apps','auroraMobileMe':'profile','auroraMobileFriends':'friends'};
for(var mid in mobile){var b=document.getElementById(mid);if(b){var sp=b.querySelector('span');if(sp){sp.className='packVectorIcon';put(sp,mobile[mid])}}}
var tools=document.querySelectorAll('#ngToolsDialog [data-tool-name]');for(var t=0;t<tools.length;t++){var item=tools[t],sp=item.querySelector('span');if(sp){var key=item.getAttribute('data-tool-name');var map={'notifications':'alerts','group chats':'groups','location sharing':'location','call history':'calls','test camera & mic':'camera','creative studio':'studio','dashboard':'dashboard','community feed':'feed','private space':'lock','games':'games','console':'console','3d world':'world','arcade':'arcade','saved messages':'saved','voice command':'voice'};sp.className='packToolIcon';put(sp,map[key]||'apps')}}
buttonIcon(document.querySelector('#messageForm button[type=submit]'),'send',false);
var ids={'hubNotifications':'alerts','hubHistory':'calls','hubSettingsBtn':'settings','friend50Open':'friends','savedLibrary':'saved','vaCommand':'voice','locOpen':'location','auroraMobileAlerts':'alerts','ngSearchOpen':'search','ngMobileTools':'apps','attachBtn':'attach','voiceNote':'voice','eclipseStickerOpen':'entertainment','eclipseDrawOpen':'wand','gifOpen':'apps','emojiBtn':'emoji','genesisComposerMore':'plus','back':'arrowLeft','ngContactOpen':'more','voice':'calls','video':'video','mute':'microphone','callKeypadToggle':'keypad','callAudioQuick':'speaker','hold':'pause','camera':'camera','screenShare':'screenShare','packCallToolsToggle':'more','hangup':'phoneOff','accept':'calls','decline':'phoneOff','callFullscreen':'maximize','callMinimize':'minimize','callMore':'settings','callWatch':'video','packCallPopup':'host','callEffectsOpen':'wand','favoritePeer':'star','genesisJumpLatest':'arrowDown'};
for(var bid in ids)buttonIcon(document.getElementById(bid),ids[bid],true);
var customIcons=document.querySelectorAll('[data-pack-icon]');for(var ci=0;ci<customIcons.length;ci++)buttonIcon(customIcons[ci],customIcons[ci].getAttribute('data-pack-icon'),false);
var flip=document.documentElement.hasAttribute('data-flip');if(flip)root.setAttribute('data-pack-device','flip');
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();