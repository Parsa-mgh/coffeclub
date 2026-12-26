CREATE OR REPLACE FUNCTION public.manager_dashboard_insights()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_cafe_id uuid := public.current_staff_cafe_id();
  v_today date := (now() at time zone 'Asia/Tehran')::date;
  v_from date := (now() at time zone 'Asia/Tehran')::date - 29;
  v_prev_from date := (now() at time zone 'Asia/Tehran')::date - 59;
  v_revenue bigint; v_prev_revenue bigint; v_customer_days bigint; v_redemptions bigint;
begin
  if not public.is_manager() or v_cafe_id is null then raise exception 'FORBIDDEN' using errcode='42501'; end if;
  select coalesce(sum(p.amount_irr),0) into v_revenue from public.payments p where p.cafe_id=v_cafe_id and p.status='paid' and (p.paid_at at time zone 'Asia/Tehran')::date between v_from and v_today;
  select coalesce(sum(p.amount_irr),0) into v_prev_revenue from public.payments p where p.cafe_id=v_cafe_id and p.status='paid' and (p.paid_at at time zone 'Asia/Tehran')::date between v_prev_from and v_from-1;
  select count(*) into v_redemptions from public.redemptions r where r.cafe_id=v_cafe_id and r.business_date between v_from and v_today;
  select count(*) into v_customer_days from (
    select distinct s.customer_id,d::date as active_day
    from public.subscriptions s
    cross join generate_series(v_from::timestamp,v_today::timestamp,interval '1 day') d
    where s.cafe_id=v_cafe_id and s.status<>'cancelled'
      and (s.starts_at at time zone 'Asia/Tehran')::date<=d::date
      and (s.expires_at at time zone 'Asia/Tehran')::date>d::date
  ) active_customer_days;
  return jsonb_build_object(
    'today',v_today,'revenue_30d_irr',v_revenue,'previous_revenue_30d_irr',v_prev_revenue,
    'revenue_change_pct',case when v_prev_revenue=0 then null else round(((v_revenue-v_prev_revenue)::numeric/v_prev_revenue)*100,1) end,
    'payments_30d',(select count(*) from public.payments p where p.cafe_id=v_cafe_id and p.status='paid' and (p.paid_at at time zone 'Asia/Tehran')::date between v_from and v_today),
    'average_payment_irr',(select coalesce(round(avg(p.amount_irr)),0) from public.payments p where p.cafe_id=v_cafe_id and p.status='paid' and (p.paid_at at time zone 'Asia/Tehran')::date between v_from and v_today),
    'revenue_today_irr',(select coalesce(sum(p.amount_irr),0) from public.payments p where p.cafe_id=v_cafe_id and p.status='paid' and (p.paid_at at time zone 'Asia/Tehran')::date=v_today),
    'new_customers_30d',(select count(*) from public.customers c where c.cafe_id=v_cafe_id and (c.created_at at time zone 'Asia/Tehran')::date between v_from and v_today),
    'active_subscriptions',(select count(distinct s.customer_id) from public.subscriptions s where s.cafe_id=v_cafe_id and s.status<>'cancelled' and s.starts_at<=now() and s.expires_at>now()),
    'expiring_7d',(select count(distinct s.customer_id) from public.subscriptions s where s.cafe_id=v_cafe_id and s.status<>'cancelled' and s.expires_at>now() and s.expires_at<=now()+interval '7 days' and not exists(select 1 from public.subscriptions s2 where s2.customer_id=s.customer_id and s2.cafe_id=v_cafe_id and s2.status<>'cancelled' and s2.starts_at>=s.expires_at)),
    'redemptions_30d',v_redemptions,'customer_days_30d',v_customer_days,
    'usage_rate',case when v_customer_days=0 then null else round(v_redemptions::numeric/v_customer_days,3) end,
    'repeat_customers_30d',(select count(*) from (select s.customer_id from public.subscriptions s join public.payments p on p.id=s.payment_id where s.cafe_id=v_cafe_id and p.cafe_id=v_cafe_id and p.status='paid' and (p.paid_at at time zone 'Asia/Tehran')::date between v_from and v_today group by s.customer_id having count(*)>1) repeaters),
    'daily',(select coalesce(jsonb_agg(to_jsonb(x) order by x.day_key),'[]'::jsonb) from (select d::date as day_key,coalesce(sum(p.amount_irr),0) as revenue_irr,count(p.id) as payments from generate_series(v_from::timestamp,v_today::timestamp,interval '1 day') d left join public.payments p on p.cafe_id=v_cafe_id and p.status='paid' and (p.paid_at at time zone 'Asia/Tehran')::date=d::date group by d) x),
    'top_coffees',(select coalesce(jsonb_agg(to_jsonb(x) order by x.count desc),'[]'::jsonb) from (select m.name,count(*) as count from public.redemptions r join public.coffee_menu m on m.id=r.coffee_id and m.cafe_id=v_cafe_id where r.cafe_id=v_cafe_id and r.business_date between v_from and v_today group by m.name order by count(*) desc limit 5) x),
    'operator_activity',(select coalesce(jsonb_agg(to_jsonb(x) order by x.redemptions desc),'[]'::jsonb) from (select st.id,st.full_name,st.is_active,count(r.id) as redemptions from public.staff st left join public.redemptions r on r.operator_id=st.id and r.cafe_id=v_cafe_id and r.business_date between v_from and v_today where st.cafe_id=v_cafe_id and st.role='operator'::public.staff_role group by st.id,st.full_name,st.is_active order by redemptions desc limit 8) x)
  );
end $function$;
revoke all on function public.manager_dashboard_insights() from public;
grant execute on function public.manager_dashboard_insights() to authenticated;
