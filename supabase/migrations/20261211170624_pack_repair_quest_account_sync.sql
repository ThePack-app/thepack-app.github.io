begin;
create table ch_internal.repair_quest_logs (
  owner_id uuid primary key references public.ch_accounts(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  quests jsonb not null default '[]'::jsonb check (jsonb_typeof(quests) = 'array'),
  modified_at timestamptz not null default clock_timestamp()
);
alter table ch_internal.repair_quest_logs enable row level security;
revoke all on table ch_internal.repair_quest_logs from public, anon, authenticated;

create function ch_internal.repair_quests(p_account uuid,p_action text,p_revision integer,p_quests jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  sid uuid := nullif(auth.jwt()->>'session_id','')::uuid;
  log ch_internal.repair_quest_logs%rowtype;
begin
  if actor is null or p_account is distinct from actor or not coalesce(ch_internal.active(),false)
     or not exists(select 1 from auth.sessions s where s.id=sid and s.user_id=actor and (s.not_after is null or s.not_after>now())) then
    return jsonb_build_object('ok',false,'reason','sign_in');
  end if;
  if p_action='enable' then
    insert into ch_internal.repair_quest_logs(owner_id) values(actor) on conflict(owner_id) do nothing;
  elsif p_action='save' then
    if p_revision is null or p_revision<0 or p_revision>=2147483647
       or p_quests is null or jsonb_typeof(p_quests)<>'array' then
       return jsonb_build_object('ok',false,'reason','invalid');
    end if;
    if jsonb_array_length(p_quests)>180 or octet_length(p_quests::text)>245760 then
       return jsonb_build_object('ok',false,'reason','limit');
    end if;
    if exists(select 1 from jsonb_array_elements(p_quests) item(q) where
       jsonb_typeof(q) is distinct from 'object' or
       jsonb_typeof(q->'id') is distinct from 'string' or
       (q->>'id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or
       jsonb_typeof(q->'updated') is distinct from 'number' or
       (q->>'updated') !~ '^[0-9]{1,15}$' or
       jsonb_typeof(q->'subject') is distinct from 'string' or char_length(btrim(q->>'subject')) not between 1 and 100 or
       jsonb_typeof(q->'bt') is distinct from 'string' or char_length(q->>'bt')>40 or
       jsonb_typeof(q->'sn') is distinct from 'string' or char_length(q->>'sn')>64 or
       jsonb_typeof(q->'ticket') is distinct from 'string' or char_length(q->>'ticket')>40 or
       jsonb_typeof(q->'diag') is distinct from 'string' or char_length(q->>'diag')>1600 or
       jsonb_typeof(q->'next') is distinct from 'string' or char_length(q->>'next')>180 or
       jsonb_typeof(q->'state') is distinct from 'string' or (q->>'state') not in ('open','working','waiting','done'))
       or (select count(distinct q->>'id') from jsonb_array_elements(p_quests) item(q))<>jsonb_array_length(p_quests) then
       return jsonb_build_object('ok',false,'reason','invalid');
    end if;
    update ch_internal.repair_quest_logs r
      set quests=p_quests,revision=r.revision+1,modified_at=clock_timestamp()
      where r.owner_id=actor and r.revision=p_revision returning r.* into log;
    if not found then return jsonb_build_object('ok',false,'reason','conflict'); end if;
    return jsonb_build_object('ok',true,'enabled',true,'revision',log.revision,'quests',log.quests);
  elsif p_action is distinct from 'list' then
    return jsonb_build_object('ok',false,'reason','invalid');
  end if;

  select r.* into log from ch_internal.repair_quest_logs r where r.owner_id=actor;
  if not found then return jsonb_build_object('ok',true,'enabled',false); end if;
  return jsonb_build_object('ok',true,'enabled',true,'revision',log.revision,'quests',log.quests);
end;
$$;
create function public.pack_repair_quests(p_account uuid,p_action text,p_revision integer default null,p_quests jsonb default null)
returns jsonb language sql security invoker set search_path='' as $$
  select ch_internal.repair_quests(p_account,p_action,p_revision,p_quests)
$$;
revoke all on function ch_internal.repair_quests(uuid,text,integer,jsonb), public.pack_repair_quests(uuid,text,integer,jsonb) from public,anon,authenticated;
grant execute on function ch_internal.repair_quests(uuid,text,integer,jsonb), public.pack_repair_quests(uuid,text,integer,jsonb) to authenticated;
commit;
