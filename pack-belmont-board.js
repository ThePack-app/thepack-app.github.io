/* Belmont's members-only bulletin board. Drafts are not synced until Save. */
(()=>{
 'use strict';
 const el=id=>document.getElementById(id), panel=el('belmont-board'), dialog=el('bbd-dialog'), form=el('bbd-form');
 const status=el('bbd-status'), editorStatus=el('bbd-editor-status'), add=el('bbd-add'), retry=el('bbd-sync');
 const latest=el('bbd-load-latest'), archive=el('bbd-archive'), submit=form.querySelector('[type=submit]');
 const lanes=['ideas','working','ready'];
 const labels={ideas:'Ideas',working:'Working on it',ready:'Ready'};
 let db, owner, generation=0, reading=false, writing=false, ready=false, snapshot='', cards=new Map(), draft=null, confirmArchive=false, sync=0;
 const active=()=>!!db&&!panel.hidden&&!el('clubRoom').hidden&&!document.hidden;
 const item=(tag,txt,cls)=>{const node=document.createElement(tag);if(txt!==undefined)node.textContent=txt;if(cls)node.className=cls;return node;};
 function render(rows){
  const signature=JSON.stringify(rows);if(ready&&snapshot===signature)return;
  snapshot=signature;ready=true;add.disabled=false;cards=new Map(rows.map(c=>[c.id,c]));
  const focused=document.activeElement?.dataset.boardEdit;
  for(const lane of lanes){
   const list=el('bbd-'+lane), matches=rows.filter(c=>c.lane===lane), fragment=document.createDocumentFragment();
   el('bbd-count-'+lane).textContent=String(matches.length);
   for(const c of matches){
    const card=item('li',undefined,'bbd-card'), title=item('h4',c.title), edit=item('button','Edit','bbd-edit');
    edit.type='button';edit.dataset.boardEdit=c.id;edit.setAttribute('aria-label','Edit '+c.title);edit.onclick=()=>open(cards.get(c.id),lane);
    card.append(title);if(c.body)card.append(item('p',c.body));card.append(edit);fragment.append(card);
   }
   if(!matches.length)fragment.append(item('li','No cards yet.','bbd-empty'));
   list.replaceChildren(fragment);
  }
  if(focused)Array.from(panel.querySelectorAll('[data-board-edit]')).find(n=>n.dataset.boardEdit===focused)?.focus({preventScroll:true});
 }
 function clear(){
  generation++;db=null;owner=null;reading=false;writing=false;ready=false;snapshot='';cards.clear();draft=null;confirmArchive=false;
  sync++;if(dialog.open)dialog.close();form.reset();archive.hidden=true;submit.disabled=archive.disabled=false;latest.hidden=true;add.disabled=true;retry.disabled=false;
  for(const lane of lanes){el('bbd-'+lane).replaceChildren();el('bbd-count-'+lane).textContent='0';}
  status.textContent='Opening the board…';editorStatus.textContent='';
 }
 async function refresh(force=false){
  if(!active()||reading||writing)return false;
  reading=true;retry.disabled=true;const g=generation,s=sync;
  try{
   const r=await db.rpc('pack_belmont_board',{p_action:'list'});
   if(g!==generation||s!==sync)return false;
   if(r.error||r.data?.ok!==true||!Array.isArray(r.data.cards)){
    if(r.data?.reason==='access'){clear();status.textContent='Board access needs to be verified again.';return false;}
    throw Error('Board unavailable');
   }
   render(r.data.cards);
   status.textContent=force?'Board is up to date.':'';
   return true;
  }catch{if(g===generation&&s===sync)status.textContent=ready?'Couldn’t check for updates. Showing the last loaded cards.':'Couldn’t load the board. Select Refresh board to try again.';return false;}
  finally{if(g===generation){reading=false;retry.disabled=false;}}
 }
 function attach(client,account){
  if(owner===account&&db)return;
  clear();db=client;owner=account;
  void refresh();
 }
 function fill(c,lane){
  draft={id:c?.id||crypto.randomUUID(),revision:c?.revision??null};
  form.elements.cardTitle.value=c?.title||'';form.elements.notes.value=c?.body||'';form.elements.lane.value=c?.lane||lane;
  el('bbd-form-title').textContent=c?'Edit card':'New card';
  archive.hidden=c?.can_archive!==true;archive.textContent='Archive card';latest.hidden=true;confirmArchive=false;
  editorStatus.textContent='';
 }
 function open(c,lane){
  if(!active()||!ready||dialog.open)return;
  fill(c,lane);dialog.showModal();form.elements.cardTitle.focus();
 }
 async function save(action){
  if(!db||!draft||writing)return;
  writing=true;sync++;
  const g=generation,c=draft,values=new FormData(form);
  const args={p_action:action,p_id:c.id,p_revision:c.revision};
  if(action!=='archive')Object.assign(args,{p_title:values.get('cardTitle'),p_body:values.get('notes'),p_lane:values.get('lane')});
  submit.disabled=archive.disabled=true;editorStatus.textContent='Saving…';
  try{
   const r=await db.rpc('pack_belmont_board',args);
   if(g!==generation)return;
   if(!r.error&&r.data?.ok===true&&Array.isArray(r.data.cards)){
    render(r.data.cards);dialog.close();status.textContent=action==='archive'?'Card archived.':'Card saved.';
   }else if(r.data?.reason==='conflict'){
    confirmArchive=false;archive.textContent='Archive card';latest.hidden=false;
    editorStatus.textContent='That card changed while you were editing. Your draft is still here. Copy any text you want to keep, then load the latest card.';
   }else{
    const hints={access:'You no longer have access to this board.',invalid:'Enter a title and check the character limits.',rate:'You’ve added several cards. Try again in a few minutes.',full:'The board is full. Ask your coach to archive an old card.'};
    editorStatus.textContent=hints[r.data?.reason]||'Couldn’t save. Your draft is still here; try again.';
   }
  }catch{if(g===generation)editorStatus.textContent='Couldn’t save. Your draft is still here; try again.';}
  finally{if(g===generation){writing=false;submit.disabled=archive.disabled=false;}}
 }
 retry.onclick=()=>void refresh(true);
 add.onclick=()=>open(null,'ideas');
 for(const b of panel.querySelectorAll('[data-board-add]'))b.onclick=()=>open(null,b.dataset.boardAdd);
 el('bbd-cancel').onclick=()=>{if(!writing)dialog.close();};
 dialog.addEventListener('cancel',e=>{if(writing)e.preventDefault();});
 form.onsubmit=e=>{e.preventDefault();void save(draft?.revision==null?'create':'edit');};
 archive.onclick=()=>{
  if(!confirmArchive){confirmArchive=true;archive.textContent='Confirm archive';editorStatus.textContent='Archiving removes this card from the shared board.';return;}
  void save('archive');
 };
 latest.onclick=async()=>{
  if(!draft||writing||reading)return;
  const id=draft.id;if(!await refresh())return;
  const c=cards.get(id);if(c)fill(c,c.lane);else editorStatus.textContent='This card is no longer on the board. You can still copy your draft, then close this window.';
 };
 new MutationObserver(()=>{if(active())void refresh();}).observe(panel,{attributes:true,attributeFilter:['hidden']});
 document.addEventListener('visibilitychange',()=>{if(active())void refresh();});
 setInterval(()=>{if(active())void refresh();},10000);
 window.PackBelmontBoard={attach,clear};
})();
