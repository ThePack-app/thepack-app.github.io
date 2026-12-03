-- GENESIS COMMUNITY CANDIDATE. Isolated tests only; NOT a production migration.
-- Depends on existing auth.users and ch_internal.pack_enabled()/pack_peer(uuid).
-- No existing tables are altered. An invitation must be accepted by its recipient.
begin;
create schema pack_genesis_private;
revoke all on schema pack_genesis_private from public,anon,authenticated;
grant usage on schema pack_genesis_private to authenticated;

create table public.pack_gen_servers(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id),
 name text not null check(char_length(btrim(name)) between 1 and 64),
 description text not null default '' check(char_length(description)<=500),
 created_at timestamptz not null default now()
);
create table public.pack_gen_members(
 server_id uuid not null references public.pack_gen_servers(id) on delete cascade,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 role text not null default 'member' check(role in ('member','moderator')),
 joined_at timestamptz not null default now(), primary key(server_id,user_id)
);
create table public.pack_gen_invites(
 server_id uuid not null references public.pack_gen_servers(id) on delete cascade,
 invitee uuid not null references auth.users(id) on delete cascade,
 inviter uuid not null default auth.uid() references auth.users(id),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default (now()+interval '7 days'),
 primary key(server_id,invitee)
);
create table public.pack_gen_channels(
 id uuid primary key default gen_random_uuid(),
 server_id uuid not null references public.pack_gen_servers(id) on delete cascade,
 name text not null check(char_length(btrim(name)) between 1 and 64),
 private boolean not null default false,
 announcement_only boolean not null default false,
 created_at timestamptz not null default now(),
 unique(server_id,id), unique(server_id,name)
);
create table public.pack_gen_channel_acl(
 server_id uuid not null, channel_id uuid not null, user_id uuid not null,
 foreign key(server_id,channel_id) references public.pack_gen_channels(server_id,id) on delete cascade,
 foreign key(server_id,user_id) references public.pack_gen_members(server_id,user_id) on delete cascade,
 primary key(server_id,channel_id,user_id)
);
create table public.pack_gen_messages(
 id uuid primary key default gen_random_uuid(),
 server_id uuid not null, channel_id uuid not null,
 sender uuid not null default auth.uid() references auth.users(id),
 body text not null check(char_length(btrim(body)) between 1 and 4000),
 created_at timestamptz not null default now(),
 foreign key(server_id,channel_id) references public.pack_gen_channels(server_id,id) on delete cascade
);
create index pack_gen_members_by_user on public.pack_gen_members(user_id,server_id);
create index pack_gen_invites_by_recipient on public.pack_gen_invites(invitee,expires_at);
create index pack_gen_messages_by_channel on public.pack_gen_messages(channel_id,created_at desc);

-- Read-only authorization helpers in a non-exposed schema. Each evaluates the
-- authenticated caller, not a user supplied as an authorization principal.
create function pack_genesis_private.owner_of(s uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select (select ch_internal.pack_enabled()) and exists(select 1 from public.pack_gen_servers where id=s and owner_id=(select auth.uid()))
$$;
create function pack_genesis_private.member_of(s uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select (select ch_internal.pack_enabled()) and (pack_genesis_private.owner_of(s) or exists(
 select 1 from public.pack_gen_members where server_id=s and user_id=(select auth.uid())))
$$;
create function pack_genesis_private.mod_of(s uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select (select ch_internal.pack_enabled()) and (pack_genesis_private.owner_of(s) or exists(
 select 1 from public.pack_gen_members where server_id=s and user_id=(select auth.uid()) and role='moderator'))
$$;
create function pack_genesis_private.invited_to(s uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select (select ch_internal.pack_enabled()) and exists(select 1 from public.pack_gen_invites
 where server_id=s and invitee=(select auth.uid()) and expires_at>now() and ch_internal.pack_peer(inviter))
$$;
create function pack_genesis_private.read_channel(s uuid,c uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select pack_genesis_private.member_of(s) and exists(
 select 1 from public.pack_gen_channels q where q.server_id=s and q.id=c
 and (not q.private or pack_genesis_private.owner_of(s) or exists(
 select 1 from public.pack_gen_channel_acl a where a.server_id=s and a.channel_id=c and a.user_id=(select auth.uid()))))
$$;
create function pack_genesis_private.write_channel(s uuid,c uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select pack_genesis_private.read_channel(s,c) and exists(select 1 from public.pack_gen_channels q
 where q.server_id=s and q.id=c and (not q.announcement_only or pack_genesis_private.mod_of(s)))
$$;
revoke all on all functions in schema pack_genesis_private from public,anon,authenticated;
grant execute on function pack_genesis_private.owner_of(uuid),pack_genesis_private.member_of(uuid),pack_genesis_private.mod_of(uuid),pack_genesis_private.invited_to(uuid),pack_genesis_private.read_channel(uuid,uuid),pack_genesis_private.write_channel(uuid,uuid) to authenticated;

alter table public.pack_gen_servers enable row level security;
alter table public.pack_gen_members enable row level security;
alter table public.pack_gen_invites enable row level security;
alter table public.pack_gen_channels enable row level security;
alter table public.pack_gen_channel_acl enable row level security;
alter table public.pack_gen_messages enable row level security;
revoke all on public.pack_gen_servers,public.pack_gen_members,public.pack_gen_invites,public.pack_gen_channels,public.pack_gen_channel_acl,public.pack_gen_messages from public,anon,authenticated;
grant select on public.pack_gen_servers,public.pack_gen_members,public.pack_gen_invites,public.pack_gen_channels,public.pack_gen_channel_acl,public.pack_gen_messages to authenticated;
grant insert(name,description) on public.pack_gen_servers to authenticated;
grant update(name,description) on public.pack_gen_servers to authenticated;
grant insert(server_id) on public.pack_gen_members to authenticated;
grant update(role),delete on public.pack_gen_members to authenticated;
grant insert(server_id,invitee),delete on public.pack_gen_invites to authenticated;
grant insert(server_id,name,private,announcement_only),update(name,private,announcement_only),delete on public.pack_gen_channels to authenticated;
grant insert(server_id,channel_id,user_id),delete on public.pack_gen_channel_acl to authenticated;
grant insert(server_id,channel_id,body),update(body),delete on public.pack_gen_messages to authenticated;

create policy server_read on public.pack_gen_servers for select to authenticated using(pack_genesis_private.member_of(id) or pack_genesis_private.invited_to(id) or ((select ch_internal.pack_enabled()) and owner_id=(select auth.uid())));
create policy server_create on public.pack_gen_servers for insert to authenticated with check((select ch_internal.pack_enabled()) and owner_id=(select auth.uid()));
create policy server_edit on public.pack_gen_servers for update to authenticated using(pack_genesis_private.owner_of(id)) with check(pack_genesis_private.owner_of(id));
create policy member_read on public.pack_gen_members for select to authenticated using(pack_genesis_private.member_of(server_id) and (user_id=(select auth.uid()) or ch_internal.pack_peer(user_id)));
create policy member_accept on public.pack_gen_members for insert to authenticated with check(user_id=(select auth.uid()) and role='member' and pack_genesis_private.invited_to(server_id) and not pack_genesis_private.owner_of(server_id));
create policy member_role on public.pack_gen_members for update to authenticated using(pack_genesis_private.owner_of(server_id)) with check(pack_genesis_private.owner_of(server_id));
create policy member_leave on public.pack_gen_members for delete to authenticated using(pack_genesis_private.member_of(server_id) and (pack_genesis_private.owner_of(server_id) or user_id=(select auth.uid())));
create policy invite_read on public.pack_gen_invites for select to authenticated using((select ch_internal.pack_enabled()) and (pack_genesis_private.owner_of(server_id) or invitee=(select auth.uid())));
create policy invite_create on public.pack_gen_invites for insert to authenticated with check(pack_genesis_private.owner_of(server_id) and inviter=(select auth.uid()) and invitee<>inviter and ch_internal.pack_peer(invitee) and not exists(select 1 from public.pack_gen_members m where m.server_id=pack_gen_invites.server_id and m.user_id=pack_gen_invites.invitee));
create policy invite_remove on public.pack_gen_invites for delete to authenticated using((select ch_internal.pack_enabled()) and (pack_genesis_private.owner_of(server_id) or invitee=(select auth.uid())));
-- Consumed in the same transaction by the recipient; uses their existing RLS permissions.
create function pack_genesis_private.consume_invite() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 delete from public.pack_gen_invites where server_id=new.server_id and invitee=new.user_id;
 return new;
end $$;
revoke all on function pack_genesis_private.consume_invite() from public,anon,authenticated;
create trigger consume_genesis_invite after insert on public.pack_gen_members for each row execute function pack_genesis_private.consume_invite();

-- Removing a membership also removes any stale invitation for that account.
-- The deleting owner or departing member already has invite_delete permission.
create function pack_genesis_private.revoke_member_invite() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 delete from public.pack_gen_invites where server_id=old.server_id and invitee=old.user_id;
 return old;
end $$;
revoke all on function pack_genesis_private.revoke_member_invite() from public,anon,authenticated;
create trigger revoke_genesis_member_invite after delete on public.pack_gen_members for each row execute function pack_genesis_private.revoke_member_invite();

create policy channel_read on public.pack_gen_channels for select to authenticated using(pack_genesis_private.read_channel(server_id,id) or pack_genesis_private.owner_of(server_id));
create policy channel_create on public.pack_gen_channels for insert to authenticated with check(pack_genesis_private.owner_of(server_id));
create policy channel_edit on public.pack_gen_channels for update to authenticated using(pack_genesis_private.owner_of(server_id)) with check(pack_genesis_private.owner_of(server_id));
create policy channel_remove on public.pack_gen_channels for delete to authenticated using(pack_genesis_private.owner_of(server_id));
create policy acl_read on public.pack_gen_channel_acl for select to authenticated using(pack_genesis_private.owner_of(server_id) or (pack_genesis_private.member_of(server_id) and user_id=(select auth.uid())));
create policy acl_create on public.pack_gen_channel_acl for insert to authenticated with check(pack_genesis_private.owner_of(server_id));
create policy acl_remove on public.pack_gen_channel_acl for delete to authenticated using(pack_genesis_private.owner_of(server_id));
create policy message_read on public.pack_gen_messages for select to authenticated using(pack_genesis_private.read_channel(server_id,channel_id) and (sender=(select auth.uid()) or ch_internal.pack_peer(sender)));
create policy message_send on public.pack_gen_messages for insert to authenticated with check(sender=(select auth.uid()) and pack_genesis_private.write_channel(server_id,channel_id));
create policy message_edit on public.pack_gen_messages for update to authenticated using(sender=(select auth.uid()) and pack_genesis_private.write_channel(server_id,channel_id)) with check(sender=(select auth.uid()) and pack_genesis_private.write_channel(server_id,channel_id));
create policy message_remove on public.pack_gen_messages for delete to authenticated using(pack_genesis_private.read_channel(server_id,channel_id) and (sender=(select auth.uid()) or pack_genesis_private.mod_of(server_id)));
commit;
