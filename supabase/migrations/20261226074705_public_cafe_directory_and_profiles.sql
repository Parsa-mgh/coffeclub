alter table public.cafes
  add column if not exists address text,
  add column if not exists description text,
  add column if not exists image_path text,
  add column if not exists display_order integer not null default 0;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cafe-photos', 'cafe-photos', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists cafe_photos_public_read on storage.objects;
create policy cafe_photos_public_read on storage.objects
for select to public using (bucket_id = 'cafe-photos');
drop policy if exists cafe_photos_admin_insert on storage.objects;
create policy cafe_photos_admin_insert on storage.objects
for insert to authenticated with check (bucket_id = 'cafe-photos' and public.is_admin());
drop policy if exists cafe_photos_admin_update on storage.objects;
create policy cafe_photos_admin_update on storage.objects
for update to authenticated using (bucket_id = 'cafe-photos' and public.is_admin())
with check (bucket_id = 'cafe-photos' and public.is_admin());
drop policy if exists cafe_photos_admin_delete on storage.objects;
create policy cafe_photos_admin_delete on storage.objects
for delete to authenticated using (bucket_id = 'cafe-photos' and public.is_admin());

create or replace function public.public_cafe_directory()
returns jsonb language sql stable security definer set search_path = ''
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'name', c.name, 'slug', c.slug, 'address', c.address,
    'description', c.description, 'image_path', c.image_path, 'display_order', c.display_order
  ) order by c.display_order, c.name), '[]'::jsonb)
  from public.cafes c where c.is_active = true;
$function$;

create or replace function public.public_cafe_catalog(p_cafe_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $function$
  select case when exists (
    select 1 from public.cafes c where c.id = p_cafe_id and c.is_active = true
  ) then jsonb_build_object(
    'cafe', (select jsonb_build_object('id', c.id, 'name', c.name, 'slug', c.slug,
      'address', c.address, 'description', c.description, 'image_path', c.image_path)
      from public.cafes c where c.id = p_cafe_id and c.is_active = true),
    'plans', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'code', p.code, 'name', p.name, 'description', p.description,
        'duration_months', p.duration_months, 'price_toman', p.price_irr / 10,
        'per_coffee_toman', round(p.price_irr / 10.0 / (p.duration_months * 30)),
        'menu', (select coalesce(jsonb_agg(jsonb_build_object(
          'name', m.name, 'description', m.description, 'image_path', m.image_path,
          'price_toman', m.price_irr / 10
        ) order by m.display_order), '[]'::jsonb)
        from public.plan_menu_items pmi
        join public.coffee_menu m on m.id = pmi.coffee_id and m.cafe_id = p_cafe_id
        where pmi.plan_id = p.id and pmi.cafe_id = p_cafe_id and m.is_available = true)
      ) order by p.price_irr), '[]'::jsonb)
      from public.subscription_plans p where p.cafe_id = p_cafe_id and p.is_active = true
    )
  ) else jsonb_build_object('cafe', null, 'plans', '[]'::jsonb) end;
$function$;

revoke all on function public.public_cafe_directory() from public;
revoke all on function public.public_cafe_catalog(uuid) from public;
grant execute on function public.public_cafe_directory() to anon, authenticated;
grant execute on function public.public_cafe_catalog(uuid) to anon, authenticated;
