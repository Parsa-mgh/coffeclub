import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export function RoleLookupFailed() {
  const { profileError, refreshProfile, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function retry() {
    setBusy(true);
    try {
      await refreshProfile();
      navigate("/dashboard", { replace: true });
    } catch {
      // Keep the diagnostic error visible.
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    await signOut();
    navigate("/login", { replace: true });
  }

  return (
    <main dir="rtl" className="min-h-screen grid place-items-center bg-cream-50 px-4">
      <section className="w-full max-w-md rounded-3xl border border-brown-100 bg-white p-6 text-center shadow-sm">
        <h1 className="text-xl font-black text-brown-900">خطا در تشخیص سطح دسترسی</h1>
        <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm leading-7 text-red-700">{profileError ?? "اطلاعات نقش کاربری دریافت نشد."}</p>
        <p className="mt-3 text-xs leading-6 text-brown-500">برای جلوگیری از ورود اشتباه به پنل، دسترسی تا زمان رفع خطا متوقف شده است.</p>
        <div className="mt-5 grid gap-2">
          <button onClick={() => void retry()} disabled={busy} className="rounded-xl bg-brown-700 px-4 py-3 font-bold text-white disabled:opacity-60">{busy ? "در حال بررسی..." : "تلاش مجدد"}</button>
          <button onClick={() => navigate("/diagnostics")} className="rounded-xl border border-brown-200 px-4 py-3 font-semibold text-brown-700">مشاهده گزارش تشخیص</button>
          <button onClick={() => void leave()} className="rounded-xl px-4 py-3 text-sm text-brown-500">خروج از حساب</button>
        </div>
      </section>
    </main>
  );
}
