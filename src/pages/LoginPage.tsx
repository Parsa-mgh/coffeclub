import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Coffee, Loader2, ArrowRight } from "lucide-react";
import { supabase, customerEmail, normalizePhone } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";

type CafeOption = { id: string; name: string; slug: string };

export default function LoginPage() {
  const [identity, setIdentity] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [resetMessage, setResetMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [cafes, setCafes] = useState<CafeOption[]>([]);
  const [cafeId, setCafeId] = useState("");

  useEffect(() => {
    let alive = true;
    void supabase.rpc("public_cafe_login_options").then(({ data }) => {
      if (!alive) return;
      const options = (data ?? []) as CafeOption[];
      setCafes(options);
      if (options.length === 1) setCafeId(options[0].id);
    });
    return () => { alive = false; };
  }, []);
  const navigate = useNavigate();
  const { refreshProfile } = useAuth();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setResetMessage("");
    setBusy(true);
    try {
      const value = identity.trim();
      const phone = normalizePhone(value);
      const isCustomerPhone = /^09\d{9}$/.test(phone);
      const emails = isCustomerPhone
        ? [...(cafeId ? [phone + "+" + cafeId.replace(/-/g, "") + "@customers.coffeeclub.app"] : []), customerEmail(phone)]
        : [value.toLowerCase()];
      let signedInUser = null;
      for (const email of [...new Set(emails)]) {
        const { data, error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (!authError && data.user) { signedInUser = data.user; break; }
      }
      if (!signedInUser) {
        setError("ایمیل یا شماره موبایل یا رمز عبور صحیح نیست.");
        return;
      }
      await refreshProfile(signedInUser.id);
      navigate("/dashboard", { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "خطا در بررسی سطح دسترسی حساب.");
    } finally {
      setBusy(false);
    }
  }

  async function requestPasswordReset() {
    const email = identity.trim().toLowerCase();
    setError("");
    setResetMessage("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("برای بازیابی رمز، ایمیل معتبر مدیر را وارد کن.");
      return;
    }
    setResetBusy(true);
    try {
      const redirectTo = new URL("/reset-password", window.location.origin).toString();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
      if (resetError) throw resetError;
      setResetMessage("اگر این ایمیل در سامانه ثبت شده باشد، لینک بازیابی برای آن ارسال می‌شود. پوشه هرزنامه را هم بررسی کن.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ارسال لینک بازیابی انجام نشد.");
    } finally {
      setResetBusy(false);
    }
  }

  return (
    <main dir="rtl" className="min-h-screen bg-cream-50 px-4 py-10 grid place-items-center">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-8 inline-flex items-center gap-2 text-sm text-brown-500"><ArrowRight size={17} /> بازگشت به خانه</Link>
        <div className="mb-7 text-center">
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-brown-700 text-cream-50 shadow-lg"><Coffee size={30} /></div>
          <h1 className="text-2xl font-black">ورود به کافی کلاب</h1>
          <p className="mt-2 text-sm text-brown-500">مشتریان با موبایل و کارکنان با ایمیل وارد شوند.</p>
        </div>
        <form onSubmit={submit} className="space-y-4 rounded-3xl border border-brown-100 bg-white p-6 shadow-sm">
          <label className="block text-sm font-semibold">شماره موبایل یا ایمیل
            <input required autoComplete="username" value={identity} onChange={event => setIdentity(event.target.value)} dir="ltr" className="mt-2 w-full rounded-xl border border-brown-200 bg-cream-50 px-4 py-3 text-left outline-none focus:border-brown-500" placeholder="0912... یا staff@example.com" />
          </label>
          {/^09\d{9}$/.test(normalizePhone(identity)) && cafes.length > 0 && <label className="block text-sm font-semibold">کافه
            <select required value={cafeId} onChange={event => setCafeId(event.target.value)} className="mt-2 w-full rounded-xl border border-brown-200 bg-cream-50 px-4 py-3">
              <option value="">انتخاب کافه</option>
              {cafes.map(cafe => <option key={cafe.id} value={cafe.id}>{cafe.name}</option>)}
            </select>
          </label>}
          <label className="block text-sm font-semibold">رمز عبور
            <input required type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} dir="ltr" className="mt-2 w-full rounded-xl border border-brown-200 bg-cream-50 px-4 py-3 text-left outline-none focus:border-brown-500" />
          </label>
          {error && <p role="alert" className="rounded-xl bg-error-500/10 px-3 py-2 text-sm text-error-500">{error}</p>}
          {resetMessage && <p role="status" className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-700">{resetMessage}</p>}
          <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brown-700 py-3 font-bold text-white disabled:opacity-60">
            {busy && <Loader2 size={18} className="animate-spin" />}ورود امن
          </button>
          <button type="button" onClick={() => void requestPasswordReset()} disabled={resetBusy} className="w-full py-2 text-sm font-semibold text-brown-600 underline disabled:opacity-50">
            {resetBusy ? "در حال ارسال لینک..." : "بازیابی رمز عبور کارکنان"}
          </button>
        </form>
        <p className="mt-5 text-center text-xs leading-6 text-brown-400">ثبت‌نام و فعال‌سازی اشتراک در محل کافه انجام می‌شود.</p>
      </div>
    </main>
  );
}
