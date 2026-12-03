-- Candidate only; no existing production tables changed.
begin;
create table public.pack_gen_reports(
 id uuid primary key default gen_random_uuid(),
 server_id uuid not null, channel_id uuid not null, message_id uuid not null,
 reporter uuid not null default auth.uid() references auth.users(id) on delete cascade,
 reason text not null check(reason in ('harassment','spam','unsafe','other')),
 status text not null default 'open' check(status in ('open','resolved','dismissed')),
 created_at timestamptz not null default now(),
 foreign key(server_id,channel_id) references public.pack_gen_channels(server_id,id) on delete cascade,
 unique(reporter,message_id)
);
create index pack_gen_reports_queue on public.pack_gen_reports(server_id,status,created_at desc);
alter table public.pack_gen_reports enable row level security;
revoke all on public.pack_gen_reports from public,anon,authenticated;
grant select on public.pack_gen_reports to authenticated;
grant insert(server_id,channel_id,message_id,reason),update(status) on public.pack_gen_reports to authenticated;
create policy report_read on public.pack_gen_reports for select to authenticated using(
 pack_genesis_private.read_channel(server_id,channel_id) and
 (reporter=(select auth.uid()) or pack_genesis_private.mod_of(server_id)));
create policy report_add on public.pack_gen_reports for insert to authenticated with check(
 reporter=(select auth.uid()) and status='open' and
 pack_genesis_private.read_channel(server_id,channel_id) and exists(
 select 1 from public.pack_gen_messages m where m.id=message_id
 and m.server_id=pack_gen_reports.server_id and m.channel_id=pack_gen_reports.channel_id
 and m.sender<>(select auth.uid())));
create policy report_review on public.pack_gen_reports for update to authenticated using(
 pack_genesis_private.read_channel(server_id,channel_id) and pack_genesis_private.mod_of(server_id) and status='open')
 with check(pack_genesis_private.read_channel(server_id,channel_id) and pack_genesis_private.mod_of(server_id) and status in ('resolved','dismissed'));
-- Serialize per-reporter creation and bound recent reports. The privileged helper
-- is trigger-only, non-exposed, and checks the authenticated principal.
create function pack_genesis_private.report_limit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or new.reporter<>auth.uid() then raise exception 'Report identity required' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.reporter::text,1729));
 if (select count(*) from public.pack_gen_reports where reporter=new.reporter and created_at>now()-interval '1 hour')>=20 then
 raise exception 'Report limit reached' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function pack_genesis_private.report_limit() from public,anon,authenticated;
create trigger pack_gen_report_limit before insert on public.pack_gen_reports for each row execute function pack_genesis_private.report_limit();
commit;
