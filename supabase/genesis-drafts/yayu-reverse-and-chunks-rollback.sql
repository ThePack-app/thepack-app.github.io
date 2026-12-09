-- Restore the prior trigger; keep the dormant preference to avoid destroying it.
CREATE OR REPLACE FUNCTION ch_internal.pack_yayu_reply()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare prior_sub text; t timestamptz:=clock_timestamp();
 standalone boolean; final_fragment boolean; follows_fragments boolean;
begin
 if pg_trigger_depth()<>1 or new.sender=new.recipient or auth.uid() is distinct from new.sender or new.removed or new.attachment_path is not null or new.ttl_seconds is not null or new.expires_at is not null then return new; end if;
 -- Recognize a whole cue, not words containing "nuhu".
 standalone:=coalesce(new.body ~* '^[[:space:]]*n[[:blank:]_-]{0,3}u[[:blank:]_-]{0,3}h[[:blank:]_-]{0,3}u[.!?]*[[:space:]]*$',false);
 final_fragment:=coalesce(new.body ~* '^[[:space:]]*u[[:space:]]*$',false);
 if not (standalone or final_fragment) then return new; end if;
 if not exists(select 1 from ch_internal.pack_default_contact1403 o join public.ch_accounts a on a.id=o.owner_id where o.owner_id=new.recipient and a.active and a.role='admin') or not exists(select 1 from public.ch_accounts a where a.id=new.sender and a.active) or not ch_internal.aurora141_allowed(new.sender) or not ch_internal.aurora141_allowed(new.recipient) or not ch_internal.pair_allowed(new.sender,new.recipient) or (select count(*) from public.pack_bond_members)<>2 or not exists(select 1 from public.pack_bond_members where user_id=new.sender) or not exists(select 1 from public.pack_bond_members where user_id=new.recipient) or exists(select 1 from public.pack_features where user_id in(new.sender,new.recipient) and not enabled) then return new; end if;
 begin
 if not standalone then
   if not exists(select 1 from ch_internal.pack_yayu_settings where owner_id=new.recipient and enabled) then return new; end if;
   -- Only inspect the last three rows of this exact DM pair in a 30-second window.
   -- Include the owner's messages so an interruption cannot bridge a sequence.
   if new.created_at is null or new.created_at < t-interval '30 seconds' or new.created_at > t+interval '5 seconds' then return new; end if;
   -- A same-timestamp row makes the end of a split cue ambiguous; don't
   -- use random message UUIDs to infer which of those messages came first.
   if exists(select 1 from public.ch_messages
     where created_at=new.created_at and id<>new.id
       and ((sender=new.sender and recipient=new.recipient) or (sender=new.recipient and recipient=new.sender)))
   then return new; end if;
   with nearest as (
     (select id,sender,body,created_at,removed,attachment_path,ttl_seconds,expires_at
      from public.ch_messages
      where sender=new.sender and recipient=new.recipient
        and created_at >= new.created_at-interval '30 seconds'
        and created_at < new.created_at
      order by created_at desc,id desc limit 3)
     union all
     (select id,sender,body,created_at,removed,attachment_path,ttl_seconds,expires_at
      from public.ch_messages
      where sender=new.recipient and recipient=new.sender
        and created_at >= new.created_at-interval '30 seconds'
        and created_at < new.created_at
      order by created_at desc,id desc limit 3)
   ), recent as (
     select * from nearest order by created_at desc,id desc limit 3
   )
   select count(*)=3 and count(distinct created_at)=3 and max(created_at)<new.created_at
      and bool_and(sender=new.sender and removed is false and attachment_path is null and ttl_seconds is null and expires_at is null and body is not null)
      and array_agg(lower(regexp_replace(body,'^[[:space:]]+|[[:space:]]+$','','g')) order by created_at,id)=array['n','u','h']
   into follows_fragments from recent;
   if follows_fragments is not true then return new; end if;
 end if;
   update ch_internal.pack_yayu_settings set last_reply_at=t where owner_id=new.recipient and enabled and (last_reply_at is null or last_reply_at<=t-interval '5 seconds');
   if not found then return new; end if;
   if exists(select 1 from public.ch_messages where sender=new.recipient and recipient=new.sender and reply_to=new.id) then return new; end if;
   prior_sub:=current_setting('request.jwt.claim.sub',true);
   perform set_config('request.jwt.claim.sub',new.recipient::text,true);
   insert into public.ch_messages(sender,recipient,body,reply_to,silent) values(new.recipient,new.sender,'Yayu',new.id,true);
   perform set_config('request.jwt.claim.sub',coalesce(prior_sub,''),true);
   insert into public.pack_yayu_receipts(source_id,owner_id,partner_id) values(new.id,new.recipient,new.sender);
 exception when others then
   -- The subtransaction restores the claim and cooldown on failure. Never block the incoming chat.
   raise log 'Pack Yayu reply skipped: %',SQLSTATE;
 end;
 return new;
end $function$;

drop function if exists public.pack_yayu_reverse_settings(boolean);
drop function if exists ch_internal.pack_yayu_reverse_settings_rpc(boolean);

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
     if new.body='Yayu' and new.silent and new.reply_to is not null then perform ch_internal.velocity_consume(u,'auto_reply');end if;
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
