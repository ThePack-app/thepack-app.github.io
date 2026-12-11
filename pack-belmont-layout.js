/* Presentation only: keeps existing timer and Toolkit state in one document. */
(function(){
'use strict';
const get=id=>document.getElementById(id);
for(const picker of document.querySelectorAll('[data-bison-picker]')){
 const buttons=[...picker.querySelectorAll('[data-bison-tool]')];
 if(!buttons.length)continue;
 let active=buttons[0],full=false;
 const more=picker.closest('#resources')?get('resources-full'):null;
 function paint(){
  for(const item of buttons){
   const selected=item===active;item.setAttribute('aria-pressed',String(selected&&!full));
   const panel=get(item.dataset.bisonTool);if(panel)panel.hidden=!selected&&!full;
  }
  if(more){more.setAttribute('aria-pressed',String(full));more.textContent=full?'Show one section':'Read full guide';}
 }
 buttons.forEach(button=>button.addEventListener('click',()=>{active=button;full=false;paint();}));
 if(more)more.onclick=()=>{full=!full;paint();};
 paint();
}
const pick=get('round-phase'),list=get('round-lineup-list'),clock=get('round-clock'),meter=get('round-meter'),counter=get('round-counter');
if(!pick||!list||!clock||!meter||!counter)return;
const entries=[...pick.options].map((option,index)=>{
 const m=option.textContent.match(/^\d+\.\s*(.*?)\s*·\s*(\d+)\s*min$/);
 const minutes=Number(m?.[2])||1,li=document.createElement('li'),button=document.createElement('button');
 const position=document.createElement('span'),name=document.createElement('span'),time=document.createElement('small');
 position.className='round-step-number';position.textContent=String(index+1).padStart(2,'0');position.setAttribute('aria-hidden','true');
 name.textContent=m?.[1]||option.textContent;time.textContent=minutes+' min';
 button.type='button';button.append(position,name,time);li.append(button);list.append(li);
 button.onclick=()=>{pick.value=option.value;pick.dispatchEvent(new Event('change',{bubbles:true}));update();};
 return {button,seconds:minutes*60,value:option.value};
});
let previous=null;
function update(){
 const i=entries.findIndex(p=>p.value===pick.value);if(i<0)return;
 const parts=clock.textContent.trim().split(':').map(Number);if(parts.length!==2||parts.some(x=>!Number.isFinite(x)))return;
 const elapsed=Math.max(0,Math.min(entries[i].seconds,entries[i].seconds-(parts[0]*60+parts[1])));
 if(meter.max!==entries[i].seconds)meter.max=entries[i].seconds;if(meter.value!==elapsed)meter.value=elapsed;
 if(previous===i)return;previous=i;
 counter.textContent='SEGMENT '+String(i+1).padStart(2,'0')+' / '+entries.length;
 for(const [n,e] of entries.entries())if(n===i)e.button.setAttribute('aria-current','step');else e.button.removeAttribute('aria-current');
}
pick.addEventListener('change',update);
new MutationObserver(update).observe(clock,{childList:true,characterData:true,subtree:true});
update();
})();
