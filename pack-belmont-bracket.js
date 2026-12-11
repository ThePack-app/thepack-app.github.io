(function(root){'use strict';
const mount=()=>document.getElementById('season-list');
function el(tag,cls='',text=''){const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n}
const field=(r,k)=>typeof r?.[k]==='string'?r[k].trim():'';
function schedule(parent,rows,other=false){
 if(!rows.length){parent.append(el('p','bb-muted','Date, location and topics TBD.'));return}
 for(const r of rows){const line=el('div','bb-schedule-line');if(other)line.append(el('strong','',field(r,'label')||'Schedule update'));line.append(el('p','bb-muted',[field(r,'when'),field(r,'where')].filter(Boolean).join(' · ')||'Date and location TBD.'));
 const note=field(r,'note');if(note)line.append(el('p','bb-muted',note));const junior=field(r,'junior'),senior=field(r,'senior');if(junior||senior){const topics=el('details','bb-topics');topics.append(el('summary','','Resolutions'),el('p','','Junior: '+(junior||'TBD')),el('p','','Senior: '+(senior||'TBD')));line.append(topics)}else line.append(el('p','bb-muted','Topics TBD.'));parent.append(line)}
}
function categorize(rows){const g={r1:[],r2:[],r3:[],semi:[],final:[],other:[]};for(const r of Array.isArray(rows)?rows:[]){if(!r||typeof r!=='object')continue;const label=field(r,'label'),q=label.match(/\b(?:round|qualifier)\s*#?\s*([1-3])\b/i),s=/\bsemi[\s-]*finals?\b/i.test(label),f=/\b(?:finals?|championship)\b/i.test(label.replace(/\bsemi[\s-]*finals?\b/ig,''));if(q)g['r'+q[1]].push(r);if(s)g.semi.push(r);if(f)g.final.push(r);if(!q&&!s&&!f)g.other.push(r)}return g}
function match(name,a,b,cls){const box=el('li','bb-match '+cls), sides=el('ul','bb-sides');sides.append(el('li','',a),el('li','',b));box.append(el('h5','',name),sides);return box}
function column(title,rows,matches,cls){const col=el('section','bb-column '+cls),meta=el('div','bb-meta'),list=el('ol','bb-matches');schedule(meta,rows);list.append(...matches);col.append(el('h4','',title),meta,list);return col}
function render(rows){const target=mount();if(!target)return;const g=categorize(rows),quals=el('li','bb-section'),qList=el('ol','bb-qualifiers');quals.append(el('h3','','Qualifying rounds'),el('p','bb-muted','Rounds 1–3 determine seeding. The top four teams in each division advance.'));
 for(let i=1;i<=3;i++){const q=el('li','bb-round');q.append(el('h4','','Round '+i));schedule(q,g['r'+i]);qList.append(q)}quals.append(qList);
 const playoffs=el('li','bb-section'),grid=el('div','bb-grid');grid.append(column('Semifinals',g.semi,[match('Semifinal A','Seed #1','Seed #4','bb-feeder'),match('Semifinal B','Seed #2','Seed #3','bb-feeder')],'bb-semis'),column('Final',g.final,[match('Championship match','Winner of Semifinal A','Winner of Semifinal B','bb-title-match')],'bb-finals'));playoffs.append(el('h3','','Championship bracket'),el('p','bb-muted','Same format for each division. Team names and results are TBD until the official bracket is posted.'),grid);
 const out=[playoffs,quals];if(g.other.length){const extra=el('li','bb-section bb-extra');extra.append(el('h3','','Other schedule entries'));schedule(extra,g.other,true);out.push(extra)}target.classList.add('belmont-bracket');target.replaceChildren(...out)
}
root.PackBelmontBracket=Object.freeze({render,clear(){mount()?.replaceChildren()}});
})(window);
