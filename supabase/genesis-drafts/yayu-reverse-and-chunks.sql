-- Apply on the existing Pack database; no messages backfilled.
alter table ch_internal.pack_yayu_settings add column if not exists reverse_enabled boolean not null default false;

create or replace function ch_internal.pack_yayu_reverse_settings_rpc(p_enabled boolean default null)
returns boolean language plpgsql security definer set search_path to '' as $function$
declare u uuid:=auth.uid(); result boolean;
begin
 if u is null or not ch_internal.active() or not exists(select 1 from ch_internal.pack_default_contact1403 o join public.ch_accounts a on a.id=o.owner_id where o.owner_id=u and a.active and a.role='admin') then raise exception 'Owner access required' using errcode='42501'; end if;
 if p_enabled is not null then
   if p_enabled and not ch_internal.bond_allowed() then raise exception 'Bond access required' using errcode='42501'; end if;
   insert into ch_internal.pack_yayu_settings(owner_id,enabled,reverse_enabled) values(u,false,p_enabled) on conflict(owner_id) do update set reverse_enabled=excluded.reverse_enabled;
 end if;
 select reverse_enabled into result from ch_internal.pack_yayu_settings where owner_id=u;
 return coalesce(result,false);
end $function$;

create or replace function public.pack_yayu_reverse_settings(p_enabled boolean default null)
returns boolean language sql set search_path to '' as $function$
 select ch_internal.pack_yayu_reverse_settings_rpc(p_enabled)
$function$;

revoke all on function ch_internal.pack_yayu_reverse_settings_rpc(boolean) from public, anon;
revoke all on function public.pack_yayu_reverse_settings(boolean) from public, anon;
grant execute on function ch_internal.pack_yayu_reverse_settings_rpc(boolean) to authenticated;
grant execute on function public.pack_yayu_reverse_settings(boolean) to authenticated;

CREATE OR REPLACE FUNCTION ch_internal.pack_yayu_reply()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare prior_sub text; t timestamptz:=clock_timestamp();
 cue text; chunk_text text; combined text; chunks text[]; times timestamptz[]; previous_time timestamptz; i integer; reply_text text;
begin
 if pg_trigger_depth()<>1 or new.sender=new.recipient or auth.uid() is distinct from new.sender or new.removed or new.attachment_path is not null or new.ttl_seconds is not null or new.expires_at is not null then return new; end if;
 -- Whole cues, or only suffix fragments that can complete a supported cue.
 if coalesce(new.body ~* '^[[:space:]]*n[[:blank:]_-]{0,3}u[[:blank:]_-]{0,3}h[[:blank:]_-]{0,3}u[.!?]*[[:space:]]*$',false) then cue:='nuhu';
 elsif coalesce(new.body ~* '^[[:space:]]*y[[:blank:]_-]{0,3}a[[:blank:]_-]{0,3}[yh][[:blank:]_-]{0,3}u[.!?]*[[:space:]]*$',false) then cue:='yayu';
 else
   chunk_text:=lower(regexp_replace(new.body,'^[[:space:]]+|[[:space:]]+$','','g'));
   if chunk_text is null or chunk_text not in ('u','hu','uhu','yu','ayu','ahu') then return new; end if;
 end if;
 if not exists(select 1 from ch_internal.pack_default_contact1403 o join public.ch_accounts a on a.id=o.owner_id where o.owner_id=new.recipient and a.active and a.role='admin') or not exists(select 1 from public.ch_accounts a where a.id=new.sender and a.active) or not ch_internal.aurora141_allowed(new.sender) or not ch_internal.aurora141_allowed(new.recipient) or not ch_internal.pair_allowed(new.sender,new.recipient) or (select count(*) from public.pack_bond_members)<>2 or not exists(select 1 from public.pack_bond_members where user_id=new.sender) or not exists(select 1 from public.pack_bond_members where user_id=new.recipient) or exists(select 1 from public.pack_features where user_id in(new.sender,new.recipient) and not enabled) then return new; end if;
 begin
 if cue is null then
   if not exists(select 1 from ch_internal.pack_yayu_settings where owner_id=new.recipient and (enabled or reverse_enabled)) then return new; end if;
   if new.created_at is null or new.created_at < t-interval '30 seconds' or new.created_at > t+interval '5 seconds' then return new; end if;
   -- Refuse ambiguous ordering instead of guessing based on random UUIDs.
   if exists(select 1 from public.ch_messages
     where created_at=new.created_at and id<>new.id
       and ((sender=new.sender and recipient=new.recipient) or (sender=new.recipient and recipient=new.sender)))
   then return new; end if;
   -- Only read the newest rows in this exact DM. The fourth row is used
   -- solely to detect a timing tie with the third predecessor.
   with nearest as (
     (select id,sender,body,created_at,removed,attachment_path,ttl_seconds,expires_at
      from public.ch_messages where sender=new.sender and recipient=new.recipient
        and created_at >= new.created_at-interval '30 seconds' and created_at < new.created_at
      order by created_at desc,id desc limit 4)
     union all
     (select id,sender,body,created_at,removed,attachment_path,ttl_seconds,expires_at
      from public.ch_messages where sender=new.recipient and recipient=new.sender
        and created_at >= new.created_at-interval '30 seconds' and created_at < new.created_at
      order by created_at desc,id desc limit 4)
   ), recent as (
     select * from nearest order by created_at desc,id desc limit 4
   )
   select array_agg(case when sender=new.sender and removed is false and attachment_path is null
     and ttl_seconds is null and expires_at is null
     and body ~* '^[[:space:]]*[a-z]{1,3}[[:space:]]*$'
     then lower(regexp_replace(body,'^[[:space:]]+|[[:space:]]+$','','g')) end order by created_at desc,id desc),
     array_agg(created_at order by created_at desc,id desc)
   into chunks,times from recent;
   combined:=chunk_text;
   previous_time:=new.created_at;
   for i in 1..least(3,coalesce(cardinality(chunks),0)) loop
     exit when chunks[i] is null or times[i]>=previous_time or times[i]=times[i+1];
     combined:=chunks[i]||combined;
     if combined in ('nuhu','yayu','yahu') then cue:=combined; exit; end if;
     exit when combined not in ('u','hu','uhu','yu','ayu','ahu');
     previous_time:=times[i];
   end loop;
   if cue is null then return new; end if;
 end if;
 reply_text:=case when cue='nuhu' then 'Yayu' else 'Nuhu' end;
   update ch_internal.pack_yayu_settings set last_reply_at=t where owner_id=new.recipient and (case when cue='nuhu' then enabled else reverse_enabled end) and (last_reply_at is null or last_reply_at<=t-interval '5 seconds');
   if not found then return new; end if;
   if exists(select 1 from public.ch_messages where sender=new.recipient and recipient=new.sender and reply_to=new.id) then return new; end if;
   prior_sub:=current_setting('request.jwt.claim.sub',true);
   perform set_config('request.jwt.claim.sub',new.recipient::text,true);
   insert into public.ch_messages(sender,recipient,body,reply_to,silent) values(new.recipient,new.sender,reply_text,new.id,true);
   perform set_config('request.jwt.claim.sub',coalesce(prior_sub,''),true);
   insert into public.pack_yayu_receipts(source_id,owner_id,partner_id) values(new.id,new.recipient,new.sender);
 exception when others then
   -- The subtransaction restores the claim and cooldown on failure. Never block the incoming chat.
   raise log 'Pack Yayu reply skipped: %',SQLSTATE;
 end;
 return new;
end $function$;

-- Both automated reply directions must consume the existing auto-reply limit.
CREATE OR REPLACE FUNCTION ch_internal.velocity_write_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); f text;
begin
 if u is null then return new; end if;
 if tg_table_name in ('ch_messages','ch_group_messages') then
   if new.sender is distinct from u then raise exception 'Invalid message sender' using errcode='42501';end if;
   f:='messages';
   if tg_table_name='ch_messages' and pg_trigger_depth()>1 then
     if new.body in ('Yayu','Nuhu') and new.silent and new.reply_to is not null then perform ch_internal.velocity_consume(u,'auto_reply');end if;
   end if;
 elsif tg_table_name='ch_calls' then
   if new.caller is distinct from u then raise exception 'Invalid caller' using errcode='42501';end if;
   f:='calls';
 elsif tg_table_name='friends50' then
   if new.state<>'pending' or new.requested_by is distinct from u then return new;end if;
   if tg_op='UPDATE' then if old.state='pending' and old.requested_by=new.requested_by then return new;end if;end if;
   f:='friend_requests';
 elsif tg_table_name='ch_profiles' then
   if new.id is distinct from u then return new;end if;
   if (new.display_name,new.avatar_path,new.availability) is not distinct from (old.display_name,old.avatar_path,old.availability) then return new;end if;
   f:='profile_changes';
 elsif tg_table_name='ch_typing' then
   if new.sender is distinct from u then raise exception 'Invalid typing sender' using errcode='42501';end if;
   f:='typing';
 else raise exception 'Unexpected rate guard table';
 end if;
 perform ch_internal.velocity_consume(u,f);
 return new;
end; $function$;
