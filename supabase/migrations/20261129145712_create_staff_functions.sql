/*
# Staff order management: SECURITY DEFINER functions for operators/admins

1. New Functions
- `is_staff()` — SECURITY DEFINER, STABLE. Returns true when the caller's
  profile role is `operator` or `admin`. Reads the role from the `profiles`
  table server-side, so role checks cannot be spoofed from the client.
- `staff_list_orders()` — SECURITY DEFINER. Returns all orders with the
  customer's real full name and branch name. Only callable by staff.
- `staff_update_order_status(p_order_id uuid, p_status text)` — SECURITY
  DEFINER. Lets staff advance an order's status (pending → preparing →
  ready → completed, or cancelled). Only callable by staff. Validates the
  status value server-side.

2. Security
- All three functions are SECURITY DEFINER and run as the owner, bypassing
  RLS only for the specific staff operations above.
- EXECUTE is revoked from PUBLIC and anon, granted to `authenticated` —
  but each function re-checks `is_staff()` internally, so a customer who
  calls them gets an empty result / error rather than staff data.
- No new tables; no existing policies changed.

3. Important Notes
- The customer full name shown here comes from the user's own registration
  or profile entry. If they never entered one, `full_name` is NULL and the
  UI asks them to complete it — no invented names.
- Safe to re-run (CREATE OR REPLACE / DROP IF EXISTS).
*/

CREATE OR REPLACE FUNCTION is_staff() RETURNS boolean AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid()
      AND profiles.role IN ('operator', 'admin')
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public;

CREATE OR REPLACE FUNCTION staff_list_orders()
RETURNS TABLE (
  id uuid,
  user_id uuid,
  full_name text,
  branch_name text,
  status text,
  total_price integer,
  note text,
  created_at timestamptz
) AS $$
  SELECT o.id, o.user_id, p.full_name, b.name, o.status, o.total_price, o.note, o.created_at
  FROM public.orders o
  LEFT JOIN public.profiles p ON p.id = o.user_id
  LEFT JOIN public.branches b ON b.id = o.branch_id
  WHERE public.is_staff()
  ORDER BY o.created_at DESC;
$$ LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public;

CREATE OR REPLACE FUNCTION staff_update_order_status(p_order_id uuid, p_status text)
RETURNS void AS $$
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF p_status NOT IN ('pending', 'preparing', 'ready', 'completed', 'cancelled') THEN
    RAISE EXCEPTION 'invalid status';
  END IF;
  UPDATE public.orders SET status = p_status WHERE id = p_order_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE EXECUTE ON FUNCTION is_staff() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION staff_list_orders() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION staff_update_order_status(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION is_staff() TO authenticated;
GRANT EXECUTE ON FUNCTION staff_list_orders() TO authenticated;
GRANT EXECUTE ON FUNCTION staff_update_order_status(uuid, text) TO authenticated;
