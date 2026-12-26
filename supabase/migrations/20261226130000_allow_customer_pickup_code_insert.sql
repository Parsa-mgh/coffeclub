-- Allow the customer-facing pickup-code RPC to insert a token for its own customer.
-- The trigger still derives cafe_id from the authenticated customer's profile.
create or replace function public.set_insert_cafe_id()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_cafe uuid;
begin
  if tg_table_name = 'qr_tokens' then
    select c.cafe_id
      into v_cafe
      from public.customers c
     where c.id = new.customer_id
       and c.auth_user_id = (select auth.uid());

    if not found or v_cafe is null then
      raise exception 'FORBIDDEN' using errcode = '42501';
    end if;

    if new.cafe_id is null then
      new.cafe_id := v_cafe;
    elsif new.cafe_id <> v_cafe then
      raise exception 'CROSS_CAFE_ACCESS' using errcode = '42501';
    end if;

    return new;
  end if;

  v_cafe := public.current_staff_cafe_id();

  if public.is_admin() then
    if new.cafe_id is null then
      raise exception 'CAFE_CONTEXT_REQUIRED' using errcode = '22023';
    end if;
  elsif v_cafe is null then
    raise exception 'FORBIDDEN' using errcode = '42501';
  elsif new.cafe_id is null then
    new.cafe_id := v_cafe;
  elsif new.cafe_id <> v_cafe then
    raise exception 'CROSS_CAFE_ACCESS' using errcode = '42501';
  end if;

  return new;
end
$function$;
