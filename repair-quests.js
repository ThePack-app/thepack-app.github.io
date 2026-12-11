(() => {
'use strict';
const $=id=>document.getElementById(id);
const key='pack-repair-quests-v1:'+new URL('.',location.href).pathname;
const states={open:'To diagnose',working:'In progress',waiting:'Waiting',done:'Resolved'};
const fields=['subject','bt','sn','ticket','diag','next','state'];
const form=$('questForm'), list=$('quests');
let rows=[], editing=null, editable=true;
if(new URLSearchParams(location.search).get('dock')==='1'){
  document.documentElement.classList.add('quest-compact');
  form.after($('notice'));
}
function load(){
  const raw=localStorage.getItem(key);
  if(raw===null)return [];
  const value=JSON.parse(raw);
  if(!Array.isArray(value)||value.some(r=>!r||typeof r.id!=='string'||!Number.isFinite(r.updated)||!fields.every(f=>typeof r[f]==='string')||!Object.hasOwn(states,r.state))) throw new Error('Invalid quest log');
  return value;
}
function tell(msg,error=false){$('notice').textContent=msg;$('notice').classList.toggle('error',error);}
function getScore(){
  const done=rows.filter(r=>r.state==='done').length, xp=done*25, level=1+Math.floor(xp/100);
  const names=['Bench Rookie','Troubleshooter','Repair Specialist','Bench Captain','Help Desk Hero'];
  $('rank').textContent='Level '+level+' · '+names[Math.min(level-1,names.length-1)];
  $('xp').textContent=xp+' XP';$('levelProgress').value=xp%100;
  $('nextLevel').textContent=(100-xp%100)+' XP to the next level';
  $('counts').textContent=(rows.length-done)+' active · '+done+' resolved';
}
function el(tag,txt,cls){const n=document.createElement(tag);n.textContent=txt;if(cls)n.className=cls;return n;}
function btn(txt,action,cls='quiet'){const b=el('button',txt,cls);b.type='button';b.disabled=!editable;b.addEventListener('click',action);return b;}
function render(){
  getScore(); list.replaceChildren();
  const filter=$('filter').value, q=$('search').value.trim().toLowerCase();
  const shown=rows.filter(r=>(filter==='all'||(filter==='active'?r.state!=='done':r.state===filter))&&fields.some(f=>r[f].toLowerCase().includes(q))).sort((a,b)=>(a.state==='done')-(b.state==='done')||b.updated-a.updated);
  if(!shown.length){list.append(el('p',rows.length?'No quests match your filters.':'Your quest log is empty. Log your first repair to get started.','empty'));return;}
  for(const r of shown){
    const card=el('article','','quest');
    card.append(el('h3',r.subject),el('span',states[r.state]+(r.state==='done'?' · +25 XP':''),'pill'));
    const tags=[['BT',r.bt],['SN',r.sn],['Ticket',r.ticket]].filter(x=>x[1]).map(x=>x.join(': '));
    if(tags.length)card.append(el('p',tags.join('  ·  '),'hint'));
    if(r.diag)card.append(el('p',r.diag,'detail'));
    if(r.next)card.append(el('p','Next: '+r.next,'detail'));
    const actions=el('div','','quest-actions');
    actions.append(btn('Edit',()=>edit(r)),btn(r.state==='done'?'Reopen':'Resolve',()=>change(r,r.state==='done'?'open':'done')));
    const remove=btn('Delete',()=>{if(confirm('Delete this quest from this browser?')) mutate(r,()=>null,'Quest deleted.');},'quiet danger');
    actions.append(remove);card.append(actions);list.append(card);
  }
}
function refresh(){try{rows=load();editable=true;}catch{editable=false;tell('This browser could not open the saved quest log. Your form won’t be cleared.',true);} $('save').disabled=!editable;render();}
function reset(){editing=null;form.reset();$('formTitle').textContent='Log a repair';$('save').textContent='Save quest';$('cancel').hidden=true;}
function edit(r){editing=r;for(const f of fields)$(f).value=r[f];$('formTitle').textContent='Edit quest';$('save').textContent='Save changes';$('cancel').hidden=false;$('formTitle').focus();}
function mutate(previous,getValue,msg){
  try{
    const latest=load(), i=previous?latest.findIndex(r=>r.id===previous.id):-1;
    if(previous&&(i<0||latest[i].updated!==previous.updated)){rows=latest;render();tell('This quest changed in another tab. Copy any draft notes, then reopen Edit for the latest version.',true);return false;}
    const value=getValue(); if(i<0)latest.push(value);else if(value)latest[i]=value;else latest.splice(i,1);
    localStorage.setItem(key,JSON.stringify(latest));
    rows=latest;render();tell(msg);return true;
  }catch{tell('Could not save in this browser. Copy your notes before leaving the page.',true);return false;}
}
function now(prior){return Math.max(Date.now(),prior?prior.updated+1:0);}
function change(r,state){if(mutate(r,()=>({...r,state,updated:now(r)}),state==='done'?'Quest resolved. +25 XP!':'Quest reopened.')&&editing?.id===r.id)reset(); $('logTitle').setAttribute('tabindex','-1');$('logTitle').focus({preventScroll:true});}
form.addEventListener('submit',e=>{
  e.preventDefault();if(!editable)return;
  const values=Object.fromEntries(fields.map(f=>[f,$(f).value.trim()]));
  if(!values.subject){tell('Enter a short subject for the repair.',true);$('subject').focus();return;}
  const prior=editing;
  const isNewResolution=values.state==='done'&&prior?.state!=='done';
  if(mutate(prior,()=>({id:prior?.id??crypto.randomUUID(),...values,updated:now(prior)}),isNewResolution?'Quest resolved. +25 XP!':prior?'Changes saved.':'Quest saved.')){
    reset();if(!prior){$('search').value='';$('filter').value='all';render();}$('subject').focus({preventScroll:true});
  }
});
$('cancel').addEventListener('click',()=>{reset();$('subject').focus();});
$('search').addEventListener('input',render);
$('filter').addEventListener('change',render);
window.addEventListener('storage',e=>{if(e.key===key||e.key===null)refresh();});
refresh();
})();
