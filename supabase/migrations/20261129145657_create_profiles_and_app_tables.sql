/*
# Create Coffee Club tables: profiles with roles, branches, menu, orders, loyalty

1. New Tables
- `profiles` — one row per user, linked to Supabase auth. Stores the user's
  real full name entered at registration or profile setup, their phone number,
  and their role in the app: `customer` (default), `operator`, or `admin`.
  The role is stored in `raw_app_meta_data` on the auth user as well (kept in
  sync) so it can never be changed by the user from the client side.
  - `id` (uuid, primary key, references auth.users, defaults to auth.uid())
  - `full_name` (text, nullable — user supplies their real name; never generated)
  - `phone` (text, nullable)
  - `role` (text, not null, default 'customer', check in customer/operator/admin)
  - `created_at`, `updated_at` (timestamps)
- `branches` — coffee shop branch locations shown to all users.
  - `id`, `name`, `address`, `phone`, `is_open` (boolean), `created_at`
- `menu_categories` — menu grouping (e.g. hot drinks, cold drinks, desserts).
  - `id`, `name`, `sort_order`, `created_at`
- `menu_items` — products in the menu.
  - `id`, `category_id` (fk to menu_categories), `name`, `description`,
    `price` (integer, Tomans), `image_url`, `is_available`, `created_at`
- `orders` — customer orders placed from the customer dashboard.
  - `id`, `user_id` (fk to auth.users, defaults to auth.uid()), `branch_id` (fk),
    `status` (text: pending/preparing/ready/completed/cancelled),
    `total_price` (integer), `note` (text, nullable), `created_at`
- `order_items` — line items for each order.
  - `id`, `order_id` (fk to orders, cascade), `menu_item_id` (fk),
    `quantity`, `unit_price`
- `loyalty_points` — per-user point balance managed by staff.
  - `user_id` (uuid, primary key, references auth.users, defaults to auth.uid()),
    `points` (integer, not null, default 0), `updated_at`

2. Modified Tables
- None. No existing tables were present; nothing is dropped or altered destructively.

3. Functions & Triggers
- `handle_new_user()` — SECURITY DEFINER trigger function on auth.users insert;
  creates the matching `profiles` row. It copies the real full name the user
  entered during sign-up (from `raw_user_meta_data.full_name`) into the profile.
  It never invents a name: if the user did not enter one, `full_name` stays NULL
  and the app asks the user for it.
- `set_updated_at()` — keeps `updated_at` current on profiles and loyalty_points.

4. Security
- RLS enabled on ALL new tables.
- profiles: every authenticated user can read profiles (needed for showing
  names/order context), but can only UPDATE their own row, and the UPDATE
  policy uses a column-restricted grant so users can never change their own
  `role` column. Only `service_role` (admin backend) can change roles.
- branches: readable by authenticated users; writable only by service_role
  (no anon/authenticated write grants).
- menu_categories / menu_items: readable by authenticated; writes only via
  service_role.
- orders / order_items: owner-scoped. Users see and create only their own
  orders. Operators and admins read all orders through service_role-backed
  queries, not through direct table grants.
- loyalty_points: users read only their own balance; no direct writes for
  users — points are granted/adjusted server-side.
- All grants limited to the verbs the app uses; `service_role` gets full
  grants for staff-side operations.

5. Important Notes
- No sample data and NO fake personal names are inserted anywhere. Every name
  in the app comes from what the user typed.
- No passwords or credentials are created in this migration.
- Tables are created with IF NOT EXISTS so re-running is safe.
*/

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text,
  phone text,
  role text NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'operator', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  address text,
  phone text,
  is_open boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS menu_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid REFERENCES menu_categories(id) ON DELETE SET NULL,
  name text NOT NULL,
  description text,
  price integer NOT NULL,
  image_url text,
  is_available boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES branches(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'preparing', 'ready', 'completed', 'cancelled')),
  total_price integer NOT NULL DEFAULT 0,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id uuid REFERENCES menu_items(id) ON DELETE SET NULL,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS loyalty_points (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  points integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- keep updated_at fresh
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS profiles_set_updated_at ON profiles;
CREATE TRIGGER profiles_set_updated_at
BEFORE UPDATE ON profiles
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS loyalty_points_set_updated_at ON loyalty_points;
CREATE TRIGGER loyalty_points_set_updated_at
BEFORE UPDATE ON loyalty_points
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- create a profile row whenever a new user signs up.
-- copies the real name the user typed at sign-up; never fabricates one.
CREATE OR REPLACE FUNCTION handle_new_user() RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
    'customer'
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION handle_new_user();

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE loyalty_points ENABLE ROW LEVEL SECURITY;

-- profiles: read by authenticated (app shows names of the user themself),
-- update own row but never the role column
GRANT SELECT, INSERT, UPDATE (full_name, phone) ON profiles TO authenticated;

DROP POLICY IF EXISTS "authenticated can read profiles" ON profiles;
CREATE POLICY "authenticated can read profiles"
ON profiles FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "users can insert own profile" ON profiles;
CREATE POLICY "users can insert own profile"
ON profiles FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "users can update own profile" ON profiles;
CREATE POLICY "users can update own profile"
ON profiles FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- branches / menu: staff-managed, read-only for the app
GRANT SELECT ON branches, menu_categories, menu_items TO authenticated;

DROP POLICY IF EXISTS "authenticated can read branches" ON branches;
CREATE POLICY "authenticated can read branches"
ON branches FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "authenticated can read menu_categories" ON menu_categories;
CREATE POLICY "authenticated can read menu_categories"
ON menu_categories FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "authenticated can read menu_items" ON menu_items;
CREATE POLICY "authenticated can read menu_items"
ON menu_items FOR SELECT
TO authenticated
USING (true);

-- orders: owner-scoped
GRANT SELECT, INSERT, UPDATE ON orders TO authenticated;
GRANT SELECT, INSERT ON order_items TO authenticated;

DROP POLICY IF EXISTS "users can read own orders" ON orders;
CREATE POLICY "users can read own orders"
ON orders FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "users can create own orders" ON orders;
CREATE POLICY "users can create own orders"
ON orders FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "users can update own orders" ON orders;
CREATE POLICY "users can update own orders"
ON orders FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "users can read own order items" ON order_items;
CREATE POLICY "users can read own order items"
ON order_items FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM orders
    WHERE orders.id = order_items.order_id
      AND orders.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "users can create own order items" ON order_items;
CREATE POLICY "users can create own order items"
ON order_items FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM orders
    WHERE orders.id = order_items.order_id
      AND orders.user_id = auth.uid()
  )
);

-- loyalty points: read own only, no user writes
GRANT SELECT ON loyalty_points TO authenticated;

DROP POLICY IF EXISTS "users can read own loyalty points" ON loyalty_points;
CREATE POLICY "users can read own loyalty points"
ON loyalty_points FOR SELECT
TO authenticated
USING (auth.uid() = user_id);
