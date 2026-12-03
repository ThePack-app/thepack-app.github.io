-- Read-only deterministic fixture fingerprints. No data contents emitted.
select format('select %L, count(*), md5(coalesce(string_agg(to_jsonb(t)::text, %L order by to_jsonb(t)::text),%L)) from %I.%I t;',schemaname||'.'||tablename,E'\n','',schemaname,tablename)
from pg_tables where (schemaname='public' and tablename like 'pack_gen_%') or (schemaname='auth' and tablename='users') or (schemaname='pack_genesis_private' and tablename='feature_flags')
order by schemaname,tablename
\gexec
