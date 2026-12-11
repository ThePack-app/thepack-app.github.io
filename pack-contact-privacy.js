/* Only the server decides what another contact can see. */
const PackContactPrivacy=window.PackContactPrivacy=(()=>{
  const absent=e=>e?.code==='PGRST202'||e?.code==='42883';
  const dialog=()=>document.getElementById('ngContactDialog');
  let selection=null;
  // PostgREST builders have then(), but not catch(). Normalize them for UI error handling.
  const rpc=async (name,args)=>db.rpc(name,args);

  async function overlayPresence(profiles){
    if(!profiles.length)return profiles;
    const rows=[];
    for(let i=0;i<profiles.length;i+=500){
      const result=await rpc('pack_cp_presence',{p_ids:profiles.slice(i,i+500).map(p=>p.id)});
      if(absent(result.error))return profiles;
      if(result.error)return profiles.map(p=>({...p,last_seen:null}));
      rows.push(...(result.data||[]));
    }
    const visible=new Map(rows.map(r=>[r.id,r]));
    return profiles.map(p=>({...p,last_seen:null,...visible.get(p.id)}));
  }

  async function ownReads(rows,owner){
    const pending=rows.filter(m=>m.recipient===owner&&!m.read_at);
    if(!pending.length)return rows;
    const result=await rpc('pack_cp_my_reads',{p_ids:pending.map(m=>m.id)});
    if(result.error)return rows;
    const seen=new Map((result.data||[]).map(m=>[m.id,m.read_at]));
    return rows.map(m=>m.recipient===owner&&!m.read_at&&seen.has(m.id)?{...m,read_at:seen.get(m.id)}:m);
  }

  function controls(){
    return Object.fromEntries(['Group','Presence','Reads','Save','Status'].map(key=>
      [key.toLowerCase(),document.getElementById('packContactPrivacy'+key)]));
  }
  function current(session){
    const d=dialog();
    return selection===session&&user?.id===session.owner&&d?.open&&d.dataset.peer===session.contact;
  }
  function values(c,data){
    c.presence.checked=data.hide_presence===true;
    c.reads.checked=data.hide_reads===true;
  }

  async function open(contact){
    const c=controls(), s={contact,owner:user?.id};
    if(!s.owner||!contact||!c.group)return;
    selection=s;
    c.group.hidden=false;
    c.group.disabled=true;
    c.status.textContent='Loading privacy settings…';
    values(c,{});
    const result=await rpc('pack_cp_settings',{p_contact:contact,p_owner:s.owner}).catch(error=>({error}));
    if(!current(s))return;
    if(result.error||!result.data){
      c.status.textContent=absent(result.error)
        ? 'Contact privacy is not available on this server yet.'
        : 'Could not load these settings. Close and reopen to try again.';
      return;
    }
    values(c,result.data);
    c.group.disabled=false;
    c.status.textContent='';
  }

  async function save(){
    const s=selection,c=controls();
    if(!s||!current(s)||c.group.disabled)return;
    c.group.disabled=true;
    c.status.textContent='Saving…';
    const result=await rpc('pack_cp_settings',{
      p_contact:s.contact,p_owner:s.owner,p_presence:c.presence.checked,p_reads:c.reads.checked
    }).catch(error=>({error}));
    if(!current(s))return;
    c.group.disabled=false;
    if(result.error||!result.data){
      c.status.textContent='Could not confirm the save. Try again or reopen to check.';
      return;
    }
    values(c,result.data);
    c.status.textContent='Saved to your account.';
  }

  document.getElementById('packContactPrivacySave')?.addEventListener('click',save);
  dialog()?.addEventListener('close',()=>{if(!dialog()?.open)selection=null;});
  return {overlayPresence,ownReads,open};
})();
