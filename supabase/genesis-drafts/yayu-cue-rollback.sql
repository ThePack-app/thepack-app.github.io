-- Rollback for the Yayu cue-normalization migration only. Apply separately if needed.
CREATE OR REPLACE FUNCTION ch_internal.pack_yayu_reply()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare prior_sub text; t timestamptz:=clock_timestamp();
begin
 if pg_trigger_depth()<>1 or new.sender=new.recipient or auth.uid() is distinct from new.sender or new.removed or new.attachment_path is not null or new.ttl_seconds is not null or new.expires_at is not null or new.body !~* '^[[:space:]]*nuhu[.!?]*[[:space:]]*$' then return new; end if;
 if not exists(select 1 from ch_internal.pack_default_contact1403 o join public.ch_accounts a on a.id=o.owner_id where o.owner_id=new.recipient and a.active and a.role='admin') or not exists(select 1 from public.ch_accounts a where a.id=new.sender and a.active) or not ch_internal.aurora141_allowed(new.sender) or not ch_internal.aurora141_allowed(new.recipient) or not ch_internal.pair_allowed(new.sender,new.recipient) or (select count(*) from public.pack_bond_members)<>2 or not exists(select 1 from public.pack_bond_members where user_id=new.sender) or not exists(select 1 from public.pack_bond_members where user_id=new.recipient) or exists(select 1 from public.pack_features where user_id in(new.sender,new.recipient) and not enabled) then return new; end if;
 begin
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
