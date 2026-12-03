-- Isolated fake Auth + account-feature gates; never connect to production.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema ch_internal;
create table auth.users(id uuid primary key);
insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002'),('00000000-0000-4000-8000-000000000003');
create function auth.uid() returns uuid language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$;
create function ch_internal.pack_enabled() returns boolean language sql stable as $$select auth.uid() is not null and coalesce(current_setting('pack_test.locked',true),'')<>'true'$$;
create function ch_internal.pack_peer(u uuid) returns boolean language sql stable as $$select ch_internal.pack_enabled() and exists(select 1 from auth.users where id=u)$$;
grant usage on schema auth,ch_internal to authenticated,anon;
grant select on auth.users to authenticated;

-- Dedicated non-superuser HTTP gateway login. All credentials are fixture-only.
create role genesis_authenticator login noinherit password 'genesis_http_fixture';
grant anon,authenticated to genesis_authenticator;
grant usage on schema public to anon,authenticated;
