-- Requires the group-call-aware Edge function and browser service worker.
begin;
alter table public.ch_push_jobs add constraint ch_push_jobs_kind_group_call_check
  check (kind in ('message','group','call','missed','feed','survey',
    'maintenance_down','maintenance_up','announcement','group_call')) not valid;
alter table public.ch_push_jobs validate constraint ch_push_jobs_kind_group_call_check;
alter table public.ch_push_jobs drop constraint ch_push_jobs_kind_check;
alter table public.ch_push_jobs rename constraint ch_push_jobs_kind_group_call_check to ch_push_jobs_kind_check;

-- Used only by the push service, to check a ring again just before delivery.
create function public.pack_gc49_push_delivery(p_room uuid,p_recipient uuid,p_sender uuid)
returns jsonb language sql stable security definer set search_path=''
as $f$
select jsonb_build_object(
 'group_id',r.group_id,'group_name',g.name,'video',r.video,
 'belmont',exists(select 1 from ch_internal.debate_club b where b.group_id=r.group_id),
 'expires_at',r.created_at+interval '50 seconds')
from ch_internal.gc49_rooms r
join public.ch_groups g on g.id=r.group_id
join public.ch_group_members recipient on recipient.group_id=r.group_id and recipient.user_id=p_recipient
join public.ch_group_members sender on sender.group_id=r.group_id and sender.user_id=p_sender
join public.ch_accounts a on a.id=p_recipient and a.active
join public.ch_accounts b on b.id=p_sender and b.active
join public.ch_profiles p on p.id=p_recipient and p.availability is distinct from 'busy'
where r.id=p_room and p_sender<>p_recipient and not recipient.muted
 and exists(select 1 from ch_internal.debate_club b where b.group_id=r.group_id)
 and recipient.joined_at<=r.created_at and r.created_at>now()-interval '50 seconds'
 and exists(select 1 from ch_internal.gc49_members m where m.room=r.id and m.user_id=p_sender and m.seen>now()-interval '35 seconds')
 and not exists(select 1 from ch_internal.gc49_members m where m.room=r.id and m.user_id=p_recipient and m.seen>now()-interval '35 seconds')
 and not exists(select 1 from ch_internal.gc49_members m join public.ch_hidden_pairs h
   on h.user_a=least(p_recipient,m.user_id) and h.user_b=greatest(p_recipient,m.user_id)
   where m.room=r.id and m.seen>now()-interval '35 seconds')
 and (select count(*) from ch_internal.gc49_members m join public.ch_group_members x on x.group_id=r.group_id and x.user_id=m.user_id
      join public.ch_accounts z on z.id=m.user_id and z.active where m.room=r.id and m.seen>now()-interval '35 seconds')<4
$f$;
revoke all on function public.pack_gc49_push_delivery(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.pack_gc49_push_delivery(uuid,uuid,uuid) to service_role;

create function ch_internal.gc49_push_ring()
returns trigger language plpgsql security definer set search_path=''
as $f$
declare r ch_internal.gc49_rooms; queued integer;
begin
 if auth.uid() is distinct from new.user_id then return new; end if;
 select * into r from ch_internal.gc49_rooms q where q.id=new.room and q.created_at>now()-interval '5 seconds';
 if not found or (select count(*) from ch_internal.gc49_members m where m.room=r.id)<>1 then return new; end if;
 if not exists(select 1 from ch_internal.debate_club b where b.group_id=r.group_id) then return new; end if;
 insert into public.ch_push_jobs(kind,source_id,recipient,sender)
  select 'group_call',r.id,x.user_id,new.user_id
  from public.ch_group_members x
  where x.group_id=r.group_id and x.user_id<>new.user_id and not x.muted
    and exists(select 1 from public.ch_push_devices d where d.user_id=x.user_id)
    and public.pack_gc49_push_delivery(r.id,x.user_id,new.user_id) is not null
  on conflict (kind,source_id,recipient) do nothing;
 get diagnostics queued = row_count;
 if queued>0 then
  begin perform ch_internal.push_dispatch(); exception when others then null; end;
 end if;
 return new;
exception when others then
 raise warning 'Pack group-call push queue failed: %', SQLSTATE;
 return new; -- Optional notification failure must never block joining a call.
end
$f$;
revoke all on function ch_internal.gc49_push_ring() from public,anon,authenticated;
create trigger pack_gc49_push_ring after insert on ch_internal.gc49_members
 for each row execute function ch_internal.gc49_push_ring();
commit;
