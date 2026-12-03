-- Execute on the disposable restored database only.
\set ON_ERROR_STOP on
do $$begin
 if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relname like 'pack_gen_%' and c.relrowsecurity)<>9 then raise exception 'RLS missing on restored tables';end if;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relname like 'pack_gen_%' and has_table_privilege('anon',c.oid,'SELECT')) then raise exception 'Anonymous grant restored';end if;
 if (select count(*) from pack_genesis_private.feature_flags where enabled)<>2 then raise exception 'Fixture feature settings lost';end if;
 if (select count(*) from pg_policies where schemaname='public' and policyname='genesis_feature_gate' and permissive='RESTRICTIVE')<>9 then raise exception 'Restrictive feature policies lost';end if;
 if (select count(*) from public.pack_gen_messages where body like 'Synthetic benchmark message %')<>300 then raise exception 'Synthetic messages lost';end if;
end$$;
select id as sid from public.pack_gen_servers where name='HTTP fixture server' \gset
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',false);
select set_config('pack_test.server',:'sid',false);
do $$begin
 if exists(select 1 from public.pack_gen_messages where server_id=current_setting('pack_test.server')::uuid) then raise exception 'Restored outsider sees messages';end if;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$begin
 if not exists(select 1 from public.pack_gen_messages where server_id=current_setting('pack_test.server')::uuid and body='Synthetic benchmark message 299') then raise exception 'Restored owner lacks messages';end if;
end$$;
select set_config('pack_test.locked','true',false);
do $$begin
 if exists(select 1 from public.pack_gen_messages) or exists(select 1 from public.pack_gen_profile_fields) then raise exception 'Restored maintenance gate bypass';end if;
end$$;
reset role;
select 'GENESIS RESTORED RLS PASSED' as result;
