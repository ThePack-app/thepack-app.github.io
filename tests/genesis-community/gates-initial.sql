\set ON_ERROR_STOP on
-- Disposable CI only. Verify default-off and restricted flag grants before enabling fake data.
do $$begin
 if (select count(*) from pack_genesis_private.feature_flags where not enabled)<>2 then raise exception 'Default-off flag missing';end if;
 if has_table_privilege('authenticated','pack_genesis_private.feature_flags','UPDATE') or has_table_privilege('anon','pack_genesis_private.feature_flags','SELECT') then raise exception 'Client flag grant';end if;
end$$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$begin
 if pack_genesis_private.feature_enabled('communities') or pack_genesis_private.feature_enabled('private_profiles') or pack_genesis_private.feature_enabled('unknown') then raise exception 'Default-off check failed';end if;
 begin insert into public.pack_gen_servers(name) values ('Denied fixture');raise exception 'Off community accepted write';exception when insufficient_privilege then null;end;
 begin insert into public.pack_gen_profile_fields(field,value) values ('interests','Denied fixture');raise exception 'Off profile accepted write';exception when insufficient_privilege then null;end;
 begin update pack_genesis_private.feature_flags set enabled=true;raise exception 'Client changed flag';exception when insufficient_privilege then null;end;
end$$;
reset role;
-- Only a database owner in CI sets this. Never use this script on hosted production.
update pack_genesis_private.feature_flags set enabled=true;
select 'GENESIS DEFAULT-OFF AND FLAG GRANTS PASSED' as result;
