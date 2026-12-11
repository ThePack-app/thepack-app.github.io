-- Opt-in privacy for direct contacts. No seed rows, account changes, or group changes.
create table ch_internal.cp_rules (
  owner_id uuid not null references public.ch_profiles(id) on delete cascade,
  contact_id uuid not null references public.ch_profiles(id) on delete cascade,
  hide_presence boolean not null,
  hide_reads boolean not null,
  primary key (owner_id, contact_id),
  check (owner_id <> contact_id and (hide_presence or hide_reads))
);
create index cp_rules_contact on ch_internal.cp_rules(contact_id);
create index cp_rules_presence on ch_internal.cp_rules(owner_id) where hide_presence;

create table ch_internal.cp_presence (
  owner_id uuid primary key references public.ch_profiles(id) on delete cascade,
  last_seen timestamptz not null
);
create table ch_internal.cp_reads (
  message_id uuid primary key references public.ch_messages(id) on delete cascade,
  seen_at timestamptz not null
);

alter table ch_internal.cp_rules enable row level security;
alter table ch_internal.cp_presence enable row level security;
alter table ch_internal.cp_reads enable row level security;
revoke all on ch_internal.cp_rules, ch_internal.cp_presence, ch_internal.cp_reads from public, anon, authenticated;

create function ch_internal.cp_protect_presence() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pulse timestamptz;
begin
  if exists(select 1 from ch_internal.cp_rules where owner_id = new.id and hide_presence) then
    pulse := case when new.availability = 'invisible' then null
                  else coalesce(new.last_seen, old.last_seen) end;
    if pulse is not null then
      insert into ch_internal.cp_presence (owner_id,last_seen) values (new.id,pulse)
      on conflict (owner_id) do update set last_seen = excluded.last_seen;
    elsif new.availability = 'invisible' then
      delete from ch_internal.cp_presence where owner_id=new.id;
    end if;
    new.last_seen := null;
  elsif exists(select 1 from ch_internal.cp_presence where owner_id=new.id) then
    delete from ch_internal.cp_presence where owner_id=new.id;
  end if;
  return new;
end;
$$;
revoke all on function ch_internal.cp_protect_presence() from public, anon, authenticated;
create trigger zz_pack_cp_presence before update of last_seen, availability on public.ch_profiles
for each row execute function ch_internal.cp_protect_presence();

create function ch_internal.cp_pair_lock(owner_id uuid, contact_id uuid) returns void
language sql set search_path = '' as $$
  select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'pack-contact-privacy:' || owner_id::text || ':' || contact_id::text, 0));
$$;
revoke all on function ch_internal.cp_pair_lock(uuid,uuid) from public, anon, authenticated;

-- Runs after the existing message guard. A private read updates no public row and emits no message event.
create function ch_internal.cp_protect_read() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid()=old.recipient and old.read_at is null and new.read_at is not null then
    perform ch_internal.cp_pair_lock(old.recipient,old.sender);
    if exists(select 1 from ch_internal.cp_rules r where r.owner_id=old.recipient
              and r.contact_id=old.sender and r.hide_reads)
        or exists(select 1 from ch_internal.cp_reads where message_id=old.id) then
      insert into ch_internal.cp_reads(message_id,seen_at) values (old.id,now())
        on conflict (message_id) do nothing;
      return null;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function ch_internal.cp_protect_read() from public, anon, authenticated;
create trigger zz_pack_cp_receipt before update of read_at on public.ch_messages
for each row execute function ch_internal.cp_protect_read();

create function ch_internal.cp_account_ready() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and pack_aurora_gate.allowed() and ch_internal.active()
    and exists(select from auth.sessions s where s.id=nullif(auth.jwt()->>'session_id','')::uuid
               and s.user_id=auth.uid() and (s.not_after is null or s.not_after>now()));
$$;
revoke all on function ch_internal.cp_account_ready() from public,anon,authenticated;

create function ch_internal.cp_settings(p_contact uuid, p_owner uuid, p_presence boolean, p_reads boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); result jsonb; pulse timestamptz; had_presence boolean;
begin
  if actor is null or p_owner is distinct from actor or p_contact is null or p_contact=actor or not ch_internal.cp_account_ready()
     or not coalesce(ch_internal.can_see(p_contact),false) then raise exception 'Contact unavailable' using errcode='42501'; end if;
  if (p_presence is null) <> (p_reads is null) then raise exception 'Both settings are required' using errcode='22023'; end if;
  if p_presence is not null then
    perform 1 from public.ch_profiles where id=actor for update;
    if not found then raise exception 'Profile unavailable' using errcode='42501'; end if;
    perform ch_internal.cp_pair_lock(actor,p_contact);
    select exists(select 1 from ch_internal.cp_rules where owner_id=actor and hide_presence) into had_presence;
    if p_presence or p_reads then
      insert into ch_internal.cp_rules values(actor,p_contact,p_presence,p_reads)
      on conflict(owner_id,contact_id) do update set hide_presence=excluded.hide_presence,hide_reads=excluded.hide_reads;
    else
      delete from ch_internal.cp_rules where owner_id=actor and contact_id=p_contact;
    end if;
    if p_presence and not had_presence then
      update public.ch_profiles set last_seen=null where id=actor and last_seen is not null;
    elsif had_presence and not exists(select 1 from ch_internal.cp_rules where owner_id=actor and hide_presence) then
      select last_seen into pulse from ch_internal.cp_presence where owner_id=actor;
      update public.ch_profiles set last_seen=pulse where id=actor and availability<>'invisible';
      delete from ch_internal.cp_presence where owner_id=actor;
    end if;
  end if;
  select jsonb_build_object('hide_presence',hide_presence,'hide_reads',hide_reads)
    into result from ch_internal.cp_rules where owner_id=actor and contact_id=p_contact;
  return coalesce(result,'{"hide_presence":false,"hide_reads":false}'::jsonb);
end;
$$;

create function ch_internal.cp_visible_presence(p_ids uuid[]) returns table(id uuid,last_seen timestamptz,availability text)
language sql stable security definer set search_path = '' as $$
  select p.id,
    case when p.availability='invisible' or r.hide_presence then null else coalesce(p.last_seen,h.last_seen) end,
    case when r.hide_presence then 'invisible' else p.availability end
  from public.ch_profiles p
  left join ch_internal.cp_presence h on h.owner_id=p.id
  left join ch_internal.cp_rules r on r.owner_id=p.id and r.contact_id=auth.uid()
  where (select ch_internal.cp_account_ready())
    and cardinality(p_ids)<=500 and p.id=any(p_ids) and (p.id=auth.uid() or ch_internal.can_see(p.id));
$$;

create function ch_internal.cp_my_reads(p_ids uuid[]) returns table(id uuid,read_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.id,r.seen_at from ch_internal.cp_reads r
  join public.ch_messages m on m.id=r.message_id
  where (select ch_internal.cp_account_ready())
    and cardinality(p_ids)<=500 and m.id=any(p_ids) and m.recipient=auth.uid()
    and ch_internal.can_see(m.sender) and not m.removed and (m.expires_at is null or m.expires_at>now());
$$;

create function public.pack_cp_settings(p_contact uuid,p_owner uuid,p_presence boolean default null,p_reads boolean default null) returns jsonb
language sql set search_path = '' as $$select ch_internal.cp_settings(p_contact,p_owner,p_presence,p_reads)$$;
create function public.pack_cp_presence(p_ids uuid[]) returns table(id uuid,last_seen timestamptz,availability text)
language sql stable set search_path = '' as $$select * from ch_internal.cp_visible_presence(p_ids)$$;
create function public.pack_cp_my_reads(p_ids uuid[]) returns table(id uuid,read_at timestamptz)
language sql stable set search_path = '' as $$select * from ch_internal.cp_my_reads(p_ids)$$;

revoke all on function ch_internal.cp_settings(uuid,uuid,boolean,boolean), ch_internal.cp_visible_presence(uuid[]), ch_internal.cp_my_reads(uuid[]),
  public.pack_cp_settings(uuid,uuid,boolean,boolean),public.pack_cp_presence(uuid[]),public.pack_cp_my_reads(uuid[]) from public,anon,authenticated;
grant execute on function ch_internal.cp_settings(uuid,uuid,boolean,boolean), ch_internal.cp_visible_presence(uuid[]), ch_internal.cp_my_reads(uuid[]),
  public.pack_cp_settings(uuid,uuid,boolean,boolean),public.pack_cp_presence(uuid[]),public.pack_cp_my_reads(uuid[]) to authenticated;

comment on table ch_internal.cp_reads is 'Recipient-only read markers. Never publish to Realtime or replay as public receipts.';
comment on column public.ch_profiles.last_seen is 'Compatibility heartbeat; null for members using selective presence. Respect pack_cp_presence.';

-- The existing lightweight-client dashboard uses the same visibility rules and private unread count.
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
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'display_name',p.display_name,'availability',case when pr.hide_presence then 'invisible' else p.availability end,'last_seen',case when p.availability='invisible' or pr.hide_presence then null else coalesce(p.last_seen,ph.last_seen) end) order by p.display_name),'[]') into cs from public.ch_profiles p join public.ch_accounts a on a.id=p.id left join ch_internal.cp_presence ph on ph.owner_id=p.id left join ch_internal.cp_rules pr on pr.owner_id=p.id and pr.contact_id=u where a.active and ch_internal.can_see(p.id);
 select coalesce(jsonb_object_agg(x.sender,x.n),'{}') into d from (select m.sender,count(*) n from public.ch_messages m where m.recipient=u and m.sender<>u and m.read_at is null and not exists(select 1 from ch_internal.cp_reads cr where cr.message_id=m.id) and not m.removed and (m.expires_at is null or m.expires_at>now()) and ch_internal.can_see(m.sender) group by m.sender) x;
 select coalesce(jsonb_object_agg(x.group_id,x.n),'{}') into g from (select m.group_id,count(*) n from public.ch_group_members gm join public.ch_group_messages m on m.group_id=gm.group_id where gm.user_id=u and m.sender<>u and not m.removed and m.created_at>coalesce(gm.last_read_at,gm.joined_at) group by m.group_id) x;
 return jsonb_build_object('favorites',f,'contacts',cs,'direct',d,'groups',g);
end if;
return jsonb_build_object('favorites',f);
end;$function$;
