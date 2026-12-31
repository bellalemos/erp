create schema workspaces;
revoke all on schema workspaces from public,anon,authenticated;
create table workspaces.tenants(
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(btrim(name)) between 2 and 80),
 owner_id uuid not null unique references auth.users(id),
 created_at timestamptz not null default now(),
 trial_end timestamptz not null default (now()+interval '1 month'),
 plan text not null default 'trial' check(plan in ('trial','legacy','gestao','site')),
 paid_until timestamptz,
 suspended boolean not null default false
);
insert into workspaces.tenants(id,name,owner_id,plan)
select '00000000-0000-4000-8000-000000000001','SUNSHINE GOLD SANTO ANTONIO',user_id,'legacy'
from public.erp_members where role='admin';
alter table public.erp_members set schema workspaces;
alter table workspaces.erp_members rename to members;
alter table workspaces.members drop constraint erp_members_pkey,drop constraint erp_members_user_id_key,
 add column workspace_id uuid not null default '00000000-0000-4000-8000-000000000001' references workspaces.tenants(id);
alter table workspaces.members alter workspace_id drop default,
 add primary key(workspace_id,email),add unique(workspace_id,user_id);
create index on workspaces.members(user_id);
create index on workspaces.members(email);
create table workspaces.feedback(
 workspace_id uuid references workspaces.tenants(id),user_id uuid references auth.users(id),
 score int not null check(score between 1 and 5), comment text check(length(comment)<=2000),
 created_at timestamptz default now(),primary key(workspace_id,user_id));
create table workspaces.requests(
 id uuid primary key default gen_random_uuid(),workspace_id uuid not null references workspaces.tenants(id),
 user_id uuid not null references auth.users(id),kind text not null check(kind in ('gestao','site','support')),
 message text not null check(length(message)<=2000),created_at timestamptz default now(),
 status text default 'pending' not null);
create unique index one_pending_plan on workspaces.requests(workspace_id) where kind<>'support' and status='pending';
alter table workspaces.tenants enable row level security;
alter table workspaces.feedback enable row level security;
alter table workspaces.requests enable row level security;
revoke all on all tables in schema workspaces from public,anon,authenticated;
create function workspaces.enabled(w workspaces.tenants) returns boolean stable language sql set search_path='' as $$
 select not w.suspended and case when w.plan='legacy' then true when w.plan='trial' then w.trial_end>now() else coalesce(w.paid_until>now(),false) end
$$;

create function public.erp_current_workspace() returns uuid stable security definer language sql set search_path='' as $$
 with memberships as (
  select t.id,workspaces.enabled(t) enabled,count(*) over() n
  from workspaces.members m join workspaces.tenants t on m.workspace_id=t.id where m.user_id=auth.uid()
 ), choice as (select nullif(current_setting('request.headers',true),'')::jsonb->>'x-workspace-id' as requested)
 select id from memberships,choice where enabled and (requested=id::text or (requested is null and n=1))
$$;
revoke all on function public.erp_current_workspace() from public,anon;
grant execute on function public.erp_current_workspace() to authenticated;
create or replace function public.erp_has_access() returns boolean stable security definer language sql set search_path='' as $$
 select public.erp_current_workspace() is not null
$$;
do $$
declare t text;
begin
 foreach t in array array['customers','sales','products','product_categories','expenses','stock_movements','financial_schedules','sale_items'] loop
 execute format('alter table public.%I add column workspace_id uuid not null default ''00000000-0000-4000-8000-000000000001'' references workspaces.tenants(id)',t);
 execute format('alter table public.%I alter workspace_id set default public.erp_current_workspace(), add unique(workspace_id,id)',t);
 execute format('alter policy erp_members_only on public.%I using (workspace_id=(select public.erp_current_workspace())) with check (workspace_id=(select public.erp_current_workspace()))',t);
 execute format('revoke all on public.%I from anon,public',t);
 execute format('revoke truncate,references,trigger on public.%I from authenticated',t);
 end loop;
end $$;
alter table public.products drop constraint products_sku_key,add unique(workspace_id,sku);
alter table public.product_categories drop constraint product_categories_name_key,add unique(workspace_id,name);
alter table public.sales drop constraint sales_code_key,add unique(workspace_id,code);
alter table public.sales drop constraint sales_customer_id_fkey,add foreign key(workspace_id,customer_id) references public.customers(workspace_id,id) on delete set null (customer_id);
alter table public.financial_schedules drop constraint financial_schedules_customer_id_fkey,add foreign key(workspace_id,customer_id) references public.customers(workspace_id,id) on delete set null (customer_id);
alter table public.sale_items drop constraint sale_items_product_id_fkey,drop constraint sale_items_sale_id_fkey,
 add foreign key(workspace_id,product_id) references public.products(workspace_id,id) on delete set null (product_id),
 add foreign key(workspace_id,sale_id) references public.sales(workspace_id,id) on delete cascade;
alter table public.stock_movements drop constraint stock_movements_product_id_fkey,
 add foreign key(workspace_id,product_id) references public.products(workspace_id,id) on delete cascade;
create policy movement_actor on public.stock_movements as restrictive for insert to authenticated with check(created_by is null or created_by=auth.uid());
create policy movement_actor_update on public.stock_movements as restrictive for update to authenticated with check(created_by is null or created_by=auth.uid());
-- Existing public product photos stay linkable. Restrict listing and every mutation.
create policy photo_tenant on storage.objects as restrictive for all to authenticated
 using(bucket_id<>'product-images' or split_part(name,'/',1)=(select public.erp_current_workspace())::text or
 (split_part(name,'/',1)='catalogo' and (select public.erp_current_workspace())='00000000-0000-4000-8000-000000000001'))
 with check(bucket_id<>'product-images' or split_part(name,'/',1)=(select public.erp_current_workspace())::text);
create policy no_photo_listing on storage.objects as restrictive for select to anon using(bucket_id<>'product-images');

create or replace function public.erp_check_signup() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if length(btrim(coalesce(new.raw_user_meta_data->>'workspace_name',''))) between 2 and 80 or
 exists(select from workspaces.members where email=lower(new.email) and user_id is null and expires_at>now()) then return new; end if;
 raise exception 'Invitation or workspace required';
end $$;

-- Service only. Edge verifies the bearer with Auth; caller ID is never read from the form.
create function public.erp_workspace_api(actor uuid, input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 a text:=input->>'action'; target text:=lower(btrim(input->>'email'));
 uid uuid:=nullif(input->>'workspace_id','')::uuid;
 email_address text; title text; w workspaces.tenants; m workspaces.members;
 choices jsonb; note text:=btrim(coalesce(input->>'message','')); choice text:=input->>'plan';
begin
 select lower(email),btrim(raw_user_meta_data->>'workspace_name') into strict email_address,title
 from auth.users where id=actor and email_confirmed_at is not null and deleted_at is null;
 if a='create' or (a='status' and length(title) between 2 and 80 and not exists(select from workspaces.tenants where owner_id=actor)) then
  if a='create' then title:=btrim(input->>'name'); end if;
  insert into workspaces.tenants(name,owner_id) values(title,actor) on conflict(owner_id) do nothing returning id into uid;
  if uid is not null then
    insert into workspaces.members(workspace_id,user_id,email,role) values(uid,actor,email_address,'admin');
  end if;
  a:='status';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'pending',mb.user_id is null) order by t.created_at),'[]') into choices
 from workspaces.members mb join workspaces.tenants t on mb.workspace_id=t.id
 where mb.user_id=actor or (mb.user_id is null and mb.email=email_address and mb.expires_at>now());
 if a='status' and (uid is null or not exists(select from jsonb_array_elements(choices) x where x->>'id'=uid::text)) then
  uid:=(choices->0->>'id')::uuid;
 end if;
 if uid is null then return jsonb_build_object('role','blocked','email',email_address); end if;
 select * into strict w from workspaces.tenants where id=uid;
 if a='accept' then
  update workspaces.members set user_id=actor,expires_at=null where workspace_id=uid and email=email_address and user_id is null and expires_at>now();
 end if;
 select * into m from workspaces.members where workspace_id=uid and (user_id=actor or (user_id is null and email=email_address and expires_at>now())) order by user_id nulls last limit 1;
 if not found then raise exception 'Access denied'; end if;
 if a in ('status','accept') then
  return jsonb_build_object('role',case when m.user_id is null then 'pending' else m.role end,'email',email_address,'name',w.name,'id',uid,'choices',choices,
    'enabled',workspaces.enabled(w),'plan',w.plan,'suspended',w.suspended,'ends',case when w.plan='trial' then w.trial_end else w.paid_until end,
    'rated',exists(select from workspaces.feedback where workspace_id=uid and user_id=actor),
    'requested',(select kind from workspaces.requests where workspace_id=uid and kind<>'support' and status='pending'));
 end if;
 if m.user_id is null then raise exception 'Invitation pending'; end if;
 if a='feedback' then
  insert into workspaces.feedback(workspace_id,user_id,score,comment) values(uid,actor,(input->>'score')::int,note)
  on conflict(workspace_id,user_id) do update set score=excluded.score,comment=excluded.comment;
 elsif a='support' and length(note)>0 then
  insert into workspaces.requests(workspace_id,user_id,kind,message) values(uid,actor,'support',note);
 elsif m.role<>'admin' then raise exception 'Admin required';
 elsif a='subscribe' and choice in ('gestao','site') and not w.suspended then
  insert into workspaces.requests(workspace_id,user_id,kind,message) values(uid,actor,choice,note)
  on conflict(workspace_id) where kind<>'support' and status='pending' do update set kind=excluded.kind,created_at=now();
 elsif not workspaces.enabled(w) then raise exception 'Expired';
 elsif a='list' then
  return jsonb_build_object('members',(select jsonb_agg(jsonb_build_object('email',email,'role',role,'user_id',user_id,'expires_at',expires_at) order by email) from workspaces.members where workspace_id=uid));
 elsif a='revoke' then
  delete from workspaces.members where workspace_id=uid and email=target and role='member';
 elsif a='invite' then
  if target is null or target!~'^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or length(target)>254 then raise exception 'Invalid email'; end if;
  insert into workspaces.members(workspace_id,email,invited_by,expires_at) values(uid,target,actor,now()+interval '7 days')
  on conflict(workspace_id,email) do update set expires_at=excluded.expires_at,invited_by=actor where workspaces.members.user_id is null;
  if not found then return jsonb_build_object('error','Este e-mail já tem acesso.'); end if;
  return jsonb_build_object('existing',exists(select from auth.users where lower(email)=target and email_confirmed_at is not null));
 else raise exception 'Invalid action';
 end if;
 return '{"ok":true}';
end $$;
revoke all on function public.erp_workspace_api(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.erp_workspace_api(uuid,jsonb) to service_role;

-- Abort the migration if cross-tenant access or an expired trial works.
-- The inner subtransaction rolls back every fixture on success.
do $test$
declare u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); a uuid; b uuid;
 product uuid; sale uuid; profile jsonb; marker text:=gen_random_uuid()::text;
begin
 begin
  insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
   values(u,u::text||'@example.invalid',now(),'{"workspace_name":"Trial A"}'),
         (v,v::text||'@example.invalid',now(),'{"workspace_name":"Trial B"}');
  profile:=public.erp_workspace_api(u,'{"action":"status"}');
  a:=(profile->>'id')::uuid;
  b:=(public.erp_workspace_api(v,'{"action":"status"}')->>'id')::uuid;
  if a is null or b is null or a=b or profile->>'role'<>'admin' then raise exception 'Provisioning failed'; end if;
  insert into public.products(name,sku,workspace_id) values('other',marker,b) returning id into product;
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.headers',jsonb_build_object('x-workspace-id',a)::text,true);
  set local role authenticated;
  if public.erp_current_workspace() is distinct from a or exists(select from public.products where id=product) then raise exception 'Tenant read failed'; end if;
  insert into public.products(name,sku) values('own',marker);
  begin
    insert into public.product_categories(name,workspace_id) values(marker,b);
    raise exception 'Tenant write failed';
  exception when insufficient_privilege then null; end;
  insert into public.sales(code,customer_name) values(marker,'Test') returning id into sale;
  begin
    insert into public.sale_items(product_name,sale_id,product_id) values('cross',sale,product);
    raise exception 'Cross tenant reference';
  exception when foreign_key_violation then null; end;
  perform set_config('request.headers',jsonb_build_object('x-workspace-id',b)::text,true);
  if public.erp_current_workspace() is not null then raise exception 'Forged workspace accepted'; end if;
  reset role;
  update workspaces.tenants set trial_end=now()-interval '1 second' where id=a;
  perform set_config('request.headers',jsonb_build_object('x-workspace-id',a)::text,true);
  set local role authenticated;
  if public.erp_current_workspace() is not null or exists(select from public.products) then raise exception 'Expired trial read'; end if;
  reset role;
  perform public.erp_workspace_api(u,jsonb_build_object('action','feedback','workspace_id',a,'score',4));
  perform public.erp_workspace_api(u,jsonb_build_object('action','subscribe','workspace_id',a,'plan','site'));
  if public.erp_current_workspace() is not null then raise exception 'Request unlocked ERP'; end if;
  raise exception using errcode='ZX111',message='Discard fixtures';
 exception when sqlstate 'ZX111' then null;
 end;
end $test$;
