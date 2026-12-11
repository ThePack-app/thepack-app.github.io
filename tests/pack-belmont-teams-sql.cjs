
const {PGlite}=require('@electric-sql/pglite');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const id=n=>'11111111-0000-4000-8000-'+String(n).padStart(12,'0');
const d=process.env.PACK_BELMONT_MIGRATIONS||path.resolve(__dirname,'../supabase/migrations');
const sql=fs.readFileSync(process.env.PACK_BELMONT_PAIR_SQL||path.join(d,fs.readdirSync(d).find(f=>f.endsWith('_belmont_debate_teams.sql'))),'utf8');
const clubPath=path.join(d,'20261211120908_pack_debate_club.sql');
const iconPath=path.join(d,'20261211133048_fix_debate_club_allowed_group_icon.sql');
(async()=>{
 const db=new PGlite(),run=q=>db.exec(q);
 const select=async q=>(await db.query('select '+q+' as value')).rows[0].value;
 await run(`
 create role anon; create role authenticated;
 create schema auth; create schema ch_internal;
 grant usage on schema ch_internal,auth to authenticated;
 create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('fixture.uid',true),'')::uuid$$;
 create function auth.jwt() returns jsonb stable language sql as $$select jsonb_build_object('session_id',auth.uid())$$;
 create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
 create table ch_accounts(id uuid primary key,active boolean,role text,username text unique,owner_only_contacts boolean default false);
 create table ch_profiles(id uuid primary key references ch_accounts on delete cascade, display_name text);
 create table ch_groups(id uuid primary key default gen_random_uuid(),owner_id uuid not null,name text not null,description text,icon text check(icon='💬'));
 create table ch_group_members(group_id uuid references ch_groups on delete cascade,user_id uuid references ch_profiles on delete cascade,primary key(group_id,user_id));
 create table ch_hidden_pairs(user_a uuid,user_b uuid,primary key(user_a,user_b),check(user_a<user_b));
 create table ch_internal.friends50(a uuid,b uuid,requested_by uuid,state text,primary key(a,b),check(a<b));
 create table ch_internal.pack_default_contact1403(owner_id uuid primary key);
 create table ch_internal.pack_support_members151(member_id uuid primary key,personalized_at timestamptz);
 create function ch_internal.active() returns boolean stable security definer language sql as $$select exists(select from public.ch_accounts where id=auth.uid() and active)$$;
 create function ch_internal.is_admin() returns boolean stable security definer language sql as $$select exists(select from public.ch_accounts where id=auth.uid() and active and role='admin')$$;
 create function ch_internal.member(g uuid) returns boolean stable security definer language sql as $$select ch_internal.active() and exists(select from public.ch_group_members where group_id=g and user_id=auth.uid())$$;
 create function ch_internal.owner(g uuid) returns boolean stable security definer language sql as $$select ch_internal.active() and exists(select from public.ch_groups where id=g and owner_id=auth.uid())$$;
 create function ch_internal.add_owner() returns trigger language plpgsql security definer as $$begin insert into public.ch_group_members values(new.id,new.owner_id);return new;end$$;
 create trigger ch_group_add_owner after insert on ch_groups for each row execute function ch_internal.add_owner();
 -- The real Pack RPC uses this signature and resolves exact usernames internally.
 create function ch_internal.friend50(p_action text, p_username text, p_target uuid) returns jsonb language plpgsql set search_path='' as $$
 declare t uuid; u uuid:=auth.uid(); a uuid; b uuid;
 begin
   if p_action<>'request' or p_target is not null then raise exception 'Unexpected arguments';end if;
   select id into t from public.ch_accounts where active and username=p_username;
   if t is null then return '{"ok":false,"error":"Contact unavailable"}';end if;
   if exists(select 1 from public.ch_accounts where id in (u,t) and owner_only_contacts)
     and not exists(select 1 from ch_internal.pack_default_contact1403 where owner_id in(u,t))
     then return '{"ok":false,"error":"Contact unavailable"}';end if;
   a:=least(u,t);b:=greatest(u,t);
   if exists(select 1 from public.ch_hidden_pairs h where h.user_a=a and h.user_b=b) then return '{"ok":false,"error":"Contact unavailable"}';end if;
   insert into ch_internal.friends50 values(a,b,u,'pending') on conflict do nothing;
   return '{"ok":true}';
 end $$;
 `);
 for(let n=1;n<=8;n++)await run(`insert into ch_accounts values('${id(n)}',${n!==5},'${n===1?'admin':'member'}','private_${n}',${n===8}); insert into ch_profiles values('${id(n)}','Member ${n}'); ${n===3?'':`insert into auth.sessions values('${id(n)}','${id(n)}',null);`}`);
 await run(fs.readFileSync(clubPath,'utf8')); await run(fs.readFileSync(iconPath,'utf8'));
 await run(sql);
 const as=n=>run(`reset role; set fixture.uid='${id(n)}'; set role authenticated`);
 const call=(n,action='state',other=null,pair=null)=>select(`public.pack_belmont_teams('${id(n)}','${action}',${other?`'${id(other)}'`:'null'},${pair?`'${pair}'`:'null'})`);
 const fail=(r,error)=>assert.deepEqual(r,{ok:false,error});
 await as(1);fail(await call(1),'not_allowed');
 const {room}=await select(`public.pack_debate_club('${id(1)}',true)`);
 await run(`reset role; insert into public.ch_group_members values ${[2,3,5,6,7,8].map(n=>`('${room}','${id(n)}')`).join(',')};`);
 await as(4);fail(await call(4),'not_allowed');
 await as(3);fail(await call(3),'not_allowed');
 await as(5);fail(await call(5),'not_allowed');
 await as(1);fail(await call(2),'not_allowed');
 const state=await call(1);
 assert.equal(state.ok,true);assert.equal(state.pair,null);
 assert.deepEqual(state.members.map(x=>x.display_name),['Member 2','Member 3','Member 6','Member 7','Member 8']);
 assert.deepEqual(Object.keys(state.members[0]).sort(),['can_pair','contact','display_name','id']);
 assert.equal(state.members.at(-1).contact,'unavailable');assert.equal(state.members.at(-1).can_pair,false);
 await assert.rejects(()=>select('(select count(*) from ch_internal.belmont_debate_pairs)'),/permission denied/);
 await assert.rejects(()=>select('(select count(*) from ch_internal.belmont_debate_pair_invites)'),/permission denied/);
 fail(await call(1,'invite',1),'invalid');fail(await call(1,'invite',4),'unavailable');fail(await call(1,'invite',8),'unavailable');
 const inv=await call(1,'invite',2);assert.equal(inv.pair.status,'pending');
 assert.equal(inv.pair.inviter,id(1));assert.equal(inv.pair.invitee,id(2));assert.equal(inv.members.every(x=>!x.can_pair),true);
 fail(await call(1,'accept',null,inv.pair.id),'stale');
 await as(7);fail(await call(7,'invite',2),'busy');fail(await call(7,'accept',null,inv.pair.id),'stale');
 assert.equal((await call(7)).pair,null);
 await as(2);assert.equal((await call(2)).pair.id,inv.pair.id);
 const accepted=await call(2,'accept',null,inv.pair.id);assert.equal(accepted.pair.status,'active');
 await as(1);assert.equal((await call(1)).pair.status,'active');assert.equal((await call(1,'leave',null,inv.pair.id)).pair,null);
 fail(await call(1,'invite',2),'cooldown');

 const cleared=await call(1,'invite',6); await as(6);
 assert.equal((await call(6,'decline',null,cleared.pair.id)).pair,null);
 await as(1);const next=await call(1,'invite',7);
 await run(`reset role;update ch_internal.belmont_debate_pairs set created_at=now()-interval '73 hours' where id='${next.pair.id}';`);
 await as(7);assert.equal((await call(7)).pair,null);
 fail(await call(7,'accept',null,next.pair.id),'stale');

 await as(2);const remove=await call(2,'invite',6);await as(6);assert.equal((await call(6,'accept',null,remove.pair.id)).pair.status,'active');
 await run(`reset role;delete from public.ch_group_members where group_id='${room}' and user_id='${id(6)}';`);
 await as(2);assert.equal((await call(2)).pair,null);
 await as(6);fail(await call(6),'not_allowed');

 await as(1);fail(await call(1,'contact',4),'unavailable');fail(await call(1,'contact',8),'unavailable');
 let roster=(await call(1,'contact',2)).members;
 assert.equal(roster.find(x=>x.id===id(2)).contact,'outgoing');
 await as(2);assert.equal((await call(2)).members.find(x=>x.id===id(1)).contact,'incoming');
 await run(`reset role;update ch_internal.friends50 set state='accepted' where a='${id(1)}' and b='${id(2)}';`);
 await as(2);assert.equal((await call(2)).members.find(x=>x.id===id(1)).contact,'accepted');
 await run(`reset role;insert into ch_internal.pack_default_contact1403 values ('${id(1)}'); insert into ch_internal.pack_support_members151 values ('${id(2)}',null);`);
 await as(2);assert.equal((await call(2)).members.find(x=>x.id===id(1)).display_name,'Pack Support');
 await as(7);const hidden=await call(7,'invite',2);
 await run(`reset role;insert into public.ch_hidden_pairs values('${id(2)}','${id(7)}');`);
 await as(2);assert.equal((await call(2)).members.some(x=>x.id===id(7)),false);assert.equal((await call(2)).pair,null);
 fail(await call(2,'contact',7),'unavailable');fail(await call(2,'accept',null,hidden.pair.id),'stale');
 await run('reset role; set role anon');
 await assert.rejects(()=>call(1),/permission denied/);
 await db.close();
 console.log('Belmont teams: verified auth/session, minimal roster, role transitions, expiry, cooldown, blocks, native contact, removal and no client table access.');
})().catch(e=>{console.error(e);process.exitCode=1});

