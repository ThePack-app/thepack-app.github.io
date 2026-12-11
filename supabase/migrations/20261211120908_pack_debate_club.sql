-- Private official Debate Club entry point; its messages and roster use existing group RLS.
create table ch_internal.debate_club (
  singleton boolean primary key default true check (singleton),
  group_id uuid not null unique references public.ch_groups(id) on delete cascade
);
alter table ch_internal.debate_club enable row level security;
revoke all on ch_internal.debate_club from public, anon, authenticated;

create function ch_internal.debate_club_entry(p_account uuid,p_create boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid(); g uuid; sid uuid := nullif(auth.jwt()->>'session_id','')::uuid;
begin
  if actor is null or p_account is distinct from actor or not ch_internal.active()
     or not exists(select from auth.sessions where id=sid and user_id=actor and (not_after is null or not_after>now())) then
    return '{"state":"sign_in"}'::jsonb;
  end if;
  if p_create is true then
    if not ch_internal.is_admin() then return '{"state":"invite_required"}'::jsonb; end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pack:official-debate-club',0));
  end if;
  select group_id into g from ch_internal.debate_club where singleton;
  if g is null and p_create is true then
    -- The normal group trigger adds the creator as its only initial member.
    insert into public.ch_groups(owner_id,name,description,icon)
      values(actor,'Debate Club','Private space for team chat, practice and tournament planning.','🎙️')
      returning id into g;
    if not ch_internal.member(g) then raise exception 'Could not set up group membership'; end if;
    insert into ch_internal.debate_club(group_id) values(g);
  end if;
  if g is null and ch_internal.is_admin() then return '{"state":"setup"}'::jsonb; end if;
  if g is not null and ch_internal.member(g) then
    return jsonb_build_object('state','member','room',g,'manage',ch_internal.owner(g));
  end if;
  return '{"state":"invite_required"}'::jsonb;
end;
$$;
create function public.pack_debate_club(p_account uuid,p_create boolean default false)
returns jsonb language sql set search_path='' as $$
  select ch_internal.debate_club_entry(p_account,p_create)
$$;
revoke all on function ch_internal.debate_club_entry(uuid,boolean),public.pack_debate_club(uuid,boolean) from public,anon,authenticated;
grant execute on function ch_internal.debate_club_entry(uuid,boolean),public.pack_debate_club(uuid,boolean) to authenticated;
