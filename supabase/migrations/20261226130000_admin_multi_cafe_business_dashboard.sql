CREATE OR REPLACE FUNCTION public.admin_business_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  return (
    select coalesce(jsonb_agg(to_jsonb(x) order by x.display_order, x.created_at desc), '[]'::jsonb)
    from (
      select
        c.id, c.name, c.slug, c.is_active, c.owner_manager_id,
        c.address, c.description, c.image_path, c.display_order, c.created_at,
        owner.full_name as manager_name,
        (select count(*) from public.staff st where st.cafe_id = c.id and st.role = 'operator'::public.staff_role) as operators_total,
        (select count(*) from public.staff st where st.cafe_id = c.id and st.role = 'operator'::public.staff_role and st.is_active) as operators_active,
        (select count(*) from public.customers cu where cu.cafe_id = c.id) as customers_total,
        (select count(distinct su.customer_id) from public.subscriptions su
          where su.cafe_id = c.id and su.status <> 'cancelled'
            and su.starts_at <= now() and su.expires_at > now()) as active_subscriptions,
        (select count(*) from public.subscription_plans pl where pl.cafe_id = c.id) as plans_total,
        (select count(*) from public.subscription_plans pl where pl.cafe_id = c.id and pl.is_active) as plans_active,
        (select coalesce(sum(pa.amount_irr),0) from public.payments pa
          where pa.cafe_id = c.id and pa.status = 'paid'
            and (pa.paid_at at time zone 'Asia/Tehran')::date >= (now() at time zone 'Asia/Tehran')::date - 29
            and (pa.paid_at at time zone 'Asia/Tehran')::date <= (now() at time zone 'Asia/Tehran')::date) as revenue_30d_irr,
        (select count(*) from public.redemptions re
          where re.cafe_id = c.id
            and re.business_date between (now() at time zone 'Asia/Tehran')::date - 29
                                     and (now() at time zone 'Asia/Tehran')::date) as redemptions_30d
      from public.cafes c
      left join public.staff owner on owner.id = c.owner_manager_id
    ) x
  );
end
$function$;

CREATE OR REPLACE FUNCTION public.admin_cafe_analytics(p_cafe_id uuid, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_to date := coalesce(p_to, (now() at time zone 'Asia/Tehran')::date);
  v_from date := coalesce(p_from, coalesce(p_to, (now() at time zone 'Asia/Tehran')::date) - 29);
  v_customer_days bigint;
  v_redemptions bigint;
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_cafe_id is null or not exists (select 1 from public.cafes c where c.id=p_cafe_id) then
    raise exception 'CAFE_NOT_FOUND' using errcode = '22023';
  end if;
  if v_from > v_to or v_to - v_from > 365 then
    raise exception 'INVALID_RANGE' using errcode = '22023';
  end if;

  select coalesce(sum(greatest(0,
    least((s.expires_at at time zone 'Asia/Tehran')::date, v_to + 1)
    - greatest((s.starts_at at time zone 'Asia/Tehran')::date, v_from)
  )),0) into v_customer_days
  from public.subscriptions s
  where s.cafe_id=p_cafe_id and s.status <> 'cancelled'
    and (s.starts_at at time zone 'Asia/Tehran')::date <= v_to
    and (s.expires_at at time zone 'Asia/Tehran')::date > v_from;

  select count(*) into v_redemptions from public.redemptions r
    where r.cafe_id=p_cafe_id and r.business_date between v_from and v_to;

  return jsonb_build_object(
    'from',v_from,'to',v_to,
    'revenue_irr',(select coalesce(sum(p.amount_irr),0) from public.payments p
      where p.cafe_id=p_cafe_id and p.status='paid'
        and (p.paid_at at time zone 'Asia/Tehran')::date between v_from and v_to),
    'payments_count',(select count(*) from public.payments p where p.cafe_id=p_cafe_id and p.status='paid'
      and (p.paid_at at time zone 'Asia/Tehran')::date between v_from and v_to),
    'average_payment_irr',(select coalesce(round(avg(p.amount_irr)),0) from public.payments p
      where p.cafe_id=p_cafe_id and p.status='paid'
        and (p.paid_at at time zone 'Asia/Tehran')::date between v_from and v_to),
    'new_customers',(select count(*) from public.customers c where c.cafe_id=p_cafe_id
      and (c.created_at at time zone 'Asia/Tehran')::date between v_from and v_to),
    'active_subscriptions',(select count(distinct s.customer_id) from public.subscriptions s
      where s.cafe_id=p_cafe_id and s.status <> 'cancelled' and s.starts_at <= now() and s.expires_at > now()),
    'redemptions_total',v_redemptions,
    'customer_days',v_customer_days,
    'usage_rate',case when v_customer_days=0 then null else round(v_redemptions::numeric/v_customer_days,3) end,
    'new_vs_renewal',(select jsonb_build_object(
      'new',count(*) filter (where is_new),
      'renewal',count(*) filter (where not is_new)
    ) from (
      select not exists (select 1 from public.subscriptions s0
        where s0.customer_id=s.customer_id and s0.status <> 'cancelled' and s0.starts_at < s.starts_at) as is_new
      from public.subscriptions s join public.payments p on p.id=s.payment_id
      where s.cafe_id=p_cafe_id and p.cafe_id=p_cafe_id and p.status='paid'
        and (p.paid_at at time zone 'Asia/Tehran')::date between v_from and v_to
    ) y),
    'by_plan',(select coalesce(jsonb_agg(to_jsonb(x) order by x.revenue_irr desc),'[]'::jsonb) from (
      select s.plan_code_snapshot as plan, max(s.plan_name_snapshot) as plan_name,
        count(*) as sales, coalesce(sum(p.amount_irr),0) as revenue_irr
      from public.payments p join public.subscriptions s on s.payment_id=p.id
      where p.cafe_id=p_cafe_id and s.cafe_id=p_cafe_id and p.status='paid'
        and (p.paid_at at time zone 'Asia/Tehran')::date between v_from and v_to
      group by s.plan_code_snapshot
    ) x),
    'by_coffee',(select coalesce(jsonb_agg(to_jsonb(x) order by x.redemptions desc),'[]'::jsonb) from (
      select m.name as coffee,count(*) as redemptions
      from public.redemptions r join public.coffee_menu m on m.id=r.coffee_id
      where r.cafe_id=p_cafe_id and m.cafe_id=p_cafe_id and r.business_date between v_from and v_to
      group by m.name
    ) x),
    'daily',(select coalesce(jsonb_agg(to_jsonb(x) order by x.day),'[]'::jsonb) from (
      select d::date as day,coalesce(sum(p.amount_irr),0) as revenue_irr,count(p.id) as payments
      from generate_series(v_from::timestamp,v_to::timestamp,interval '1 day') d
      left join public.payments p on p.cafe_id=p_cafe_id and p.status='paid'
        and (p.paid_at at time zone 'Asia/Tehran')::date=d::date
      group by d
    ) x)
  );
end
$function$;

CREATE OR REPLACE FUNCTION public.admin_cafe_customers(p_cafe_id uuid, p_q text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_q text := translate(btrim(coalesce(p_q,'')), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789');
  v_like text;
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_cafe_id is null or not exists (select 1 from public.cafes c where c.id=p_cafe_id) then
    raise exception 'CAFE_NOT_FOUND' using errcode = '22023';
  end if;
  v_like := replace(replace(replace(v_q, '\\', '\\\\'), '%', '\\%'), '_', '\\_');
  return (
    select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb)
    from (
      select c.id,c.first_name,c.last_name,c.phone,c.created_at,
        (select s.plan_name_snapshot from public.subscriptions s
          where s.customer_id=c.id and s.status <> 'cancelled' and s.starts_at <= now() and s.expires_at > now()
          order by s.expires_at desc limit 1) as plan,
        (select max(s.expires_at) from public.subscriptions s
          where s.customer_id=c.id and s.status <> 'cancelled') as expires_at
      from public.customers c
      where c.cafe_id=p_cafe_id and
        (v_q='' or c.phone like '%' || v_like || '%' or (c.first_name || ' ' || c.last_name) ilike '%' || v_like || '%')
      order by c.created_at desc limit 100
    ) x
  );
end
$function$;

CREATE OR REPLACE FUNCTION public.admin_cafe_summary(p_cafe_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_today date := (now() at time zone 'Asia/Tehran')::date;
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_cafe_id is null or not exists (select 1 from public.cafes c where c.id = p_cafe_id) then
    raise exception 'CAFE_NOT_FOUND' using errcode = '22023';
  end if;

  return jsonb_build_object(
    'customers', (select count(*) from public.customers c where c.cafe_id = p_cafe_id),
    'active_subscriptions', (select count(distinct s.customer_id) from public.subscriptions s
      where s.cafe_id = p_cafe_id and s.status <> 'cancelled' and s.starts_at <= now() and s.expires_at > now()),
    'redeemed_today', (select count(*) from public.redemptions r where r.cafe_id = p_cafe_id and r.business_date = v_today),
    'revenue_today_irr', (select coalesce(sum(p.amount_irr),0) from public.payments p
      where p.cafe_id = p_cafe_id and p.status = 'paid' and (p.paid_at at time zone 'Asia/Tehran')::date = v_today),
    'expiring_soon', (select coalesce(jsonb_agg(to_jsonb(x) order by x.expires_at), '[]'::jsonb) from (
      select c.first_name,c.last_name,c.phone,s.plan_name_snapshot as plan,s.expires_at
      from public.subscriptions s join public.customers c on c.id=s.customer_id
      where s.cafe_id=p_cafe_id and s.status <> 'cancelled' and s.expires_at > now()
        and s.expires_at <= now() + interval '7 days'
        and not exists (select 1 from public.subscriptions s2 where s2.customer_id=s.customer_id
          and s2.status <> 'cancelled' and s2.starts_at >= s.expires_at)
    ) x)
  );
end
$function$;

CREATE OR REPLACE FUNCTION public.admin_create_customer(p_cafe_id uuid, p_phone text, p_first_name text, p_last_name text, p_password text, p_photo_path text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_phone text := translate(regexp_replace(coalesce(p_phone,''),'\\s','','g'),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789');
  v_uid uuid := gen_random_uuid();
  v_email text;
  v_cid uuid;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN' using errcode='42501'; end if;
  if p_cafe_id is null or not exists(select 1 from public.cafes where id=p_cafe_id) then raise exception 'CAFE_NOT_FOUND'; end if;
  if v_phone !~ '^09[0-9]{9}$' then raise exception 'INVALID_PHONE'; end if;
  if length(coalesce(p_password,'')) < 8 then raise exception 'WEAK_PASSWORD'; end if;
  if btrim(coalesce(p_first_name,''))='' or btrim(coalesce(p_last_name,''))='' then raise exception 'NAME_REQUIRED'; end if;
  if exists(select 1 from public.customers where cafe_id=p_cafe_id and phone=v_phone) then raise exception 'PHONE_EXISTS'; end if;
  v_email := v_phone || '+' || replace(p_cafe_id::text,'-','') || '@customers.coffeeclub.app';
  if exists(select 1 from auth.users where lower(email)=lower(v_email)) then raise exception 'AUTH_ALIAS_EXISTS'; end if;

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
  values(v_uid,p_cafe_id,v_phone,btrim(p_first_name),btrim(p_last_name),nullif(btrim(p_photo_path),'')) returning id into v_cid;

  insert into public.audit_logs(actor_auth_user_id,cafe_id,action,entity_type,entity_id,details)
  values(auth.uid(),p_cafe_id,'customer_created','customer',v_cid,jsonb_build_object('phone',v_phone,'by_role','admin'));
  return v_cid;
end
$function$;
revoke all on function public.admin_business_overview() from public;
revoke all on function public.admin_cafe_summary(uuid) from public;
revoke all on function public.admin_cafe_customers(uuid,text) from public;
revoke all on function public.admin_cafe_analytics(uuid,date,date) from public;
revoke all on function public.admin_create_customer(uuid,text,text,text,text,text) from public;
grant execute on function public.admin_business_overview() to authenticated;
grant execute on function public.admin_cafe_summary(uuid) to authenticated;
grant execute on function public.admin_cafe_customers(uuid,text) to authenticated;
grant execute on function public.admin_cafe_analytics(uuid,date,date) to authenticated;
grant execute on function public.admin_create_customer(uuid,text,text,text,text,text) to authenticated;
