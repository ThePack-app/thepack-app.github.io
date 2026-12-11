begin;
create table ch_internal.belmont_coaches (
  group_id uuid not null references ch_internal.debate_club(group_id) on delete cascade,
  user_id uuid not null,
  primary key (group_id,user_id),
  foreign key (group_id,user_id) references public.ch_group_members(group_id,user_id) on delete cascade
);
create table ch_internal.belmont_workspace (
  group_id uuid primary key references ch_internal.debate_club(group_id) on delete cascade,
  subtitle text not null check (char_length(subtitle) between 1 and 80),
  announcement text not null check (char_length(announcement)<=500),
  practice text not null check (char_length(practice)<=1000),
  palette text not null check (palette in ('navy','red')),
  revision integer not null check (revision>0)
);
alter table ch_internal.belmont_coaches enable row level security;
alter table ch_internal.belmont_workspace enable row level security;
revoke all on ch_internal.belmont_coaches,ch_internal.belmont_workspace from public,anon,authenticated;

create function ch_internal.belmont_workspace_settings(
  p_action text, p_revision integer, p_subtitle text, p_announcement text, p_practice text, p_palette text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  entry jsonb := ch_internal.debate_club_entry(actor,false);
  room uuid;
  allowed boolean;
  saved ch_internal.belmont_workspace%rowtype;
begin
  if entry->>'state' is distinct from 'member' then return jsonb_build_object('ok',false,'reason','access'); end if;
  room := (entry->>'room')::uuid;
  allowed := coalesce((entry->>'manage')::boolean,false) or
    exists(select 1 from ch_internal.belmont_coaches as c where c.group_id=room and c.user_id=actor);
  if p_action='save' then
    if not allowed then return jsonb_build_object('ok',false,'reason','access'); end if;
    if p_revision is null or p_revision<0 or p_revision>=2147483647 or
       coalesce(char_length(btrim(p_subtitle)),0) not between 1 and 80 or
       p_announcement is null or char_length(p_announcement)>500 or
       p_practice is null or char_length(p_practice)>1000 or p_palette is null or p_palette not in ('navy','red') then
      return jsonb_build_object('ok',false,'reason','invalid');
    end if;
    if p_revision=0 then
      insert into ch_internal.belmont_workspace(group_id,subtitle,announcement,practice,palette,revision)
      values(room,btrim(p_subtitle),btrim(p_announcement),btrim(p_practice),p_palette,1)
      on conflict (group_id) do nothing returning * into saved;
    else
      update ch_internal.belmont_workspace as w set subtitle=btrim(p_subtitle),announcement=btrim(p_announcement),
        practice=btrim(p_practice),palette=p_palette,revision=w.revision+1
      where w.group_id=room and w.revision=p_revision returning * into saved;
    end if;
    if not found then return jsonb_build_object('ok',false,'reason','conflict'); end if;
  elsif p_action='read' then
    select * into saved from ch_internal.belmont_workspace w where w.group_id=room;
  else
    return jsonb_build_object('ok',false,'reason','invalid');
  end if;
  return jsonb_build_object('ok',true,'can_edit',allowed,'revision',coalesce(saved.revision,0),
    'subtitle',coalesce(saved.subtitle,'Public Forum'), 'announcement',coalesce(saved.announcement,''),
    'practice',coalesce(saved.practice,''), 'palette',coalesce(saved.palette,'navy'));
end; $$;
create function public.pack_belmont_workspace(
  p_action text default 'read', p_revision integer default null, p_subtitle text default null,
  p_announcement text default null, p_practice text default null, p_palette text default null
) returns jsonb language sql security invoker set search_path='' as $$
  select ch_internal.belmont_workspace_settings(p_action,p_revision,p_subtitle,p_announcement,p_practice,p_palette)
$$;
revoke all on function public.pack_belmont_workspace(text,integer,text,text,text,text),
 ch_internal.belmont_workspace_settings(text,integer,text,text,text,text) from public,anon,authenticated;
grant execute on function public.pack_belmont_workspace(text,integer,text,text,text,text),
 ch_internal.belmont_workspace_settings(text,integer,text,text,text,text) to authenticated;
commit;
