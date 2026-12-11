-- Synthetic schema; no accounts or production data.
create role anon;
create role authenticated;
create schema auth;
create schema ch_internal;
create schema pack_aurora_gate;
grant usage on schema auth,ch_internal,pack_aurora_gate to authenticated,anon;
create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
create function auth.jwt() returns jsonb stable language sql as $$select jsonb_build_object('session_id',auth.uid())$$;
create function pack_aurora_gate.allowed() returns boolean stable language sql as $$select coalesce(current_setting('test.gate',true),'open')<>'closed'$$;
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create table public.ch_accounts(id uuid primary key,active boolean not null default true);
create table public.ch_profiles(id uuid primary key references ch_accounts,display_name text not null,last_seen timestamptz,availability text not null default 'online',avatar_path text);
create table public.ch_messages(id uuid primary key,sender uuid default auth.uid(),recipient uuid,body text,created_at timestamptz default now(),read_at timestamptz,reply_to uuid,edited_at timestamptz,removed boolean default false,attachment_path text,attachment_name text,attachment_type text,expires_at timestamptz);
create table public.ch_group_members(user_id uuid,group_id uuid,last_read_at timestamptz,joined_at timestamptz);
create table public.ch_group_messages(group_id uuid,sender uuid,removed boolean,created_at timestamptz);
create table ch_internal.contact_favorites393(owner uuid,contact uuid,enabled boolean,updated_at timestamptz default now(),primary key(owner,contact));
create table ch_internal.fixture_pairs(a uuid,b uuid);
create function ch_internal.active() returns boolean stable security definer language sql as $$select exists(select from public.ch_accounts where id=auth.uid() and active)$$;
create function ch_internal.is_admin() returns boolean language sql as $$select false$$;
create function ch_internal.can_see(p uuid) returns boolean stable security definer language sql as $$
select ch_internal.active() and exists(select from public.ch_accounts where id=p and active)
  and (p=auth.uid() or exists(select from ch_internal.fixture_pairs where (a,b)=(auth.uid(),p) or (b,a)=(auth.uid(),p)))$$;
grant select on ch_accounts to authenticated;
grant select,update,insert on ch_profiles,ch_messages to authenticated;
alter table ch_profiles enable row level security;
alter table ch_messages enable row level security;
CREATE POLICY approved_account_only ON public.ch_messages AS RESTRICTIVE FOR ALL TO authenticated USING ((EXISTS ( SELECT 1
   FROM ch_accounts a
  WHERE ((a.id = ( SELECT auth.uid() AS uid)) AND a.active)))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ch_accounts a
  WHERE ((a.id = ( SELECT auth.uid() AS uid)) AND a.active))));
CREATE POLICY aurora141_maintenance ON public.ch_messages AS RESTRICTIVE FOR ALL TO anon,authenticated USING (( SELECT pack_aurora_gate.allowed() AS allowed)) WITH CHECK (( SELECT pack_aurora_gate.allowed() AS allowed));
CREATE POLICY contact_visibility ON public.ch_messages AS RESTRICTIVE FOR ALL TO authenticated USING (ch_internal.can_see(
CASE
    WHEN (sender = ( SELECT auth.uid() AS uid)) THEN recipient
    ELSE sender
END)) WITH CHECK (ch_internal.can_see(
CASE
    WHEN (sender = ( SELECT auth.uid() AS uid)) THEN recipient
    ELSE sender
END));
CREATE POLICY messages_edit_own ON public.ch_messages AS PERMISSIVE FOR UPDATE TO authenticated USING (((sender = ( SELECT auth.uid() AS uid)) AND (NOT removed))) WITH CHECK ((sender = ( SELECT auth.uid() AS uid)));
CREATE POLICY messages_mark_read ON public.ch_messages AS PERMISSIVE FOR UPDATE TO authenticated USING (((recipient = ( SELECT auth.uid() AS uid)) AND (read_at IS NULL))) WITH CHECK (((recipient = ( SELECT auth.uid() AS uid)) AND (read_at IS NOT NULL)));
CREATE POLICY messages_read ON public.ch_messages AS PERMISSIVE FOR SELECT TO authenticated USING (((( SELECT auth.uid() AS uid) = sender) OR (( SELECT auth.uid() AS uid) = recipient)));
CREATE POLICY messages_send ON public.ch_messages AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((sender = ( SELECT auth.uid() AS uid)));
CREATE POLICY pack_message_not_expired ON public.ch_messages AS RESTRICTIVE FOR SELECT TO authenticated USING (((expires_at IS NULL) OR (expires_at > now())));
CREATE POLICY approved_account_only ON public.ch_profiles AS RESTRICTIVE FOR ALL TO authenticated USING ((EXISTS ( SELECT 1
   FROM ch_accounts a
  WHERE ((a.id = ( SELECT auth.uid() AS uid)) AND a.active)))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ch_accounts a
  WHERE ((a.id = ( SELECT auth.uid() AS uid)) AND a.active))));
CREATE POLICY aurora141_maintenance ON public.ch_profiles AS RESTRICTIVE FOR ALL TO anon,authenticated USING (( SELECT pack_aurora_gate.allowed() AS allowed)) WITH CHECK (( SELECT pack_aurora_gate.allowed() AS allowed));
CREATE POLICY contact_visibility ON public.ch_profiles AS RESTRICTIVE FOR SELECT TO authenticated USING ((ch_internal.can_see(id) OR ch_internal.is_admin()));
CREATE POLICY profiles_create ON public.ch_profiles AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((id = ( SELECT auth.uid() AS uid)));
CREATE POLICY profiles_edit ON public.ch_profiles AS PERMISSIVE FOR UPDATE TO authenticated USING ((id = ( SELECT auth.uid() AS uid))) WITH CHECK ((id = ( SELECT auth.uid() AS uid)));
CREATE POLICY profiles_read ON public.ch_profiles AS PERMISSIVE FOR SELECT TO authenticated USING (true);
CREATE OR REPLACE FUNCTION public.ch_guard_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
if TG_OP='INSERT' then
 if new.reply_to is not null and not exists(select 1 from public.ch_messages m where m.id=new.reply_to and ((m.sender=new.sender and m.recipient=new.recipient) or (m.sender=new.recipient and m.recipient=new.sender))) then raise exception 'Invalid reply'; end if;
 return new;
end if;
if auth.uid()=old.sender then
 if new.read_at is distinct from old.read_at then raise exception 'Only recipient can mark read'; end if;
 if old.removed then raise exception 'Message removed'; end if;
 if new.removed then new.body='Message removed'; new.attachment_path=null; new.attachment_name=null; new.attachment_type=null; end if;
 if new.body is distinct from old.body or new.removed is distinct from old.removed then new.edited_at=now(); end if;
elsif auth.uid()=old.recipient then
 if new.body is distinct from old.body or new.removed is distinct from old.removed then raise exception 'Only sender can edit'; end if;
 if old.read_at is not null or new.read_at is null then raise exception 'Invalid read receipt'; end if;
 new.read_at=now();
elsif auth.uid() is not null then raise exception 'Not a participant';
end if;
return new;
end $function$;
CREATE OR REPLACE FUNCTION ch_internal.contact_hub393(p_action text, p_ids uuid[], p_enabled boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid();sid uuid:=nullif(auth.jwt()->>'session_id','')::uuid;f jsonb;d jsonb;g jsonb;cs jsonb;target uuid;
begin
if u is null or sid is null or not ch_internal.active() or not exists(select 1 from auth.sessions where id=sid and user_id=u and (not_after is null or not_after>now())) then raise exception 'Active Pack session required';end if;
if p_action is null or p_action not in ('list','dashboard','set','import') then raise exception 'Unknown contact action';end if;
if p_action='set' then
 if coalesce(cardinality(p_ids),0)<>1 or p_enabled is null then raise exception 'Choose one contact';end if;
 target:=p_ids[1];if target is null or target=u or not ch_internal.can_see(target) or not exists(select 1 from public.ch_accounts where id=target and active) then raise exception 'Contact unavailable';end if;
 insert into ch_internal.contact_favorites393(owner,contact,enabled) values(u,target,p_enabled) on conflict(owner,contact) do update set enabled=excluded.enabled,updated_at=now();
elsif p_action='import' then
 if coalesce(cardinality(p_ids),0)>200 then raise exception 'Too many favorites';end if;
 insert into ch_internal.contact_favorites393(owner,contact,enabled) select distinct u,a.id,true from unnest(coalesce(p_ids,array[]::uuid[])) x(id) join public.ch_accounts a on a.id=x.id where a.active and a.id<>u and ch_internal.can_see(a.id) on conflict(owner,contact) do nothing;
end if;
select coalesce(jsonb_agg(fav.contact order by fav.updated_at),'[]') into f from ch_internal.contact_favorites393 fav join public.ch_accounts a on a.id=fav.contact where fav.owner=u and fav.enabled and a.active and ch_internal.can_see(fav.contact);
if p_action='dashboard' then
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'display_name',p.display_name,'availability',p.availability,'last_seen',case when p.availability='invisible' then null else p.last_seen end) order by p.display_name),'[]') into cs from public.ch_profiles p join public.ch_accounts a on a.id=p.id where a.active and ch_internal.can_see(p.id);
 select coalesce(jsonb_object_agg(x.sender,x.n),'{}') into d from (select m.sender,count(*) n from public.ch_messages m where m.recipient=u and m.sender<>u and m.read_at is null and not m.removed and (m.expires_at is null or m.expires_at>now()) and ch_internal.can_see(m.sender) group by m.sender) x;
 select coalesce(jsonb_object_agg(x.group_id,x.n),'{}') into g from (select m.group_id,count(*) n from public.ch_group_members gm join public.ch_group_messages m on m.group_id=gm.group_id where gm.user_id=u and m.sender<>u and not m.removed and m.created_at>coalesce(gm.last_read_at,gm.joined_at) group by m.group_id) x;
 return jsonb_build_object('favorites',f,'contacts',cs,'direct',d,'groups',g);
end if;
return jsonb_build_object('favorites',f);
end;$function$;
create trigger ch_guard_message before insert or update on public.ch_messages for each row execute function public.ch_guard_message();
