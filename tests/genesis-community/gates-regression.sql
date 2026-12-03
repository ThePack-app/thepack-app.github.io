\set ON_ERROR_STOP on
-- Disposable populated fixture, all changes rolled back.
begin;
update pack_genesis_private.feature_flags set enabled=false where feature='communities';
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$begin
 if exists(select 1 from public.pack_gen_servers) then raise exception 'Disabled servers leaked';end if;
 if exists(select 1 from public.pack_gen_members) then raise exception 'Disabled members leaked';end if;
 if exists(select 1 from public.pack_gen_invites) then raise exception 'Disabled invites leaked';end if;
 if exists(select 1 from public.pack_gen_channels) then raise exception 'Disabled channels leaked';end if;
 if exists(select 1 from public.pack_gen_channel_acl) then raise exception 'Disabled channel_acl leaked';end if;
 if exists(select 1 from public.pack_gen_messages) then raise exception 'Disabled messages leaked';end if;
 if exists(select 1 from public.pack_gen_reports) then raise exception 'Disabled reports leaked';end if;
 if not exists(select 1 from public.pack_gen_profile_fields where field='interests') then raise exception 'Independent profile gate affected';end if;
 begin insert into public.pack_gen_servers(name) values ('Denied fixture');raise exception 'Disabled community write';exception when insufficient_privilege then null;end;
 update public.pack_gen_servers set name='Should not change';
 if found then raise exception 'Disabled community update';end if;
 delete from public.pack_gen_messages;
 if found then raise exception 'Disabled community deletion';end if;
end$$;
reset role;
update pack_genesis_private.feature_flags set enabled=(feature='communities');
set local role authenticated;
do $$begin
 if not exists(select 1 from public.pack_gen_servers where name='HTTP fixture server') then raise exception 'Community data not restored';end if;
 if exists(select 1 from public.pack_gen_profile_fields) or exists(select 1 from public.pack_gen_profile_shares) then raise exception 'Disabled private fields leaked';end if;
 begin insert into public.pack_gen_profile_fields(field,value) values ('pronouns','Denied fixture');raise exception 'Disabled private write';exception when insufficient_privilege then null;end;
 update public.pack_gen_profile_fields set value='Should not change';
 if found then raise exception 'Disabled private update';end if;
 delete from public.pack_gen_profile_fields;
 if found then raise exception 'Disabled private deletion';end if;
end$$;
reset role;
update pack_genesis_private.feature_flags set enabled=true;
set local role authenticated;
do $$begin
 if not exists(select 1 from public.pack_gen_profile_fields where field='interests' and value='fixture interests') then raise exception 'Private field data lost';end if;
end$$;
reset role;
rollback;
select 'GENESIS INDEPENDENT FEATURE GATES PASSED' as result;
