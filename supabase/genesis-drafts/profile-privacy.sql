-- Isolated candidate only. Existing pack_profiles is not altered.
begin;
create table public.pack_gen_profile_fields(
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 field text not null check(field in ('interests','about_extra','personal_status','pronouns')),
 value text not null check(char_length(value)<=500),
 primary key(user_id,field)
);
create table public.pack_gen_profile_shares(
 user_id uuid not null default auth.uid(),
 field text not null,
 viewer_id uuid not null references auth.users(id) on delete cascade,
 foreign key(user_id,field) references public.pack_gen_profile_fields(user_id,field) on delete cascade,
 primary key(user_id,field,viewer_id),
 check(user_id<>viewer_id)
);
create index pack_gen_profile_shares_viewer on public.pack_gen_profile_shares(viewer_id,user_id,field);
alter table public.pack_gen_profile_fields enable row level security;
alter table public.pack_gen_profile_shares enable row level security;
revoke all on public.pack_gen_profile_fields,public.pack_gen_profile_shares from public,anon,authenticated;
grant select on public.pack_gen_profile_fields,public.pack_gen_profile_shares to authenticated;
grant insert(field,value),update(value),delete on public.pack_gen_profile_fields to authenticated;
grant insert(field,viewer_id),delete on public.pack_gen_profile_shares to authenticated;
create policy shares_read on public.pack_gen_profile_shares for select to authenticated using((select ch_internal.pack_enabled()) and (user_id=(select auth.uid()) or (viewer_id=(select auth.uid()) and ch_internal.pack_peer(user_id))));
create policy shares_add on public.pack_gen_profile_shares for insert to authenticated with check((select ch_internal.pack_enabled()) and user_id=(select auth.uid()) and ch_internal.pack_peer(viewer_id));
create policy shares_remove on public.pack_gen_profile_shares for delete to authenticated using((select ch_internal.pack_enabled()) and user_id=(select auth.uid()));
create policy fields_read on public.pack_gen_profile_fields for select to authenticated using((select ch_internal.pack_enabled()) and (user_id=(select auth.uid()) or (ch_internal.pack_peer(user_id) and exists(select 1 from public.pack_gen_profile_shares s where s.user_id=pack_gen_profile_fields.user_id and s.field=pack_gen_profile_fields.field and s.viewer_id=(select auth.uid())))));
create policy fields_insert on public.pack_gen_profile_fields for insert to authenticated with check((select ch_internal.pack_enabled()) and user_id=(select auth.uid()));
create policy fields_update on public.pack_gen_profile_fields for update to authenticated using((select ch_internal.pack_enabled()) and user_id=(select auth.uid())) with check((select ch_internal.pack_enabled()) and user_id=(select auth.uid()));
create policy fields_delete on public.pack_gen_profile_fields for delete to authenticated using((select ch_internal.pack_enabled()) and user_id=(select auth.uid()));
commit;
