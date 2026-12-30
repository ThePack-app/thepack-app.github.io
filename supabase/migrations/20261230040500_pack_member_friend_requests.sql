-- Enable member-to-member friend requests for every active Pack account.
-- New accounts can add friends by exact username; requests still require acceptance.
-- Existing hidden-pair protections, active-session checks and request rate limits remain.

begin;

alter table public.ch_accounts
  alter column owner_only_contacts set default false;

update public.ch_accounts
set owner_only_contacts=false
where role='member' and owner_only_contacts=true;

create or replace function ch_internal.friend50(p_action text, p_username text, p_target uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  u uuid:=auth.uid();
  sid uuid:=nullif(auth.jwt()->>'session_id','')::uuid;
  t uuid;
  lo uuid;
  hi uuid;
  friend_row ch_internal.friends50;
  result jsonb;
begin
  if u is null
     or not ch_internal.active()
     or not exists(
       select 1 from auth.sessions
       where id=sid and user_id=u and (not_after is null or not_after>now())
     )
  then
    raise exception 'Active account required';
  end if;

  if p_action='personalize_support' then
    if not exists(select 1 from ch_internal.pack_default_contact1403 c where c.owner_id=u)
       or not ch_internal.is_admin()
    then
      raise exception 'Support owner required';
    end if;
    if not exists(
      select 1 from ch_internal.friends50 f
      where f.a=least(u,p_target) and f.b=greatest(u,p_target) and f.state='accepted'
    ) then
      raise exception 'Accepted connection required';
    end if;
    update ch_internal.pack_support_members151
      set personalized_at=now()
      where member_id=p_target and personalized_at is null;
    return jsonb_build_object('ok',true);
  end if;

  if p_action='directory' then
    if not ch_internal.is_admin() then
      raise exception 'Administrator required';
    end if;
    select coalesce(jsonb_agg(to_jsonb(x)),'[]')
      into result
      from (
        select
          a.id,
          a.username,
          coalesce(p.display_name,a.username) display_name,
          a.active,
          a.role,
          case when a.id=u then true else ch_internal.pair_allowed(u,a.id) end as connected,
          false as owner_only_contacts
        from public.ch_accounts a
        left join public.ch_profiles p on p.id=a.id
        order by a.username
        limit 500
      ) x;
    return jsonb_build_object('accounts',result);
  end if;

  if p_action in ('enable_contacts','restrict_contacts') then
    raise exception 'Member-to-member friend requests are enabled for all active accounts';
  end if;

  if p_action='list' then
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id',a.id,
          'username',case when support_mask then 'support' else a.username end,
          'display_name',case when support_mask then 'Pack Support' else coalesce(p.display_name,a.username) end,
          'support_contact',support_mask,
          'can_personalize_support',owner_can_personalize,
          'state',f.state,
          'incoming',f.requested_by<>u
        )
        order by f.updated_at desc
      ),
      '[]'
    )
    into result
    from ch_internal.friends50 f
    join public.ch_accounts a on a.id=case when f.a=u then f.b else f.a end
    left join public.ch_profiles p on p.id=a.id
    cross join lateral (
      select
        exists(
          select 1
          from ch_internal.pack_support_members151 s
          join ch_internal.pack_default_contact1403 o on o.owner_id=a.id
          where s.member_id=u and s.personalized_at is null
        ) support_mask,
        exists(
          select 1
          from ch_internal.pack_support_members151 s
          join ch_internal.pack_default_contact1403 o on o.owner_id=u
          where s.member_id=a.id and s.personalized_at is null
        ) owner_can_personalize
    ) support
    where u in(f.a,f.b)
      and f.state in ('pending','accepted')
      and a.active
      and not exists(
        select 1 from public.ch_hidden_pairs h
        where h.user_a=f.a and h.user_b=f.b
      );
    return jsonb_build_object('contacts',result,'owner_only_contacts',false);
  end if;

  if p_action='request' then
    if p_username is null or lower(trim(p_username)) !~ '^[a-z0-9_]{3,24}$' then
      raise exception 'Enter an exact username';
    end if;
    select id into t
      from public.ch_accounts
      where username=lower(trim(p_username)) and active;
  else
    t:=p_target;
  end if;

  if t is null or t=u or not exists(select 1 from public.ch_accounts where id=t and active) then
    return jsonb_build_object('ok',false,'error','Contact unavailable');
  end if;

  lo:=least(u,t);
  hi:=greatest(u,t);
  if exists(select 1 from public.ch_hidden_pairs where user_a=lo and user_b=hi) then
    return jsonb_build_object('ok',false,'error','Contact unavailable');
  end if;

  perform pg_advisory_xact_lock(hashtextextended(lo::text||hi::text,50));
  select * into friend_row
    from ch_internal.friends50
    where a=lo and b=hi
    for update;

  if p_action='request' then
    if friend_row.state='accepted' then
      return jsonb_build_object('ok',true,'state','accepted');
    end if;
    if friend_row.state='pending' then
      return jsonb_build_object('ok',true,'state','pending','incoming',friend_row.requested_by<>u);
    end if;
    if friend_row.updated_at>now()-interval '24 hours' then
      return jsonb_build_object('ok',false,'error','Wait before requesting again');
    end if;
    if (
      select count(*) from ch_internal.friends50
      where requested_by=u and updated_at>now()-interval '24 hours'
    )>=15 then
      raise exception 'Daily request limit reached';
    end if;
    insert into ch_internal.friends50(a,b,requested_by,state)
    values(lo,hi,u,'pending')
    on conflict(a,b) do update
      set requested_by=u,state='pending',updated_at=now();
  elsif p_action in ('accept','decline') then
    if friend_row.state is distinct from 'pending' or friend_row.requested_by=u then
      raise exception 'No incoming request';
    end if;
    update ch_internal.friends50
      set state=case when p_action='accept' then 'accepted' else 'declined' end,
          updated_at=now()
      where a=lo and b=hi;
  elsif p_action='remove' then
    if friend_row.state not in ('accepted','pending') or friend_row.state is null then
      raise exception 'No connection';
    end if;
    update ch_internal.friends50 set state='removed',updated_at=now() where a=lo and b=hi;
  else
    raise exception 'Unknown action';
  end if;

  return jsonb_build_object('ok',true);
end;
$function$;

commit;
