-- Allow authenticated staff to read cafe records through the existing cafe-scoped RLS policy.
-- RLS remains responsible for limiting each operator/manager to their own cafe.
grant select on table public.cafes to authenticated;
