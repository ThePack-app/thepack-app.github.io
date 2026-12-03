\set ON_ERROR_STOP on
-- Local PostgreSQL fixture only. All test mutations are rolled back.
begin;
do $$
declare t text; policy_row record; f record; qualified text;
begin
 foreach t in array array['servers','members','invites','channels','channel_acl','messages','reports','profile_fields','profile_shares'] loop
  qualified:='public.pack_gen_'||t;
  if not exists(select 1 from pg_class where oid=to_regclass(qualified) and relrowsecurity) then raise exception 'Missing RLS on %',qualified; end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='pack_gen_'||t and policyname='genesis_feature_gate' and permissive='RESTRICTIVE' and cmd='ALL') then raise exception 'Missing feature gate on %',qualified; end if;
  if has_table_privilege('anon',qualified,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') or has_any_column_privilege('anon',qualified,'SELECT,INSERT,UPDATE,REFERENCES') then raise exception 'Anonymous grant on %',qualified; end if;
  if has_table_privilege('authenticated',qualified,'TRUNCATE,REFERENCES,TRIGGER') then raise exception 'Excess table privilege on %',qualified; end if;
 end loop;
 for policy_row in select * from pg_policies where schemaname='public' and tablename like 'pack_gen_%' loop
  if policy_row.roles<>array['authenticated']::name[] then raise exception 'Unexpected policy role on %',policy_row.tablename; end if;
  if policy_row.cmd='UPDATE' and (policy_row.qual is null or policy_row.with_check is null) then raise exception 'Incomplete update policy on %',policy_row.tablename; end if;
 end loop;
 for f in select proc.oid,proc.proname,proc.proconfig,proc.prosecdef from pg_proc proc join pg_namespace n on n.oid=proc.pronamespace where n.nspname='pack_genesis_private' loop
  if has_function_privilege('anon',f.oid,'EXECUTE') then raise exception 'Anonymous helper execution: %',f.proname; end if;
  if f.prosecdef and not exists(select 1 from unnest(f.proconfig) x where x in ('search_path=""','search_path=')) then raise exception 'Unpinned privileged search path: %',f.proname; end if;
  if f.proname in ('consume_invite','report_limit','revoke_member_invite') and has_function_privilege('authenticated',f.oid,'EXECUTE') then raise exception 'Trigger callable directly: %',f.proname; end if;
 end loop;
 if has_schema_privilege('anon','pack_genesis_private','USAGE') then raise exception 'Anonymous private schema access'; end if;
 if has_table_privilege('authenticated','pack_genesis_private.feature_flags','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then raise exception 'Member feature control'; end if;
 if has_column_privilege('authenticated','public.pack_gen_servers','owner_id','INSERT,UPDATE') or has_column_privilege('authenticated','public.pack_gen_messages','sender','INSERT,UPDATE') or has_column_privilege('authenticated','public.pack_gen_reports','reporter','INSERT,UPDATE') or has_column_privilege('authenticated','public.pack_gen_profile_fields','user_id','INSERT,UPDATE') or has_column_privilege('authenticated','public.pack_gen_profile_shares','user_id','INSERT,UPDATE') then raise exception 'Identity column writable';end if;
end$$;
-- Explicitly test an expired invitation and legacy pending invite cleanup.
insert into public.pack_gen_servers(id,owner_id,name) values ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','Audit fixture');
insert into public.pack_gen_invites(server_id,invitee,inviter,expires_at) values ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001',now()-interval '1 minute');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$begin
 if exists(select 1 from public.pack_gen_servers where id='10000000-0000-4000-8000-000000000001') then raise exception 'Expired invite exposes server'; end if;
 begin insert into public.pack_gen_members(server_id) values ('10000000-0000-4000-8000-000000000001');raise exception 'Expired invite accepted';exception when insufficient_privilege then null;end;
end$$;
reset role;
delete from public.pack_gen_invites where server_id='10000000-0000-4000-8000-000000000001';
insert into public.pack_gen_members(server_id,user_id) values ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002');
-- Seed a legacy stale invite with fixture-owner privileges to check the deletion trigger.
insert into public.pack_gen_invites(server_id,invitee,inviter) values ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
delete from public.pack_gen_members where server_id='10000000-0000-4000-8000-000000000001';
do $$begin if exists(select 1 from public.pack_gen_invites where server_id='10000000-0000-4000-8000-000000000001') then raise exception 'Stale invite survived kick';end if;end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$begin begin insert into public.pack_gen_members(server_id) values ('10000000-0000-4000-8000-000000000001');raise exception 'Removed member rejoined';exception when insufficient_privilege then null;end;end$$;
reset role;
rollback;
select 'GENESIS SCHEMA AND INVITE SECURITY AUDIT PASSED' as result;
