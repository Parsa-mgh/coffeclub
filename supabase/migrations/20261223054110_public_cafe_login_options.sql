-- Public cafe identifiers let phone-based customers choose the correct tenant login identity.
create or replace function public.public_cafe_login_options()
returns jsonb language sql stable security definer set search_path=''
as $function$
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'slug',slug) order by name),'[]'::jsonb)
 from public.cafes where is_active
$function$;
