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
revoke all on function public.admin_create_customer(uuid,text,text,text,text,text) from public;
grant execute on function public.admin_create_customer(uuid,text,text,text,text,text) to authenticated;
