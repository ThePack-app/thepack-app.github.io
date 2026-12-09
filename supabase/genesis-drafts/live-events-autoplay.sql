-- Apply after live-events.sql. Existing recipients retain invitation mode.
alter table ch_internal.pack_live_event_opt_in
  add column autoplay boolean not null default false;
alter table ch_internal.pack_live_event_inbox drop constraint pack_live_event_inbox_theme_check;
alter table ch_internal.pack_live_event_inbox add constraint pack_live_event_inbox_theme_check
  check (theme in ('glitch','aurora','spotlight','spider'));

create or replace function ch_internal.pack_live_event(
  p_action text, p_enabled boolean, p_targets uuid[], p_theme text, p_message text, p_id uuid
) returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  me uuid := auth.uid();
  sid uuid := nullif(auth.jwt()->>'session_id','')::uuid;
  at_time timestamptz := clock_timestamp();
  owner_access boolean;
  opted_in boolean;
  autoplay boolean;
  event_payload jsonb;
  sender_label text;
  target uuid;
  sent int := 0;
  line text := btrim(p_message);
begin
  if me is null or sid is null
     or not exists (select 1 from public.ch_accounts a where a.id=me and a.active)
     or not exists (select 1 from auth.sessions s where s.id=sid and s.user_id=me and (s.not_after is null or s.not_after>at_time)) then
    raise exception 'Active Pack session required' using errcode='42501';
  end if;
  select e.autoplay into autoplay from ch_internal.pack_live_event_opt_in e where e.user_id=me;
  opted_in := found;
  if p_action='status' then
    owner_access := ch_internal.is_admin() and exists (select 1 from ch_internal.pack_default_contact1403 o where o.owner_id=me);
    return jsonb_build_object('enabled',opted_in,'autoplay',coalesce(autoplay,false),'owner',coalesce(owner_access,false));
  elsif p_action='preference' and p_enabled is not null then
    if p_enabled then
      insert into ch_internal.pack_live_event_opt_in(user_id) values(me) on conflict do nothing;
    else
      delete from ch_internal.pack_live_event_opt_in where user_id=me;
      delete from ch_internal.pack_live_event_inbox where recipient=me;
    end if;
    return jsonb_build_object('enabled',p_enabled,'autoplay',coalesce(p_enabled and autoplay,false));
  elsif p_action='autoplay' and p_enabled is not null then
    update ch_internal.pack_live_event_opt_in e set autoplay=p_enabled where e.user_id=me;
    if not found then raise exception 'Enable Live Events first' using errcode='42501'; end if;
    return jsonb_build_object('enabled',true,'autoplay',p_enabled);
  elsif p_action='claim' then
    -- Serialize with changes to this recipient's opt-in. Only one tab can consume the row.
    select e.autoplay into autoplay from ch_internal.pack_live_event_opt_in e where e.user_id=me for update;
    if autoplay is not true then return null; end if;
    delete from ch_internal.pack_live_event_inbox e
      using public.ch_accounts a,ch_internal.pack_default_contact1403 o
      where e.recipient=me and e.id=p_id and e.expires_at>clock_timestamp()
        and a.id=e.sender and a.active and a.role='admin' and o.owner_id=e.sender
        and public.pack_direct_allowed50(e.sender) is true
      returning jsonb_build_object('id',e.id,'theme',e.theme,'message',e.message,'expires_at',e.expires_at), e.sender
      into event_payload,target;
    if event_payload is null then return null; end if;
    select p.display_name into sender_label from public.ch_profiles p where p.id=target;
    return event_payload || jsonb_build_object('sender_name',coalesce(sender_label,'Pack owner'));
  elsif p_action in ('inbox','feed') then
    event_payload := coalesce((select jsonb_agg(to_jsonb(q) order by q.expires_at)
      from (select e.id,e.theme,e.message,e.expires_at,coalesce(p.display_name,'Pack owner') as sender_name
        from ch_internal.pack_live_event_inbox e
        join public.ch_accounts a on a.id=e.sender and a.active and a.role='admin'
        join ch_internal.pack_default_contact1403 o on o.owner_id=e.sender
        left join public.ch_profiles p on p.id=e.sender
        where opted_in and e.recipient=me and e.expires_at>at_time and public.pack_direct_allowed50(e.sender) is true
        order by e.expires_at limit 3) q),'[]'::jsonb);
    if p_action='inbox' then return event_payload; end if;
    return jsonb_build_object('enabled',opted_in,'autoplay',coalesce(autoplay,false),'events',event_payload);
  elsif p_action='dismiss' then
    delete from ch_internal.pack_live_event_inbox where recipient=me and id=p_id;
    return '{}'::jsonb;
  elsif p_action='send' then
    if ch_internal.is_admin() is not true or not exists (select 1 from ch_internal.pack_default_contact1403 o where o.owner_id=me) then
      raise exception 'Only the Pack owner can launch an event' using errcode='42501';
    end if;
    if coalesce(cardinality(p_targets),0) not between 1 and 5
       or p_theme is null or p_theme not in ('glitch','aurora','spotlight','spider')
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
