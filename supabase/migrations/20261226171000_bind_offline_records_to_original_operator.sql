drop function if exists public.submit_offline_redemption(uuid,text,uuid,timestamptz);
create or replace function public.submit_offline_redemption(
 p_operation_id uuid,p_operator_id uuid,p_phone text,p_coffee_id uuid,p_recorded_at timestamptz
) returns jsonb language plpgsql security definer set search_path to ''
as $$
declare
 v_staff public.staff%rowtype; v_customer public.customers%rowtype; v_sub public.subscriptions%rowtype;
 v_coffee public.coffee_menu%rowtype; v_event public.offline_redemption_events%rowtype;
 v_phone text; v_reason text; v_today date := (now() at time zone 'Asia/Tehran')::date; v_redemption uuid;
begin
 select * into v_staff from public.staff where auth_user_id=(select auth.uid()) and is_active and role='operator' limit 1;
 if not found or p_operator_id is distinct from v_staff.id then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if p_operation_id is null or p_coffee_id is null or p_recorded_at is null then raise exception 'INVALID_OFFLINE_RECORD'; end if;
 v_phone:=regexp_replace(coalesce(p_phone,''),'[^0-9]','','g');
 if v_phone !~ '^09[0-9]{9}$' then raise exception 'INVALID_PHONE'; end if;
 insert into public.offline_redemption_events(operation_id,cafe_id,operator_id,phone,coffee_id,recorded_at,status)
 values(p_operation_id,v_staff.cafe_id,v_staff.id,v_phone,p_coffee_id,p_recorded_at,'processing')
 on conflict(operation_id) do nothing;
 select * into v_event from public.offline_redemption_events where operation_id=p_operation_id for update;
 if v_event.operator_id<>v_staff.id or v_event.cafe_id<>v_staff.cafe_id then raise exception 'OFFLINE_OPERATION_CONFLICT' using errcode='42501'; end if;
 if v_event.status<>'processing' then return jsonb_build_object('operation_id',v_event.operation_id,'status',v_event.status,'reason',v_event.reason); end if;
 select * into v_customer from public.customers where cafe_id=v_staff.cafe_id and regexp_replace(phone,'[^0-9]','','g')=v_phone limit 1;
 if not found then v_reason:='مشتری با این شماره در کافه پیدا نشد.';
 else
  select * into v_sub from public.subscriptions where customer_id=v_customer.id and cafe_id=v_staff.cafe_id and status<>'cancelled' and starts_at<=now() and expires_at>now() order by expires_at desc limit 1;
  if not found then v_reason:='اشتراک فعال برای مشتری پیدا نشد.';
  else
   select m.* into v_coffee from public.coffee_menu m join public.plan_menu_items pmi on pmi.coffee_id=m.id and pmi.plan_id=v_sub.plan_id where m.id=p_coffee_id and m.cafe_id=v_staff.cafe_id and m.is_available;
   if not found then v_reason:='نوشیدنی در پلن فعال مشتری مجاز یا موجود نیست.';
   elsif exists(select 1 from public.redemptions r where r.customer_id=v_customer.id and r.business_date=v_today) then v_reason:='مشتری قبلاً سهمیه امروز را مصرف کرده است.';
   end if;
  end if;
 end if;
 if v_reason is null then
  begin
   insert into public.redemptions(customer_id,subscription_id,coffee_id,operator_id,business_date,cafe_id) values(v_customer.id,v_sub.id,v_coffee.id,v_staff.id,v_today,v_staff.cafe_id) returning id into v_redemption;
   update public.offline_redemption_events set customer_id=v_customer.id,status='synced',redemption_id=v_redemption,reason=null where id=v_event.id;
   return jsonb_build_object('operation_id',p_operation_id,'status','synced','redemption_id',v_redemption);
  exception when unique_violation then v_reason:='برای این مشتری قبلاً مصرفی در سهمیه امروز ثبت شده است.';
  end;
 end if;
 update public.offline_redemption_events set customer_id=v_customer.id,status='pending_review',reason=v_reason where id=v_event.id;
 return jsonb_build_object('operation_id',p_operation_id,'status','pending_review','reason',v_reason);
end;
$$;
revoke all on function public.submit_offline_redemption(uuid,uuid,text,uuid,timestamptz) from public,anon;
grant execute on function public.submit_offline_redemption(uuid,uuid,text,uuid,timestamptz) to authenticated;
