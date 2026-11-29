/*
# Staff write access on branches/menu and admin role management

1. New Functions
- `admin_set_role_by_email(p_email text, p_role text)` — SECURITY DEFINER.
  Lets an admin promote/demote a user to `customer`, `operator`, or `admin`
  by email. Verifies server-side that the caller's profile role is `admin`
  before doing anything. Also syncs the role into the user's JWT app metadata
  (`raw_app_meta_data.role`) so the role cannot be tampered with client-side.
- `admin_update_branch_open(p_branch_id uuid, p_is_open boolean)` — SECURITY
  DEFINER, admin-only toggle for branch open/closed state.

2. Security Changes
- branches: INSERT/UPDATE policies for staff (operator/admin) via is_staff().
- menu_categories / menu_items: INSERT/UPDATE/DELETE policies for staff via
  is_staff(); corresponding GRANTs added (INSERT/UPDATE/DELETE on menu,
  INSERT/UPDATE on branches).
- admin_set_role_by_email and admin_update_branch_open: EXECUTE revoked from
  PUBLIC/anon, granted to authenticated; both re-check the admin role inside
  the function, so customers and operators cannot call them successfully.
- Role changes are recorded through the server-side function only; a user can
  still never change their own `role` column directly (column grant from the
  previous migration remains unchanged).

3. Important Notes
- No data is dropped or destroyed; only additive policies and functions.
- Safe to re-run.
*/

CREATE OR REPLACE FUNCTION admin_set_role_by_email(p_email text, p_role text)
RETURNS void AS $$
DECLARE
  target_id uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
  ) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF p_role NOT IN ('customer', 'operator', 'admin') THEN
    RAISE EXCEPTION 'invalid role';
  END IF;

  SELECT u.id INTO target_id FROM auth.users u WHERE u.email = p_email;
  IF target_id IS NULL THEN
    RAISE EXCEPTION 'user not found';
  END IF;

  UPDATE public.profiles SET role = p_role WHERE profiles.id = target_id;

  UPDATE auth.users
  SET raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', p_role)
  WHERE id = target_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION admin_update_branch_open(p_branch_id uuid, p_is_open boolean)
RETURNS void AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
  ) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  UPDATE public.branches SET is_open = p_is_open WHERE id = p_branch_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE EXECUTE ON FUNCTION admin_set_role_by_email(text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION admin_update_branch_open(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION admin_set_role_by_email(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION admin_update_branch_open(uuid, boolean) TO authenticated;

-- staff write access on menu and branches
GRANT INSERT, UPDATE, DELETE ON menu_categories, menu_items TO authenticated;
GRANT INSERT, UPDATE ON branches TO authenticated;

DROP POLICY IF EXISTS "staff can insert branches" ON branches;
CREATE POLICY "staff can insert branches"
ON branches FOR INSERT
TO authenticated
WITH CHECK (is_staff());

DROP POLICY IF EXISTS "staff can update branches" ON branches;
CREATE POLICY "staff can update branches"
ON branches FOR UPDATE
TO authenticated
USING (is_staff())
WITH CHECK (is_staff());

DROP POLICY IF EXISTS "staff can insert menu_categories" ON menu_categories;
CREATE POLICY "staff can insert menu_categories"
ON menu_categories FOR INSERT
TO authenticated
WITH CHECK (is_staff());

DROP POLICY IF EXISTS "staff can update menu_categories" ON menu_categories;
CREATE POLICY "staff can update menu_categories"
ON menu_categories FOR UPDATE
TO authenticated
USING (is_staff())
WITH CHECK (is_staff());

DROP POLICY IF EXISTS "staff can delete menu_categories" ON menu_categories;
CREATE POLICY "staff can delete menu_categories"
ON menu_categories FOR DELETE
TO authenticated
USING (is_staff());

DROP POLICY IF EXISTS "staff can insert menu_items" ON menu_items;
CREATE POLICY "staff can insert menu_items"
ON menu_items FOR INSERT
TO authenticated
WITH CHECK (is_staff());

DROP POLICY IF EXISTS "staff can update menu_items" ON menu_items;
CREATE POLICY "staff can update menu_items"
ON menu_items FOR UPDATE
TO authenticated
USING (is_staff())
WITH CHECK (is_staff());

DROP POLICY IF EXISTS "staff can delete menu_items" ON menu_items;
CREATE POLICY "staff can delete menu_items"
ON menu_items FOR DELETE
TO authenticated
USING (is_staff());
