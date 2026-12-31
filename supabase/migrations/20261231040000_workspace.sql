-- One workspace for this store. Membership administration runs server-side only.
create table public.erp_members (
 email text primary key check(email=lower(btrim(email))),
 user_id uuid unique references auth.users(id) on delete cascade,
 role text not null default 'member' check(role in ('admin','member')),
 invited_by uuid references auth.users(id),
 expires_at timestamptz,
 check ((user_id is null) = (expires_at is not null)),
 check (role <> 'admin' or user_id is not null)
);
alter table public.erp_members enable row level security;
revoke all on public.erp_members from public,anon,authenticated;
grant select,insert,update,delete on public.erp_members to service_role;
do $$
begin
 if (select count(*) from auth.users) <> 1 then raise exception 'Check initial administrator'; end if;
 insert into public.erp_members(email,user_id,role)
 select lower(email),id,'admin' from auth.users where email_confirmed_at is not null and last_sign_in_at is not null;
 if not found then raise exception 'No verified administrator'; end if;
end $$;

create function public.erp_has_access() returns boolean stable language sql security definer set search_path='' as $$
 select exists(select from public.erp_members where user_id=auth.uid())
$$;
revoke all on function public.erp_has_access() from public,anon;
grant execute on function public.erp_has_access() to authenticated;

do $$
declare t text;
begin
 foreach t in array array['products','product_categories','sales','sale_items','stock_movements','customers','expenses','financial_schedules'] loop
 execute format('create policy erp_members_only on public.%I as restrictive for all to authenticated using ((select public.erp_has_access())) with check ((select public.erp_has_access()))', t);
 end loop;
end $$;
create policy erp_photo_writes on storage.objects as restrictive for insert to authenticated
 with check(bucket_id <> 'product-images' or (select public.erp_has_access()));
create policy erp_photo_changes on storage.objects as restrictive for update to authenticated
 using(bucket_id <> 'product-images' or (select public.erp_has_access()))
 with check(bucket_id <> 'product-images' or (select public.erp_has_access()));
create policy erp_photo_removal on storage.objects as restrictive for delete to authenticated
 using(bucket_id <> 'product-images' or (select public.erp_has_access()));

create function public.erp_check_signup() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.erp_members where email=lower(new.email) and user_id is null and expires_at>now()) then
   raise exception 'Invitation required';
 end if;
 return new;
end $$;
revoke all on function public.erp_check_signup() from public,anon,authenticated;
create trigger erp_invitation_required before insert on auth.users for each row execute function public.erp_check_signup();
