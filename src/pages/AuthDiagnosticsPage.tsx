import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";

type CheckResult = {
  checkedAt: string;
  sessionUserId: string | null;
  supabaseHost: string;
  staff: string;
  staffRole: string;
  staffActive: string;
  customer: string;
  errors: string[];
};

export default function AuthDiagnosticsPage() {
  const [result, setResult] = useState<CheckResult | null>(null);
  const [loading, setLoading] = useState(true);

  const runCheck = useCallback(async () => {
    setLoading(true);
    const errors: string[] = [];
    const rawUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
    let supabaseHost = "تنظیم نشده";
    try {
      if (rawUrl) supabaseHost = new URL(rawUrl).host;
    } catch {
      supabaseHost = "آدرس نامعتبر";
    }

    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) errors.push("خواندن نشست: " + sessionError.message);
      const userId = sessionData.session?.user?.id ?? null;

      if (!userId) {
        setResult({
          checkedAt: new Date().toLocaleString("fa-IR"),
          sessionUserId: null,
          supabaseHost,
          staff: "بدون نشست ورود",
          staffRole: "—",
          staffActive: "—",
          customer: "—",
          errors,
        });
        return;
      }

      const [staffResult, customerResult] = await Promise.all([
        supabase.from("staff").select("role,is_active").eq("auth_user_id", userId).maybeSingle(),
        supabase.from("customers").select("id").eq("auth_user_id", userId).maybeSingle(),
      ]);

      if (staffResult.error) errors.push("بررسی staff: " + staffResult.error.message);
      if (customerResult.error) errors.push("بررسی customers: " + customerResult.error.message);

      setResult({
        checkedAt: new Date().toLocaleString("fa-IR"),
        sessionUserId: userId,
        supabaseHost,
        staff: staffResult.error ? "خطا در خواندن" : staffResult.data ? "پیدا شد" : "پیدا نشد",
        staffRole: staffResult.data?.role ?? "—",
        staffActive: staffResult.data ? (staffResult.data.is_active ? "فعال" : "غیرفعال") : "—",
        customer: customerResult.error ? "خطا در خواندن" : customerResult.data ? "پیدا شد" : "پیدا نشد",
        errors,
      });
    } catch (error) {
      errors.push(error instanceof Error ? error.message : "خطای نامشخص");
      setResult({
        checkedAt: new Date().toLocaleString("fa-IR"),
        sessionUserId: null,
        supabaseHost,
        staff: "خطا",
        staffRole: "—",
        staffActive: "—",
        customer: "—",
        errors,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void runCheck(); }, [runCheck]);

  const rows = result ? [
    ["آدرس پروژه Supabase", result.supabaseHost],
    ["شناسه کاربر واردشده", result.sessionUserId ?? "نشستی پیدا نشد"],
    ["رکورد کارمند (staff)", result.staff],
    ["نقش کارمند", result.staffRole],
    ["وضعیت کارمند", result.staffActive],
    ["رکورد مشتری (customers)", result.customer],
    ["زمان بررسی", result.checkedAt],
  ] : [];

  return (
    <main dir="rtl" className="min-h-screen bg-cream-50 px-4 py-8 text-brown-900">
      <div className="mx-auto max-w-xl rounded-3xl border border-brown-100 bg-white p-5 shadow-sm">
        <h1 className="text-xl font-black">گزارش تشخیص ورود Coffee Club</h1>
        <p className="mt-2 text-sm leading-7 text-brown-600">
          این صفحه فقط وضعیت نشست همین مرورگر و نتیجه جست‌وجوی رکوردهای مرتبط با همان کاربر را نشان می‌دهد.
          هیچ رمز عبور یا کلید اتصال نمایش داده نمی‌شود.
        </p>
        <div className="mt-5 space-y-3">
          {rows.map(([label, value]) => (
            <div key={label} className="flex flex-col gap-1 border-b border-brown-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-sm text-brown-500">{label}</span>
              <span dir="ltr" className="break-all text-left text-sm font-semibold">{value}</span>
            </div>
          ))}
        </div>
        {result?.errors.length ? (
          <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {result.errors.map((error) => <p key={error}>{error}</p>)}
          </div>
        ) : null}
        <button onClick={() => void runCheck()} disabled={loading} className="mt-5 w-full rounded-xl bg-brown-700 px-4 py-3 font-bold text-white disabled:opacity-60">
          {loading ? "در حال بررسی..." : "بررسی مجدد"}
        </button>
        <Link to="/login" className="mt-4 block text-center text-sm text-brown-600 underline">رفتن به صفحه ورود</Link>
      </div>
    </main>
  );
}
