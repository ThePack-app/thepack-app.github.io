/* Page-local practice tools. They do not send or store student work. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const root=$('toolkit'),status=$('kit-status'),clearButton=$('kit-clear'),total=$('kit-total');
if(!root)return;
const checks=[...root.querySelectorAll('.kit-check input')], scores=[...root.querySelectorAll('[data-score]')];
const notes=[['Resolution','kit-topic'],['Side','kit-side'],['Argument','kit-argument'],['Evidence','kit-evidence'],['Likely answer and reply','kit-answer'],['Weighing','kit-weigh'],['Their claim and warrant','kit-theirs'],['Our response and their reply','kit-response'],['Crossfire questions','kit-crossfire'],['Summary and final focus','kit-focus'],['Reason for the decision','kit-decision'],['One improvement','kit-improve']];
let armed=false,clearTimer;
function disarm(){clearTimeout(clearTimer);armed=false;clearButton.textContent='Clear this page’s notes'}
function score(){
 const values=scores.filter(x=>x.value!=='');
 if(values.some(x=>!x.validity.valid))return {text:'Enter whole numbers from 0 to 5.',valid:false};
 const points=values.reduce((acc,x)=>acc+Number(x.value),0);
 return {valid:true,text:values.length===5?points+' / 25 points':values.length?points+' points so far · '+values.length+' of 5 scored':'No scores entered · 25 points possible'};
}
function renderScore(){total.textContent=score().text}
function clear(){
 notes.forEach(([,id])=>{$(id).value=''});
 checks.forEach(x=>{x.checked=false});scores.forEach(x=>{x.value=''});renderScore();
 disarm();status.textContent='';
}
root.addEventListener('input',e=>{disarm();status.textContent='';if(e.target.matches('[data-score]'))renderScore()});
clearButton.onclick=()=>{
 if(!armed){armed=true;clearButton.textContent='Confirm clear';status.textContent='Click Confirm clear to erase the notes, checkmarks and scores on this page.';clearTimer=setTimeout(()=>{disarm();status.textContent=''},7000);return;}
 clear();status.textContent='Notes, checkmarks and scores cleared.';
};
$('kit-download').onclick=()=>{
 const result=score();
 if(!result.valid){status.textContent=result.text;return;}
 const sections=['BELMONT DEBATE | PRIVATE PRACTICE NOTES','TOURNAMENT DAY CHECKLIST',...checks.map(x=>(x.checked?'[x] ':'[ ] ')+x.parentElement.textContent.trim()),'','CASE, FLOW AND FEEDBACK',...notes.map(([name,id])=>name+':\n'+$(id).value.trim()+'\n'),'PRACTICE RUBRIC (UNOFFICIAL)',...scores.map(x=>x.dataset.score+': '+(x.value||'—')+' / 5'),result.text,''];
 const url=URL.createObjectURL(new Blob([sections.join('\n')],{type:'text/plain;charset=utf-8'}));
 const link=document.createElement('a');link.download='Belmont-Debate-Practice-Notes.txt';link.href=url;
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 status.textContent='Notes exported to a text file. Nothing was sent to the team.';
};
$('kit-print-button').onclick=()=>{
 const page=document.createElement('section');page.id='kit-print-blank';
 page.innerHTML='<h1>Belmont Debate · Practice scorecard</h1><p>Unofficial practice rubric · score one team from 0 to 5 in each category.</p><p>Round: ________________ &nbsp; Side: __________ &nbsp; Date: __________</p><ol>'+scores.map(x=>'<li>'+x.dataset.score+' &nbsp; ____ / 5</li>').join('')+'</ol><p><strong>Total: ____ / 25</strong></p><p>Reason for the decision:</p><div class="line"></div><div class="line"></div><div class="line"></div><p>One improvement for the next round:</p><div class="line"></div><div class="line"></div>';
 const finish=()=>{page.remove();document.body.classList.remove('kit-print-only')};
 $('kit-print-blank')?.remove();document.body.append(page);document.body.classList.add('kit-print-only');
 addEventListener('afterprint',finish,{once:true});
 window.print();
};
window.PackBelmontToolkit={clear};
})();
