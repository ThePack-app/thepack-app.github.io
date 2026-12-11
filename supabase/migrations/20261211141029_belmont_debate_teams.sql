
-- Existing Belmont Club membership, active account, and valid auth session are required.
-- Two seats are tied to the existing group roster; a removed member's pair disappears atomically.
create table ch_internal.belmont_debate_pairs (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references ch_internal.debate_club(group_id) on delete cascade,
  inviter uuid not null,
  invitee uuid not null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  check (inviter <> invitee),
  foreign key (group_id, inviter) references public.ch_group_members(group_id, user_id) on delete cascade,
  foreign key (group_id, invitee) references public.ch_group_members(group_id, user_id) on delete cascade,
  unique (group_id, inviter),
  unique (group_id, invitee)
);
create table ch_internal.belmont_debate_pair_invites (
  group_id uuid not null references ch_internal.debate_club(group_id) on delete cascade,
  inviter uuid not null,
  invitee uuid not null,
  sent_at timestamptz not null default now(),
  check (inviter <> invitee),
  primary key (group_id, inviter, invitee),
  foreign key (group_id, inviter) references public.ch_group_members(group_id, user_id) on delete cascade,
  foreign key (group_id, invitee) references public.ch_group_members(group_id, user_id) on delete cascade
);
create index belmont_debate_pair_invites_recipient
  on ch_internal.belmont_debate_pair_invites(group_id, invitee);
alter table ch_internal.belmont_debate_pairs enable row level security;
alter table ch_internal.belmont_debate_pair_invites enable row level security;
revoke all on ch_internal.belmont_debate_pairs, ch_internal.belmont_debate_pair_invites from public, anon, authenticated;

create function ch_internal.belmont_debate_unblocked(p_a uuid,p_b uuid)
returns boolean language sql stable set search_path='' as $fn$
  select not exists (
    select 1 from public.ch_hidden_pairs h
    where h.user_a=least(p_a,p_b) and h.user_b=greatest(p_a,p_b)
  )
$fn$;

create function ch_internal.belmont_debate_can_pair(p_a uuid,p_b uuid)
returns boolean language sql stable set search_path='' as $fn$
  select p_a<>p_b and ch_internal.belmont_debate_unblocked(p_a,p_b)
    and exists(select 1 from public.ch_accounts a where a.id=p_a and a.active)
    and exists(select 1 from public.ch_accounts a where a.id=p_b and a.active)
    and (
      not exists(select 1 from public.ch_accounts a where a.id in(p_a,p_b) and a.role='member' and a.owner_only_contacts)
      or exists(select 1 from ch_internal.pack_default_contact1403 c where c.owner_id in(p_a,p_b))
    )
$fn$;

create function ch_internal.belmont_debate_teams(
  p_account uuid, p_action text, p_other uuid, p_pair uuid
) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
  actor uuid := auth.uid();
  access jsonb; room_id uuid;
  current_pair ch_internal.belmont_debate_pairs%rowtype;
  roster jsonb; pairing jsonb; target_username text; contact_result jsonb;
begin
  if actor is null or actor is distinct from p_account then
    return '{"ok":false,"error":"not_allowed"}';
  end if;
  access := ch_internal.debate_club_entry(actor,false);
  if (access->>'state') is distinct from 'member' then
    return '{"ok":false,"error":"not_allowed"}';
  end if;
  room_id := (access->>'room')::uuid;

  if p_action is null or p_action not in ('state','invite','accept','decline','cancel','leave','contact')
     or (p_action in ('invite','contact') and (p_other is null or p_other=actor or p_pair is not null))
     or (p_action in ('accept','decline','cancel','leave') and (p_pair is null or p_other is not null))
     or (p_action='state' and (p_other is not null or p_pair is not null)) then
    return '{"ok":false,"error":"invalid"}';
  end if;

  if p_action='contact' then
    -- Resolve the exact existing username inside the database, never in the roster/API.
    -- Lock its row and membership while handing off to the unchanged Pack friend-request flow.
    select a.username into target_username from public.ch_group_members m
    join public.ch_accounts a on a.id=m.user_id and a.active
    where m.group_id=room_id and m.user_id=p_other and ch_internal.belmont_debate_unblocked(actor,p_other)
    for share of a, m;
    if target_username is null then return '{"ok":false,"error":"unavailable"}'; end if;
    begin
      contact_result:=ch_internal.friend50('request',target_username,null);
    exception when raise_exception then
      if sqlerrm='Daily request limit reached' then return '{"ok":false,"error":"cooldown"}'; end if;
      return '{"ok":false,"error":"unavailable"}';
    end;
    if (contact_result->>'ok') is distinct from 'true' then
      if contact_result->>'error'='Wait before requesting again' then return '{"ok":false,"error":"cooldown"}'; end if;
      return '{"ok":false,"error":"unavailable"}';
    end if;
  elsif p_action<>'state' then
    -- All pair writes serialize by club. The private table has no client write grants.
    -- Combined with the cross-seat lookup, an account can occupy at most one pair.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pack:belmont-debate-pairs:'||room_id::text,0));
    if (ch_internal.debate_club_entry(actor,false)->>'room') is distinct from room_id::text then
      return '{"ok":false,"error":"not_allowed"}';
    end if;
    -- Purge expired requests or pairs that no longer satisfy active/block settings.
    delete from ch_internal.belmont_debate_pairs p where p.group_id=room_id and (
      (p.accepted_at is null and p.created_at <= now()-interval '72 hours')
      or not ch_internal.belmont_debate_can_pair(p.inviter,p.invitee)
    );
    delete from ch_internal.belmont_debate_pair_invites i
      where i.group_id=room_id and i.sent_at <= now()-interval '24 hours';

    if p_action='invite' then
      if not ch_internal.belmont_debate_can_pair(actor,p_other)
         or not exists(select 1 from public.ch_group_members m where m.group_id=room_id and m.user_id=p_other) then
        return '{"ok":false,"error":"unavailable"}';
      end if;
      if exists(select 1 from ch_internal.belmont_debate_pairs p where p.group_id=room_id
                  and (p.inviter in(actor,p_other) or p.invitee in(actor,p_other))) then
        return '{"ok":false,"error":"busy"}';
      end if;
      if exists(select 1 from ch_internal.belmont_debate_pair_invites i
           where i.group_id=room_id and i.inviter=actor and i.invitee=p_other and i.sent_at>now()-interval '12 hours')
         or (select count(*) from ch_internal.belmont_debate_pair_invites i where i.group_id=room_id and i.inviter=actor)>=8 then
        return '{"ok":false,"error":"cooldown"}';
      end if;
      begin
        insert into ch_internal.belmont_debate_pairs(group_id,inviter,invitee) values(room_id,actor,p_other);
        insert into ch_internal.belmont_debate_pair_invites(group_id,inviter,invitee)
           values(room_id,actor,p_other)
           on conflict(group_id,inviter,invitee) do update set sent_at=now();
      exception when foreign_key_violation then
        return '{"ok":false,"error":"unavailable"}';
      end;
    else
      select p.* into current_pair from ch_internal.belmont_debate_pairs p
      where p.group_id=room_id and p.id=p_pair and actor in(p.inviter,p.invitee);
      if not found
         or (p_action in ('accept','decline') and (current_pair.invitee<>actor or current_pair.accepted_at is not null))
         or (p_action='cancel' and (current_pair.inviter<>actor or current_pair.accepted_at is not null))
         or (p_action='leave' and current_pair.accepted_at is null) then
        return '{"ok":false,"error":"stale"}';
      end if;
      if p_action='accept' then
        update ch_internal.belmont_debate_pairs p set accepted_at=now() where p.id=current_pair.id;
      else
        delete from ch_internal.belmont_debate_pairs p where p.id=current_pair.id;
      end if;
    end if;
  end if;

  select jsonb_build_object('id',p.id,'status',case when p.accepted_at is null then 'pending' else 'active' end,
            'inviter',p.inviter,'invitee',p.invitee) into pairing
  from ch_internal.belmont_debate_pairs p
  where p.group_id=room_id and actor in(p.inviter,p.invitee)
    and (p.accepted_at is not null or p.created_at>now()-interval '72 hours')
    and ch_internal.belmont_debate_can_pair(p.inviter,p.invitee);

  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'display_name',r.display_name,
            'contact',r.contact,'can_pair',r.can_pair) order by lower(r.display_name),r.id),'[]'::jsonb)
  into roster
  from (
    select a.id,
      case when exists(
        select 1 from ch_internal.pack_support_members151 s
        join ch_internal.pack_default_contact1403 d on d.owner_id=a.id
        where s.member_id=actor and s.personalized_at is null
      ) then 'Pack Support' else left(coalesce(nullif(btrim(profile.display_name),''),'Belmont member'),80) end display_name,
      case
        when f.state='accepted' then 'accepted'
        when not ch_internal.belmont_debate_can_pair(actor,a.id) then 'unavailable'
        when f.state='pending' and f.requested_by=actor then 'outgoing'
        when f.state='pending' then 'incoming'
        else 'available'
      end contact,
      pairing is null and ch_internal.belmont_debate_can_pair(actor,a.id)
        and not exists (
          select 1 from ch_internal.belmont_debate_pairs b where b.group_id=room_id and a.id in(b.inviter,b.invitee)
            and (b.accepted_at is not null or b.created_at>now()-interval '72 hours')
            and ch_internal.belmont_debate_can_pair(b.inviter,b.invitee)
        ) can_pair
    from public.ch_group_members m
    join public.ch_accounts a on a.id=m.user_id and a.active
    join public.ch_profiles profile on profile.id=m.user_id
    left join ch_internal.friends50 f on f.a=least(actor,a.id) and f.b=greatest(actor,a.id)
    where m.group_id=room_id and m.user_id<>actor and ch_internal.belmont_debate_unblocked(actor,a.id)
  ) r;
  return jsonb_build_object('ok',true,'members',roster,'pair',pairing);
end
$fn$;

create function public.pack_belmont_teams(
  p_account uuid, p_action text default 'state', p_other uuid default null, p_pair uuid default null
) returns jsonb language sql set search_path='' as $fn$
  select ch_internal.belmont_debate_teams(p_account,p_action,p_other,p_pair)
$fn$;

revoke all on function ch_internal.belmont_debate_unblocked(uuid,uuid),
  ch_internal.belmont_debate_can_pair(uuid,uuid),
  ch_internal.belmont_debate_teams(uuid,text,uuid,uuid),
  public.pack_belmont_teams(uuid,text,uuid,uuid) from public,anon,authenticated;
grant execute on function ch_internal.belmont_debate_teams(uuid,text,uuid,uuid),
  public.pack_belmont_teams(uuid,text,uuid,uuid) to authenticated;

