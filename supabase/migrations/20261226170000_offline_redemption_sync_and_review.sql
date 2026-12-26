create table if not exists public.offline_redemption_events (
  id uuid primary key default gen_random_uuid(),
  operation_id uuid not null unique,
  cafe_id uuid not null references public.cafes(id) on delete cascade,
  operator_id uuid not null references public.staff(id),
  phone text not null,
  customer_id uuid references public.customers(id),
  coffee_id uuid not null references public.coffee_menu(id),
  recorded_at timestamptz not null,
  synced_at timestamptz not null default now(),
  status text not null default 'pending_review'
    check (status in ('processing','synced','pending_review','approved','rejected')),
  reason text,
  redemption_id uuid references public.redemptions(id),
  reviewed_by uuid references public.staff(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists offline_redemption_events_cafe_status_idx
  on public.offline_redemption_events(cafe_id,status,created_at desc);
alter table public.offline_redemption_events enable row level security;
revoke all on public.offline_redemption_events from public, anon, authenticated;

create or replace function public.submit_offline_redemption(
  p_operation_id uuid,p_phone text,p_coffee_id uuid,p_recorded_at timestamptz
) returns jsonb language plpgsql security definer set search_path to ''
as $$
declare
  v_staff public.staff%rowtype;
  v_customer public.customers%rowtype;
  v_sub public.subscriptions%rowtype;
  v_coffee public.coffee_menu%rowtype;
  v_event public.offline_redemption_events%rowtype;
  v_phone text;
  v_reason text;
  v_today date := (now() at time zone 'Asia/Tehran')::date;
  v_redemption uuid;
begin
  select * into v_staff from public.staff
   where auth_user_id=(select auth.uid()) and is_active and role='operator' limit 1;
  if not found then raise exception 'FORBIDDEN' using errcode='42501'; end if;
  if p_operation_id is null or p_coffee_id is null or p_recorded_at is null then raise exception 'INVALID_OFFLINE_RECORD'; end if;
  v_phone := regexp_replace(coalesce(p_phone,''),'[^0-9]','','g');
  if v_phone !~ '^09[0-9]{9}$' then raise exception 'INVALID_PHONE'; end if;
  insert into public.offline_redemption_events(operation_id,cafe_id,operator_id,phone,coffee_id,recorded_at,status)
  values(p_operation_id,v_staff.cafe_id,v_staff.id,v_phone,p_coffee_id,p_recorded_at,'processing')
  on conflict(operation_id) do nothing;
  select * into v_event from public.offline_redemption_events where operation_id=p_operation_id for update;
  if v_event.operator_id<>v_staff.id or v_event.cafe_id<>v_staff.cafe_id then raise exception 'OFFLINE_OPERATION_CONFLICT' using errcode='42501'; end if;
  if v_event.status<>'processing' then return jsonb_build_object('operation_id',v_event.operation_id,'status',v_event.status,'reason',v_event.reason); end if;

  select * into v_customer from public.customers
   where cafe_id=v_staff.cafe_id and regexp_replace(phone,'[^0-9]','','g')=v_phone limit 1;
  if not found then
    v_reason := 'مشتری با این شماره در کافه پیدا نشد.';
  else
    select * into v_sub from public.subscriptions
     where customer_id=v_customer.id and cafe_id=v_staff.cafe_id and status<>'cancelled'
       and starts_at<=now() and expires_at>now() order by expires_at desc limit 1;
    if not found then
      v_reason := 'اشتراک فعال برای مشتری پیدا نشد.';
    else
      select m.* into v_coffee from public.coffee_menu m
       join public.plan_menu_items pmi on pmi.coffee_id=m.id and pmi.plan_id=v_sub.plan_id
       where m.id=p_coffee_id and m.cafe_id=v_staff.cafe_id and m.is_available;
      if not found then
        v_reason := 'نوشیدنی در پلن فعال مشتری مجاز یا موجود نیست.';
      elsif exists(select 1 from public.redemptions r where r.customer_id=v_customer.id and r.business_date=v_today) then
        v_reason := 'مشتری قبلاً سهمیه امروز را مصرف کرده است.';
      end if;
    end if;
  end if;
  if v_reason is null then
    begin
      insert into public.redemptions(customer_id,subscription_id,coffee_id,operator_id,business_date,cafe_id)
      values(v_customer.id,v_sub.id,v_coffee.id,v_staff.id,v_today,v_staff.cafe_id)
      returning id into v_redemption;
      update public.offline_redemption_events set customer_id=v_customer.id,status='synced',redemption_id=v_redemption,reason=null where id=v_event.id;
      return jsonb_build_object('operation_id',p_operation_id,'status','synced','redemption_id',v_redemption);
    exception when unique_violation then
      v_reason := 'برای این مشتری قبلاً مصرفی در سهمیه امروز ثبت شده است.';
    end;
  end if;
  update public.offline_redemption_events
     set customer_id=case when v_customer.id is not null then v_customer.id else null end,
         status='pending_review',reason=v_reason where id=v_event.id;
  return jsonb_build_object('operation_id',p_operation_id,'status','pending_review','reason',v_reason);
end;
$$;

create or replace function public.manager_offline_redemptions()
returns jsonb language plpgsql security definer set search_path to ''
as $$
declare v_cafe uuid;
begin
  if not public.is_manager() then raise exception 'FORBIDDEN' using errcode='42501'; end if;
  v_cafe:=public.current_staff_cafe_id();
  if v_cafe is null then raise exception 'FORBIDDEN' using errcode='42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',e.id,'phone',e.phone,'customer_name',concat_ws(' ',c.first_name,c.last_name),
      'coffee_name',m.name,'operator_name',s.full_name,'recorded_at',e.recorded_at,
      'synced_at',e.synced_at,'reason',e.reason,'status',e.status
    ) order by e.created_at desc)
    from public.offline_redemption_events e
    left join public.customers c on c.id=e.customer_id
    left join public.coffee_menu m on m.id=e.coffee_id
    left join public.staff s on s.id=e.operator_id
    where e.cafe_id=v_cafe and e.status='pending_review'
  ),'[]'::jsonb);
end;
$$;

create or replace function public.review_offline_redemption(p_event_id uuid,p_decision text)
returns jsonb language plpgsql security definer set search_path to ''
as $$
declare
  v_manager public.staff%rowtype;
  v_event public.offline_redemption_events%rowtype;
  v_customer public.customers%rowtype;
  v_sub public.subscriptions%rowtype;
  v_coffee public.coffee_menu%rowtype;
  v_redemption uuid;
  v_today date := (now() at time zone 'Asia/Tehran')::date;
begin
  select * into v_manager from public.staff
   where auth_user_id=(select auth.uid()) and is_active and role='manager' limit 1;
  if not found then raise exception 'FORBIDDEN' using errcode='42501'; end if;
  if p_decision not in ('approve','reject') then raise exception 'INVALID_DECISION'; end if;
  select * into v_event from public.offline_redemption_events
   where id=p_event_id and cafe_id=v_manager.cafe_id and status='pending_review' for update;
  if not found then raise exception 'OFFLINE_RECORD_NOT_FOUND'; end if;
  if p_decision='reject' then
    update public.offline_redemption_events set status='rejected',reviewed_by=v_manager.id,reviewed_at=now() where id=v_event.id;
    return jsonb_build_object('status','rejected','event_id',v_event.id);
  end if;
  select * into v_customer from public.customers
   where cafe_id=v_manager.cafe_id and regexp_replace(phone,'[^0-9]','','g')=v_event.phone limit 1;
  if not found then raise exception 'CUSTOMER_NOT_FOUND'; end if;
  select * into v_sub from public.subscriptions
   where customer_id=v_customer.id and cafe_id=v_manager.cafe_id and status<>'cancelled'
     and starts_at<=now() and expires_at>now() order by expires_at desc limit 1;
  if not found then raise exception 'NO_ACTIVE_SUBSCRIPTION'; end if;
  select m.* into v_coffee from public.coffee_menu m
   join public.plan_menu_items pmi on pmi.coffee_id=m.id and pmi.plan_id=v_sub.plan_id
   where m.id=v_event.coffee_id and m.cafe_id=v_manager.cafe_id and m.is_available;
  if not found then raise exception 'COFFEE_NOT_ALLOWED'; end if;
  insert into public.redemptions(customer_id,subscription_id,coffee_id,operator_id,business_date,cafe_id)
  values(v_customer.id,v_sub.id,v_coffee.id,v_event.operator_id,v_today,v_manager.cafe_id)
  returning id into v_redemption;
  update public.offline_redemption_events set customer_id=v_customer.id,status='approved',redemption_id=v_redemption,
    reviewed_by=v_manager.id,reviewed_at=now(),reason=null where id=v_event.id;
  return jsonb_build_object('status','approved','event_id',v_event.id,'redemption_id',v_redemption);
end;
$$;

revoke all on function public.submit_offline_redemption(uuid,text,uuid,timestamptz) from public,anon;
revoke all on function public.manager_offline_redemptions() from public,anon;
revoke all on function public.review_offline_redemption(uuid,text) from public,anon;
grant execute on function public.submit_offline_redemption(uuid,text,uuid,timestamptz) to authenticated;
grant execute on function public.manager_offline_redemptions() to authenticated;
grant execute on function public.review_offline_redemption(uuid,text) to authenticated;
