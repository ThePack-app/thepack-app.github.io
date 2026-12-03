/* Genesis server workspace: local simulated data only until a separate staging API is approved. */
(function(root){
'use strict';
const demoPeople=[{id:'demo-owner',display_name:'Alex'},{id:'demo-member',display_name:'Jordan'},{id:'demo-guest',display_name:'Taylor'},{id:'demo-friend',display_name:'Morgan'}];
const clone=x=>JSON.parse(JSON.stringify(x));
const need=(v,m)=>{if(!v)throw Error(m);return v};
const clean=(v,max)=>{const s=String(v||'').trim();need(s&&s.length<=max,'Enter 1–'+max+' characters.');return s};
function createDemo(){
 let seq=0,me='demo-owner';
 const servers=[{id:'s1',owner_id:'demo-owner',name:'Genesis community',description:'An example invite-only community.'}];
 const members=[{server_id:'s1',user_id:'demo-member',role:'member'}];
 const channels=[{id:'c1',server_id:'s1',name:'general',private:false,announcement_only:false},{id:'c2',server_id:'s1',name:'announcements',private:false,announcement_only:true},{id:'c3',server_id:'s1',name:'private-team',private:true,announcement_only:false}];
 const invites=[{server_id:'s1',invitee:'demo-guest',inviter:'demo-owner'}],acl=[],reports=[];
 const messages=[{id:'m1',server_id:'s1',channel_id:'c1',sender:'demo-owner',body:'Welcome to the Genesis preview. All data here is simulated.',created_at:new Date().toISOString()},{id:'m2',server_id:'s1',channel_id:'c3',sender:'demo-owner',body:'This example is visible only to authorized members.',created_at:new Date().toISOString()}];
 const getServer=id=>need(servers.find(x=>x.id===id),'Server unavailable.');
 const role=id=>{const s=getServer(id);return s.owner_id===me?'owner':members.find(x=>x.server_id===id&&x.user_id===me)?.role||null};
 const owner=id=>need(role(id)==='owner','Only the owner can do that.');
 const member=id=>need(role(id),'Membership required.');
 const canRead=c=>!!role(c.server_id)&&(!c.private||role(c.server_id)==='owner'||acl.some(x=>x.server_id===c.server_id&&x.channel_id===c.id&&x.user_id===me));
 const getChannel=(sid,cid)=>need(channels.find(x=>x.server_id===sid&&x.id===cid),'Channel unavailable.');
 const read=(sid,cid)=>{const c=getChannel(sid,cid);need(canRead(c),'Channel access denied.');return c};
 const canPost=c=>canRead(c)&&(!c.announcement_only||['owner','moderator'].includes(role(c.server_id)));
 return {
 mode:'demo',people:clone(demoPeople),identity:()=>me,
 as(id){need(demoPeople.some(x=>x.id===id),'Invalid demo account');me=id},
 async list(){return clone(servers.filter(s=>role(s.id)||invites.some(i=>i.server_id===s.id&&i.invitee===me)).map(s=>({...s,role:role(s.id),invited:invites.some(i=>i.server_id===s.id&&i.invitee===me)})))},
 async details(sid){member(sid);return clone({server:getServer(sid),role:role(sid),channels:channels.filter(c=>c.server_id===sid&&canRead(c)),members:members.filter(m=>m.server_id===sid),acl:acl.filter(a=>a.server_id===sid&&(role(sid)==='owner'||a.user_id===me)),invites:invites.filter(i=>i.server_id===sid&&role(sid)==='owner')})},
 async messages(sid,cid){read(sid,cid);return clone(messages.filter(m=>m.server_id===sid&&m.channel_id===cid).slice(-100))},
 async createServer(name,description){const s={id:'demo-s'+(++seq),owner_id:me,name:clean(name,64),description:String(description||'').slice(0,500)};servers.push(s);return s.id},
 async createChannel(sid,name,priv,announcement){owner(sid);const n=clean(name,64);need(!channels.some(c=>c.server_id===sid&&c.name===n),'Channel name already exists.');const c={id:'demo-c'+(++seq),server_id:sid,name:n,private:!!priv,announcement_only:!!announcement};channels.push(c);return c.id},
 async invite(sid,id){owner(sid);need(id!==me&&demoPeople.some(x=>x.id===id)&&!members.some(m=>m.server_id===sid&&m.user_id===id)&&!invites.some(i=>i.server_id===sid&&i.invitee===id),'Contact already invited or unavailable.');invites.push({server_id:sid,invitee:id,inviter:me})},
 async accept(sid){need(!role(sid)&&invites.some(x=>x.server_id===sid&&x.invitee===me),'Invitation required.');members.push({server_id:sid,user_id:me,role:'member'});invites.splice(invites.findIndex(x=>x.server_id===sid&&x.invitee===me),1)},
 async decline(sid){const i=invites.findIndex(x=>x.server_id===sid&&x.invitee===me);need(i>=0,'Invitation unavailable.');invites.splice(i,1)},
 async setRole(sid,id,value){owner(sid);need(['member','moderator'].includes(value),'Invalid role.');need(members.find(x=>x.server_id===sid&&x.user_id===id),'Member unavailable.').role=value},
 async setAcl(sid,cid,id,allow){owner(sid);getChannel(sid,cid);need(members.some(x=>x.server_id===sid&&x.user_id===id),'Member unavailable.');const i=acl.findIndex(x=>x.server_id===sid&&x.channel_id===cid&&x.user_id===id);if(allow&&i<0)acl.push({server_id:sid,channel_id:cid,user_id:id});if(!allow&&i>=0)acl.splice(i,1)},
 async send(sid,cid,body){const c=read(sid,cid);need(canPost(c),'Only moderators can post here.');messages.push({id:'demo-m'+(++seq),server_id:sid,channel_id:cid,sender:me,body:clean(body,4000),created_at:new Date().toISOString()})},
 async remove(sid,cid,id){read(sid,cid);const i=messages.findIndex(m=>m.server_id===sid&&m.channel_id===cid&&m.id===id);need(i>=0&&(messages[i].sender===me||['owner','moderator'].includes(role(sid))),'Not allowed.');messages.splice(i,1)},
 async report(sid,cid,id,reason){read(sid,cid);need(['harassment','spam','unsafe','other'].includes(reason),'Choose a reason.');need(messages.some(m=>m.id===id&&m.server_id===sid&&m.channel_id===cid&&m.sender!==me),'Message unavailable.');need(!reports.some(r=>r.reporter===me&&r.message_id===id),'Already reported.');need(reports.filter(r=>r.reporter===me).length<20,'Report limit reached.');reports.push({id:'demo-r'+(++seq),server_id:sid,channel_id:cid,message_id:id,reporter:me,reason,status:'open',created_at:new Date().toISOString()})},
 async reports(sid){member(sid);return clone(reports.filter(r=>r.server_id===sid&&canRead(getChannel(sid,r.channel_id))&&(r.reporter===me||['owner','moderator'].includes(role(sid)))))},
 async review(sid,id,status){need(['owner','moderator'].includes(role(sid)),'Moderator required.');const r=need(reports.find(r=>r.server_id===sid&&r.id===id&&r.status==='open'),'Report unavailable.');read(sid,r.channel_id);need(['resolved','dismissed'].includes(status),'Invalid resolution.');r.status=status},
 async kick(sid,id){owner(sid);const i=members.findIndex(m=>m.server_id===sid&&m.user_id===id);need(i>=0,'Member unavailable.');members.splice(i,1);for(let j=acl.length-1;j>=0;j--)if(acl[j].server_id===sid&&acl[j].user_id===id)acl.splice(j,1)},
 async leave(sid){need(role(sid)&&role(sid)!=='owner','Owners cannot leave.');members.splice(members.findIndex(m=>m.server_id===sid&&m.user_id===me),1);for(let i=acl.length-1;i>=0;i--)if(acl[i].server_id===sid&&acl[i].user_id===me)acl.splice(i,1)}
 };
}
// Candidate data API adapter for a future isolated staging project. Not invoked by the app.
// The existing RLS/column grants are the authority. Never use a service key.
async function createStagingAdapter(client,expectedOrigin,people=[]){
 const origin=new URL(client.supabaseUrl).origin;
 need(origin===new URL(expectedOrigin).origin&&origin!=='https://fcefqdjjhmkwmavtrbop.supabase.co','A separate staging project is required.');
 const auth=await client.auth.getUser();if(auth.error)throw auth.error;
 const me=need(auth.data?.user?.id,'Staging sign-in required.');
 const from=t=>client.from('pack_gen_'+t);
 const result=async q=>{const session=await client.auth.getUser();need(!session.error&&session.data?.user?.id===me,'Staging session changed.');const r=await q;if(r.error)throw Error(r.error.message||'Staging API error');return r.data};
 const write=async q=>{const auth=await client.auth.getUser();need(!auth.error&&auth.data?.user?.id===me,'Staging session changed.');return result(q)};
 return {
 mode:'staging',people,identity:()=>me,
 async list(){const [ss,mm,ii]=await Promise.all([result(from('servers').select('id,owner_id,name,description').order('name').limit(100)),result(from('members').select('server_id,role').eq('user_id',me).limit(100)),result(from('invites').select('server_id').eq('invitee',me).gt('expires_at',new Date().toISOString()).limit(100))]);return ss.map(s=>({...s,role:s.owner_id===me?'owner':mm.find(m=>m.server_id===s.id)?.role||null,invited:ii.some(i=>i.server_id===s.id)}))},
 async details(sid){const s=await result(from('servers').select('id,owner_id,name,description').eq('id',sid).single());const [channels,members,acl,invites]=await Promise.all([result(from('channels').select('id,server_id,name,private,announcement_only').eq('server_id',sid).order('name').limit(100)),result(from('members').select('server_id,user_id,role').eq('server_id',sid).limit(200)),result(from('channel_acl').select('server_id,channel_id,user_id').eq('server_id',sid).limit(200)),result(from('invites').select('server_id,invitee,inviter').eq('server_id',sid).gt('expires_at',new Date().toISOString()).limit(100))]);const role=s.owner_id===me?'owner':members.find(m=>m.user_id===me)?.role;need(role,'Membership required.');return{server:s,role,channels,members,acl,invites}},
 async messages(sid,cid){return (await result(from('messages').select('id,server_id,channel_id,sender,body,created_at').eq('server_id',sid).eq('channel_id',cid).order('created_at',{ascending:false}).limit(100))).reverse()},
 async createServer(name,description){return (await write(from('servers').insert({name:clean(name,64),description:String(description||'').slice(0,500)}).select('id').single())).id},
 async createChannel(sid,name,priv,announcement){return (await write(from('channels').insert({server_id:sid,name:clean(name,64),private:!!priv,announcement_only:!!announcement}).select('id').single())).id},
 async invite(sid,id){await write(from('invites').insert({server_id:sid,invitee:id}))},
 async accept(sid){await write(from('members').insert({server_id:sid}))},
 async decline(sid){await write(from('invites').delete().eq('server_id',sid).eq('invitee',me))},
 async setRole(sid,id,role){need(['member','moderator'].includes(role),'Invalid role.');await write(from('members').update({role}).eq('server_id',sid).eq('user_id',id).select('user_id').single())},
 async setAcl(sid,cid,id,allow){const fields={server_id:sid,channel_id:cid,user_id:id};if(allow)await write(from('channel_acl').insert(fields));else await write(from('channel_acl').delete().eq('server_id',sid).eq('channel_id',cid).eq('user_id',id))},
 async send(sid,cid,body){await write(from('messages').insert({server_id:sid,channel_id:cid,body:clean(body,4000)}))},
 async remove(sid,cid,id){await write(from('messages').delete().eq('server_id',sid).eq('channel_id',cid).eq('id',id))},
 async report(sid,cid,id,reason){need(['harassment','spam','unsafe','other'].includes(reason),'Choose a reason.');await write(from('reports').insert({server_id:sid,channel_id:cid,message_id:id,reason}))},
 async reports(sid){return result(from('reports').select('id,server_id,channel_id,message_id,reporter,reason,status,created_at').eq('server_id',sid).order('created_at',{ascending:false}).limit(100))},
 async review(sid,id,status){need(['resolved','dismissed'].includes(status),'Invalid resolution.');await write(from('reports').update({status}).eq('server_id',sid).eq('id',id).select('id').single())},
 async kick(sid,id){await write(from('members').delete().eq('server_id',sid).eq('user_id',id).select('user_id').single())},
 async leave(sid){await write(from('members').delete().eq('server_id',sid).eq('user_id',me))}
 };
}
function openWorkspace(api=createDemo()){
 const demo=api.mode==='demo';
 const $=id=>document.getElementById(id),dialog=$('genesisServers'),mount=$('genesisServersContent'),status=$('genesisServersStatus');if(!dialog||dialog.open)return;
 let sid='',cid='',busy=false,gen=0;
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
 const name=id=>api.people.find(p=>p.id===id)?.display_name||'Member';
 const action=(label,fn,cls)=>{const b=node('button',label,cls);b.type='button';b.onclick=()=>run(fn);return b};
 const input=(placeholder,max)=>{const e=node('input');e.placeholder=placeholder;e.setAttribute('aria-label',placeholder);e.maxLength=max;return e};
 const select=(items,label)=>{const e=node('select');e.setAttribute('aria-label',label);for(const [v,t] of items){const o=node('option',t);o.value=v;e.append(o)}return e};
 const label=(text,e)=>{const l=node('label',text);l.append(e);return l};
 const form=(title,children,fn)=>{const f=node('form',undefined,'genesisServerForm');f.append(node('strong',title),...children);const b=node('button',title);b.type='submit';f.append(b);f.onsubmit=e=>{e.preventDefault();run(fn)};return f};
 const run=async fn=>{if(busy||!dialog.open)return;busy=true;status.textContent='';mount.setAttribute('aria-busy','true');mount.inert=true;try{await fn();if(dialog.open)await render()}catch(e){if(dialog.open)status.textContent=e.message||'Action failed.'}finally{busy=false;mount.removeAttribute('aria-busy');mount.inert=false}};
 const render=async()=>{const ticket=++gen,rows=await api.list();if(!dialog.open||ticket!==gen)return;const root=node('div',undefined,'genesisServerLayout'),side=node('section',undefined,'genesisServerSidebar'),main=node('section',undefined,'genesisServerMain');
 if(demo){const actor=select(api.people.map(p=>[p.id,p.display_name]),'Simulated account');actor.value=api.identity();actor.onchange=()=>run(()=>{api.as(actor.value);sid=cid=''});side.append(label('Demo account',actor))}side.append(node('h3','Servers'));
 for(const s of rows){const b=action(s.name+(s.invited&&!s.role?' · invited':''),()=>{sid=s.id;cid=''});b.setAttribute('aria-pressed',String(s.id===sid));side.append(b)}
 const serverName=input('Server name',64);side.append(form(demo?'Create demo server':'Create server',[serverName],async()=>{sid=await api.createServer(serverName.value,'');cid=''}));root.append(side,main);
 if(!sid||!rows.some(s=>s.id===sid)){main.append(node('h3','Choose a server'),node('p','Select a server to explore its channels or create a demo server.'));mount.replaceChildren(root);return}
 const selected=rows.find(s=>s.id===sid);main.append(node('h3',selected.name),node('p',selected.description||'Invite-only community.'));
 if(!selected.role){main.append(node('p','You have an invitation. Accept it to see the community.'),action('Accept invitation',()=>api.accept(sid)),action('Decline invitation',async()=>{await api.decline(sid);sid=cid=''}));mount.replaceChildren(root);return}
 const d=await api.details(sid);if(!dialog.open||ticket!==gen)return;main.append(node('small','Your role: '+d.role));const channelList=node('div',undefined,'genesisServerChannelList');
 for(const c of d.channels){const b=action((c.private?'Private · ':'# ')+c.name,()=>{cid=c.id});b.setAttribute('aria-pressed',String(c.id===cid));channelList.append(b)}main.append(channelList);if(!d.channels.some(c=>c.id===cid))cid=d.channels[0]?.id||'';
 if(d.role==='owner'){const ownerPanel=node('details');ownerPanel.append(node('summary','Manage server'));const cn=input('Channel name',64),priv=node('input'),announce=node('input');priv.type=announce.type='checkbox';ownerPanel.append(form('Create channel',[cn,label('Private channel',priv),label('Announcement only',announce)],async()=>{cid=await api.createChannel(sid,cn.value,priv.checked,announce.checked)}));
 const possible=api.people.filter(p=>p.id!==api.identity()&&!d.members.some(m=>m.user_id===p.id)&&!d.invites.some(i=>i.invitee===p.id));if(possible.length){const to=select(possible.map(p=>[p.id,p.display_name]),'Invite contact');ownerPanel.append(form(demo?'Invite demo contact':'Invite contact',[to],()=>api.invite(sid,to.value)))}for(const invite of d.invites){ownerPanel.append(node('p','Pending invitation: '+name(invite.invitee)))}
 for(const m of d.members){const r=select([['member','Member'],['moderator','Moderator']],'Role for '+name(m.user_id));r.value=m.role;ownerPanel.append(form('Save role for '+name(m.user_id),[r],()=>api.setRole(sid,m.user_id,r.value)));ownerPanel.append(action('Remove member: '+name(m.user_id),()=>{if(window.confirm('Remove this member from the server?'))return api.kick(sid,m.user_id)}))}
 const channel=d.channels.find(c=>c.id===cid);if(channel?.private)for(const m of d.members){const granted=d.acl.some(a=>a.channel_id===cid&&a.user_id===m.user_id);ownerPanel.append(action((granted?'Revoke':'Grant')+' private access: '+name(m.user_id),()=>api.setAcl(sid,cid,m.user_id,!granted)))}
 main.append(ownerPanel);
 }else main.append(action(demo?'Leave demo server':'Leave server',async()=>{await api.leave(sid);sid=cid=''}));
 if(cid){const c=d.channels.find(x=>x.id===cid),rows=await api.messages(sid,cid);if(!dialog.open||ticket!==gen)return;main.append(node('h4','# '+c.name));const log=node('div',undefined,'genesisServerMessages');log.setAttribute('role','log');for(const m of rows){const card=node('article');card.append(node('strong',name(m.sender)),node('p',m.body));if(m.sender===api.identity()||['owner','moderator'].includes(d.role))card.append(action(demo?'Remove demo message':'Remove message',()=>api.remove(sid,cid,m.id)));if(m.sender!==api.identity()){const reason=select([['harassment','Harassment'],['spam','Spam'],['unsafe','Unsafe content'],['other','Other']],'Report reason');card.append(form('Report message',[reason],()=>api.report(sid,cid,m.id,reason.value)))}log.append(card)}if(!rows.length)log.append(node('p','No messages yet.'));main.append(log);
 if(!c.announcement_only||['owner','moderator'].includes(d.role)){const msg=node('textarea');msg.maxLength=4000;msg.placeholder='Message #'+c.name;msg.setAttribute('aria-label','Channel message');main.append(form(demo?'Send demo message':'Send message',[msg],()=>api.send(sid,cid,msg.value)))}else main.append(node('p','Only moderators can post announcements.'))}
 const queue=node('details');queue.append(node('summary',['owner','moderator'].includes(d.role)?'Moderation reports':'My reports'));const rr=await api.reports(sid);if(!dialog.open||ticket!==gen)return;for(const r of rr){const card=node('article');card.append(node('p',r.reason+' · '+r.status),node('small','Message reference: '+r.message_id));if(r.status==='open'&&['owner','moderator'].includes(d.role)){card.append(action('Resolve report',()=>api.review(sid,r.id,'resolved')),action('Dismiss report',()=>api.review(sid,r.id,'dismissed')))}queue.append(card)}if(!rr.length)queue.append(node('p','No reports.'));main.append(queue);mount.replaceChildren(root);};
 $('genesisServersClose').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{gen++;mount.replaceChildren();status.textContent=''}, {once:true});dialog.querySelector('.genesisDemoNotice').textContent=demo?'Development preview — simulated data only. Nothing is saved to the live service.':'Isolated staging workspace — not production.';dialog.showModal();run(()=>{});
}
const openDemo=()=>openWorkspace(createDemo());
const exported={createDemo,createStagingAdapter,openDemo,openWorkspace};
if(typeof module==='object'&&module.exports)module.exports=exported;else root.packGenesisCommunity=exported;
})(typeof window==='object'?window:globalThis);
