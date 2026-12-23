import type { AppProfile, AppRole, CustomerProfile, StaffProfile } from "./supabase";

export function normalizeStaffRole(value: unknown): StaffProfile["role"] {
  const role = String(value ?? "").trim().toLowerCase();
  if (role === "admin" || role === "manager" || role === "operator") return role;
  throw new Error(role ? `نقش کارمند نامعتبر است: ${role}` : "نقش کارمند در پروفایل ثبت نشده است.");
}

export function isStaffActive(value: unknown): boolean {
  return value === true || value === "true" || value === "t" || value === 1;
}

export function dashboardPath(role: AppRole): string {
  switch (role) {
    case "admin": return "/admin";
    case "manager": return "/manager";
    case "operator": return "/operator";
    case "customer": return "/customer";
  }
}

export function resolveProfile(
  staff: (Omit<StaffProfile, "kind" | "role" | "is_active"> & { role: unknown; is_active: unknown }) | null,
  customer: Omit<CustomerProfile, "kind"> | null,
): AppProfile | null {
  // A staff identity takes precedence over a customer row for the same auth user.
  if (staff) {
    if (!isStaffActive(staff.is_active)) {
      throw new Error("حساب کارکنان غیرفعال است. با مدیر سیستم تماس بگیرید.");
    }
    return {
      ...staff,
      kind: "staff",
      role: normalizeStaffRole(staff.role),
      is_active: true,
    } as StaffProfile;
  }
  return customer ? ({ ...customer, kind: "customer" } as CustomerProfile) : null;
}
