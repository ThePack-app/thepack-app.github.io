begin;
create table ch_internal.belmont_board_cards(
 id uuid primary key,
 group_id uuid not null references ch_internal.debate_club(group_id) on delete cascade,
 created_by uuid references public.ch_accounts(id) on delete set null,
 title text not null check(char_length(title) between 1 and 100),
 body text not null check(char_length(body)<=1500),
 lane text not null check(lane in ('ideas','working','ready')),
 revision integer not null default 1 check(revision>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 archived_at timestamptz
);
create index belmont_board_active on ch_internal.belmont_board_cards(group_id,updated_at desc,id)
 where archived_at is null;
create index belmont_board_recent_creator on ch_internal.belmont_board_cards(group_id,created_by,created_at);
alter table ch_internal.belmont_board_cards enable row level security;
revoke all on ch_internal.belmont_board_cards from public,anon,authenticated;

create function ch_internal.belmont_board(p_action text,p_id uuid,p_revision integer,p_title text,p_body text,p_lane text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 actor uuid:=auth.uid();
 access jsonb:=ch_internal.debate_club_entry(actor,false);
 room uuid;
 moderator boolean;
 changed integer;
 cards jsonb;
 current_cards integer;
begin
 if access->>'state' is distinct from 'member' then return jsonb_build_object('ok',false,'reason','access'); end if;
 room:=(access->>'room')::uuid;
 moderator:=coalesce((access->>'manage')::boolean,false) or exists
 (select 1 from ch_internal.belmont_coaches c where c.group_id=room and c.user_id=actor);
 if p_action is null or p_action not in ('list','create','edit','archive') then return jsonb_build_object('ok',false,'reason','invalid'); end if;
 if p_action in ('create','edit') and (
   p_id is null or coalesce(char_length(btrim(p_title)),0) not between 1 and 100 or p_body is null or char_length(p_body)>1500
   or p_lane is null or p_lane not in ('ideas','working','ready')
 ) then return jsonb_build_object('ok',false,'reason','invalid'); end if;
 if p_action='create' then
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pack:belmont-board:'||room::text,0));
  if not exists(select 1 from ch_internal.belmont_board_cards c where c.group_id=room and c.id=p_id
    and c.created_by=actor and c.archived_at is null and c.title=btrim(p_title) and c.body=btrim(p_body) and c.lane=p_lane) then
   select count(*) into current_cards from ch_internal.belmont_board_cards c where c.group_id=room and c.archived_at is null;
   if current_cards>=90 then return jsonb_build_object('ok',false,'reason','full'); end if;
   if (select count(*) from ch_internal.belmont_board_cards c where c.group_id=room and c.created_by=actor and c.created_at>now()-interval '30 minutes')>=15
   then return jsonb_build_object('ok',false,'reason','rate'); end if;
   insert into ch_internal.belmont_board_cards(id,group_id,created_by,title,body,lane)
   values(p_id,room,actor,btrim(p_title),btrim(p_body),p_lane) on conflict (id) do nothing;
   if not found then return jsonb_build_object('ok',false,'reason','conflict'); end if;
  end if;
 elsif p_action in ('edit','archive') then
  if p_id is null or p_revision is null or p_revision<1 or p_revision>=2147483647
    then return jsonb_build_object('ok',false,'reason','invalid'); end if;
  if p_action='edit' then
   update ch_internal.belmont_board_cards c
    set title=btrim(p_title),body=btrim(p_body),lane=p_lane,revision=c.revision+1,updated_at=clock_timestamp()
    where c.group_id=room and c.id=p_id and c.revision=p_revision and c.archived_at is null;
  else
   update ch_internal.belmont_board_cards c
    set archived_at=clock_timestamp(),revision=c.revision+1,updated_at=clock_timestamp()
    where c.group_id=room and c.id=p_id and c.revision=p_revision and c.archived_at is null and (moderator or c.created_by=actor);
  end if;
  get diagnostics changed = row_count;
  if changed=0 then return jsonb_build_object('ok',false,'reason','conflict'); end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'body',c.body,'lane',c.lane,
     'revision',c.revision,'can_archive',moderator or coalesce(c.created_by=actor,false))
   order by c.updated_at desc,c.id),'[]'::jsonb)
 into cards from ch_internal.belmont_board_cards c where c.group_id=room and c.archived_at is null;
 return jsonb_build_object('ok',true,'cards',cards);
end
$fn$;
create function public.pack_belmont_board(
 p_action text default 'list',p_id uuid default null,p_revision integer default null,
 p_title text default null,p_body text default null,p_lane text default null
) returns jsonb language sql security invoker set search_path='' as $fn$
 select ch_internal.belmont_board(p_action,p_id,p_revision,p_title,p_body,p_lane)
$fn$;
revoke all on function ch_internal.belmont_board(text,uuid,integer,text,text,text),
 public.pack_belmont_board(text,uuid,integer,text,text,text) from public,anon,authenticated;
grant execute on function ch_internal.belmont_board(text,uuid,integer,text,text,text),
 public.pack_belmont_board(text,uuid,integer,text,text,text) to authenticated;
commit;
