/* Local practice clock and member-only season summary. No chat or activity writes. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const select=$('round-phase'),start=$('round-start'),next=$('round-next'),clock=$('round-clock'),note=$('round-status');
const phases=[['Team A constructive',4],['Team B constructive',4],['First crossfire',3],['Team A rebuttal',4],['Team B rebuttal',4],['Second crossfire',3],['Team A summary',2],['Team B summary',2],['Grand crossfire',3],['Team A final focus',2],['Team B final focus',2]];
let index=0,left=240000,deadline=null,interval=0,request=0;
function label(){const n=Math.ceil(left/1000);clock.textContent=Math.floor(n/60)+':'+('0'+n%60).slice(-2)}
function stop(){clearInterval(interval);deadline=null;start.textContent=left?'Start':'Restart'}
function set(i){index=i;select.value=String(i);left=phases[i][1]*60000;stop();label();next.disabled=i===phases.length-1;note.textContent=''}
function tick(){
 left=Math.max(0,deadline-performance.now());label();
 if(left===0){stop();note.textContent=phases[index][0]+' ended.'+(next.disabled?' Round complete.':' Select Next segment when ready.')}
}
phases.forEach(([name,minutes],i)=>{const option=document.createElement('option');option.value=String(i);option.textContent=(i+1)+'. '+name+' · '+minutes+' min';select.append(option)});
set(0);
select.onchange=()=>set(Number(select.value));
$('round-reset').onclick=()=>set(index);
next.onclick=()=>{if(index<phases.length-1)set(index+1)};
start.onclick=()=>{
 if(deadline!==null){tick();if(deadline!==null){stop();start.textContent='Resume';note.textContent='Paused.'}return}
 if(!left)set(index);
 deadline=performance.now()+left;interval=setInterval(tick,150);start.textContent='Pause';note.textContent='';tick();
};
function clearSeason(){request++;window.PackBelmontBracket?.clear();$('belmont-coach').hidden=true;$('belmont-coach').textContent='';$('season-list').replaceChildren();$('season-status').textContent='Checking the team schedule…';set(0);}
function element(tag,text){const n=document.createElement(tag);n.textContent=text;return n}
async function loadSeason(db,account){
 const token=++request, status=$('season-status'),list=$('season-list');
 list.replaceChildren();status.textContent='Checking the team schedule…';
 try{
  const r=await db.rpc('pack_belmont_debate_schedule',{p_account:account});
  if(token!==request)return;
  if(r.error){status.textContent=['PGRST202','42883'].includes(r.error.code)?'The season schedule has not been posted yet.':'Could not load the schedule. Refresh the page to retry.';return;}
  if(!Array.isArray(r.data)||!r.data.length){status.textContent='No tournament dates are available for this account.';return;}
  const coach=r.data[0]?.coach;
  if(typeof coach==='string'&&coach.trim()){$('belmont-coach').textContent='Coach '+coach.trim().slice(0,80);$('belmont-coach').hidden=false;}
  if(window.PackBelmontBracket)window.PackBelmontBracket.render(r.data);
  else for(const row of r.data){
   const card=document.createElement('li');
   card.append(element('strong',row.label),element('p',row.when+' ET · '+row.where));
   if(row.note)card.append(element('p',row.note));
   const topic=document.createElement('details');
   topic.append(element('summary','Resolutions'),element('p','Junior: '+row.junior),element('p','Senior: '+row.senior));
   card.append(topic);list.append(card);
  }
  status.textContent='Times are Eastern. From the 2026–27 competition schedule.';
 }catch{if(token===request)status.textContent='Could not load the schedule. Refresh the page to retry.'}
}
const nav=document.querySelector('.bison-nav'), panes=[...document.querySelectorAll('.club-pane')];
function selectPane(){
 const requested=location.hash.slice(1), active=panes.some(p=>p.id===requested)?requested:'team-chat';
 for(const p of panes)p.hidden=p.id!==active;
 nav.querySelectorAll('a').forEach(a=>{if(a.hash==='#'+active)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')});
}
nav.addEventListener('click',event=>{
 const a=event.target.closest('a');if(!a||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
 event.preventDefault();
 if(location.hash!==a.hash)history.pushState(null,'',a.hash);
 selectPane();
});
addEventListener('hashchange',selectPane);addEventListener('popstate',selectPane);selectPane();
window.PackBelmontPractice={clearSeason,loadSeason};
})();
