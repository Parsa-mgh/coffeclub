import { useState, type FormEvent } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Coffee, Loader2, ArrowRight } from "lucide-react";
import { supabase, customerEmail, normalizePhone } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";

export default function LoginPage() {
  const [identity, setIdentity] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { refreshProfile } = useAuth();

  async function submit(e: FormEvent) {
    e.preventDefault(); setError(""); setBusy(true);
    const value = identity.trim();
    const phone = normalizePhone(value);
    const email = /^09\d{9}$/.test(phone) ? customerEmail(phone) : value.toLowerCase();
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
    if (authError) { setError("شماره موبایل/ایمیل یا رمز عبور صحیح نیست."); setBusy(false); return; }
    try {
      await refreshProfile();
      const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
      navigate(from && from !== "/login" ? from : "/dashboard", { replace: true });
    } catch {
      await supabase.auth.signOut();
      setError("حساب کاربری فعال یا معتبر نیست. با مدیریت کافه تماس بگیرید.");
    } finally { setBusy(false); }
  }

  return <main className="min-h-screen bg-cream-50 px-4 py-10 grid place-items-center" dir="rtl">
    <div className="w-full max-w-md">
      <Link to="/" className="inline-flex items-center gap-2 text-sm text-brown-500 mb-8"><ArrowRight size={17}/> بازگشت به خانه</Link>
      <div className="text-center mb-7"><div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-brown-700 text-cream-50 shadow-lg"><Coffee size={30}/></div>
        <h1 className="text-2xl font-black text-brown-900">ورود به کافی کلاب</h1><p className="mt-2 text-sm text-brown-500">مشتریان با شماره موبایل و کارکنان با ایمیل وارد شوند.</p></div>
      <form onSubmit={submit} className="rounded-3xl border border-brown-100 bg-white p-6 shadow-sm space-y-4">
        <label className="block text-sm font-semibold text-brown-700">شماره موبایل یا ایمیل
          <input required autoComplete="username" value={identity} onChange={e=>setIdentity(e.target.value)} dir="ltr" className="mt-2 w-full rounded-xl border border-brown-200 bg-cream-50 px-4 py-3 text-left outline-none focus:border-brown-500 focus:ring-2 focus:ring-brown-100" placeholder="0912... یا staff@example.com"/>
        </label>
        <label className="block text-sm font-semibold text-brown-700">رمز عبور
          <input required type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} dir="ltr" className="mt-2 w-full rounded-xl border border-brown-200 bg-cream-50 px-4 py-3 text-left outline-none focus:border-brown-500 focus:ring-2 focus:ring-brown-100"/>
        </label>
        {error && <p role="alert" className="rounded-xl bg-error-500/10 px-3 py-2 text-sm text-error-500">{error}</p>}
        <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brown-700 py-3 font-bold text-white transition hover:bg-brown-800 disabled:opacity-60">{busy&&<Loader2 className="animate-spin" size={18}/>} ورود امن</button>
      </form>
      <p className="mt-5 text-center text-xs leading-6 text-brown-400">برای عضویت جدید، ثبت‌نام و احراز هویت در محل کافه انجام می‌شود.</p>
    </div>
  </main>;
}
