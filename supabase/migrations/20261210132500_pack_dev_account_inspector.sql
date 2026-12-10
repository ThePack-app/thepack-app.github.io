-- Explicitly projected, read-only diagnostics for an active developer owner session.
-- Do not return message/recording contents, contacts, hidden presence, endpoints,
-- authentication secrets, call signalling, or arbitrary audit details.
create or replace function public.pack_dev_account_inspector(
  p_account uuid default null, p_query text default null
)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $fn$
declare
  u uuid := auth.uid();
  sid text := auth.jwt()->>'session_id';
  owner_session uuid;
  checked timestamptz := now();
  needle text := left(lower(trim(coalesce(p_query,''))),80);
  result jsonb;
begin
  if sid ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    owner_session := sid::uuid;
  end if;
  if u is null or owner_session is null or not ch_internal.is_admin()
    or not exists (select 1 from ch_internal.pack_default_contact1403 o where o.owner_id=u)
    or not exists (select 1 from auth.sessions s where s.id=owner_session and s.user_id=u
                   and (s.not_after is null or s.not_after>checked))
  then
    raise exception 'Developer owner session required' using errcode='42501';
  end if;

  if p_account is null then
    select jsonb_build_object('accounts',coalesce(jsonb_agg(to_jsonb(q) order by q.username,q.id),'[]'::jsonb))
      into result
    from (
      select a.id,a.username,p.display_name,a.active
      from public.ch_accounts a left join public.ch_profiles p on p.id=a.id
      where needle='' or strpos(lower(a.username),needle)>0 or strpos(lower(coalesce(p.display_name,'')),needle)>0
      order by a.username,a.id limit 40
    ) q;
    return result;
  end if;

  select jsonb_build_object(
    'checked_at',checked,
    'account',jsonb_build_object(
      'id',a.id,'username',a.username,'display_name',p.display_name,'role',a.role,
      'active',a.active,'created_at',a.created_at,'owner_only_contacts',a.owner_only_contacts,
      'workspace_enabled',coalesce(f.enabled,true),
      'presence',case when not a.active then null when p.availability is distinct from 'invisible' then p.availability end,
      'last_seen',case when a.active and p.availability is distinct from 'invisible' then p.last_seen end
    ),
    'activity',(
      select jsonb_build_object(
        'sign_ins',count(*) filter (where e.event='login' and e.actor=a.id),
        'direct_sent',count(*) filter (where e.event='message_sent' and e.actor=a.id),
        'direct_received',count(*) filter (where e.event='message_sent' and e.recipient=a.id),
        'group_sent',count(*) filter (where e.event='group_message_sent' and e.actor=a.id),
        'calls_started',count(*) filter (where e.event='call_started' and e.actor=a.id),
        'calls_answered',count(*) filter (where e.event='call_answered' and e.actor=a.id),
        'push_accepted',count(*) filter (where e.event='push_accepted' and e.recipient=a.id),
        'push_failed_attempts',count(*) filter (where e.event='push_failed' and e.recipient=a.id),
        'push_skipped',count(*) filter (where e.event='push_skipped' and e.recipient=a.id))
      from public.pack_events e where e.created_at>checked-interval '24 hours'
        and (e.actor=a.id or e.recipient=a.id)
    ),
    'devices',(
      select jsonb_build_object('registered',count(*),'with_preview',count(*) filter(where d.preview_enabled),
        'last_registration',max(d.updated_at),'last_test',max(d.last_test_at))
      from public.ch_push_devices d where d.user_id=a.id
    ),
    'receipts',(
      select jsonb_build_object('issued',count(*),'displayed',count(*) filter(where r.displayed_at is not null),
        'last_display',max(r.displayed_at))
      from public.pack_push_receipts r where r.recipient=a.id and r.created_at>checked-interval '24 hours'
    ),
    'jobs',(
      select coalesce(jsonb_agg(to_jsonb(j) order by j.created_at desc),'[]'::jsonb)
      from (select q.kind,q.state,q.created_at,q.attempts from public.ch_push_jobs q
        where q.recipient=a.id and q.created_at>checked-interval '24 hours'
        order by q.created_at desc,q.id desc limit 20) j
    )
  ) into result
  from public.ch_accounts a
  left join public.ch_profiles p on p.id=a.id
  left join public.pack_features f on f.user_id=a.id
  where a.id=p_account;
  return result;
end
$fn$;
revoke all on function public.pack_dev_account_inspector(uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.pack_dev_account_inspector(uuid,text) to authenticated;
