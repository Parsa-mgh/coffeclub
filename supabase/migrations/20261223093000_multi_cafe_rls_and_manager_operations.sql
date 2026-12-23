-- Multi-cafe isolation, role-scoped operations and manager-owned staff.
-- Apply only after the additive tenant foundation migration.
begin;

create or replace function public.current_staff_cafe_id()
returns uuid language sql stable security definer set search_path=''
as $$
  select s.cafe_id from public.staff s
   where s.auth_user_id=(select auth.uid()) and s.is_active
   limit 1
$$;

create or replace function public.current_customer_cafe_id()
returns uuid language sql stable security definer set search_path=''
as $$
  select c.cafe_id from public.customers c
   where c.auth_user_id=(select auth.uid()) limit 1
$$;

create or replace function public.can_access_cafe(p_cafe_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$
 select coalesce(public.is_admin() or (
   p_cafe_id is not null and p_cafe_id=public.current_staff_cafe_id()
 ),false)
$$;

create or replace function public.can_manage_cafe(p_cafe_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$
 select coalesce(public.is_admin() or exists(
   select 1 from public.staff s
    where s.auth_user_id=(select auth.uid()) and s.is_active
      and s.role='manager'::public.staff_role and s.cafe_id=p_cafe_id
 ),false)
$$;

create or replace function public.set_insert_cafe_id()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_cafe uuid;
begin
  v_cafe := public.current_staff_cafe_id();
  if public.is_admin() then
    if new.cafe_id is null then raise exception 'CAFE_CONTEXT_REQUIRED' using errcode='22023'; end if;
  elsif v_cafe is null then
    raise exception 'FORBIDDEN' using errcode='42501';
  elsif new.cafe_id is null then
    new.cafe_id := v_cafe;
  elsif new.cafe_id <> v_cafe then
    raise exception 'CROSS_CAFE_ACCESS' using errcode='42501';
  end if;
  return new;
end $$;

drop trigger if exists staff_set_cafe_id on public.staff;
drop trigger if exists customers_set_cafe_id on public.customers;
drop trigger if exists coffee_menu_set_cafe_id on public.coffee_menu;
drop trigger if exists plans_set_cafe_id on public.subscription_plans;
drop trigger if exists plan_menu_set_cafe_id on public.plan_menu_items;
drop trigger if exists payments_set_cafe_id on public.payments;
drop trigger if exists subscriptions_set_cafe_id on public.subscriptions;
drop trigger if exists qr_tokens_set_cafe_id on public.qr_tokens;
drop trigger if exists redemptions_set_cafe_id on public.redemptions;
create trigger customers_set_cafe_id before insert on public.customers for each row execute function public.set_insert_cafe_id();
create trigger coffee_menu_set_cafe_id before insert on public.coffee_menu for each row execute function public.set_insert_cafe_id();
create trigger plans_set_cafe_id before insert on public.subscription_plans for each row execute function public.set_insert_cafe_id();
create trigger plan_menu_set_cafe_id before insert on public.plan_menu_items for each row execute function public.set_insert_cafe_id();
create trigger payments_set_cafe_id before insert on public.payments for each row execute function public.set_insert_cafe_id();
create trigger subscriptions_set_cafe_id before insert on public.subscriptions for each row execute function public.set_insert_cafe_id();
create trigger qr_tokens_set_cafe_id before insert on public.qr_tokens for each row execute function public.set_insert_cafe_id();
create trigger redemptions_set_cafe_id before insert on public.redemptions for each row execute function public.set_insert_cafe_id();

alter table public.cafes enable row level security;
alter table public.staff enable row level security;
alter table public.customers enable row level security;
alter table public.coffee_menu enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.plan_menu_items enable row level security;
alter table public.payments enable row level security;
alter table public.subscriptions enable row level security;
alter table public.qr_tokens enable row level security;
alter table public.redemptions enable row level security;
alter table public.audit_logs enable row level security;

-- Remove old global policies: they expose rows across all cafes.
do $$
declare p record;
begin
 for p in select schemaname,tablename,policyname from pg_policies
  where schemaname='public' and tablename in
  ('cafes','staff','customers','coffee_menu','subscription_plans','plan_menu_items','payments','subscriptions','qr_tokens','redemptions','audit_logs')
 loop
  execute format('drop policy if exists %I on %I.%I',p.policyname,p.schemaname,p.tablename);
 end loop;
end $$;

create policy cafes_read_scope on public.cafes for select to authenticated
 using (public.is_admin() or id=public.current_staff_cafe_id());
create policy cafes_admin_write on public.cafes for all to authenticated
 using (public.is_admin()) with check (public.is_admin());

create policy staff_read_scope on public.staff for select to authenticated
 using (public.is_admin() or auth_user_id=(select auth.uid()) or
   (cafe_id=public.current_staff_cafe_id() and public.is_manager()));
-- Operator status changes go through a narrow RPC, not unrestricted row updates.


create policy customers_read_scope on public.customers for select to authenticated
 using (public.is_admin() or auth_user_id=(select auth.uid()) or
   (cafe_id=public.current_staff_cafe_id() and public.current_staff_role() in ('manager'::public.staff_role,'operator'::public.staff_role)));
create policy customers_insert_staff_scope on public.customers for insert to authenticated
 with check (cafe_id=public.current_staff_cafe_id() and public.current_staff_role() in ('manager'::public.staff_role,'operator'::public.staff_role));
create policy customers_update_manager_scope on public.customers for update to authenticated
 using (public.can_manage_cafe(cafe_id)) with check (public.can_manage_cafe(cafe_id));
create policy customers_admin_delete on public.customers for delete to authenticated using (public.is_admin());

create policy menu_read_scope on public.coffee_menu for select to authenticated
 using (public.is_admin() or cafe_id=public.current_staff_cafe_id() or cafe_id=public.current_customer_cafe_id());
create policy menu_manager_write on public.coffee_menu for all to authenticated
 using (public.can_manage_cafe(cafe_id)) with check (public.can_manage_cafe(cafe_id));

create policy plans_read_scope on public.subscription_plans for select to authenticated
 using (public.is_admin() or cafe_id=public.current_staff_cafe_id() or cafe_id=public.current_customer_cafe_id());
create policy plans_manager_write on public.subscription_plans for all to authenticated
 using (public.can_manage_cafe(cafe_id)) with check (public.can_manage_cafe(cafe_id));

create policy plan_menu_read_scope on public.plan_menu_items for select to authenticated
 using (public.is_admin() or cafe_id=public.current_staff_cafe_id() or cafe_id=public.current_customer_cafe_id());
create policy plan_menu_manager_write on public.plan_menu_items for all to authenticated
 using (public.can_manage_cafe(cafe_id)) with check (public.can_manage_cafe(cafe_id));

create policy payments_read_scope on public.payments for select to authenticated
 using (public.is_admin() or cafe_id=public.current_staff_cafe_id() or exists(
   select 1 from public.customers c where c.id=payments.customer_id and c.auth_user_id=(select auth.uid())));
create policy subscriptions_read_scope on public.subscriptions for select to authenticated
 using (public.is_admin() or cafe_id=public.current_staff_cafe_id() or exists(
   select 1 from public.customers c where c.id=subscriptions.customer_id and c.auth_user_id=(select auth.uid())));
create policy qr_tokens_read_scope on public.qr_tokens for select to authenticated
 using (public.is_admin() or cafe_id=public.current_staff_cafe_id() or exists(
   select 1 from public.customers c where c.id=qr_tokens.customer_id and c.auth_user_id=(select auth.uid())));
create policy redemptions_read_scope on public.redemptions for select to authenticated
 using (public.is_admin() or cafe_id=public.current_staff_cafe_id() or exists(
   select 1 from public.customers c where c.id=redemptions.customer_id and c.auth_user_id=(select auth.uid())));
create policy audit_read_scope on public.audit_logs for select to authenticated
 using (public.is_admin() or (cafe_id=public.current_staff_cafe_id() and public.is_manager()));


create or replace function public.manager_set_operator_active(p_staff_id uuid,p_is_active boolean)
returns void language plpgsql security definer set search_path=''
as $function$
declare v_cafe uuid;
begin
 select s.cafe_id into v_cafe from public.staff s
  where s.auth_user_id=auth.uid() and s.is_active and s.role='manager'::public.staff_role;
 if v_cafe is null then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 update public.staff set is_active=p_is_active
  where id=p_staff_id and cafe_id=v_cafe and role='operator'::public.staff_role;
 if not found then raise exception 'OPERATOR_NOT_FOUND'; end if;
 insert into public.audit_logs(actor_auth_user_id,cafe_id,action,entity_type,entity_id,details)
 values(auth.uid(),v_cafe,'operator_status_changed','staff',p_staff_id,jsonb_build_object('is_active',p_is_active));
end $function$;

-- Manager provisions only operator accounts inside their own cafe.
create or replace function public.manager_create_operator(
 p_email text,p_password text,p_full_name text
) returns uuid language plpgsql security definer set search_path=''
as $$
declare v_email text:=lower(btrim(coalesce(p_email,''))); v_uid uuid:=gen_random_uuid(); v_sid uuid; v_cafe uuid;
begin
 select s.cafe_id into v_cafe from public.staff s
  where s.auth_user_id=(select auth.uid()) and s.is_active and s.role='manager'::public.staff_role;
 if v_cafe is null then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'INVALID_EMAIL'; end if;
 if length(coalesce(p_password,''))<8 then raise exception 'WEAK_PASSWORD'; end if;
 if btrim(coalesce(p_full_name,''))='' then raise exception 'NAME_REQUIRED'; end if;
 if exists(select 1 from auth.users where lower(email)=v_email) then raise exception 'EMAIL_EXISTS'; end if;
 insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,
  email_change_token_new,email_change,email_change_token_current,phone_change,phone_change_token,reauthentication_token)
 values('00000000-0000-0000-0000-000000000000',v_uid,'authenticated','authenticated',v_email,
  extensions.crypt(p_password,extensions.gen_salt('bf')),now(),
  '{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,now(),now(),'','','','','','','','');
 insert into auth.identities(id,user_id,identity_data,provider,provider_id,last_sign_in_at,created_at,updated_at)
 values(gen_random_uuid(),v_uid,jsonb_build_object('sub',v_uid::text,'email',v_email,'email_verified',true),
  'email',v_uid::text,now(),now(),now());
 insert into public.staff(auth_user_id,full_name,role,cafe_id)
 values(v_uid,btrim(p_full_name),'operator'::public.staff_role,v_cafe) returning id into v_sid;
 insert into public.audit_logs(actor_auth_user_id,cafe_id,action,entity_type,entity_id,details)
 values(auth.uid(),v_cafe,'operator_created','staff',v_sid,jsonb_build_object('email',v_email));
 return v_sid;
end $$;

-- Admin creates a cafe and its owner-manager in one transaction.
create or replace function public.admin_create_cafe(
 p_cafe_name text,p_slug text,p_email text,p_password text,p_manager_name text
) returns uuid language plpgsql security definer set search_path=''
as $$
declare v_email text:=lower(btrim(coalesce(p_email,''))); v_uid uuid:=gen_random_uuid(); v_sid uuid; v_cafe uuid;
begin
 if not public.is_admin() then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if btrim(coalesce(p_cafe_name,''))='' or btrim(coalesce(p_manager_name,''))='' then raise exception 'NAME_REQUIRED'; end if;
 if coalesce(p_slug,'') !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then raise exception 'INVALID_SLUG'; end if;
 if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'INVALID_EMAIL'; end if;
 if length(coalesce(p_password,''))<8 then raise exception 'WEAK_PASSWORD'; end if;
 if exists(select 1 from auth.users where lower(email)=v_email) then raise exception 'EMAIL_EXISTS'; end if;
 insert into public.cafes(name,slug,created_by) values(btrim(p_cafe_name),p_slug,
  (select id from public.staff where auth_user_id=auth.uid())) returning id into v_cafe;
 insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,
  email_change_token_new,email_change,email_change_token_current,phone_change,phone_change_token,reauthentication_token)
 values('00000000-0000-0000-0000-000000000000',v_uid,'authenticated','authenticated',v_email,
  extensions.crypt(p_password,extensions.gen_salt('bf')),now(),
  '{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,now(),now(),'','','','','','','','');
 insert into auth.identities(id,user_id,identity_data,provider,provider_id,last_sign_in_at,created_at,updated_at)
 values(gen_random_uuid(),v_uid,jsonb_build_object('sub',v_uid::text,'email',v_email,'email_verified',true),
  'email',v_uid::text,now(),now(),now());
 insert into public.staff(auth_user_id,full_name,role,cafe_id)
 values(v_uid,btrim(p_manager_name),'manager'::public.staff_role,v_cafe) returning id into v_sid;
 update public.cafes set owner_manager_id=v_sid where id=v_cafe;
 insert into public.audit_logs(actor_auth_user_id,cafe_id,action,entity_type,entity_id,details)
 values(auth.uid(),v_cafe,'cafe_created','cafe',v_cafe,jsonb_build_object('slug',p_slug,'manager_id',v_sid,'email',v_email));
 return v_cafe;
end $$;

-- Customer creation always inherits the signed-in staff member's cafe.
create or replace function public.create_customer(
 p_phone text,p_first_name text,p_last_name text,p_password text,p_photo_path text default null
) returns uuid language plpgsql security definer set search_path=''
as $$
declare
 v_phone text:=translate(regexp_replace(coalesce(p_phone,''),'\s','','g'),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789');
 v_staff public.staff%rowtype; v_uid uuid:=gen_random_uuid(); v_email text; v_cid uuid;
begin
 select * into v_staff from public.staff where auth_user_id=auth.uid() and is_active
  and role in ('manager'::public.staff_role,'operator'::public.staff_role);
 if not found or v_staff.cafe_id is null then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if v_phone !~ '^09[0-9]{9}$' then raise exception 'INVALID_PHONE'; end if;
 if length(coalesce(p_password,''))<8 then raise exception 'WEAK_PASSWORD'; end if;
 if btrim(coalesce(p_first_name,''))='' or btrim(coalesce(p_last_name,''))='' then raise exception 'NAME_REQUIRED'; end if;
 if exists(select 1 from public.customers where cafe_id=v_staff.cafe_id and phone=v_phone) then raise exception 'PHONE_EXISTS'; end if;
 v_email:=v_phone||'+'||replace(v_staff.cafe_id::text,'-','')||'@customers.coffeeclub.app';
 insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,
  email_change_token_new,email_change,email_change_token_current,phone_change,phone_change_token,reauthentication_token)
 values('00000000-0000-0000-0000-000000000000',v_uid,'authenticated','authenticated',v_email,
  extensions.crypt(p_password,extensions.gen_salt('bf')),now(),
  '{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,now(),now(),'','','','','','','','');
 insert into auth.identities(id,user_id,identity_data,provider,provider_id,last_sign_in_at,created_at,updated_at)
 values(gen_random_uuid(),v_uid,jsonb_build_object('sub',v_uid::text,'email',v_email,'email_verified',true),
  'email',v_uid::text,now(),now(),now());
 insert into public.customers(auth_user_id,cafe_id,phone,first_name,last_name,photo_path)
 values(v_uid,v_staff.cafe_id,v_phone,btrim(p_first_name),btrim(p_last_name),nullif(btrim(p_photo_path),'')) returning id into v_cid;
 insert into public.audit_logs(actor_auth_user_id,cafe_id,action,entity_type,entity_id,details)
 values(auth.uid(),v_staff.cafe_id,'customer_created','customer',v_cid,jsonb_build_object('phone',v_phone,'by_role',v_staff.role));
 return v_cid;
end $$;

create or replace function public.activate_subscription(
 p_customer_id uuid,p_plan_code text,p_method public.payment_method,p_note text default null
) returns uuid language plpgsql security definer set search_path=''
as $$
declare v_staff public.staff%rowtype; v_customer public.customers%rowtype; v_plan public.subscription_plans%rowtype;
 v_start timestamptz; v_payment uuid; v_sub uuid;
begin
 select * into v_staff from public.staff where auth_user_id=auth.uid() and is_active
  and role in ('admin'::public.staff_role,'manager'::public.staff_role);
 if not found then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 select * into v_customer from public.customers where id=p_customer_id for update;
 if not found then raise exception 'CUSTOMER_NOT_FOUND'; end if;
 if not public.is_admin() and v_staff.cafe_id is distinct from v_customer.cafe_id then raise exception 'CROSS_CAFE_ACCESS' using errcode='42501'; end if;
 select * into v_plan from public.subscription_plans where cafe_id=v_customer.cafe_id
  and code=upper(btrim(coalesce(p_plan_code,''))) and is_active;
 if not found then raise exception 'PLAN_NOT_FOUND'; end if;
 if exists(select 1 from public.payments where customer_id=p_customer_id and status='paid' and created_at>now()-interval '90 seconds') then raise exception 'DUPLICATE_ACTIVATION'; end if;
 if exists(select 1 from public.subscriptions where customer_id=p_customer_id and status<>'cancelled' and starts_at>now()) then raise exception 'RENEWAL_ALREADY_SCHEDULED'; end if;
 select coalesce(max(expires_at),now()) into v_start from public.subscriptions
  where customer_id=p_customer_id and status<>'cancelled' and expires_at>now();
 v_start:=greatest(v_start,now());
 insert into public.payments(customer_id,cafe_id,amount_irr,method,received_by,receipt_note)
 values(p_customer_id,v_customer.cafe_id,v_plan.price_irr,p_method,v_staff.id,nullif(btrim(p_note),'')) returning id into v_payment;
 insert into public.subscriptions(customer_id,cafe_id,plan_id,payment_id,plan_code_snapshot,plan_name_snapshot,
  price_snapshot_irr,starts_at,expires_at,status,created_by)
 values(p_customer_id,v_customer.cafe_id,v_plan.id,v_payment,v_plan.code,v_plan.name,v_plan.price_irr,
  v_start,v_start+make_interval(months=>v_plan.duration_months),
  case when v_start<=now() then 'active' else 'scheduled' end::public.subscription_status,v_staff.id)
 returning id into v_sub;
 insert into public.audit_logs(actor_auth_user_id,cafe_id,action,entity_type,entity_id,details)
 values(auth.uid(),v_customer.cafe_id,'subscription_activated','subscription',v_sub,
  jsonb_build_object('customer_id',p_customer_id,'plan',v_plan.code,'payment_id',v_payment,'amount_irr',v_plan.price_irr));
 return v_sub;
end $$;

create or replace function public.admin_update_menu_price(p_coffee_id uuid,p_price_irr bigint)
returns void language plpgsql security definer set search_path=''
as $$
declare v_cafe uuid; v_old bigint;
begin
 if p_price_irr is null or p_price_irr<0 then raise exception 'INVALID_PRICE'; end if;
 select cafe_id,price_irr into v_cafe,v_old from public.coffee_menu where id=p_coffee_id;
 if not found then raise exception 'COFFEE_NOT_FOUND'; end if;
 if not public.can_manage_cafe(v_cafe) then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 update public.coffee_menu set price_irr=p_price_irr where id=p_coffee_id;
 insert into public.audit_logs(actor_auth_user_id,cafe_id,action,entity_type,entity_id,details)
 values(auth.uid(),v_cafe,'menu_price_updated','coffee_menu',p_coffee_id,jsonb_build_object('old_price_irr',v_old,'new_price_irr',p_price_irr));
end $$;

create or replace function public.admin_update_customer(
 p_customer_id uuid,p_first_name text,p_last_name text,p_phone text,p_photo_path text default null
) returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_phone text:=translate(regexp_replace(coalesce(p_phone,''),'\s','','g'),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789');
 v_old public.customers%rowtype;
begin
 select * into v_old from public.customers where id=p_customer_id;
 if not found then raise exception 'CUSTOMER_NOT_FOUND'; end if;
 if not public.can_manage_cafe(v_old.cafe_id) then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if btrim(coalesce(p_first_name,''))='' or btrim(coalesce(p_last_name,''))='' then raise exception 'NAME_REQUIRED'; end if;
 if v_phone !~ '^09[0-9]{9}$' then raise exception 'INVALID_PHONE'; end if;
 if exists(select 1 from public.customers where cafe_id=v_old.cafe_id and phone=v_phone and id<>p_customer_id) then raise exception 'PHONE_EXISTS'; end if;
 update public.customers set first_name=btrim(p_first_name),last_name=btrim(p_last_name),phone=v_phone,
  photo_path=coalesce(nullif(btrim(coalesce(p_photo_path,'')),''),photo_path),updated_at=now() where id=p_customer_id;
 insert into public.audit_logs(actor_auth_user_id,cafe_id,action,entity_type,entity_id,details)
 values(auth.uid(),v_old.cafe_id,'customer_updated','customer',p_customer_id,
  jsonb_build_object('old_phone',v_old.phone,'new_phone',v_phone));
 return jsonb_build_object('ok',true,'customer_id',p_customer_id,'phone',v_phone);
end $$;

-- The one-argument legacy history RPC has no tenant filter and is no longer callable.
revoke all on function public.staff_customer_history(text) from public,anon,authenticated;

commit;


-- Subscription cancellation is manager-scoped; platform admins retain oversight.
create or replace function public.admin_cancel_subscription(p_subscription_id uuid,p_reason text default null)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare v_staff public.staff%rowtype; v_sub public.subscriptions%rowtype;
begin
 select * into v_staff from public.staff where auth_user_id=auth.uid() and is_active
  and role in ('admin'::public.staff_role,'manager'::public.staff_role);
 if not found then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 select * into v_sub from public.subscriptions where id=p_subscription_id for update;
 if not found then raise exception 'SUBSCRIPTION_NOT_FOUND'; end if;
 if not public.is_admin() and v_staff.cafe_id is distinct from v_sub.cafe_id then
  raise exception 'CROSS_CAFE_ACCESS' using errcode='42501';
 end if;
 if v_sub.status='cancelled' then raise exception 'ALREADY_CANCELLED'; end if;
 if exists(select 1 from public.subscriptions where customer_id=v_sub.customer_id and cafe_id=v_sub.cafe_id
  and status<>'cancelled' and id<>v_sub.id and starts_at>=v_sub.expires_at) then
  raise exception 'CANCEL_LATER_SUBSCRIPTION_FIRST';
 end if;
 update public.subscriptions set status='cancelled' where id=v_sub.id;
 update public.payments set status='voided' where id=v_sub.payment_id and cafe_id=v_sub.cafe_id;
 insert into public.audit_logs(actor_auth_user_id,cafe_id,action,entity_type,entity_id,details)
 values(auth.uid(),v_sub.cafe_id,'subscription_cancelled','subscription',v_sub.id,
  jsonb_build_object('customer_id',v_sub.customer_id,'payment_id',v_sub.payment_id,
   'amount_irr',v_sub.price_snapshot_irr,'reason',nullif(btrim(p_reason),'')));
 return jsonb_build_object('subscription_id',v_sub.id,'voided_amount_irr',v_sub.price_snapshot_irr);
end $function$;

-- Generic staff creation is reserved for platform administrators; cafe owners
-- are provisioned only together with a cafe via admin_create_cafe.
create or replace function public.create_staff(p_email text,p_password text,p_full_name text,p_role public.staff_role default 'admin'::public.staff_role)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_email text:=lower(btrim(coalesce(p_email,''))); v_uid uuid:=gen_random_uuid(); v_sid uuid;
begin
 if not public.is_admin() then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if p_role<>'admin'::public.staff_role then raise exception 'ROLE_NOT_ALLOWED'; end if;
 if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\\.[^@[:space:]]+$' then raise exception 'INVALID_EMAIL'; end if;
 if length(coalesce(p_password,''))<8 then raise exception 'WEAK_PASSWORD'; end if;
 if btrim(coalesce(p_full_name,''))='' then raise exception 'NAME_REQUIRED'; end if;
 if exists(select 1 from auth.users where lower(email)=v_email) then raise exception 'EMAIL_EXISTS'; end if;
 insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,
  email_change_token_new,email_change,email_change_token_current,phone_change,phone_change_token,reauthentication_token)
 values('00000000-0000-0000-0000-000000000000',v_uid,'authenticated','authenticated',v_email,
  extensions.crypt(p_password,extensions.gen_salt('bf')),now(),
  '{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,now(),now(),'','','','','','','','');
 insert into auth.identities(id,user_id,identity_data,provider,provider_id,last_sign_in_at,created_at,updated_at)
 values(gen_random_uuid(),v_uid,jsonb_build_object('sub',v_uid::text,'email',v_email,'email_verified',true),
  'email',v_uid::text,now(),now(),now());
 insert into public.staff(auth_user_id,full_name,role) values(v_uid,btrim(p_full_name),'admin'::public.staff_role) returning id into v_sid;
 insert into public.audit_logs(actor_auth_user_id,action,entity_type,entity_id,details)
 values(auth.uid(),'platform_admin_created','staff',v_sid,jsonb_build_object('email',v_email));
 return v_sid;
end $function$;

