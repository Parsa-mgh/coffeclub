create or replace function public.review_offline_redemption(p_event_id uuid,p_decision text)
returns jsonb language plpgsql security definer set search_path to ''
as $$
declare
 v_manager public.staff%rowtype; v_event public.offline_redemption_events%rowtype; v_customer public.customers%rowtype;
 v_sub public.subscriptions%rowtype; v_coffee public.coffee_menu%rowtype; v_redemption uuid;
 v_today date := (now() at time zone 'Asia/Tehran')::date;
begin
 select * into v_manager from public.staff where auth_user_id=(select auth.uid()) and is_active and role='manager' limit 1;
 if not found then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if p_decision is null or p_decision not in ('approve','reject') then raise exception 'INVALID_DECISION'; end if;
 select * into v_event from public.offline_redemption_events where id=p_event_id and cafe_id=v_manager.cafe_id and status='pending_review' for update;
 if not found then raise exception 'OFFLINE_RECORD_NOT_FOUND'; end if;
 if p_decision='reject' then
  update public.offline_redemption_events set status='rejected',reviewed_by=v_manager.id,reviewed_at=now() where id=v_event.id;
  return jsonb_build_object('status','rejected','event_id',v_event.id);
 end if;
 select * into v_customer from public.customers where cafe_id=v_manager.cafe_id and regexp_replace(phone,'[^0-9]','','g')=v_event.phone limit 1;
 if not found then raise exception 'CUSTOMER_NOT_FOUND'; end if;
 select * into v_sub from public.subscriptions where customer_id=v_customer.id and cafe_id=v_manager.cafe_id and status<>'cancelled' and starts_at<=now() and expires_at>now() order by expires_at desc limit 1;
 if not found then raise exception 'NO_ACTIVE_SUBSCRIPTION'; end if;
 select m.* into v_coffee from public.coffee_menu m join public.plan_menu_items pmi on pmi.coffee_id=m.id and pmi.plan_id=v_sub.plan_id where m.id=v_event.coffee_id and m.cafe_id=v_manager.cafe_id and m.is_available;
 if not found then raise exception 'COFFEE_NOT_ALLOWED'; end if;
 insert into public.redemptions(customer_id,subscription_id,coffee_id,operator_id,business_date,cafe_id)
 values(v_customer.id,v_sub.id,v_coffee.id,v_event.operator_id,v_today,v_manager.cafe_id) returning id into v_redemption;
 update public.offline_redemption_events set customer_id=v_customer.id,status='approved',redemption_id=v_redemption,reviewed_by=v_manager.id,reviewed_at=now(),reason=null where id=v_event.id;
 return jsonb_build_object('status','approved','event_id',v_event.id,'redemption_id',v_redemption);
end;
$$;