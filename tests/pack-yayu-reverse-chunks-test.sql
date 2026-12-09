\set ON_ERROR_STOP on
begin;
-- Run in an isolated, empty Postgres test database only.
create role anon;
create role authenticated;
create schema auth;
create schema ch_internal;
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create table public.ch_accounts(id uuid primary key, active boolean not null, role text not null);
create table ch_internal.pack_default_contact1403(owner_id uuid primary key);
create table public.pack_bond_members(user_id uuid primary key);
create table public.pack_features(user_id uuid primary key, enabled boolean not null);
create table ch_internal.pack_yayu_settings(owner_id uuid primary key, enabled boolean not null default true, last_reply_at timestamptz);
create table public.ch_messages(id uuid primary key default gen_random_uuid(),
  sender uuid not null, recipient uuid not null, body text not null, created_at timestamptz not null default clock_timestamp(),
  removed boolean not null default false, attachment_path text, ttl_seconds integer, expires_at timestamptz, reply_to uuid, silent boolean not null default false);
create index on public.ch_messages(sender,recipient,created_at desc);
create table public.pack_yayu_receipts(source_id uuid primary key, owner_id uuid not null,partner_id uuid not null);
create function ch_internal.aurora141_allowed(uuid) returns boolean language sql as $$ select current_setting('test.maintenance',true) is distinct from 'on' $$;
create function ch_internal.pair_allowed(uuid,uuid) returns boolean language sql as $$ select current_setting('test.blocked',true) is distinct from 'on' $$;
insert into public.ch_accounts values ('00000000-0000-0000-0000-000000000001',true,'admin'),('00000000-0000-0000-0000-000000000002',true,'member'),('00000000-0000-0000-0000-000000000003',true,'member');
insert into ch_internal.pack_default_contact1403 values ('00000000-0000-0000-0000-000000000001');
insert into public.pack_bond_members values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into ch_internal.pack_yayu_settings values ('00000000-0000-0000-0000-000000000001',true,null);

create function ch_internal.active() returns boolean language sql as $$ select true $$;
create function ch_internal.bond_allowed() returns boolean language sql as $$ select current_setting('test.bond',true) is distinct from 'off' $$;
create table ch_internal.test_velocity(user_id uuid, feature text);
create function ch_internal.velocity_consume(uuid,text) returns void language sql
as $$ insert into ch_internal.test_velocity values ($1,$2) $$;

\ir ../supabase/genesis-drafts/yayu-reverse-and-chunks.sql
create trigger velocity_dm_rate before insert on public.ch_messages for each row execute function ch_internal.velocity_write_guard();
create trigger pack_yayu_reply after insert on public.ch_messages for each row execute function ch_internal.pack_yayu_reply();

do $tests$
declare
  owner_id uuid:='00000000-0000-0000-0000-000000000001';
  partner_id uuid:='00000000-0000-0000-0000-000000000002';
  outsider uuid:='00000000-0000-0000-0000-000000000003';
  at_time timestamptz;
  cue text;
  msg_id uuid;
  mode text;
  prev_ts timestamptz;
begin
 perform set_config('request.jwt.claim.sub',partner_id::text,true);
 foreach cue in array array['NuHu','n u h u',' N-u_H-u!? ', E'n\tu\th\tu', 'NUHU!!!'] loop
   update ch_internal.pack_yayu_settings set last_reply_at=null;
   insert into public.ch_messages(sender,recipient,body) values(partner_id,owner_id,cue) returning id into msg_id;
   if (select count(*) from public.ch_messages where sender=owner_id and recipient=partner_id and reply_to=msg_id and body='Yayu' and silent)<>1
      or (select count(*) from public.pack_yayu_receipts where source_id=msg_id)<>1 then raise exception 'Expected single silent reply and receipt for %',cue; end if;
 end loop;
 insert into public.ch_messages(sender,recipient,body) values(partner_id,owner_id,'NuHu') returning id into msg_id;
 if exists(select 1 from public.pack_yayu_receipts where source_id=msg_id) then raise exception 'Cooldown bypassed'; end if;
 update ch_internal.pack_yayu_settings set last_reply_at=null;
 foreach cue in array array['not nuhu','nuhuu','anuhu','n u h u then','Yayu','νuhu',E'n\nu h u'] loop
   insert into public.ch_messages(sender,recipient,body) values(partner_id,owner_id,cue) returning id into msg_id;
   if exists(select 1 from public.pack_yayu_receipts where source_id=msg_id) then raise exception 'Unexpected whole-cue match: %',cue; end if;
 end loop;
 foreach mode in array array['valid','interrupted','wrong letter','too old','attachment','removed','expiring','wrong pair','same timestamp','final timestamp tie','disabled','blocked','maintenance'] loop
   truncate public.ch_messages,public.pack_yayu_receipts;
   update ch_internal.pack_yayu_settings set last_reply_at=null, enabled=mode<>'disabled';
   perform set_config('test.blocked',case when mode='blocked' then 'on' else 'off' end,true);
   perform set_config('test.maintenance',case when mode='maintenance' then 'on' else 'off' end,true);
   at_time:=clock_timestamp()-interval '1 second';
   prev_ts:=at_time-case when mode='too old' then interval '31 seconds' else interval '3 seconds' end;
   insert into public.ch_messages(sender,recipient,body,created_at,removed,attachment_path,ttl_seconds) values
     (partner_id,owner_id,' N ',prev_ts,mode='removed',case when mode='attachment' then 'fixture' end,case when mode='expiring' then 60 end),
     (partner_id,case when mode='wrong pair' then outsider else owner_id end,'U',at_time-interval '2 seconds',false,null,null),
     (partner_id,owner_id,case when mode='wrong letter' then 'j' else 'h' end,at_time-case when mode='same timestamp' then interval '2 seconds' else interval '1 second' end,false,null,null);
   if exists(select 1 from public.pack_yayu_receipts) then raise exception 'Replied before final fragment (%)',mode; end if;
   if mode in ('interrupted','final timestamp tie') then
     perform set_config('request.jwt.claim.sub',owner_id::text,true);
     insert into public.ch_messages(sender,recipient,body,created_at) values(owner_id,partner_id,'wait',at_time-case when mode='final timestamp tie' then interval '0 seconds' else interval '0.5 seconds' end);
     perform set_config('request.jwt.claim.sub',partner_id::text,true);
   end if;
   insert into public.ch_messages(sender,recipient,body,created_at) values(partner_id,owner_id,'u',at_time) returning id into msg_id;
   if (select count(*) from public.pack_yayu_receipts)<>(case when mode='valid' then 1 else 0 end) then raise exception 'Unexpected fragment result for %',mode; end if;
   if mode='valid' then
     if not exists(select 1 from public.pack_yayu_receipts where source_id=msg_id) then raise exception 'Receipt must target final fragment'; end if;
     update ch_internal.pack_yayu_settings set last_reply_at=null;
     insert into public.ch_messages(sender,recipient,body,created_at) values(partner_id,owner_id,'u',at_time+interval '0.5 second');
     if (select count(*) from public.pack_yayu_receipts)<>1 then raise exception 'Duplicate fragment reply'; end if;
   end if;
 end loop;
end
$tests$;
do $reverse$
declare
  owner_id uuid:='00000000-0000-0000-0000-000000000001';
  partner_id uuid:='00000000-0000-0000-0000-000000000002';
  source uuid;
  cue text;
  expected text;
  partition_mask integer;
  last_cut integer;
  k integer;
  at_time timestamptz;
begin
 perform set_config('test.maintenance','off',true);
 perform set_config('test.blocked','off',true);
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 if has_function_privilege('anon','public.pack_yayu_reverse_settings(boolean)','execute') or not has_function_privilege('authenticated','public.pack_yayu_reverse_settings(boolean)','execute') then raise exception 'Wrong reverse wrapper ACL'; end if;
 if has_function_privilege('anon','ch_internal.pack_yayu_reverse_settings_rpc(boolean)','execute') or not has_function_privilege('authenticated','ch_internal.pack_yayu_reverse_settings_rpc(boolean)','execute') then raise exception 'Wrong reverse definer ACL'; end if;
 if public.pack_yayu_reverse_settings() is distinct from false then raise exception 'Reverse must default off'; end if;
 delete from ch_internal.pack_yayu_settings;
 perform set_config('test.bond','off',true);
 begin
   perform public.pack_yayu_reverse_settings(true);
   raise exception 'Missing reverse bond check';
 exception when insufficient_privilege then null;
 end;
 perform set_config('test.bond','on',true);
 if public.pack_yayu_reverse_settings(true) is distinct from true then raise exception 'Reverse setting did not enable'; end if;
 if (select enabled from ch_internal.pack_yayu_settings where ch_internal.pack_yayu_settings.owner_id='00000000-0000-0000-0000-000000000001') is distinct from false
 then raise exception 'First reverse setting must not enable forward'; end if;
 perform set_config('request.jwt.claim.sub',partner_id::text,true);
 begin
   perform public.pack_yayu_reverse_settings(true);
   raise exception 'Missing reverse owner check';
 exception when insufficient_privilege then null;
 end;
 truncate public.ch_messages,public.pack_yayu_receipts,ch_internal.test_velocity;
 insert into public.ch_messages(sender,recipient,body) values(partner_id,owner_id,'Nuhu') returning id into source;
 if exists(select 1 from public.pack_yayu_receipts) then raise exception 'Reverse-only setting replied to a forward cue'; end if;
 insert into public.ch_messages(sender,recipient,body) values(partner_id,owner_id,'Y-a_H-u!?') returning id into source;
 if (select count(*) from public.ch_messages where reply_to=source and sender=owner_id and body='Nuhu' and silent)<>1 then raise exception 'Wrong reverse reply or reply loop'; end if;
 if (select count(*) from ch_internal.test_velocity where feature='auto_reply')<>1 then raise exception 'Reverse bypassed its dedicated rate limit'; end if;
 insert into public.ch_messages(sender,recipient,body) values(partner_id,owner_id,'Yayu');
 if (select count(*) from public.pack_yayu_receipts)<>1 then raise exception 'Reverse cooldown bypassed'; end if;
 update ch_internal.pack_yayu_settings set enabled=true,reverse_enabled=true,last_reply_at=null;
 foreach cue in array array['nuhu','yayu','yahu'] loop
   expected:=case when cue='nuhu' then 'Yayu' else 'Nuhu' end;
   for partition_mask in 0..7 loop
     truncate public.ch_messages,public.pack_yayu_receipts,ch_internal.test_velocity;
     update ch_internal.pack_yayu_settings set last_reply_at=null;
     at_time:=clock_timestamp()-interval '5 seconds';
     last_cut:=0;
     for k in 1..4 loop
       if k=4 or (partition_mask & (1<<(k-1)))<>0 then
         insert into public.ch_messages(sender,recipient,body,created_at) values(partner_id,owner_id,
           upper(substr(cue,last_cut+1,k-last_cut)),at_time+k*interval '1 second') returning id into source;
         last_cut:=k;
         if k<4 and exists(select 1 from public.pack_yayu_receipts) then raise exception 'Reply emitted too soon: %, mask %',cue,partition_mask; end if;
       end if;
     end loop;
     if (select count(*) from public.pack_yayu_receipts)<>1
        or not exists(select 1 from public.pack_yayu_receipts where source_id=source)
        or (select count(*) from public.ch_messages where reply_to=source and sender=owner_id and body=expected and silent)<>1
        or (select count(*) from ch_internal.test_velocity where feature='auto_reply')<>1
     then raise exception 'Bad result for % / mask %, expected %',cue,partition_mask,expected; end if;
   end loop;
 end loop;
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 if public.pack_yayu_reverse_settings(false) is distinct from false then raise exception 'Reverse setting did not disable'; end if;
 if (select enabled from ch_internal.pack_yayu_settings where ch_internal.pack_yayu_settings.owner_id='00000000-0000-0000-0000-000000000001') is distinct from true
 then raise exception 'Reverse off changed the forward setting'; end if;
 perform set_config('request.jwt.claim.sub',partner_id::text,true);
 truncate public.ch_messages,public.pack_yayu_receipts;
 update ch_internal.pack_yayu_settings set last_reply_at=null;
 at_time:=clock_timestamp()-interval '3 seconds';
 insert into public.ch_messages(sender,recipient,body,created_at) values(partner_id,owner_id,'ya',at_time);
 insert into public.ch_messages(sender,recipient,body,created_at) values(partner_id,owner_id,'hu',at_time+interval '1 second');
 if exists(select 1 from public.pack_yayu_receipts) then raise exception 'Reverse disabled but split cue sent'; end if;
end
$reverse$;

\ir ../supabase/genesis-drafts/yayu-reverse-and-chunks-rollback.sql
rollback;
