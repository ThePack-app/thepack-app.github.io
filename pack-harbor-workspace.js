/* Harbor chrome for Pack-owned workspaces. Presentation only; no session or media capture. */
(function(){
 'use strict';
 const root=document.documentElement;
 const owner='pack-harbor-v1';
 const by=id=>document.getElementById(id);
 const pages={
  'groups.html':'Group chats','den.html':'Dashboard','studio.html':'Creative Studio',
  'arena.html':'Games','world.html':'3D World','fun.html':'Arcade','bond.html':'Private Space',
  'bunny-kingdom.html':'Bunny Kingdom','notifications.html':'Notification center','reach.html':'Contact & Support',
  'survey.html':'Pack survey','email.html':'Email','connect-four.html':'Connect Four'
 };
 const base=new URL('./',location.href);
 const media={
  'groups.html':{features:['camera','microphone','display-capture'],note:'Calls use your browser’s camera and microphone permissions.'},
  'world.html':{features:['microphone'],note:'Voice chat uses your browser’s microphone permission.'}
 };
 const features=['camera','microphone','display-capture','geolocation'];
 function route(raw){
  let u;try{u=new URL(raw,location.href)}catch{return null}
  const name=u.pathname.split('/').pop();
  if(u.origin!==base.origin||u.pathname!==new URL(name,base).pathname||!Object.prototype.hasOwnProperty.call(pages,name))return null;
  return {u,name};
 }
 function policy(name){
  const permitted=media[name]?.features||[];
  return features.map(feature=>feature+(permitted.includes(feature)?" 'self'":" 'none'")).join('; ');
 }
 function verified(frame){
  return !!frame&&frame.tagName==='IFRAME'&&frame.id==='packWorkspaceFrame'&&frame.dataset.packWorkspaceOwner===owner;
 }
 function configure(frame,value){
  const dest=route(value);if(!verified(frame)||!dest)return false;
  const hint=by('genesisWorkspaceHint'),title=by('packWorkspaceTitle');
  frame.setAttribute('allow',policy(dest.name));frame.dataset.packWorkspacePage=dest.name;
  frame.title=pages[dest.name];if(title)title.textContent=pages[dest.name];
  if(hint){hint.textContent=media[dest.name]?.note||'';hint.hidden=!hint.textContent;}
  const full=by('genesisWorkspaceFull');
  if(full){const standalone=new URL(dest.u);standalone.searchParams.delete('embedded');full.href=standalone.href;full.hidden=false;}
  return true;
 }
 function sameChild(frame){
  try{
   const p=route(frame.contentWindow.location.href);
   if(!verified(frame)||!p||p.u.searchParams.get('embedded')!=='1'||frame.dataset.packWorkspacePage!==p.name)return null;
   return {doc:frame.contentDocument,win:frame.contentWindow,...p};
  }catch{return null}
 }
 function setupHost(frame){
  const panel=by('packWorkspace'),bar=by('harborWorkspaceActions');
  function childAction(id){
   const child=sameChild(frame);if(!child||child.name!=='den.html')return;
   const control=child.doc.getElementById(id);if(control&&!control.disabled)control.click();
  }
  function navigate(raw){
   const dest=route(raw);if(panel.hidden||!dest)return;
   dest.u.searchParams.set('embedded','1');configure(frame,dest.u);frame.src=dest.u.href;
  }
  function control(label,handler,className=''){
   const b=document.createElement('button');b.type='button';b.className=className;b.textContent=label;b.onclick=handler;return b;
  }
  function syncActions(child){
   bar.replaceChildren();
   if(child.name==='den.html'){
    bar.append(control('Sections',()=>childAction('denMenu'),'harborWorkspaceSections'));
    bar.append(control('Alerts',()=>childAction('packPushManage')));
    bar.append(control('Refresh',()=>childAction('denReload')));
   }
   if(child.name==='studio.html')bar.append(control('Dashboard',()=>navigate('den.html')));
  }
  frame.addEventListener('load',()=>{
   bar.replaceChildren();
   if(panel.hidden)return;
   const child=sameChild(frame);
   if(!child){
    // Older installed child pages may still issue a location change. Apply
    // the correct per-page policy before reloading an allowed destination.
    try{
     const next=route(frame.contentWindow.location.href);
     if(next&&frame.dataset.packWorkspacePage!==next.name)navigate(next.u);
    }catch{}
    return;
   }
   syncActions(child);
   // Capture site-owned workspace links before any legacy child handlers.
   child.win.addEventListener('click',event=>{
    if(panel.hidden||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    const a=event.target?.closest?.('a[href]');if(!a||a.hasAttribute('download')||(a.target&&a.target!=='_self'))return;
    const dest=route(a.href);if(!dest||dest.name===child.name)return;
    event.preventDefault();event.stopImmediatePropagation();navigate(dest.u);
   },true);
  });
  new MutationObserver(()=>{
   if(!panel.hidden)return;
   frame.setAttribute('allow',policy(''));delete frame.dataset.packWorkspacePage;bar.replaceChildren();
  }).observe(panel,{attributes:true,attributeFilter:['hidden']});
  window.PackHarborWorkspace={configure};
 }
 function setupChild(){
  const here=route(location.href);
  if(!here||!['studio.html','den.html'].includes(here.name))return;
  try{
   const frame=window.frameElement;
   if(window.parent===window||!verified(frame)||frame.dataset.packWorkspacePage!==here.name||here.u.searchParams.get('embedded')!=='1')return;
   const topUrl=new URL(window.parent.location.href);
   if(topUrl.origin!==location.origin||![base.pathname,new URL('index.html',base).pathname].includes(topUrl.pathname))return;
   const parentRoot=window.parent.document.documentElement;
   if(!parentRoot.hasAttribute('data-pack-skin'))return;
   root.dataset.harborEmbedded=here.name==='studio.html'?'studio':'dashboard';
   const paint=()=>{
    const tone=parentRoot.dataset.harborTone;if(['light','dark'].includes(tone))root.dataset.harborTone=tone;
   };
   paint();const observer=new MutationObserver(paint);
   observer.observe(parentRoot,{attributes:true,attributeFilter:['data-harbor-tone']});
   window.addEventListener('pagehide',()=>observer.disconnect(),{once:true});
  }catch{ /* Standalone or foreign embed: retain the page's full interface. */ }
 }
 const frame=by('packWorkspaceFrame');
 if(verified(frame)&&by('packWorkspace')&&by('harborWorkspaceActions'))setupHost(frame);
 else setupChild();
})();
