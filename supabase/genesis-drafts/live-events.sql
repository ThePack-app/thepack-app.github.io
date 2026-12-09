-- Live reveals are opt-in and never write to chats or trigger push notifications.
create table ch_internal.pack_live_event_opt_in (
  user_id uuid primary key references auth.users on delete cascade
);
create table ch_internal.pack_live_event_rate (
  owner_id uuid primary key references auth.users on delete cascade,
  launched_at timestamptz not null
);
create table ch_internal.pack_live_event_inbox (
  id uuid primary key default gen_random_uuid(),
  recipient uuid not null references auth.users on delete cascade,
  sender uuid not null references auth.users on delete cascade,
  theme text not null check (theme in ('glitch','aurora','spotlight')),
  message text not null check (char_length(message) between 1 and 240),
  expires_at timestamptz not null
);
create index pack_live_event_recipient_idx on ch_internal.pack_live_event_inbox (recipient, expires_at);
create index pack_live_event_expiry_idx on ch_internal.pack_live_event_inbox (expires_at);
alter table ch_internal.pack_live_event_opt_in enable row level security;
alter table ch_internal.pack_live_event_rate enable row level security;
alter table ch_internal.pack_live_event_inbox enable row level security;
revoke all on ch_internal.pack_live_event_opt_in,ch_internal.pack_live_event_rate,ch_internal.pack_live_event_inbox from public,anon,authenticated;

create function ch_internal.pack_live_event(
  p_action text, p_enabled boolean, p_targets uuid[], p_theme text, p_message text, p_id uuid
) returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  me uuid := auth.uid();
  sid uuid := nullif(auth.jwt()->>'session_id','')::uuid;
  at_time timestamptz := clock_timestamp();
  owner_access boolean;
  opted_in boolean;
  target uuid;
  sent int := 0;
  line text := btrim(p_message);
begin
  if me is null or sid is null
     or not exists (select 1 from public.ch_accounts a where a.id=me and a.active)
     or not exists (select 1 from auth.sessions s where s.id=sid and s.user_id=me and (s.not_after is null or s.not_after>at_time)) then
    raise exception 'Active Pack session required' using errcode='42501';
  end if;
  select exists(select 1 from ch_internal.pack_live_event_opt_in e where e.user_id=me) into opted_in;
  if p_action='status' then
    owner_access := ch_internal.is_admin() and exists (select 1 from ch_internal.pack_default_contact1403 o where o.owner_id=me);
    return jsonb_build_object('enabled',opted_in,'owner',coalesce(owner_access,false));
  elsif p_action='preference' and p_enabled is not null then
    if p_enabled then
      insert into ch_internal.pack_live_event_opt_in(user_id) values(me) on conflict do nothing;
    else
      delete from ch_internal.pack_live_event_opt_in where user_id=me;
      delete from ch_internal.pack_live_event_inbox where recipient=me;
    end if;
    return jsonb_build_object('enabled',p_enabled);
  elsif p_action='inbox' then
    return coalesce((select jsonb_agg(to_jsonb(q) order by q.expires_at)
      from (select e.id,e.theme,e.message,e.expires_at,coalesce(p.display_name,'Pack owner') as sender_name
        from ch_internal.pack_live_event_inbox e
        join public.ch_accounts a on a.id=e.sender and a.active and a.role='admin'
        join ch_internal.pack_default_contact1403 o on o.owner_id=e.sender
        left join public.ch_profiles p on p.id=e.sender
        where opted_in and e.recipient=me and e.expires_at>at_time and public.pack_direct_allowed50(e.sender) is true
        order by e.expires_at limit 3) q),'[]'::jsonb);
  elsif p_action='dismiss' then
    delete from ch_internal.pack_live_event_inbox where recipient=me and id=p_id;
    return '{}'::jsonb;
  elsif p_action='send' then
    if ch_internal.is_admin() is not true or not exists (select 1 from ch_internal.pack_default_contact1403 o where o.owner_id=me) then
      raise exception 'Only the Pack owner can launch an event' using errcode='42501';
    end if;
    if coalesce(cardinality(p_targets),0) not between 1 and 5
       or p_theme is null or p_theme not in ('glitch','aurora','spotlight')
       or line is null or char_length(line) not between 1 and 240 or line !~ '[^[:space:]]' then
      raise exception 'Choose 1–5 contacts, a theme, and a message of up to 240 characters';
    end if;
    insert into ch_internal.pack_live_event_rate(owner_id,launched_at) values(me, at_time)
    on conflict (owner_id) do update set launched_at=excluded.launched_at
      where pack_live_event_rate.launched_at<=excluded.launched_at-interval '60 seconds';
    if not found then raise exception 'Wait 60 seconds between event launches'; end if;
    delete from ch_internal.pack_live_event_inbox where expires_at<=at_time;
    for target in
      select e.user_id from ch_internal.pack_live_event_opt_in e
      where e.user_id=any(p_targets) and e.user_id<>me and public.pack_direct_allowed50(e.user_id) is true
       and exists(select 1 from public.ch_accounts a where a.id=e.user_id and a.active)
      order by e.user_id for update of e
    loop
      if (select count(*) from ch_internal.pack_live_event_inbox e where e.recipient=target and expires_at>at_time)<3 then
        insert into ch_internal.pack_live_event_inbox(recipient,sender,theme,message,expires_at)
          values(target,me,p_theme,line,at_time+interval '15 minutes');
        sent := sent+1;
      end if;
    end loop;
    if sent=0 then
      raise exception 'No selected contact can receive a Live Event right now';
    end if;
    return jsonb_build_object('sent',sent);
  end if;
  raise exception 'Unknown Live Event action';
end;
$$;

create function public.pack_live_event(
  p_action text, p_enabled boolean default null, p_targets uuid[] default null,
  p_theme text default null, p_message text default null, p_id uuid default null
) returns jsonb language sql set search_path to '' as $$
  select ch_internal.pack_live_event(p_action,p_enabled,p_targets,p_theme,p_message,p_id)
$$;

revoke all on function ch_internal.pack_live_event(text,boolean,uuid[],text,text,uuid) from public,anon,authenticated;
revoke all on function public.pack_live_event(text,boolean,uuid[],text,text,uuid) from public,anon,authenticated;
grant execute on function ch_internal.pack_live_event(text,boolean,uuid[],text,text,uuid) to authenticated;
grant execute on function public.pack_live_event(text,boolean,uuid[],text,text,uuid) to authenticated;
