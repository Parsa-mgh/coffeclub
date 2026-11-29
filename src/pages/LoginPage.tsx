import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Coffee, Loader2 } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { refreshProfile } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setError("ایمیل یا رمز عبور نادرست است.");
      setSubmitting(false);
      return;
    }
    await refreshProfile();
    setSubmitting(false);
    navigate("/dashboard", { replace: true });
  }

  return (
    <div className="min-h-screen bg-cream-50 flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-brown-600 flex items-center justify-center shadow-lg shadow-brown-200 mb-4">
            <Coffee className="w-8 h-8 text-cream-50" />
          </div>
          <h1 className="text-2xl font-bold text-brown-800">ورود به کافی کلاب</h1>
          <p className="text-sm text-brown-500 mt-2">
            برای استفاده از پنل کاربری خود وارد شوید
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl shadow-sm border border-brown-100 p-6 space-y-4"
        >
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-brown-700 mb-1.5">
              ایمیل
            </label>
            <input
              id="email"
              type="email"
              dir="ltr"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-brown-200 bg-cream-50 px-4 py-2.5 text-left text-sm text-brown-800 placeholder-brown-300 focus:outline-none focus:ring-2 focus:ring-brown-300 focus:border-brown-400 transition"
              placeholder="you@example.com"
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-brown-700 mb-1.5">
              رمز عبور
            </label>
            <input
              id="password"
              type="password"
              dir="ltr"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-brown-200 bg-cream-50 px-4 py-2.5 text-left text-sm text-brown-800 placeholder-brown-300 focus:outline-none focus:ring-2 focus:ring-brown-300 focus:border-brown-400 transition"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p className="text-sm text-error-500 bg-error-500/10 rounded-lg px-3 py-2">{error}</p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-brown-600 px-4 py-3 text-sm font-semibold text-cream-50 hover:bg-brown-700 active:scale-[0.98] transition disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            ورود
          </button>
        </form>

        <p className="text-center text-sm text-brown-600 mt-6">
          حساب کاربری ندارید؟{" "}
          <Link to="/register" className="font-semibold text-brown-800 underline underline-offset-4 hover:text-brown-600 transition">
            ثبت‌نام کنید
          </Link>
        </p>
        <p className="text-center text-sm mt-3">
          <Link to="/" className="text-brown-400 hover:text-brown-600 transition">
            بازگشت به صفحه اصلی
          </Link>
        </p>
      </div>
    </div>
  );
}
