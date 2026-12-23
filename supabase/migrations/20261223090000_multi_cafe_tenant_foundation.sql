-- Multi-cafe foundation (additive, data-preserving).
-- Security policies and tenant-aware RPC replacements are introduced in the
-- immediately following migration before this migration is applied to production.
begin;

create table if not exists public.cafes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  owner_manager_id uuid unique references public.staff(id) on delete set null,
  is_active boolean not null default true,
  created_by uuid references public.staff(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cafes_name_nonempty check (length(btrim(name)) > 0),
  constraint cafes_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

alter table public.staff add column if not exists cafe_id uuid;
alter table public.customers add column if not exists cafe_id uuid;
alter table public.coffee_menu add column if not exists cafe_id uuid;
alter table public.subscription_plans add column if not exists cafe_id uuid;
alter table public.plan_menu_items add column if not exists cafe_id uuid;
alter table public.payments add column if not exists cafe_id uuid;
alter table public.subscriptions add column if not exists cafe_id uuid;
alter table public.qr_tokens add column if not exists cafe_id uuid;
alter table public.redemptions add column if not exists cafe_id uuid;
alter table public.audit_logs add column if not exists cafe_id uuid;

do $$
declare
  v_cafe_id uuid;
begin
  insert into public.cafes(name, slug)
  values ('کافه اصلی', 'legacy-coffee-club')
  on conflict (slug) do update set name = excluded.name
  returning id into v_cafe_id;

  -- Existing global admin remains platform-wide. Existing operator and all
  -- business data are assigned to the initial cafe without changing row IDs.
  update public.staff
     set cafe_id = v_cafe_id
   where role <> 'admin' and cafe_id is null;

  update public.customers set cafe_id = v_cafe_id where cafe_id is null;
  update public.coffee_menu set cafe_id = v_cafe_id where cafe_id is null;
  update public.subscription_plans set cafe_id = v_cafe_id where cafe_id is null;
  update public.plan_menu_items set cafe_id = v_cafe_id where cafe_id is null;
  update public.payments set cafe_id = v_cafe_id where cafe_id is null;
  update public.subscriptions set cafe_id = v_cafe_id where cafe_id is null;
  update public.qr_tokens set cafe_id = v_cafe_id where cafe_id is null;
  update public.redemptions set cafe_id = v_cafe_id where cafe_id is null;

  -- Preserve nullable cafe_id for historical audit events not linked to a cafe.
  update public.audit_logs
     set cafe_id = v_cafe_id
   where cafe_id is null
     and entity_type in ('customer','payment','subscription','redemption','coffee_menu','plan');
end $$;

alter table public.staff
  add constraint staff_cafe_fk foreign key (cafe_id) references public.cafes(id) on delete restrict;
alter table public.customers
  add constraint customers_cafe_fk foreign key (cafe_id) references public.cafes(id) on delete restrict;
alter table public.coffee_menu
  add constraint coffee_menu_cafe_fk foreign key (cafe_id) references public.cafes(id) on delete restrict;
alter table public.subscription_plans
  add constraint subscription_plans_cafe_fk foreign key (cafe_id) references public.cafes(id) on delete restrict;
alter table public.plan_menu_items
  add constraint plan_menu_items_cafe_fk foreign key (cafe_id) references public.cafes(id) on delete restrict;
alter table public.payments
  add constraint payments_cafe_fk foreign key (cafe_id) references public.cafes(id) on delete restrict;
alter table public.subscriptions
  add constraint subscriptions_cafe_fk foreign key (cafe_id) references public.cafes(id) on delete restrict;
alter table public.qr_tokens
  add constraint qr_tokens_cafe_fk foreign key (cafe_id) references public.cafes(id) on delete restrict;
alter table public.redemptions
  add constraint redemptions_cafe_fk foreign key (cafe_id) references public.cafes(id) on delete restrict;
alter table public.audit_logs
  add constraint audit_logs_cafe_fk foreign key (cafe_id) references public.cafes(id) on delete set null;

-- Names, phone numbers and plan codes are unique inside a cafe, not globally.
alter table public.customers drop constraint if exists customers_phone_key;
alter table public.customers add constraint customers_cafe_phone_key unique (cafe_id, phone);
alter table public.coffee_menu drop constraint if exists coffee_menu_name_key;
alter table public.coffee_menu add constraint coffee_menu_cafe_name_key unique (cafe_id, name);
alter table public.subscription_plans drop constraint if exists subscription_plans_code_key;
alter table public.subscription_plans add constraint subscription_plans_cafe_code_key unique (cafe_id, code);

alter table public.customers alter column cafe_id set not null;
alter table public.coffee_menu alter column cafe_id set not null;
alter table public.subscription_plans alter column cafe_id set not null;
alter table public.plan_menu_items alter column cafe_id set not null;
alter table public.payments alter column cafe_id set not null;
alter table public.subscriptions alter column cafe_id set not null;
alter table public.redemptions alter column cafe_id set not null;
alter table public.qr_tokens alter column cafe_id set not null;

create index if not exists staff_cafe_role_idx on public.staff(cafe_id, role) where cafe_id is not null;
create index if not exists customers_cafe_created_idx on public.customers(cafe_id, created_at desc);
create index if not exists coffee_menu_cafe_order_idx on public.coffee_menu(cafe_id, display_order);
create index if not exists plans_cafe_active_idx on public.subscription_plans(cafe_id, is_active);
create index if not exists payments_cafe_paid_idx on public.payments(cafe_id, paid_at desc);
create index if not exists subscriptions_cafe_customer_idx on public.subscriptions(cafe_id, customer_id, starts_at desc);
create index if not exists redemptions_cafe_business_date_idx on public.redemptions(cafe_id, business_date desc);
create index if not exists qr_tokens_cafe_customer_idx on public.qr_tokens(cafe_id, customer_id);

commit;
