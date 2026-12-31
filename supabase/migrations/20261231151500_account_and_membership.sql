-- Auth creates the identity. Only verified users with an accepted membership
-- may see operational data. A standalone account has no default shop.
drop trigger erp_invitation_required on auth.users;
drop function public.erp_check_signup();

-- Assert the full lifecycle in a subtransaction with disposable identities.
do $test$
declare
 owner_uid uuid := gen_random_uuid();
 member_uid uuid := gen_random_uuid();
 mailbox text := member_uid::text || '@example.invalid';
 tenant uuid;
 result jsonb;
begin
 begin
  insert into auth.users(id,email,email_confirmed_at) values
   (owner_uid,owner_uid::text || '@example.invalid',now()),(member_uid,mailbox,now());
  result := public.erp_workspace_api(member_uid,'{"action":"status"}');
  if result->>'role' is distinct from 'blocked' then raise exception 'Unexpected membership'; end if;
  result := public.erp_workspace_api(owner_uid,'{"action":"create","name":"Temporary test"}');
  tenant := (result->>'id')::uuid;
  if tenant is null or result->>'role' is distinct from 'admin' then raise exception 'Owner not provisioned'; end if;
  perform set_config('request.jwt.claim.sub',member_uid::text,true);
  perform set_config('request.headers',jsonb_build_object('x-workspace-id',tenant)::text,true);
  set local role authenticated;
  if public.erp_current_workspace() is not null or exists(select from public.products) then raise exception 'Unexpected data access'; end if;
  reset role;
  perform public.erp_workspace_api(owner_uid,jsonb_build_object('action','invite','workspace_id',tenant,'email',mailbox));
  result := public.erp_workspace_api(member_uid,'{"action":"status"}');
  if result->>'role' is distinct from 'pending' or public.erp_current_workspace() is not null then raise exception 'Invite not pending'; end if;
  result := public.erp_workspace_api(member_uid,jsonb_build_object('action','accept','workspace_id',tenant));
  if result->>'role' is distinct from 'member' or public.erp_current_workspace() is distinct from tenant then raise exception 'Accept failed'; end if;
  perform public.erp_workspace_api(owner_uid,jsonb_build_object('action','revoke','workspace_id',tenant,'email',mailbox));
  if public.erp_current_workspace() is not null then raise exception 'Revoke failed'; end if;
  raise exception using errcode='ZX112',message='Discard test data';
 exception when sqlstate 'ZX112' then null;
 end;
end $test$;
