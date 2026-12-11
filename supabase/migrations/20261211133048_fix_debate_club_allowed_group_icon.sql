CREATE OR REPLACE FUNCTION ch_internal.debate_club_entry(p_account uuid, p_create boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      values(actor,'Debate Club','Private space for team chat, practice and tournament planning.','💬')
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
$function$;
