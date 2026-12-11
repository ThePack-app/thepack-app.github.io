/* Club workspace customization. Visibility and writes are checked server-side. */
(()=>{'use strict';
 const el=id=>document.getElementById(id), form=el('belmont-editor-form'), dialog=el('belmont-editor'), title=el('belmont-banner-subtitle');
 const card=el('belmont-coach-notice'), button=el('belmont-edit'), status=el('belmont-editor-status'), reload=el('belmont-editor-reload');
 let db,owner,current,epoch=0,loading=false,saving=false;
 function render(data){
  current=data;
  title.textContent=data?.subtitle||'Public Forum';
  title.closest('.bison-masthead').dataset.palette=data?.palette==='red'?'red':'navy';
  el('belmont-announcement').textContent=data?.announcement||'';
  el('belmont-announcement').hidden=!data?.announcement;
  el('belmont-practice-text').textContent=data?.practice||'';
  el('belmont-practice-note').hidden=!data?.practice;
  button.hidden=data?.can_edit!==true;
  card.hidden=button.hidden&&!data?.announcement&&!data?.practice;
 }
 function clear(){epoch++;db=null;owner=null;loading=false;saving=false;render(null);if(dialog.open)dialog.close();form.reset();status.textContent='';}
 async function load(client,account,force=false){
  if(owner!==account){clear();db=client;owner=account;}
  if(loading||saving||dialog.open&&!force)return false;
  const version=epoch;loading=true;
  try{
   const r=await client.rpc('pack_belmont_workspace',{p_action:'read'});
   if(version!==epoch||(!force&&dialog.open))return false;
   if(r.error||r.data?.ok!==true){if(!r.error)clear();return false;}
   render(r.data);return true;
  }catch{return false;}
  finally{if(version===epoch)loading=false;}
 }
 function fill(){for(const k of ['subtitle','announcement','practice','palette'])form.elements.namedItem(k).value=current?.[k]||'';status.textContent='';reload.hidden=true;}
 button.onclick=()=>{if(!current?.can_edit||dialog.open)return;fill();dialog.showModal();};
 el('belmont-editor-close').onclick=()=>dialog.close();
 reload.onclick=async()=>{if(await load(db,owner,true)&&dialog.open){if(!current?.can_edit)dialog.close();else fill();}};
 form.onsubmit=async(event)=>{
  event.preventDefault();if(saving||!current?.can_edit||!db)return;
  const version=epoch, submit=form.querySelector('button[type=submit]');saving=true;submit.disabled=true;
  status.textContent='Saving…';
  try{
   const data=new FormData(form), args={p_action:'save',p_revision:current.revision};
   for(const k of ['subtitle','announcement','practice','palette'])args['p_'+k]=data.get(k);
   const r=await db.rpc('pack_belmont_workspace',args);
   if(version!==epoch)return;
   if(r.data?.ok===true&&!r.error){render(r.data);status.textContent='Saved for Belmont members.';reload.hidden=true;}
   else if(r.data?.reason==='conflict'){status.textContent='Someone saved a newer version. Copy any edits you want to keep, then reload.';reload.hidden=false;}
   else if(r.data?.reason==='access'){status.textContent='You no longer have editing access.';button.hidden=true;}
   else status.textContent='Couldn’t save. Check the fields and try again.';
  }catch{if(version===epoch)status.textContent='Couldn’t save. Check your connection and try again.';}
  finally{submit.disabled=false;if(version===epoch)saving=false;}
 };
 window.PackBelmontCoach={load,clear};
})();
