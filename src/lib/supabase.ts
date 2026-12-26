import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
if (!url || !anonKey) throw new Error("تنظیمات اتصال به پایگاه داده کامل نیست.");

// Keep each browser tab on its own Supabase session and BroadcastChannel.
const tabStorageIdKey = "coffee-club-auth-tab-id";
let tabStorageId = sessionStorage.getItem(tabStorageIdKey);
if (!tabStorageId) {
  tabStorageId = crypto.randomUUID();
  sessionStorage.setItem(tabStorageIdKey, tabStorageId);
}

export const supabase = createClient(url, anonKey, {
  auth: {
    storage: sessionStorage,
    storageKey: `coffee-club-auth-${tabStorageId}`,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export type AppRole = "customer" | "operator" | "manager" | "admin";
export interface CustomerProfile {
  kind: "customer"; id: string; first_name: string; last_name: string; phone: string; photo_path: string | null;
}
export interface StaffProfile {
  kind: "staff"; id: string; full_name: string; role: "operator" | "manager" | "admin"; is_active: boolean;
}
export type AppProfile = CustomerProfile | StaffProfile;
export interface Plan {
  id: string; code: "BASIC" | "PREMIUM"; name: string; description: string | null;
  duration_months: number; daily_quota: number; price_irr: number; is_active: boolean;
}
export interface CoffeeItem {
  id: string; name: string; description: string | null; image_path?: string | null; is_available: boolean; display_order: number;
}
export const toEnglishDigits = (value: string) => value
  .replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
  .replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
export const normalizePhone = (value: string) => toEnglishDigits(value).replace(/[\s-]/g, "");
export const customerEmail = (phone: string) => `${normalizePhone(phone)}@customers.coffeeclub.app`;
export const formatMoney = (value: number | string | null | undefined) =>
  `${Math.round(Number(value ?? 0)).toLocaleString("fa-IR")} تومان`;
export const formatDate = (value: string | null | undefined) =>
  value ? new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" }).format(new Date(value)) : "—";
export const errorMessage = (error: unknown, fallback: string) => {
  const message = error instanceof Error ? error.message : "";
  const known: Record<string, string> = {
    FORBIDDEN: "اجازه انجام این عملیات را ندارید.",
    INVALID_PHONE: "شماره موبایل معتبر نیست.",
    PHONE_EXISTS: "این شماره موبایل قبلاً ثبت شده است.",
    WEAK_PASSWORD: "رمز عبور باید حداقل ۸ کاراکتر باشد.",
    INVALID_EMAIL: "ایمیل معتبر نیست.",
    EMAIL_EXISTS: "این ایمیل قبلاً ثبت شده است.",
    STAFF_AUTH_CREATE_FAILED: "ساخت حساب ورود کارمند انجام نشد.",
    CUSTOMER_AUTH_CREATE_FAILED: "ساخت حساب ورود مشتری انجام نشد.",
    STAFF_PROFILE_CREATE_FAILED: "ساخت پروفایل کارمند انجام نشد.",
    CUSTOMER_PROFILE_CREATE_FAILED: "ساخت پروفایل مشتری انجام نشد.",
    AUDIT_LOG_FAILED: "ثبت رویداد امنیتی انجام نشد؛ عملیات بازگردانی شد.",
    NAME_REQUIRED: "نام و نام خانوادگی الزامی است.",
    PHOTO_REQUIRED: "بارگذاری عکس الزامی است.",
    CUSTOMER_NOT_FOUND: "مشتری پیدا نشد.",
    NO_ACTIVE_SUBSCRIPTION: "اشتراک فعال وجود ندارد.",
    ALREADY_REDEEMED_TODAY: "سهمیه امروز قبلاً استفاده شده است.",
    QR_INVALID_OR_EXPIRED: "کد دریافت نامعتبر یا منقضی شده است.",
    CODE_GENERATION_FAILED: "ساخت کد یکتا انجام نشد؛ دوباره تلاش کن.",
    COFFEE_NOT_ALLOWED: "این نوشیدنی در پلن مشتری مجاز نیست.",
    DUPLICATE_ACTIVATION: "پرداخت تکراری شناسایی شد؛ چند لحظه بعد دوباره بررسی کنید.",
  };
  const key = Object.keys(known).find(k => message.includes(k));
  return key ? known[key] : fallback;
};
