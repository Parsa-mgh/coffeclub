-- Close remaining SECURITY DEFINER cross-tenant paths.
begin;

create or replace function public.set_insert_cafe_id()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_cafe uuid;
begin
 v_cafe:=coalesce(public.current_staff_cafe_id(),public.current_customer_cafe_id());
 if public.is_admin() then
  if new.cafe_id is null then raise exception 'CAFE_CONTEXT_REQUIRED' using errcode='22023'; end if;
 elsif v_cafe is null then
  raise exception 'FORBIDDEN' using errcode='42501';
 elsif new.cafe_id is null then
  new.cafe_id:=v_cafe;
 elsif new.cafe_id<>v_cafe then
  raise exception 'CROSS_CAFE_ACCESS' using errcode='42501';
 end if;
 return new;
end $$;

create or replace function public.generate_qr()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_customer public.customers%rowtype; v_raw text; v_exp timestamptz:=now()+interval '2 minutes';
begin
 select * into v_customer from public.customers where auth_user_id=auth.uid();
 if not found then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if not exists(select 1 from public.subscriptions where customer_id=v_customer.id and cafe_id=v_customer.cafe_id
   and status<>'cancelled' and starts_at<=now() and expires_at>now()) then raise exception 'NO_ACTIVE_SUBSCRIPTION'; end if;
 if exists(select 1 from public.redemptions where customer_id=v_customer.id and cafe_id=v_customer.cafe_id
   and business_date=(now() at time zone 'Asia/Tehran')::date) then raise exception 'ALREADY_REDEEMED_TODAY'; end if;
 delete from public.qr_tokens where customer_id=v_customer.id and cafe_id=v_customer.cafe_id and used_at is null;
 v_raw:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
 insert into public.qr_tokens(customer_id,cafe_id,token_hash,expires_at)
 values(v_customer.id,v_customer.cafe_id,encode(sha256(convert_to(v_raw,'UTF8')),'hex'),v_exp);
 return jsonb_build_object('token',v_raw,'expires_at',v_exp,'expires_in_seconds',120);
end $$;

create or replace function public.lookup_customer(p_phone text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
 v_phone text:=translate(regexp_replace(coalesce(p_phone,''),'\s','','g'),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789');
 v_staff public.staff%rowtype; v_cust public.customers%rowtype; v_sub public.subscriptions%rowtype;
 v_today date:=(now() at time zone 'Asia/Tehran')::date;
begin
 select * into v_staff from public.staff where auth_user_id=auth.uid() and is_active
  and role in ('manager'::public.staff_role,'operator'::public.staff_role);
 if not found or v_staff.cafe_id is null then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 select * into v_cust from public.customers where phone=v_phone and cafe_id=v_staff.cafe_id;
 if not found then raise exception 'CUSTOMER_NOT_FOUND'; end if;
 select * into v_sub from public.subscriptions where customer_id=v_cust.id and cafe_id=v_staff.cafe_id
  and status<>'cancelled' and starts_at<=now() and expires_at>now() order by expires_at desc limit 1;
 if not found then raise exception 'NO_ACTIVE_SUBSCRIPTION'; end if;
 return jsonb_build_object(
  'customer',jsonb_build_object('id',v_cust.id,'first_name',v_cust.first_name,'last_name',v_cust.last_name,'photo_path',v_cust.photo_path),
  'plan',v_sub.plan_name_snapshot,'expires_at',v_sub.expires_at,
  'already_redeemed_today',exists(select 1 from public.redemptions where customer_id=v_cust.id and cafe_id=v_staff.cafe_id and business_date=v_today),
  'allowed_coffees',(select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'name',m.name) order by m.display_order),'[]'::jsonb)
   from public.plan_menu_items pmi join public.coffee_menu m on m.id=pmi.coffee_id and m.cafe_id=v_staff.cafe_id
   where pmi.plan_id=v_sub.plan_id and pmi.cafe_id=v_staff.cafe_id and m.is_available)
 );
end $$;

create or replace function public.lookup_qr(p_token text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_staff public.staff%rowtype; v_tok public.qr_tokens%rowtype; v_cust public.customers%rowtype;
 v_sub public.subscriptions%rowtype; v_today date:=(now() at time zone 'Asia/Tehran')::date;
begin
 select * into v_staff from public.staff where auth_user_id=auth.uid() and is_active
  and role in ('manager'::public.staff_role,'operator'::public.staff_role);
 if not found or v_staff.cafe_id is null then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 select * into v_tok from public.qr_tokens where cafe_id=v_staff.cafe_id
  and token_hash=encode(sha256(convert_to(coalesce(p_token,''),'UTF8')),'hex');
 if not found or v_tok.used_at is not null or v_tok.expires_at<=now() then raise exception 'QR_INVALID_OR_EXPIRED'; end if;
 select * into v_cust from public.customers where id=v_tok.customer_id and cafe_id=v_staff.cafe_id;
 if not found then raise exception 'CUSTOMER_NOT_FOUND'; end if;
 select * into v_sub from public.subscriptions where customer_id=v_cust.id and cafe_id=v_staff.cafe_id
  and status<>'cancelled' and starts_at<=now() and expires_at>now() order by expires_at desc limit 1;
 if not found then raise exception 'NO_ACTIVE_SUBSCRIPTION'; end if;
 return jsonb_build_object(
  'customer',jsonb_build_object('id',v_cust.id,'first_name',v_cust.first_name,'last_name',v_cust.last_name,'photo_path',v_cust.photo_path),
  'plan',v_sub.plan_name_snapshot,'expires_at',v_sub.expires_at,
  'already_redeemed_today',exists(select 1 from public.redemptions where customer_id=v_cust.id and cafe_id=v_staff.cafe_id and business_date=v_today),
  'allowed_coffees',(select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'name',m.name) order by m.display_order),'[]'::jsonb)
   from public.plan_menu_items pmi join public.coffee_menu m on m.id=pmi.coffee_id and m.cafe_id=v_staff.cafe_id
   where pmi.plan_id=v_sub.plan_id and pmi.cafe_id=v_staff.cafe_id and m.is_available)
 );
end $$;

create or replace function public.redeem_for_customer(p_customer_id uuid,p_coffee_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_staff public.staff%rowtype; v_customer public.customers%rowtype; v_sub public.subscriptions%rowtype;
 v_coffee public.coffee_menu%rowtype; v_red uuid; v_today date:=(now() at time zone 'Asia/Tehran')::date;
begin
 select * into v_staff from public.staff where auth_user_id=auth.uid() and is_active
  and role in ('manager'::public.staff_role,'operator'::public.staff_role);
 if not found or v_staff.cafe_id is null then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 select * into v_customer from public.customers where id=p_customer_id and cafe_id=v_staff.cafe_id for update;
 if not found then raise exception 'CUSTOMER_NOT_FOUND'; end if;
 select * into v_sub from public.subscriptions where customer_id=p_customer_id and cafe_id=v_staff.cafe_id
  and status<>'cancelled' and starts_at<=now() and expires_at>now() order by expires_at desc limit 1;
 if not found then raise exception 'NO_ACTIVE_SUBSCRIPTION'; end if;
 select m.* into v_coffee from public.coffee_menu m join public.plan_menu_items pmi
  on pmi.coffee_id=m.id and pmi.plan_id=v_sub.plan_id and pmi.cafe_id=v_staff.cafe_id
  where m.id=p_coffee_id and m.cafe_id=v_staff.cafe_id and m.is_available;
 if not found then raise exception 'COFFEE_NOT_ALLOWED'; end if;
 begin
  insert into public.redemptions(customer_id,cafe_id,subscription_id,coffee_id,operator_id,business_date)
  values(p_customer_id,v_staff.cafe_id,v_sub.id,v_coffee.id,v_staff.id,v_today) returning id into v_red;
 exception when unique_violation then raise exception 'ALREADY_REDEEMED_TODAY';
 end;
 insert into public.audit_logs(actor_auth_user_id,cafe_id,action,entity_type,entity_id,details)
 values(auth.uid(),v_staff.cafe_id,'coffee_redeemed','redemption',v_red,jsonb_build_object('customer_id',p_customer_id,'coffee',v_coffee.name));
 return jsonb_build_object('redemption_id',v_red,'coffee',v_coffee.name,'plan',v_sub.plan_name_snapshot);
end $$;

create or replace function public.redeem_coffee(p_token text,p_coffee_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_staff public.staff%rowtype; v_tok public.qr_tokens%rowtype; v_cust public.customers%rowtype;
 v_sub public.subscriptions%rowtype; v_coffee public.coffee_menu%rowtype; v_red uuid;
 v_today date:=(now() at time zone 'Asia/Tehran')::date;
begin
 select * into v_staff from public.staff where auth_user_id=auth.uid() and is_active
  and role in ('manager'::public.staff_role,'operator'::public.staff_role);
 if not found or v_staff.cafe_id is null then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 select * into v_tok from public.qr_tokens where cafe_id=v_staff.cafe_id
  and token_hash=encode(sha256(convert_to(coalesce(p_token,''),'UTF8')),'hex') for update;
 if not found or v_tok.used_at is not null or v_tok.expires_at<=now() then raise exception 'QR_INVALID_OR_EXPIRED'; end if;
 select * into v_cust from public.customers where id=v_tok.customer_id and cafe_id=v_staff.cafe_id;
 if not found then raise exception 'CUSTOMER_NOT_FOUND'; end if;
 select * into v_sub from public.subscriptions where customer_id=v_cust.id and cafe_id=v_staff.cafe_id
  and status<>'cancelled' and starts_at<=now() and expires_at>now() order by expires_at desc limit 1;
 if not found then raise exception 'NO_ACTIVE_SUBSCRIPTION'; end if;
 select m.* into v_coffee from public.coffee_menu m join public.plan_menu_items pmi
  on pmi.coffee_id=m.id and pmi.plan_id=v_sub.plan_id and pmi.cafe_id=v_staff.cafe_id
  where m.id=p_coffee_id and m.cafe_id=v_staff.cafe_id and m.is_available;
 if not found then raise exception 'COFFEE_NOT_ALLOWED'; end if;
 begin
  insert into public.redemptions(customer_id,cafe_id,subscription_id,coffee_id,operator_id,business_date)
  values(v_cust.id,v_staff.cafe_id,v_sub.id,v_coffee.id,v_staff.id,v_today) returning id into v_red;
 exception when unique_violation then raise exception 'ALREADY_REDEEMED_TODAY';
 end;
 update public.qr_tokens set used_at=now() where id=v_tok.id;
 insert into public.audit_logs(actor_auth_user_id,cafe_id,action,entity_type,entity_id,details)
 values(auth.uid(),v_staff.cafe_id,'coffee_redeemed','redemption',v_red,jsonb_build_object('customer_id',v_cust.id,'coffee',v_coffee.name));
 return jsonb_build_object('redemption_id',v_red,'coffee',v_coffee.name,'plan',v_sub.plan_name_snapshot);
end $$;

create or replace function public.staff_customer_history(p_phone text,p_limit integer default 50)
returns table(redemption_id uuid,coffee_name text,business_date date,redeemed_at timestamptz,redeemed_at_tehran text,operator_name text)
language plpgsql security definer set search_path=''
as $$
declare v_staff public.staff%rowtype; v_phone text:=translate(regexp_replace(coalesce(p_phone,''),'\s','','g'),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'); v_cid uuid;
begin
 select * into v_staff from public.staff where auth_user_id=auth.uid() and is_active
  and role in ('manager'::public.staff_role,'operator'::public.staff_role);
 if not found or v_staff.cafe_id is null then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 select c.id into v_cid from public.customers c where c.phone=v_phone and c.cafe_id=v_staff.cafe_id;
 if v_cid is null then raise exception 'CUSTOMER_NOT_FOUND'; end if;
 return query select r.id,coalesce(m.name,'—')::text,r.business_date,r.redeemed_at,
  to_char(r.redeemed_at at time zone 'Asia/Tehran','YYYY-MM-DD HH24:MI')::text,coalesce(st.full_name,'—')::text
 from public.redemptions r left join public.coffee_menu m on m.id=r.coffee_id and m.cafe_id=v_staff.cafe_id
 left join public.staff st on st.id=r.operator_id and st.cafe_id=v_staff.cafe_id
 where r.customer_id=v_cid and r.cafe_id=v_staff.cafe_id order by r.redeemed_at desc
 limit greatest(1,least(coalesce(p_limit,50),200));
end $$;

-- Existing public catalogue stays backwards-compatible but only serves the original cafe.
create or replace function public.public_catalog_for_cafe(p_slug text)
returns jsonb language sql stable security definer set search_path=''
as $$
 select jsonb_build_object('cafe',c.name,'slug',c.slug,'plans',coalesce((
  select jsonb_agg(jsonb_build_object(
   'code',p.code,'name',p.name,'description',p.description,'duration_months',p.duration_months,
   'price_toman',p.price_irr/10,'per_coffee_toman',round(p.price_irr/10.0/(p.duration_months*30)),
   'menu',(select coalesce(jsonb_agg(jsonb_build_object('name',m.name,'description',m.description,
    'image_path',m.image_path,'price_toman',m.price_irr/10) order by m.display_order),'[]'::jsonb)
    from public.plan_menu_items pmi join public.coffee_menu m on m.id=pmi.coffee_id and m.cafe_id=c.id
    where pmi.plan_id=p.id and pmi.cafe_id=c.id and m.is_available)
  ) order by p.price_irr) from public.subscription_plans p where p.cafe_id=c.id and p.is_active
 ),'[]'::jsonb))
 from public.cafes c where c.slug=p_slug and c.is_active
$$;

create or replace function public.public_catalog()
returns jsonb language sql stable security definer set search_path=''
as $$
 select coalesce(public.public_catalog_for_cafe('legacy-coffee-club'),'{"plans": []}'::jsonb)
$$;


commit;
