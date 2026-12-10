/* Optional, browser-local installation guide. No telemetry or permission requests. */
(function(){
'use strict';
var pending=null, dialog=null, kind='other', step=0, shown=false, ticks=0, timer, previousFocus;
var key='pack-install-guide-v1';
var guides={
ios:['iPhone / iPad','Open The Pack in Safari or another browser with Add to Home Screen.','Tap Share (square with upward arrow). It may be inside the browser menu.','Choose Add to Home Screen. If missing, use Edit Actions or switch to Safari.','Keep Open as Web App enabled if offered; tap Add.','Launch The Pack from the new Home Screen icon and sign in.'],
chromeAndroid:['Chrome on Android','Tap the three-dot menu.','Choose Add to Home screen or Install app.','Choose Install if offered; otherwise create a shortcut.','Launch The Pack from the new icon.'],
samsung:['Samsung Internet','Tap the three-line menu.','Choose Add page to > Home screen, or use the install icon if offered.','Confirm Install or Add.','Launch The Pack from the new icon.'],
androidOther:['Other Android browser','Open the browser menu.','Look for Install, Add to Home screen, or Add to phone.','Confirm. Some browsers create a shortcut instead of a standalone app.','If unavailable, use Chrome or Samsung Internet.'],
chrome:['Chrome / Chromebook','Look for the install icon in the address bar.','If missing, open the three-dot menu > Cast, save, and share.','Choose Install page as app and confirm.','Open The Pack from your launcher or apps list.'],
edge:['Microsoft Edge','Open the three-dot Settings and more menu.','Choose More tools > Apps > Install this site as an app.','Confirm Install and any optional pinning settings.','Launch from your apps or taskbar.'],
chromium:['Brave / Opera / Vivaldi','Look for an install icon in the address bar.','Open the browser menu and look for Install app or Create shortcut.','Confirm if supported.','If unavailable, bookmark the page or use Chrome or Edge.'],
safari:['Safari on Mac','On macOS Sonoma or later, open The Pack in Safari.','Choose File > Add to Dock or Share > Add to Dock.','Confirm the name and choose Add.','Open from the Dock or Applications. On older macOS, bookmark the page.'],
firefoxWindows:['Firefox on Windows','On recent Firefox versions, look for the web app icon in the address bar.','Choose the web app installation or taskbar option, if available.','Open from the taskbar or Start menu.','If missing, update Firefox or use Chrome or Edge.'],
firefox:['Firefox desktop','Check the address bar or menu for an install option.','If unavailable, bookmark The Pack with Ctrl+D or Command+D.','Use Chrome, Edge, or supported Safari on Mac for a standalone app.'],
console:['PlayStation / console / TV','Console browsers may not support web app installation.','Add The Pack to browser bookmarks or favorites if available.','Return using that bookmark. PlayStation opens Console Edition.','Use a phone or computer for standalone installation and full calling support.'],
embedded:['In-app browser','Open the menu of the app that opened this link.','Choose Open in browser, Safari, or Chrome.','Follow the guide in the full browser.'],
other:['Other browser','Open your browser menu.','Look for Install app or Add to Home Screen.','Confirm if available. Otherwise bookmark The Pack or switch browsers.']
};
function detect(ua,p,t){
 ua=ua||'';p=p||'';
 if(/PlayStation|PS[45]\b|Xbox|Smart-TV|SmartTV|Tizen|Web[O0]S|HbbTV/i.test(ua))return 'console';
 if(/FBAN|FBAV|Instagram|TikTok|Line\/|Snapchat|; wv\)/i.test(ua))return 'embedded';
 if(/iPhone|iPad|iPod/i.test(ua)||(/Mac/i.test(p)&&t>1))return 'ios';
 if(/Android/i.test(ua)){if(/SamsungBrowser/i.test(ua))return 'samsung';if(/EdgA|Firefox|OPR|Opera|Vivaldi|Brave|DuckDuckGo|UCBrowser|YaBrowser/i.test(ua))return 'androidOther';return /Chrome/i.test(ua)?'chromeAndroid':'androidOther';}
 if(/Edg\//i.test(ua))return 'edge';
 if(/Firefox\//i.test(ua))return /Windows|Win32/i.test(ua+' '+p)?'firefoxWindows':'firefox';
 if(/OPR|Opera|Vivaldi|Brave|YaBrowser/i.test(ua))return 'chromium';
 if(/Chrome|Chromium|CrOS/i.test(ua+' '+p))return 'chrome';
 if(/Safari/i.test(ua)&&/Mac/i.test(ua+' '+p))return 'safari';
 return 'other';
}
function installed(){return !!navigator.standalone||['standalone','minimal-ui','window-controls-overlay'].some(function(m){return window.matchMedia&&window.matchMedia('(display-mode: '+m+')').matches;});}
function dismissed(){try{return localStorage.getItem(key)==='yes';}catch(e){return shown;}}
function save(){try{localStorage.setItem(key,'yes');}catch(e){}}
function node(tag,txt){var e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;return e;}
function btn(txt,fn){var b=node('button',txt);b.type='button';b.onclick=fn;return b;}
function q(s){return dialog.querySelector(s);}
function render(){
 var g=guides[kind],n=g.length-1;
 q('.pi-step').textContent='Step '+(step+1)+' of '+n;
 q('.pi-instruction').textContent=g[step+1];
 q('progress').max=n;q('progress').value=step+1;
 q('.pi-prev').disabled=step===0;q('.pi-next').textContent=step===n-1?'Finish':'Next';
 q('.pi-native').hidden=!pending||installed();
 q('.pi-status').textContent=installed()?'Already running as an installed app.':'Optional setup. Menus vary by browser version.';
}
function close(){
 save();shown=true;
 if(dialog.open&&typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');
 if(previousFocus&&previousFocus.focus){try{previousFocus.focus();}catch(e){}}
}
function open(){
 if(!dialog||dialog.hasAttribute('open')||window.top!==window||window.packPhoneLabPreview)return;
 shown=true;step=0;previousFocus=document.activeElement;render();
 if(typeof dialog.showModal==='function'){try{dialog.showModal();}catch(e){dialog.setAttribute('open','');}}
 else dialog.setAttribute('open','');
 q('.pi-next').focus();
}
function init(){
 if(window.top!==window||window.packPhoneLabPreview)return;
 kind=detect(navigator.userAgent,navigator.platform,navigator.maxTouchPoints||0);
 dialog=node('dialog');dialog.id='packInstallGuide';dialog.setAttribute('aria-labelledby','piTitle');dialog.setAttribute('aria-describedby','piInstruction');
 var head=node('div');head.className='pi-head';if(!document.documentElement.hasAttribute('data-flip')){var img=node('img');img.src='genesis-192.png?v=dev5';img.alt='';head.appendChild(img);}var titles=node('div');titles.appendChild(node('small','OPTIONAL DEVICE SETUP'));var title=node('h2','Install The Pack');title.id='piTitle';titles.appendChild(title);head.appendChild(titles);dialog.appendChild(head);
 var label=node('label','Browser / device');label.htmlFor='piPlatform';dialog.appendChild(label);var select=node('select');select.id='piPlatform';Object.keys(guides).forEach(function(k){var o=node('option',guides[k][0]);o.value=k;select.appendChild(o);});select.value=kind;select.onchange=function(){kind=select.value;step=0;render();};dialog.appendChild(select);
 var count=node('p');count.className='pi-step';dialog.appendChild(count);var progress=node('progress');progress.setAttribute('aria-label','Installation progress');dialog.appendChild(progress);var instruction=node('p');instruction.id='piInstruction';instruction.className='pi-instruction';instruction.setAttribute('aria-live','polite');dialog.appendChild(instruction);
 var nativeButton=btn('Install now',function(){if(!pending)return;var ev=pending;pending=null;render();try{Promise.resolve(ev.prompt()).then(function(){return ev.userChoice;}).then(function(r){if(r.outcome==='accepted')close();else render();},function(){render();});}catch(e){render();}});nativeButton.className='pi-native';dialog.appendChild(nativeButton);
 var nav=node('div');nav.className='pi-nav';var prev=btn('Back',function(){if(step>0){step--;render();}});prev.className='pi-prev';var next=btn('Next',function(){if(step<guides[kind].length-2){step++;render();}else close();});next.className='pi-next';nav.appendChild(prev);nav.appendChild(next);dialog.appendChild(nav);
 var skip=btn('Skip for now',close);skip.className='pi-skip';dialog.appendChild(skip);var status=node('small');status.className='pi-status';dialog.appendChild(status);dialog.addEventListener('cancel',function(e){e.preventDefault();close();});document.body.appendChild(dialog);
 Array.prototype.forEach.call(document.querySelectorAll('[data-pack-install-guide]'),function(b){b.addEventListener('click',open);});window.packInstallOpen=open;
 if(window.isSecureContext&&navigator.serviceWorker&&kind!=='console'&&window.CONNECTHUB){try{navigator.serviceWorker.register('./notify-sw.js',{scope:'./',updateViaCache:'none'}).catch(function(){});}catch(e){}}
 if(!installed()&&!dismissed()){timer=setInterval(function(){ticks++;var boot=document.getElementById('packBoot'),gate=document.getElementById('auroraMaintenance');if(shown||installed()||dismissed()||ticks>60){clearInterval(timer);return;}if((!boot||boot.hidden)&&(!gate||gate.hidden)&&!document.querySelector('dialog[open]')&&!document.hidden&&!/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement||{}).tagName||'')){clearInterval(timer);open();}},500);}
}
window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();pending=e;if(dialog&&dialog.hasAttribute('open'))render();});
window.addEventListener('appinstalled',function(){pending=null;save();if(dialog&&dialog.hasAttribute('open'))close();});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
