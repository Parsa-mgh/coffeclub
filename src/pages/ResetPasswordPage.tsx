import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Loader2, LockKeyhole } from "lucide-react";
import { supabase } from "../lib/supabase";

export default function ResetPasswordPage() {
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" || session) setReady(true);
    });
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError) setError("اعتبار لینک بازیابی قابل بررسی نیست. دوباره درخواست لینک بده.");
      else if (data.session) setReady(true);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("رمز جدید باید حداقل ۸ کاراکتر باشد.");
      return;
    }
    if (password !== confirmPassword) {
      setError("تکرار رمز با رمز جدید یکسان نیست.");
      return;
    }
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setDone(true);
      await supabase.auth.signOut();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تغییر رمز انجام نشد. لینک ممکن است منقضی شده باشد.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main dir="rtl" className="min-h-screen bg-cream-50 px-4 py-10 grid place-items-center">
      <div className="w-full max-w-md rounded-3xl border border-brown-100 bg-white p-6 shadow-sm">
        <Link to="/login" className="mb-7 inline-flex items-center gap-2 text-sm text-brown-500"><ArrowRight size={17} /> بازگشت به ورود</Link>
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-brown-700 text-white"><LockKeyhole size={28} /></div>
          <h1 className="text-2xl font-black">تنظیم رمز جدید</h1>
        </div>
        {done ? (
          <div className="space-y-4 text-center">
            <p className="rounded-xl bg-green-50 p-4 text-sm leading-7 text-green-700">رمز عبور با موفقیت تغییر کرد. حالا با رمز جدید وارد شو.</p>
            <button onClick={() => navigate("/login", { replace: true })} className="w-full rounded-xl bg-brown-700 py-3 font-bold text-white">رفتن به صفحه ورود</button>
          </div>
        ) : !ready ? (
          <p className="rounded-xl bg-amber-50 p-4 text-sm leading-7 text-amber-800">لینک بازیابی معتبر نیست یا منقضی شده است. از صفحه ورود دوباره درخواست لینک بده.</p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <label className="block text-sm font-semibold">رمز جدید
              <input required minLength={8} type="password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} dir="ltr" className="mt-2 w-full rounded-xl border border-brown-200 bg-cream-50 px-4 py-3 text-left outline-none focus:border-brown-500" />
            </label>
            <label className="block text-sm font-semibold">تکرار رمز جدید
              <input required minLength={8} type="password" autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} dir="ltr" className="mt-2 w-full rounded-xl border border-brown-200 bg-cream-50 px-4 py-3 text-left outline-none focus:border-brown-500" />
            </label>
            {error && <p role="alert" className="rounded-xl bg-error-500/10 px-3 py-2 text-sm text-error-500">{error}</p>}
            <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brown-700 py-3 font-bold text-white disabled:opacity-60">
              {busy && <Loader2 size={18} className="animate-spin" />}ثبت رمز جدید
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
