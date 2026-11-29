import { useState, type FormEvent } from "react";
import { Loader2, UserRound } from "lucide-react";

interface NamePromptModalProps {
  onSave: (fullName: string, phone: string | null) => Promise<void>;
  title?: string;
  description?: string;
}

/**
 * Shown when a signed-in user has no name on file. The name is whatever the
 * user types here — nothing is invented or prefilled.
 */
export function NamePromptModal({ onSave, title, description }: NamePromptModalProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("لطفاً نام خود را وارد کنید.");
      return;
    }
    setSaving(true);
    try {
      await onSave(name.trim(), phone.trim() || null);
    } catch {
      setError("ذخیره‌سازی انجام نشد. دوباره تلاش کنید.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-cream-50 flex items-center justify-center px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm bg-white rounded-2xl border border-brown-100 shadow-sm p-6"
      >
        <div className="w-12 h-12 rounded-xl bg-brown-50 flex items-center justify-center mb-4">
          <UserRound className="w-6 h-6 text-brown-500" />
        </div>
        <h1 className="text-lg font-bold text-brown-800">
          {title ?? "نام خود را وارد کنید"}
        </h1>
        <p className="text-sm text-brown-500 mt-1.5 leading-[1.7]">
          {description ?? "برای ادامه، لطفاً نام واقعی خود را وارد کنید."}
        </p>
        <label htmlFor="prompt-name" className="block text-sm font-medium text-brown-700 mt-5 mb-1.5">
          نام و نام خانوادگی
        </label>
        <input
          id="prompt-name"
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full rounded-xl border border-brown-200 bg-cream-50 px-4 py-2.5 text-sm text-brown-800 focus:outline-none focus:ring-2 focus:ring-brown-300 focus:border-brown-400 transition"
          placeholder="مثلاً نام و نام خانوادگی خود"
        />
        <label htmlFor="prompt-phone" className="block text-sm font-medium text-brown-700 mt-4 mb-1.5">
          شماره موبایل <span className="text-brown-300 font-normal">(اختیاری)</span>
        </label>
        <input
          id="prompt-phone"
          type="tel"
          dir="ltr"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="w-full rounded-xl border border-brown-200 bg-cream-50 px-4 py-2.5 text-left text-sm text-brown-800 focus:outline-none focus:ring-2 focus:ring-brown-300 focus:border-brown-400 transition"
          placeholder="09xxxxxxxxx"
        />
        {error && (
          <p className="mt-3 text-sm text-error-500 bg-error-500/10 rounded-lg px-3 py-2">{error}</p>
        )}
        <button
          type="submit"
          disabled={saving}
          className="mt-5 w-full flex items-center justify-center gap-2 rounded-xl bg-brown-600 px-4 py-3 text-sm font-semibold text-cream-50 hover:bg-brown-700 active:scale-[0.98] transition disabled:opacity-60"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          ذخیره
        </button>
      </form>
    </div>
  );
}
