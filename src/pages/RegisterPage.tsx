import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Coffee, Loader2 } from "lucide-react";
import { supabase } from "../lib/supabase";

export default function RegisterPage() {
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          // The user's real name they typed themselves — never generated.
          full_name: fullName.trim(),
          phone: phone.trim() || null,
        },
      },
    });
    if (error) {
      if (error.message.includes("already registered")) {
        setError("این ایمیل قبلاً ثبت شده است.");
      } else {
        setError("ثبت‌نام انجام نشد. دوباره تلاش کنید.");
      }
      setSubmitting(false);
      return;
    }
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
          <h1 className="text-2xl font-bold text-brown-800">ثبت‌نام در کافی کلاب</h1>
          <p className="text-sm text-brown-500 mt-2">نام و اطلاعات خود را وارد کنید</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl shadow-sm border border-brown-100 p-6 space-y-4"
        >
          <div>
            <label htmlFor="fullName" className="block text-sm font-medium text-brown-700 mb-1.5">
              نام و نام خانوادگی
            </label>
            <input
              id="fullName"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-brown-200 bg-cream-50 px-4 py-2.5 text-sm text-brown-800 placeholder-brown-300 focus:outline-none focus:ring-2 focus:ring-brown-300 focus:border-brown-400 transition"
              placeholder="نام واقعی خود را وارد کنید"
            />
          </div>
          <div>
            <label htmlFor="phone" className="block text-sm font-medium text-brown-700 mb-1.5">
              شماره موبایل <span className="text-brown-300 font-normal">(اختیاری)</span>
            </label>
            <input
              id="phone"
              type="tel"
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-brown-200 bg-cream-50 px-4 py-2.5 text-left text-sm text-brown-800 placeholder-brown-300 focus:outline-none focus:ring-2 focus:ring-brown-300 focus:border-brown-400 transition"
              placeholder="09xxxxxxxxx"
            />
          </div>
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
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-brown-200 bg-cream-50 px-4 py-2.5 text-left text-sm text-brown-800 placeholder-brown-300 focus:outline-none focus:ring-2 focus:ring-brown-300 focus:border-brown-400 transition"
              placeholder="حداقل ۶ کاراکتر"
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
            ثبت‌نام
          </button>
        </form>

        <p className="text-center text-sm text-brown-600 mt-6">
          قبلاً ثبت‌نام کرده‌اید؟{" "}
          <Link to="/login" className="font-semibold text-brown-800 underline underline-offset-4 hover:text-brown-600 transition">
            وارد شوید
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
