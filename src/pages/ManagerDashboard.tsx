import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Coffee, LogOut, Users, Wallet, CheckCircle2, Search, RefreshCw, Pencil, TrendingUp, UserPlus, CalendarClock, Target, Sparkles, BarChart3, Flame } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { supabase, formatMoney, formatDate, errorMessage, normalizePhone } from "../lib/supabase";
type Customer = {
  id: string;
  first_name: string;
  last_name: string;
  phone: string;
  created_at: string;
  plan: string | null;
  expires_at: string | null;
  photo_path?: string | null;
};
type Summary = {
  customers: number;
  active_subscriptions: number;
  redeemed_today: number;
  revenue_today_irr: number;
  expiring_soon: { first_name: string; last_name: string; phone: string; plan: string; expires_at: string }[];
};
type Plan = { id: string; code: string; name: string; price_irr: number; duration_months: number; is_active: boolean };
type MenuItem = {
  id: string;
  name: string;
  description: string | null;
  is_available: boolean;
  display_order: number;
  price_irr: number;
  image_path?: string | null;
};
type PlanMenu = { plan_id: string; coffee_id: string };
type Operator = { id: string; full_name: string; role: string; is_active: boolean; created_at: string };
type ManagerInsights = {
  today: string;
  revenue_30d_irr: number;
  previous_revenue_30d_irr: number;
  revenue_change_pct: number | null;
  payments_30d: number;
  average_payment_irr: number;
  revenue_today_irr: number;
  new_customers_30d: number;
  active_subscriptions: number;
  expiring_7d: number;
  redemptions_30d: number;
  customer_days_30d: number;
  usage_rate: number | null;
  repeat_customers_30d: number;
  daily: { day_key: string; revenue_irr: number; payments: number }[];
  top_coffees: { name: string; count: number }[];
  operator_activity: { id: string; full_name: string; is_active: boolean; redemptions: number }[];
};
const faToEn = (s: string) =>
  s
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[,٬\s]/g, "");
export default function AdminDashboard() {
  const { profile, signOut } = useAuth();
  const [insights, setInsights] = useState<ManagerInsights | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null),
    [customers, setCustomers] = useState<Customer[]>([]),
    [plans, setPlans] = useState<Plan[]>([]),
    [menuItems, setMenuItems] = useState<MenuItem[]>([]),
    [planMenu, setPlanMenu] = useState<PlanMenu[]>([]),
    [newCoffee, setNewCoffee] = useState({ name: "", description: "", price: "" }),
    [newPlan, setNewPlan] = useState({ name: "", description: "", price: "", duration: "1" }),
    [newCoffeeImage, setNewCoffeeImage] = useState<File | null>(null),
    [priceDraft, setPriceDraft] = useState<Record<string, string>>({}),
    [query, setQuery] = useState(""),
    [selected, setSelected] = useState<Customer | null>(null),
    [plan, setPlan] = useState("BASIC"),
    [method, setMethod] = useState<"cash" | "pos">("cash"),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [newCustomer, setNewCustomer] = useState({ phone: "", first: "", last: "", password: "" }),
    [photo, setPhoto] = useState<File | null>(null);
  const [staff, setStaff] = useState({ email: "", name: "", password: "" });
  const [operators, setOperators] = useState<Operator[]>([]);
  const [editing, setEditing] = useState<Customer | null>(null),
    [editForm, setEditForm] = useState({ first: "", last: "", phone: "" }),
    [editPhoto, setEditPhoto] = useState<File | null>(null),
    [editBusy, setEditBusy] = useState(false);
  const load = useCallback(async () => {
    setError("");
    const [s, c, p, m, pm, staffRows, insightResult] = await Promise.all([
      supabase.rpc("admin_summary"),
      supabase.rpc("admin_customers", { p_q: query.trim() }),
      supabase.from("subscription_plans").select("id,code,name,price_irr,duration_months,is_active").order("price_irr"),
      supabase.from("coffee_menu").select("id,name,description,image_path,is_available,display_order,price_irr").order("display_order"),
      supabase.from("plan_menu_items").select("plan_id,coffee_id"),
      supabase.from("staff").select("id,full_name,role,is_active,created_at").eq("role", "operator").order("created_at", { ascending: false }),
      supabase.rpc("manager_dashboard_insights"),
    ]);
    if (s.error || c.error || p.error || m.error || pm.error || staffRows.error || insightResult.error) {
      const firstError = s.error || c.error || p.error || m.error || pm.error || staffRows.error || insightResult.error;
      setError(errorMessage(firstError, "بخشی از اطلاعات پنل دریافت نشد."));
      return;
    }
    setInsights(insightResult.data as ManagerInsights);
    setSummary(s.data as Summary);
    setCustomers((c.data ?? []) as Customer[]);
    const availablePlans = (p.data ?? []) as Plan[];
    setPlans(availablePlans);
    const activePlans = availablePlans.filter((item) => item.is_active);
    if (activePlans.length) setPlan((current) => activePlans.some((item) => item.code === current) ? current : activePlans[0].code);
    setMenuItems((m.data ?? []) as MenuItem[]);
    setPlanMenu((pm.data ?? []) as PlanMenu[]);
    setOperators((staffRows.data ?? []) as Operator[]);
  }, [query]);
  useEffect(() => {
    document.title = "مدیریت | کافی کلاب";
    void load();
  }, [load]);
  async function activate(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError("");
    setMessage("");
    const { error } = await supabase.rpc("activate_subscription", {
      p_customer_id: selected.id,
      p_plan_code: plan,
      p_method: method,
      p_note: note.trim() || null,
    });
    if (error) setError(errorMessage(error, "فعال‌سازی اشتراک انجام نشد."));
    else {
      setMessage("پرداخت و اشتراک با موفقیت ثبت شد.");
      setSelected(null);
      setNote("");
      await load();
    }
    setBusy(false);
  }
  async function createCustomer(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    let uploadedPath: string | null = null;
    try {
      const phone = normalizePhone(newCustomer.phone);
      if (photo) {
        if (photo.size > 1024 * 1024) throw new Error("حجم عکس باید کمتر از یک مگابایت باشد.");
        if (!["image/jpeg", "image/png", "image/webp"].includes(photo.type)) throw new Error("فرمت عکس باید JPG، PNG یا WebP باشد.");
        const extension = photo.type === "image/png" ? "png" : photo.type === "image/webp" ? "webp" : "jpg";
        uploadedPath = `${phone}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from("customer-photos").upload(uploadedPath, photo, { contentType: photo.type, upsert: false });
        if (uploadError) throw uploadError;
      }
      const { error: provisionError } = await supabase.rpc("create_customer", {
        p_phone: phone,
        p_first_name: newCustomer.first.trim(),
        p_last_name: newCustomer.last.trim(),
        p_password: newCustomer.password,
        p_photo_path: uploadedPath,
      });
      if (provisionError) {
        if (uploadedPath) await supabase.storage.from("customer-photos").remove([uploadedPath]);
        throw provisionError;
      }
      setMessage("مشتری با موفقیت ثبت شد. حالا می‌توانی اشتراکش را فعال کنی.");
      setNewCustomer({ phone: "", first: "", last: "", password: "" });
      setPhoto(null);
      await load();
    } catch (e) {
      if (uploadedPath) await supabase.storage.from("customer-photos").remove([uploadedPath]);
      setError(errorMessage(e, "ثبت مشتری انجام نشد."));
    } finally {
      setBusy(false);
    }
  }
  function openEdit(c: Customer) {
    setEditing(c);
    setEditForm({ first: c.first_name, last: c.last_name, phone: c.phone });
    setEditPhoto(null);
    setError("");
    setMessage("");
  }
  async function updateCustomer(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setEditBusy(true);
    setError("");
    setMessage("");
    try {
      let photoPath: string | null = null;
      if (editPhoto) {
        if (editPhoto.size > 1024 * 1024) throw new Error("حجم عکس باید کمتر از یک مگابایت باشد.");
        if (!["image/jpeg", "image/png", "image/webp"].includes(editPhoto.type)) throw new Error("فرمت عکس باید JPG، PNG یا WebP باشد.");
        const phone = normalizePhone(editForm.phone);
        photoPath = `${phone}/${crypto.randomUUID()}.${editPhoto.type === "image/png" ? "png" : editPhoto.type === "image/webp" ? "webp" : "jpg"}`;
        const { error: uploadError } = await supabase.storage.from("customer-photos").upload(photoPath, editPhoto, { contentType: editPhoto.type, upsert: false });
        if (uploadError) throw uploadError;
      }
      const { error } = await supabase.rpc("admin_update_customer", {
        p_customer_id: editing.id,
        p_first_name: editForm.first.trim(),
        p_last_name: editForm.last.trim(),
        p_phone: normalizePhone(editForm.phone),
        p_photo_path: photoPath,
      });
      if (error) {
        if (photoPath) await supabase.storage.from("customer-photos").remove([photoPath]);
        throw error;
      }
      setMessage("اطلاعات مشتری ذخیره شد.");
      setEditing(null);
      setEditPhoto(null);
      await load();
    } catch (caught) {
      setError(errorMessage(caught, "ویرایش مشتری انجام نشد."));
    } finally {
      setEditBusy(false);
    }
  }
  async function addCoffee(e: FormEvent) {
    e.preventDefault();
    const name = newCoffee.name.trim();
    if (!name) return;
    const toman = Number(faToEn(newCoffee.price));
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { data: created, error } = await supabase.from("coffee_menu").insert({
        name, description: newCoffee.description.trim() || null, display_order: menuItems.length,
        price_irr: Number.isFinite(toman) && toman > 0 ? Math.round(toman) * 10 : 0,
      }).select("id").single();
      if (error) throw error;
      if (newCoffeeImage && created) {
        if (newCoffeeImage.size > 3 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(newCoffeeImage.type)) throw new Error("عکس باید JPG/PNG/WebP و حداکثر ۳ مگابایت باشد.");
        const ext = newCoffeeImage.type === "image/png" ? "png" : newCoffeeImage.type === "image/webp" ? "webp" : "jpg";
        const path = `${created.id}/${crypto.randomUUID()}.${ext}`;
        const uploaded = await supabase.storage.from("coffee-menu").upload(path, newCoffeeImage, { contentType: newCoffeeImage.type });
        if (uploaded.error) throw uploaded.error;
        const saved = await supabase.from("coffee_menu").update({ image_path: path }).eq("id", created.id);
        if (saved.error) throw saved.error;
      }
      setNewCoffee({ name: "", description: "", price: "" }); setNewCoffeeImage(null);
      setMessage("نوشیدنی به منو اضافه شد."); await load();
    } catch (caught) { setError(errorMessage(caught, "افزودن نوشیدنی انجام نشد.")); }
    finally { setBusy(false); }
  }
  async function savePrice(item: MenuItem) {
    const raw = faToEn(priceDraft[item.id] ?? "");
    const toman = Number(raw);
    if (!raw || !Number.isFinite(toman) || toman <= 0) {
      setError("قیمت را به تومان و بزرگ‌تر از صفر وارد کن.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    const { error } = await supabase.rpc("admin_update_menu_price", {
      p_coffee_id: item.id,
      p_price_irr: Math.round(toman) * 10,
    });
    if (error) setError(errorMessage(error, "ذخیره قیمت انجام نشد."));
    else {
      setMessage(`قیمت «${item.name}» ذخیره شد.`);
      setPriceDraft((d) => {
        const n = { ...d };
        delete n[item.id];
        return n;
      });
      await load();
    }
    setBusy(false);
  }
  async function uploadCoffeeImage(item: MenuItem, file: File | null) {
    if (!file) return;
    if (file.size > 3 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setError("عکس باید JPG/PNG/WebP و حداکثر ۳ مگابایت باشد."); return; }
    setBusy(true); setError(""); setMessage("");
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${item.id}/${crypto.randomUUID()}.${ext}`;
    const upload = await supabase.storage.from("coffee-menu").upload(path, file, { contentType: file.type });
    if (upload.error) { setError(errorMessage(upload.error, "بارگذاری عکس انجام نشد.")); setBusy(false); return; }
    const update = await supabase.from("coffee_menu").update({ image_path: path }).eq("id", item.id);
    if (update.error) { await supabase.storage.from("coffee-menu").remove([path]); setError(errorMessage(update.error, "ثبت عکس انجام نشد.")); }
    else { if (item.image_path) await supabase.storage.from("coffee-menu").remove([item.image_path]); setMessage(`عکس «${item.name}» به‌روزرسانی شد.`); await load(); }
    setBusy(false);
  }
  async function removeCoffee(item: MenuItem) {
    if (!window.confirm(`«${item.name}» از منوی قابل ارائه حذف شود؟`)) return;
    setBusy(true); setError(""); setMessage("");
    const { error } = await supabase.from("coffee_menu").update({ is_available: false }).eq("id", item.id);
    if (error) setError(errorMessage(error, "حذف از منو انجام نشد."));
    else { setMessage(`«${item.name}» از منوی قابل ارائه خارج شد.`); await load(); }
    setBusy(false);
  }
  async function togglePlan(planItem: Plan) {
    if (planItem.is_active && plans.filter((x) => x.is_active).length <= 1) { setError("حداقل یک پلن باید فعال بماند."); return; }
    setBusy(true); setError(""); setMessage("");
    const { error } = await supabase.from("subscription_plans").update({ is_active: !planItem.is_active }).eq("id", planItem.id);
    if (error) setError(errorMessage(error, "تغییر وضعیت پلن انجام نشد."));
    else { setMessage(`وضعیت پلن «${planItem.name}» تغییر کرد.`); await load(); }
    setBusy(false);
  }
  async function createPlan(e: FormEvent) {
    e.preventDefault();
    const name = newPlan.name.trim();
    const rawPrice = faToEn(newPlan.price);
    const priceToman = Number(rawPrice);
    const durationMonths = Number(faToEn(newPlan.duration));
    if (!name) { setError("نام پلن را وارد کن."); return; }
    if (!rawPrice || !Number.isFinite(priceToman) || priceToman < 0) { setError("قیمت پلن را به تومان و به‌صورت عدد معتبر وارد کن."); return; }
    if (!Number.isInteger(durationMonths) || durationMonths < 1 || durationMonths > 36) { setError("مدت پلن باید بین ۱ تا ۳۶ ماه باشد."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const code = `PLAN_${crypto.randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase()}`;
      const { error } = await supabase.from("subscription_plans").insert({
        code,
        name,
        description: newPlan.description.trim() || null,
        price_irr: Math.round(priceToman) * 10,
        duration_months: durationMonths,
        daily_quota: 1,
        is_active: true,
      });
      if (error) throw error;
      setNewPlan({ name: "", description: "", price: "", duration: "1" });
      setMessage(`پلن «${name}» ساخته شد. حالا نوشیدنی‌های مجازش را از بخش منو انتخاب کن.`);
      await load();
    } catch (caught) {
      setError(errorMessage(caught, "ساخت پلن جدید انجام نشد."));
    } finally {
      setBusy(false);
    }
  }
  async function toggleCoffee(item: MenuItem) {
    setBusy(true);
    const { error } = await supabase.from("coffee_menu").update({ is_available: !item.is_available }).eq("id", item.id);
    if (error) setError(errorMessage(error, "تغییر وضعیت نوشیدنی انجام نشد."));
    else await load();
    setBusy(false);
  }
  async function togglePlanCoffee(planId: string, coffeeId: string) {
    setBusy(true);
    setError("");
    const exists = planMenu.some((x) => x.plan_id === planId && x.coffee_id === coffeeId);
    const result = exists ? await supabase.from("plan_menu_items").delete().eq("plan_id", planId).eq("coffee_id", coffeeId) : await supabase.from("plan_menu_items").insert({ plan_id: planId, coffee_id: coffeeId });
    if (result.error) setError(errorMessage(result.error, "تغییر منوی مجاز پلن انجام نشد."));
    else {
      const drink = menuItems.find((item) => item.id === coffeeId);
      const selectedPlan = plans.find((item) => item.id === planId);
      setMessage(`${drink?.name ?? "نوشیدنی"} ${exists ? "از" : "به"} پلن ${selectedPlan?.name ?? ""} ${exists ? "حذف شد" : "اضافه شد"}.`);
      await load();
    }
    setBusy(false);
  }
  async function toggleOperator(operator: Operator) {
    setBusy(true); setError(""); setMessage("");
    const { error } = await supabase.rpc("manager_set_operator_active", { p_staff_id: operator.id, p_is_active: !operator.is_active });
    if (error) setError(errorMessage(error, "تغییر وضعیت اپراتور انجام نشد."));
    else { setMessage(`وضعیت اپراتور «${operator.full_name}» تغییر کرد.`); await load(); }
    setBusy(false);
  }
  async function createStaff(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { error } = await supabase.rpc("manager_create_operator", {
        p_email: staff.email.trim().toLowerCase(),
        p_password: staff.password,
        p_full_name: staff.name.trim(),

      });
      if (error) throw error;
      setMessage("حساب کارمند ایجاد شد.");
      setStaff({ email: "", name: "", password: "" });
    } catch (caught) {
      setError(errorMessage(caught, "ساخت حساب اپراتور کافه انجام نشد."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main dir="rtl" className="min-h-screen bg-cream-50">
      <header className="sticky top-0 z-10 border-b border-brown-100 bg-brown-800 text-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-2 font-black">
            <Coffee /> پنل مدیر مجموعه | کافی کلاب
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-cream-200 sm:block">{profile?.kind === "staff" ? profile.full_name : "مدیر"}</span>
            <button onClick={() => void signOut()} className="flex items-center gap-2 rounded-full border border-white/30 px-3 py-2 text-sm">
              <LogOut size={16} /> خروج
            </button>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-brown-500">نمای کلی کسب‌وکار</p>
            <h1 className="mt-1 text-3xl font-black">داشبورد مدیر مجموعه</h1>
          </div>
          <button onClick={() => void load()} className="rounded-xl border border-brown-200 bg-white p-3" aria-label="تازه‌سازی">
            <RefreshCw size={18} />
          </button>
        </div>
        {error && (
          <p role="alert" className="rounded-xl bg-error-500/10 p-3 text-sm text-error-500">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="rounded-xl bg-success-500/10 p-3 text-sm text-success-500">
            {message}
          </p>
        )}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: "کل مشتریان", value: summary?.customers ?? "—", icon: Users },
            { label: "اشتراک فعال", value: summary?.active_subscriptions ?? "—", icon: CheckCircle2 },
            { label: "تحویل امروز", value: summary?.redeemed_today ?? "—", icon: Coffee },
            { label: "فروش امروز", value: summary ? formatMoney(summary.revenue_today_irr / 10) : "—", icon: Wallet },
          ].map((x) => (
            <div key={x.label} className="rounded-2xl border border-brown-100 bg-white p-4">
              <x.icon className="mb-3 text-brown-500" />
              <p className="text-xs text-brown-400">{x.label}</p>
              <p className="mt-1 text-xl font-black">{typeof x.value === "number" ? x.value.toLocaleString("fa-IR") : x.value}</p>
            </div>
          ))}
        </section>
        {insights && <section className="space-y-4">
          <div className="overflow-hidden rounded-3xl border border-brown-700 bg-gradient-to-l from-brown-800 via-brown-700 to-brown-600 p-5 text-white shadow-sm sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-sm text-cream-200"><TrendingUp size={17}/> عملکرد مالی ۳۰ روز اخیر</div>
                <p className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">{formatMoney(insights.revenue_30d_irr / 10)}</p>
                <p className="mt-2 text-xs text-cream-200">درآمد ثبت‌شده از پرداخت‌های موفق · مقایسه با ۳۰ روز قبل</p>
              </div>
              <div className={`rounded-2xl border px-3 py-2 text-sm font-bold ${insights.revenue_change_pct === null ? "border-white/20 bg-white/10 text-white" : insights.revenue_change_pct >= 0 ? "border-emerald-200/30 bg-emerald-300/15 text-emerald-100" : "border-rose-200/30 bg-rose-300/15 text-rose-100"}`}>
                {insights.revenue_change_pct === null ? "مبنای مقایسه کافی نیست" : `${insights.revenue_change_pct > 0 ? "+" : ""}${insights.revenue_change_pct.toLocaleString("fa-IR")}٪ نسبت به دوره قبل`}
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/15 pt-4 sm:grid-cols-4">
              <div><p className="text-xs text-cream-200">فروش امروز</p><b className="mt-1 block text-lg">{formatMoney(insights.revenue_today_irr / 10)}</b></div>
              <div><p className="text-xs text-cream-200">تعداد پرداخت‌ها</p><b className="mt-1 block text-lg">{insights.payments_30d.toLocaleString("fa-IR")}</b></div>
              <div><p className="text-xs text-cream-200">میانگین هر پرداخت</p><b className="mt-1 block text-lg">{formatMoney(insights.average_payment_irr / 10)}</b></div>
              <div><p className="text-xs text-cream-200">مشتری جدید</p><b className="mt-1 block text-lg">{insights.new_customers_30d.toLocaleString("fa-IR")}</b></div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: "اشتراک فعال", value: insights.active_subscriptions, detail: "مشتری دارای اشتراک معتبر", icon: Users },
              { label: "تحویل نوشیدنی", value: insights.redemptions_30d, detail: "در ۳۰ روز اخیر", icon: Coffee },
              { label: "نرخ استفاده از سهمیه", value: insights.usage_rate === null ? "—" : `${(insights.usage_rate * 100).toLocaleString("fa-IR", { maximumFractionDigits: 1 })}٪`, detail: "تحویل به ازای روزهای اشتراک", icon: Target },
              { label: "در آستانه تمدید", value: insights.expiring_7d, detail: "انقضا در ۷ روز آینده", icon: CalendarClock },
            ].map((item) => <div key={item.label} className="rounded-2xl border border-brown-100 bg-white p-4">
              <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-brown-500">{item.label}</span><item.icon size={18} className="text-brown-400"/></div>
              <p className="mt-3 text-2xl font-black text-brown-800">{typeof item.value === "number" ? item.value.toLocaleString("fa-IR") : item.value}</p>
              <p className="mt-1 text-[11px] text-brown-400">{item.detail}</p>
            </div>)}
          </div>
          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <div className="rounded-3xl border border-brown-100 bg-white p-5">
              <div className="flex items-center justify-between gap-2"><div><h2 className="font-black">روند فروش</h2><p className="mt-1 text-xs text-brown-400">تغییرات روزانه در ۳۰ روز گذشته</p></div><BarChart3 className="text-brown-400"/></div>
              <div className="mt-5 flex h-36 items-end gap-1.5" aria-label="نمودار فروش روزانه">
                {insights.daily.map((day) => {
                  const maxRevenue = Math.max(1, ...insights.daily.map((item) => Number(item.revenue_irr)));
                  const height = day.revenue_irr > 0 ? Math.max(5, day.revenue_irr / maxRevenue * 100) : 2;
                  return <div key={day.day_key} className="group relative flex h-full min-w-0 flex-1 items-end" title={`${day.day_key}: ${formatMoney(day.revenue_irr / 10)}`}>
                    <div className={`w-full rounded-t-md ${day.revenue_irr > 0 ? "bg-brown-600" : "bg-cream-100"}`} style={{ height: `${height}%` }}/>
                  </div>;
                })}
              </div>
              <div className="mt-2 flex justify-between text-[10px] text-brown-400"><span>{insights.daily[0]?.day_key ?? ""}</span><span>{insights.daily[insights.daily.length - 1]?.day_key ?? ""}</span></div>
              <div className="mt-4 flex items-center gap-2 rounded-xl bg-cream-50 p-3 text-xs text-brown-600"><Sparkles size={16} className="shrink-0"/><span>{insights.revenue_change_pct === null ? "با ثبت پرداخت‌های بیشتر، روند فروش دوره‌ای و مقایسه رشد دقیق‌تر می‌شود." : insights.revenue_change_pct > 0 ? "فروش نسبت به دوره قبل رشد کرده؛ حفظ کیفیت سرویس و پیگیری تمدیدها به تثبیت این روند کمک می‌کند." : insights.revenue_change_pct < 0 ? "فروش نسبت به دوره قبل کاهش داشته؛ تعداد مشتریان جدید و تمدیدها را بررسی کن تا علت افت مشخص شود." : "فروش نسبت به دوره قبل تقریباً ثابت مانده؛ فرصت رشد را در جذب مشتری و تمدیدها بررسی کن."}</span></div>
            </div>
            <div className="rounded-3xl border border-brown-100 bg-white p-5">
              <h2 className="font-black">نوشیدنی‌های محبوب</h2><p className="mt-1 text-xs text-brown-400">بیشترین تحویل در ۳۰ روز اخیر</p>
              <div className="mt-4 space-y-4">{insights.top_coffees.map((coffee,index) => {
                const maxCount = Math.max(1,...insights.top_coffees.map((item) => item.count));
                return <div key={coffee.name}><div className="mb-1 flex justify-between gap-2 text-sm"><span className="font-semibold">{index === 0 ? "★ " : ""}{coffee.name}</span><b>{coffee.count.toLocaleString("fa-IR")}</b></div><div className="h-2 overflow-hidden rounded-full bg-cream-100"><div className="h-full rounded-full bg-brown-600" style={{width:`${coffee.count/maxCount*100}%`}}/></div></div>;
              })}{insights.top_coffees.length === 0 && <p className="py-6 text-center text-sm text-brown-400">هنوز تحویلی در این بازه ثبت نشده است.</p>}</div>
              <div className="mt-5 border-t border-brown-100 pt-4"><div className="flex items-center justify-between"><h3 className="text-sm font-black">مشتریان با خرید تکراری</h3><b className="text-lg">{insights.repeat_customers_30d.toLocaleString("fa-IR")}</b></div><p className="mt-1 text-[11px] text-brown-400">مشتریانی که در این دوره بیش از یک بار اشتراک خریده‌اند</p></div>
            </div>
          </div>
          <div className="rounded-3xl border border-brown-100 bg-white p-5">
            <div className="flex items-center justify-between gap-2"><div><h2 className="font-black">عملکرد اپراتورها</h2><p className="mt-1 text-xs text-brown-400">تعداد تحویل ثبت‌شده توسط هر اپراتور در ۳۰ روز اخیر</p></div><Flame className="text-brown-400"/></div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{insights.operator_activity.map((operator) => <div key={operator.id} className="flex items-center justify-between rounded-2xl bg-cream-50 p-3"><div><p className="font-bold">{operator.full_name}</p><p className="mt-1 text-[11px] text-brown-400">{operator.is_active ? "اپراتور فعال" : "غیرفعال"}</p></div><div className="text-left"><b className="text-xl">{operator.redemptions.toLocaleString("fa-IR")}</b><p className="text-[10px] text-brown-400">تحویل</p></div></div>)}
              {insights.operator_activity.length === 0 && <p className="text-sm text-brown-400">اپراتوری برای نمایش وجود ندارد.</p>}</div>
          </div>
          {insights.expiring_7d > 0 && <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4"><div className="flex items-center gap-2 text-amber-900"><CalendarClock size={19}/><div><b className="text-sm">فرصت تمدید پیش رو</b><p className="mt-1 text-xs">اشتراک {insights.expiring_7d.toLocaleString("fa-IR")} مشتری در ۷ روز آینده منقضی می‌شود.</p></div></div><span className="rounded-xl bg-white px-3 py-2 text-sm font-black text-amber-900">{insights.expiring_7d} مشتری</span></div>}
        </section>}
        <section className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-3xl border border-brown-100 bg-white p-5">
            <h2 className="mb-4 text-lg font-black">ثبت مشتری جدید</h2>
            <form onSubmit={createCustomer} className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">
                موبایل
                <input
                  required
                  value={newCustomer.phone}
                  onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })}
                  dir="ltr"
                  inputMode="tel"
                  className="mt-1 w-full rounded-xl border border-brown-200 bg-cream-50 p-3"
                />
              </label>
              <label className="text-sm font-semibold">
                نام
                <input required value={newCustomer.first} onChange={(e) => setNewCustomer({ ...newCustomer, first: e.target.value })} className="mt-1 w-full rounded-xl border border-brown-200 bg-cream-50 p-3" />
              </label>
              <label className="text-sm font-semibold">
                نام خانوادگی
                <input required value={newCustomer.last} onChange={(e) => setNewCustomer({ ...newCustomer, last: e.target.value })} className="mt-1 w-full rounded-xl border border-brown-200 bg-cream-50 p-3" />
              </label>
              <label className="text-sm font-semibold">
                رمز اولیه
                <input
                  required
                  minLength={8}
                  type="password"
                  value={newCustomer.password}
                  onChange={(e) => setNewCustomer({ ...newCustomer, password: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-brown-200 bg-cream-50 p-3"
                />
              </label>
              <label className="text-sm font-semibold sm:col-span-2">
                عکس مشتری (اختیاری، JPG/PNG/WebP، حداکثر ۱ مگابایت)
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} className="mt-1 block w-full text-sm" />
              </label>
              <button disabled={busy} className="rounded-xl bg-brown-700 p-3 font-bold text-white disabled:opacity-50 sm:col-span-2">
                {busy ? "در حال ثبت…" : "ثبت مشتری"}
              </button>
            </form>
          </div>
          {profile?.kind === "staff" && profile.role === "manager" && <div className="rounded-3xl border border-brown-100 bg-white p-5">
            <h2 className="mb-4 text-lg font-black">ساخت حساب اپراتور کافه</h2>
            <form onSubmit={createStaff} className="space-y-3">
              <label className="block text-sm font-semibold">
                نام و نام خانوادگی
                <input required value={staff.name} onChange={(e) => setStaff({ ...staff, name: e.target.value })} className="mt-1 w-full rounded-xl border border-brown-200 bg-cream-50 p-3" />
              </label>
              <label className="block text-sm font-semibold">
                ایمیل
                <input
                  required
                  type="email"
                  value={staff.email}
                  onChange={(e) => setStaff({ ...staff, email: e.target.value })}
                  dir="ltr"
                  className="mt-1 w-full rounded-xl border border-brown-200 bg-cream-50 p-3 text-left"
                />
              </label>
              <label className="block text-sm font-semibold">
                رمز عبور
                <input
                  required
                  minLength={8}
                  type="password"
                  value={staff.password}
                  onChange={(e) => setStaff({ ...staff, password: e.target.value })}
                  dir="ltr"
                  className="mt-1 w-full rounded-xl border border-brown-200 bg-cream-50 p-3 text-left"
                />
              </label>
<button disabled={busy} className="w-full rounded-xl bg-brown-700 p-3 font-bold text-white disabled:opacity-50">
                ایجاد حساب اپراتور
              </button>
            </form>
          </div>}
        </section>
        <section className="rounded-3xl border border-brown-100 bg-white p-5">
          <h2 className="mb-3 text-lg font-black">اپراتورهای این کافه</h2>
          <div className="divide-y divide-brown-100">
            {operators.map((operator) => (
              <div key={operator.id} className="flex items-center justify-between gap-3 py-3">
                <div><p className="font-bold">{operator.full_name}</p><p className="text-xs text-brown-400">{operator.is_active ? "فعال" : "غیرفعال"}</p></div>
                <button disabled={busy} onClick={() => void toggleOperator(operator)} className="rounded-xl border border-brown-200 px-3 py-2 text-sm font-bold">{operator.is_active ? "غیرفعال‌کردن" : "فعال‌کردن"}</button>
              </div>
            ))}
            {operators.length === 0 && <p className="py-4 text-sm text-brown-400">هنوز اپراتوری برای این کافه ثبت نشده است.</p>}
          </div>
        </section>
        <section className="rounded-3xl border border-brown-100 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-black">مشتریان و فعال‌سازی اشتراک</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void load();
              }}
              className="flex gap-2"
            >
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="نام یا موبایل" className="min-w-0 rounded-xl border border-brown-200 bg-cream-50 px-3 py-2 text-sm" />
              <button className="rounded-xl bg-brown-700 px-4 text-white">
                <Search size={17} />
              </button>
            </form>
          </div>
          <div className="mt-4 divide-y divide-brown-100">
            {customers.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-bold">
                    {c.first_name} {c.last_name}
                  </p>
                  <p dir="ltr" className="mt-1 text-right text-xs text-brown-400">
                    {c.phone} · {c.plan ?? "بدون اشتراک فعال"}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => openEdit(c)} className="flex items-center gap-1 rounded-xl border border-brown-200 px-3 py-2 text-sm font-bold">
                    <Pencil size={15} /> ویرایش
                  </button>
                  <button onClick={() => setSelected(c)} className="rounded-xl border border-brown-200 px-4 py-2 text-sm font-bold">
                    فعال‌سازی / تمدید
                  </button>
                </div>
              </div>
            ))}
            {customers.length === 0 && <p className="py-6 text-center text-sm text-brown-400">مشتری‌ای پیدا نشد.</p>}
          </div>
        </section>
        <section className="rounded-3xl border border-brown-100 bg-white p-5">
          <h2 className="mb-3 text-lg font-black">مدیریت پلن‌ها</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {plans.map((p) => (
              <div key={p.id} className="rounded-xl bg-cream-50 p-4">
                <div className="flex items-center justify-between gap-2"><p className="font-bold">{p.name}</p><button onClick={() => void togglePlan(p)} disabled={busy} className={`rounded-full px-3 py-1 text-xs font-bold ${p.is_active ? "bg-success-500/10 text-success-500" : "bg-brown-100 text-brown-500"}`}>{p.is_active ? "فعال" : "غیرفعال"}</button></div>
                <p className="mt-1 text-sm text-brown-500">
                  {p.duration_months} ماه · {formatMoney(p.price_irr / 10)}
                </p>
              </div>
            ))}
          </div>
          <form onSubmit={createPlan} className="mt-5 rounded-2xl border border-brown-100 bg-cream-50 p-4">
            <h3 className="mb-3 font-black">تعریف پلن جدید</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">نام پلن
                <input required maxLength={60} value={newPlan.name} onChange={(e) => setNewPlan({ ...newPlan, name: e.target.value })} placeholder="مثلاً پلن دانشجویی" className="mt-1 w-full rounded-xl border border-brown-200 bg-white p-3"/>
              </label>
              <label className="text-sm font-semibold">قیمت (تومان)
                <input required value={newPlan.price} onChange={(e) => setNewPlan({ ...newPlan, price: e.target.value })} inputMode="numeric" dir="ltr" placeholder="مثلاً ۸۵۰۰۰۰" className="mt-1 w-full rounded-xl border border-brown-200 bg-white p-3"/>
              </label>
              <label className="text-sm font-semibold">مدت اعتبار (ماه)
                <input required type="number" min="1" max="36" step="1" value={newPlan.duration} onChange={(e) => setNewPlan({ ...newPlan, duration: e.target.value })} inputMode="numeric" className="mt-1 w-full rounded-xl border border-brown-200 bg-white p-3"/>
              </label>
              <label className="text-sm font-semibold">توضیحات (اختیاری)
                <input maxLength={240} value={newPlan.description} onChange={(e) => setNewPlan({ ...newPlan, description: e.target.value })} placeholder="توضیح کوتاه درباره پلن" className="mt-1 w-full rounded-xl border border-brown-200 bg-white p-3"/>
              </label>
            </div>
            <p className="mt-3 text-xs text-brown-500">سهمیه هر پلن: روزانه ۱ نوشیدنی. کد پلن به‌صورت خودکار ساخته می‌شود.</p>
            <button disabled={busy} className="mt-3 w-full rounded-xl bg-brown-700 p-3 font-bold text-white disabled:opacity-50">{busy ? "در حال ذخیره…" : "ساخت پلن جدید"}</button>
          </form>
        </section>
        <section className="rounded-3xl border border-brown-100 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-black">مدیریت منوی قهوه</h2>
            <span className="text-xs text-brown-400">تغییر منوی مجاز Basic و Premium</span>
          </div>
          <form onSubmit={addCoffee} className="my-4 grid gap-2 sm:grid-cols-[1fr_1.5fr_auto_auto]">
            <input
              required
              value={newCoffee.name}
              onChange={(e) => setNewCoffee({ ...newCoffee, name: e.target.value })}
              placeholder="نام نوشیدنی جدید"
              className="rounded-xl border border-brown-200 bg-cream-50 px-3 py-2 text-sm"
            />
            <input
              value={newCoffee.description}
              onChange={(e) => setNewCoffee({ ...newCoffee, description: e.target.value })}
              placeholder="توضیحات کوتاه (اختیاری)"
              className="rounded-xl border border-brown-200 bg-cream-50 px-3 py-2 text-sm"
            />
            <input
              value={newCoffee.price}
              onChange={(e) => setNewCoffee({ ...newCoffee, price: e.target.value })}
              inputMode="numeric"
              dir="ltr"
              placeholder="قیمت (تومان)"
              className="rounded-xl border border-brown-200 bg-cream-50 px-3 py-2 text-sm"
            />
            <label className="rounded-xl border border-brown-200 bg-cream-50 px-3 py-2 text-xs">عکس نوشیدنی<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setNewCoffeeImage(e.target.files?.[0] ?? null)} className="mt-1 block w-full text-xs"/></label>
            <button disabled={busy} className="rounded-xl bg-brown-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
              افزودن نوشیدنی
            </button>
          </form>
          <div className="mt-4 grid gap-3">
            {menuItems.map((item) => (
              <article key={item.id} className="rounded-2xl border border-brown-100 bg-cream-50 p-4">
                <div className="flex flex-wrap items-start gap-3">
                  {item.image_path ? <img src={supabase.storage.from("coffee-menu").getPublicUrl(item.image_path).data.publicUrl} alt={item.name} className="h-20 w-20 rounded-xl object-cover"/> : <div className="grid h-20 w-20 shrink-0 place-items-center rounded-xl bg-brown-100 text-brown-400"><Coffee size={25}/></div>}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <b className="text-base">{item.name}</b>
                      <span className="text-sm text-brown-500">{formatMoney(item.price_irr / 10)}</span>
                    </div>
                    {item.description && <p className="mt-1 text-xs text-brown-400">{item.description}</p>}
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button type="button" onClick={() => void toggleCoffee(item)} disabled={busy} className={`rounded-full px-3 py-1 text-xs font-bold ${item.is_available ? "bg-success-500/10 text-success-600" : "bg-brown-200 text-brown-600"}`}>{item.is_available ? "فعال" : "غیرفعال"}</button>
                      <button type="button" onClick={() => void removeCoffee(item)} disabled={busy || !item.is_available} className="rounded-full bg-error-500/10 px-3 py-1 text-xs font-bold text-error-500 disabled:opacity-40">حذف از منو</button>
                    </div>
                  </div>
                </div>
                <div className="mt-3 grid gap-3 border-t border-brown-200 pt-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-brown-500">تغییر عکس نوشیدنی
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void uploadCoffeeImage(item, e.target.files?.[0] ?? null)} className="mt-1 block w-full text-xs"/>
                  </label>
                  <label className="text-xs font-semibold text-brown-500">قیمت (تومان)
                    <span className="mt-1 flex gap-2">
                      <input value={priceDraft[item.id] ?? String(Math.round((item.price_irr ?? 0) / 10))} onChange={(e) => setPriceDraft({ ...priceDraft, [item.id]: e.target.value })} inputMode="numeric" dir="ltr" aria-label={`قیمت ${item.name}`} className="min-w-0 flex-1 rounded-lg border border-brown-200 bg-white px-2 py-2 text-sm"/>
                      <button type="button" onClick={() => void savePrice(item)} disabled={busy} className="rounded-lg bg-brown-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">ذخیره</button>
                    </span>
                  </label>
                </div>
                <div className="mt-3 border-t border-brown-200 pt-3">
                  <p className="mb-2 text-sm font-black">این نوشیدنی در کدام پلن‌ها مجاز است؟</p>
                  {plans.length ? <div className="flex flex-wrap gap-2">
                    {plans.map((p) => {
                      const allowed = planMenu.some((x) => x.plan_id === p.id && x.coffee_id === item.id);
                      return <label key={p.id} className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${allowed ? "border-brown-700 bg-brown-100 text-brown-800" : "border-brown-200 bg-white text-brown-500"} ${!item.is_available ? "opacity-50" : ""}`}>
                        <input type="checkbox" checked={allowed} disabled={busy || !item.is_available} onChange={() => void togglePlanCoffee(p.id, item.id)} className="h-4 w-4 accent-brown-700"/>
                        {p.name}
                        {allowed && <span className="text-[10px] text-success-600">مجاز</span>}
                      </label>;
                    })}
                  </div> : <p className="text-xs text-brown-400">ابتدا یک پلن بساز.</p>}
                </div>
              </article>
            ))}
            {menuItems.length === 0 && <p className="rounded-xl bg-cream-50 p-5 text-center text-sm text-brown-400">هنوز نوشیدنی‌ای در منو ثبت نشده است.</p>}
          </div>
        </section>
        <section className="rounded-3xl border border-brown-100 bg-white p-5">
          <h2 className="mb-3 text-lg font-black">نزدیک به انقضا</h2>
          {summary?.expiring_soon?.length ? (
            summary.expiring_soon.map((x, i) => (
              <div key={i} className="flex justify-between border-b border-brown-50 py-2 text-sm">
                <span>
                  {x.first_name} {x.last_name} · {x.phone}
                </span>
                <span className="text-brown-400">{formatDate(x.expires_at)}</span>
              </div>
            ))
          ) : (
            <p className="text-sm text-brown-400">موردی در هفت روز آینده نیست.</p>
          )}
        </section>
      </div>
      {selected && (
        <div className="fixed inset-0 z-30 grid place-items-center bg-black/40 p-4">
          <form onSubmit={activate} className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow-xl">
            <div>
              <p className="text-xs text-brown-400">فعال‌سازی اشتراک برای</p>
              <h2 className="mt-1 text-xl font-black">
                {selected.first_name} {selected.last_name}
              </h2>
              <p dir="ltr" className="text-right text-sm text-brown-400">
                {selected.phone}
              </p>
            </div>
            <label className="block text-sm font-bold">
              پلن
              <select value={plan} onChange={(e) => setPlan(e.target.value)} className="mt-2 w-full rounded-xl border border-brown-200 p-3">
                {plans.filter((p) => p.is_active).map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name} · {formatMoney(p.price_irr / 10)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-bold">
              روش پرداخت
              <select value={method} onChange={(e) => setMethod(e.target.value as "cash" | "pos")} className="mt-2 w-full rounded-xl border border-brown-200 p-3">
                <option value="cash">نقدی</option>
                <option value="pos">کارت‌خوان</option>
              </select>
            </label>
            <label className="block text-sm font-bold">
              توضیحات پرداخت (اختیاری)
              <input value={note} onChange={(e) => setNote(e.target.value)} className="mt-2 w-full rounded-xl border border-brown-200 p-3" />
            </label>
            <div className="flex gap-2">
              <button disabled={busy} className="flex-1 rounded-xl bg-brown-700 p-3 font-bold text-white disabled:opacity-50">
                ثبت پرداخت و فعال‌سازی
              </button>
              <button type="button" onClick={() => setSelected(null)} className="rounded-xl border border-brown-200 px-4">
                انصراف
              </button>
            </div>
          </form>
        </div>
      )}
      {editing && (
        <div className="fixed inset-0 z-30 grid place-items-center bg-black/40 p-4">
          <form onSubmit={updateCustomer} className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow-xl">
            <div>
              <p className="text-xs text-brown-400">ویرایش اطلاعات مشتری</p>
              <h2 className="mt-1 text-xl font-black">
                {editing.first_name} {editing.last_name}
              </h2>
            </div>
            <label className="block text-sm font-bold">
              نام
              <input required value={editForm.first} onChange={(e) => setEditForm({ ...editForm, first: e.target.value })} className="mt-2 w-full rounded-xl border border-brown-200 p-3" />
            </label>
            <label className="block text-sm font-bold">
              نام خانوادگی
              <input required value={editForm.last} onChange={(e) => setEditForm({ ...editForm, last: e.target.value })} className="mt-2 w-full rounded-xl border border-brown-200 p-3" />
            </label>
            <label className="block text-sm font-bold">
              موبایل
              <input required value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} dir="ltr" inputMode="tel" className="mt-2 w-full rounded-xl border border-brown-200 p-3" />
            </label>
            <label className="block text-sm font-bold">
              عکس جدید (اختیاری، JPG/PNG/WebP، حداکثر ۱ مگابایت)
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setEditPhoto(e.target.files?.[0] ?? null)} className="mt-2 block w-full text-sm" />
            </label>
            <div className="flex gap-2">
              <button disabled={editBusy} className="flex-1 rounded-xl bg-brown-700 p-3 font-bold text-white disabled:opacity-50">
                {editBusy ? "در حال ذخیره…" : "ذخیره تغییرات"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setEditPhoto(null);
                }}
                className="rounded-xl border border-brown-200 px-4"
              >
                انصراف
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}