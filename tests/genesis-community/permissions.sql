\set ON_ERROR_STOP on
-- Run after the draft schema on an isolated Postgres test container.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
insert into public.pack_gen_servers(name) values ('Fixture server');
insert into public.pack_gen_channels(server_id,name,private,announcement_only) select id,'general',false,false from public.pack_gen_servers;
insert into public.pack_gen_channels(server_id,name,private,announcement_only) select id,'private',true,false from public.pack_gen_servers;
insert into public.pack_gen_channels(server_id,name,private,announcement_only) select id,'announcements',false,true from public.pack_gen_servers;
insert into public.pack_gen_invites(server_id,invitee) select id,'00000000-0000-4000-8000-000000000002' from public.pack_gen_servers;
insert into public.pack_gen_messages(server_id,channel_id,body) select server_id,id,'Private test' from public.pack_gen_channels where name='private';
reset role;
-- outsider is authenticated but not invited.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',false);
do $$begin
 if exists(select 1 from public.pack_gen_servers) or exists(select 1 from public.pack_gen_channels) or exists(select 1 from public.pack_gen_messages) then raise exception 'outsider data leak';end if;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$begin
 if (select count(*) from public.pack_gen_servers)<>1 then raise exception 'invitation preview missing';end if;
 if exists(select 1 from public.pack_gen_channels) or exists(select 1 from public.pack_gen_messages) then raise exception 'unaccepted invitation exposed content';end if;
end$$;
insert into public.pack_gen_members(server_id) select server_id from public.pack_gen_invites;
do $$begin
 if exists(select 1 from public.pack_gen_invites) then raise exception 'invite not consumed';end if;
 if (select count(*) from public.pack_gen_channels)<>2 or exists(select 1 from public.pack_gen_messages) then raise exception 'private channel leaked';end if;
end$$;
insert into public.pack_gen_messages(server_id,channel_id,body) select server_id,id,'Member message' from public.pack_gen_channels where name='general';
do $$begin
 begin
 insert into public.pack_gen_messages(server_id,channel_id,body) select server_id,id,'Forbidden announcement' from public.pack_gen_channels where name='announcements';
 raise exception 'member sent announcement';
 exception when insufficient_privilege then null;end;
 update public.pack_gen_members set role='moderator';
 if exists(select 1 from public.pack_gen_members where role='moderator') then raise exception 'self escalation';end if;
 begin
 insert into public.pack_gen_messages(server_id,channel_id,sender,body) select server_id,id,'00000000-0000-4000-8000-000000000001','Spoof' from public.pack_gen_channels where name='general';
 raise exception 'sender spoof';
 exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
update public.pack_gen_members set role='moderator';
insert into public.pack_gen_channel_acl(server_id,channel_id,user_id) select server_id,id,'00000000-0000-4000-8000-000000000002' from public.pack_gen_channels where name='private';
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$begin
 if (select count(*) from public.pack_gen_channels)<>3 or not exists(select 1 from public.pack_gen_messages where body='Private test') then raise exception 'explicit private grant failed';end if;
end$$;
insert into public.pack_gen_messages(server_id,channel_id,body) select server_id,id,'Moderator announcement' from public.pack_gen_channels where name='announcements';
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
delete from public.pack_gen_channel_acl;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$begin if exists(select 1 from public.pack_gen_messages where body='Private test') then raise exception 'revoked private grant leaked';end if;end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select set_config('pack_test.locked','true',false);
do $$begin if exists(select 1 from public.pack_gen_servers) or exists(select 1 from public.pack_gen_messages) then raise exception 'maintenance bypass';end if;end$$;
select set_config('pack_test.locked','false',false);
delete from public.pack_gen_members;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$begin if exists(select 1 from public.pack_gen_servers) or exists(select 1 from public.pack_gen_messages) then raise exception 'removed member retained access';end if;end$$;
reset role;
set role anon;
do $$begin begin perform count(*) from public.pack_gen_servers;raise exception 'anonymous read succeeded';exception when insufficient_privilege then null;end;end$$;
reset role;
select 'Genesis community draft RLS checks passed' as result;
