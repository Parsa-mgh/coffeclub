-- Make customer savings tell a clear value story.
-- The subscription payment uses its immutable purchase-time snapshot.
-- Drink value is explicitly based on current menu prices and is labelled approximate in the UI.
create or replace function public.my_overview()
returns jsonb
language plpgsql
stable
set search_path = ''
as $function$
declare
  v_c public.customers%rowtype;
  v_sub public.subscriptions%rowtype;
  v_next public.subscriptions%rowtype;
  v_today date := (now() at time zone 'Asia/Tehran')::date;
  v_used int := 0;
  v_streak int := 0;
  v_last date;
  v_menu_value bigint := 0;
  v_paid bigint := 0;
  v_days_left int := 0;
  v_period_days int := 1;
  v_saved bigint := 0;
begin
  select * into v_c from public.customers
  where auth_user_id = (select auth.uid());
  if not found then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select * into v_sub from public.subscriptions
  where customer_id = v_c.id and status <> 'cancelled'
    and starts_at <= now() and expires_at > now()
  order by expires_at desc limit 1;

  select * into v_next from public.subscriptions
  where customer_id = v_c.id and status <> 'cancelled'
    and starts_at > now()
  order by starts_at limit 1;

  if v_sub.id is not null then
    select count(*) into v_used from public.redemptions
    where subscription_id = v_sub.id;
    v_paid := coalesce(v_sub.price_snapshot_irr, 0);
    v_days_left := greatest(0, ceil(extract(epoch from (v_sub.expires_at - now())) / 86400)::int);
    v_period_days := greatest(1,
      (v_sub.expires_at at time zone 'Asia/Tehran')::date
      - (v_sub.starts_at at time zone 'Asia/Tehran')::date);
    select coalesce(sum(coalesce(m.price_irr, 0)), 0)::bigint into v_menu_value
    from public.redemptions r
    left join public.coffee_menu m on m.id = r.coffee_id
    where r.subscription_id = v_sub.id;
    v_saved := v_menu_value - v_paid;
  end if;

  select max(business_date) into v_last from public.redemptions where customer_id = v_c.id;
  if v_last is not null and v_last >= v_today - 1 then
    select count(*) into v_streak from (
      select bd + (row_number() over (order by bd desc))::int as g
      from (select distinct business_date as bd from public.redemptions where customer_id = v_c.id) d
    ) x where g = v_last + 1;
  end if;

  return jsonb_build_object(
    'customer', jsonb_build_object('first_name', v_c.first_name, 'last_name', v_c.last_name, 'phone', v_c.phone),
    'active', case when v_sub.id is null then null else jsonb_build_object(
      'plan', v_sub.plan_name_snapshot, 'code', v_sub.plan_code_snapshot,
      'starts_at', v_sub.starts_at, 'expires_at', v_sub.expires_at,
      'days_left', v_days_left, 'coffees_redeemed', v_used,
      'allowed_menu', (select coalesce(jsonb_agg(jsonb_build_object(
        'name', m.name, 'description', m.description, 'image_path', m.image_path, 'price_toman', m.price_irr / 10
      ) order by m.display_order), '[]'::jsonb)
      from public.plan_menu_items pmi join public.coffee_menu m on m.id = pmi.coffee_id
      where pmi.plan_id = v_sub.plan_id and m.is_available)
    ) end,
    'next', case when v_next.id is null then null else jsonb_build_object(
      'plan', v_next.plan_name_snapshot, 'starts_at', v_next.starts_at, 'expires_at', v_next.expires_at
    ) end,
    'today_redeemed', exists (select 1 from public.redemptions
      where customer_id = v_c.id and business_date = v_today),
    'streak_days', v_streak,
    'savings', case when v_sub.id is null then null else jsonb_build_object(
      'menu_value_toman', round(v_menu_value / 10.0),
      'paid_toman', round(v_paid / 10.0),
      'saved_toman', round(v_saved / 10.0),
      'coffees', v_used, 'days_left', v_days_left, 'period_days', v_period_days
    ) end,
    'notice', case
      when v_sub.id is null and v_next.id is null then 'اشتراک فعالی ندارید؛ برای تهیه‌ی اشتراک به کافه مراجعه کنید'
      when v_sub.id is not null and v_next.id is null and v_sub.expires_at <= now() + interval '5 days'
        then 'اشتراک شما چند روز دیگر تمام می‌شود؛ برای تمدید به کافه مراجعه کنید'
      else null end
  );
end
$function$;

revoke execute on function public.my_overview() from public;
revoke execute on function public.my_overview() from anon;
grant execute on function public.my_overview() to authenticated;
