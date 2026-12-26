-- Replace long QR bearer tokens with short-lived, one-time four-digit pickup codes.
create unique index if not exists qr_tokens_unused_hash_uidx
  on public.qr_tokens (token_hash)
  where used_at is null;

create or replace function public.generate_qr()
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_customer public.customers%rowtype;
  v_code text;
  v_hash text;
  v_exp timestamptz := now() + interval '2 minutes';
  v_bytes bytea;
  v_attempt int;
  v_created boolean := false;
begin
  select * into v_customer from public.customers
   where auth_user_id = (select auth.uid()) for update;
  if not found then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if not exists (
    select 1 from public.subscriptions
     where customer_id = v_customer.id and status <> 'cancelled'
       and starts_at <= now() and expires_at > now()
  ) then raise exception 'NO_ACTIVE_SUBSCRIPTION'; end if;
  if exists (
    select 1 from public.redemptions
     where customer_id = v_customer.id
       and business_date = (now() at time zone 'Asia/Tehran')::date
  ) then raise exception 'ALREADY_REDEEMED_TODAY'; end if;

  delete from public.qr_tokens
   where customer_id = v_customer.id and used_at is null;
  for v_attempt in 1..20 loop
    v_bytes := extensions.gen_random_bytes(2);
    v_code := (1000 + ((get_byte(v_bytes, 0) * 256 + get_byte(v_bytes, 1)) % 9000))::text;
    v_hash := encode(sha256(convert_to(v_code, 'UTF8')), 'hex');
    if exists (select 1 from public.qr_tokens where token_hash = v_hash and used_at is null) then
      continue;
    end if;
    begin
      insert into public.qr_tokens (customer_id, token_hash, expires_at, cafe_id)
      values (v_customer.id, v_hash, v_exp, v_customer.cafe_id);
      v_created := true;
    exception when unique_violation then
      v_created := false;
    end;
    if v_created then
      return jsonb_build_object('code', v_code, 'expires_at', v_exp, 'expires_in_seconds', 120);
    end if;
  end loop;
  raise exception 'CODE_GENERATION_FAILED';
end
$function$;

create or replace function public.lookup_qr(p_token text)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_staff public.staff%rowtype;
  v_tok public.qr_tokens%rowtype;
  v_sub public.subscriptions%rowtype;
  v_cust public.customers%rowtype;
  v_last timestamptz;
  v_today date := (now() at time zone 'Asia/Tehran')::date;
begin
  select * into v_staff from public.staff
   where auth_user_id = (select auth.uid()) and is_active;
  if not found then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if coalesce(p_token, '') !~ '^[0-9]{4}$' then raise exception 'QR_INVALID_OR_EXPIRED'; end if;

  select * into v_tok from public.qr_tokens
   where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  if not found or v_tok.used_at is not null or v_tok.expires_at <= now()
     or v_staff.cafe_id is distinct from v_tok.cafe_id then
    raise exception 'QR_INVALID_OR_EXPIRED';
  end if;

  select * into v_sub from public.subscriptions
   where customer_id = v_tok.customer_id and status <> 'cancelled'
     and starts_at <= now() and expires_at > now()
   order by expires_at desc limit 1;
  if not found then
    select max(expires_at) into v_last from public.subscriptions
     where customer_id = v_tok.customer_id and status <> 'cancelled';
    raise exception 'NO_ACTIVE_SUBSCRIPTION' using detail = coalesce(v_last::text, 'never');
  end if;
  select * into v_cust from public.customers where id = v_tok.customer_id;
  return jsonb_build_object(
    'customer', jsonb_build_object('id', v_cust.id, 'first_name', v_cust.first_name,
      'last_name', v_cust.last_name, 'photo_path', v_cust.photo_path),
    'plan', v_sub.plan_name_snapshot, 'expires_at', v_sub.expires_at,
    'already_redeemed_today', exists (
      select 1 from public.redemptions
       where customer_id = v_tok.customer_id and business_date = v_today
    ),
    'allowed_coffees', (
      select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name) order by m.display_order), '[]'::jsonb)
        from public.plan_menu_items pmi
        join public.coffee_menu m on m.id = pmi.coffee_id
       where pmi.plan_id = v_sub.plan_id and m.is_available and m.cafe_id = v_tok.cafe_id
    )
  );
end
$function$;

create or replace function public.redeem_coffee(p_token text, p_coffee_id uuid)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_staff public.staff%rowtype;
  v_tok public.qr_tokens%rowtype;
  v_sub public.subscriptions%rowtype;
  v_coffee public.coffee_menu%rowtype;
  v_red_id uuid;
  v_today date := (now() at time zone 'Asia/Tehran')::date;
begin
  select * into v_staff from public.staff
   where auth_user_id = (select auth.uid()) and is_active;
  if not found then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if coalesce(p_token, '') !~ '^[0-9]{4}$' then raise exception 'QR_INVALID_OR_EXPIRED'; end if;

  select * into v_tok from public.qr_tokens
   where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') for update;
  if not found or v_tok.used_at is not null or v_tok.expires_at <= now()
     or v_staff.cafe_id is distinct from v_tok.cafe_id then
    raise exception 'QR_INVALID_OR_EXPIRED';
  end if;

  select * into v_sub from public.subscriptions
   where customer_id = v_tok.customer_id and status <> 'cancelled'
     and starts_at <= now() and expires_at > now()
   order by expires_at desc limit 1;
  if not found then raise exception 'NO_ACTIVE_SUBSCRIPTION'; end if;

  select m.* into v_coffee from public.coffee_menu m
    join public.plan_menu_items pmi on pmi.coffee_id = m.id and pmi.plan_id = v_sub.plan_id
   where m.id = p_coffee_id and m.is_available and m.cafe_id = v_tok.cafe_id;
  if not found then raise exception 'COFFEE_NOT_ALLOWED'; end if;

  begin
    insert into public.redemptions (customer_id, subscription_id, coffee_id, operator_id, business_date)
    values (v_tok.customer_id, v_sub.id, v_coffee.id, v_staff.id, v_today)
    returning id into v_red_id;
  exception when unique_violation then
    raise exception 'ALREADY_REDEEMED_TODAY';
  end;

  update public.qr_tokens set used_at = now() where id = v_tok.id;
  insert into public.audit_logs (actor_auth_user_id, action, entity_type, entity_id, details)
  values ((select auth.uid()), 'coffee_redeemed', 'redemption', v_red_id,
    jsonb_build_object('customer_id', v_tok.customer_id, 'subscription_id', v_sub.id,
      'coffee', v_coffee.name, 'pickup_code_used', true));
  return jsonb_build_object('redemption_id', v_red_id, 'coffee', v_coffee.name,
    'plan', v_sub.plan_name_snapshot);
end
$function$;

revoke all on function public.generate_qr() from public, anon;
grant execute on function public.generate_qr() to authenticated;
revoke all on function public.lookup_qr(text) from public, anon;
grant execute on function public.lookup_qr(text) to authenticated;
revoke all on function public.redeem_coffee(text, uuid) from public, anon;
grant execute on function public.redeem_coffee(text, uuid) to authenticated;
