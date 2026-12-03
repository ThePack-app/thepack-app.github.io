-- Candidate only, install AFTER community.sql, profile-privacy.sql and moderation.sql.
-- No existing production table or setting changed. Defaults are deliberately OFF.
begin;
create table pack_genesis_private.feature_flags (
 feature text primary key check(feature in ('communities','private_profiles')),
 enabled boolean not null default false
);
insert into pack_genesis_private.feature_flags(feature) values ('communities'),('private_profiles');
alter table pack_genesis_private.feature_flags enable row level security;
revoke all on pack_genesis_private.feature_flags from public,anon,authenticated;
create function pack_genesis_private.feature_enabled(f text) returns boolean
language sql stable security definer set search_path='' as $$
 select (select auth.uid()) is not null
 and coalesce((select ff.enabled from pack_genesis_private.feature_flags ff where ff.feature=f),false)
$$;
revoke all on function pack_genesis_private.feature_enabled(text) from public,anon,authenticated;
grant execute on function pack_genesis_private.feature_enabled(text) to authenticated;
-- A restrictive policy is ANDed with existing permissive policies for every operation.
-- Enabling a feature does NOT grant access: all original policies still apply.
create policy genesis_feature_gate on public.pack_gen_servers as restrictive for all to authenticated using((select pack_genesis_private.feature_enabled('communities'))) with check((select pack_genesis_private.feature_enabled('communities')));
create policy genesis_feature_gate on public.pack_gen_members as restrictive for all to authenticated using((select pack_genesis_private.feature_enabled('communities'))) with check((select pack_genesis_private.feature_enabled('communities')));
create policy genesis_feature_gate on public.pack_gen_invites as restrictive for all to authenticated using((select pack_genesis_private.feature_enabled('communities'))) with check((select pack_genesis_private.feature_enabled('communities')));
create policy genesis_feature_gate on public.pack_gen_channels as restrictive for all to authenticated using((select pack_genesis_private.feature_enabled('communities'))) with check((select pack_genesis_private.feature_enabled('communities')));
create policy genesis_feature_gate on public.pack_gen_channel_acl as restrictive for all to authenticated using((select pack_genesis_private.feature_enabled('communities'))) with check((select pack_genesis_private.feature_enabled('communities')));
create policy genesis_feature_gate on public.pack_gen_messages as restrictive for all to authenticated using((select pack_genesis_private.feature_enabled('communities'))) with check((select pack_genesis_private.feature_enabled('communities')));
create policy genesis_feature_gate on public.pack_gen_reports as restrictive for all to authenticated using((select pack_genesis_private.feature_enabled('communities'))) with check((select pack_genesis_private.feature_enabled('communities')));
create policy genesis_feature_gate on public.pack_gen_profile_fields as restrictive for all to authenticated using((select pack_genesis_private.feature_enabled('private_profiles'))) with check((select pack_genesis_private.feature_enabled('private_profiles')));
create policy genesis_feature_gate on public.pack_gen_profile_shares as restrictive for all to authenticated using((select pack_genesis_private.feature_enabled('private_profiles'))) with check((select pack_genesis_private.feature_enabled('private_profiles')));
commit;
