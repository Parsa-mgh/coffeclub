import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Coffee, LogOut, Users, Wallet, CheckCircle2, Search, RefreshCw, Pencil } from "lucide-react";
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
type CafeRow = { id: string; name: string; slug: string; is_active: boolean; owner_manager_id: string | null; address: string | null; description: string | null; image_path: string | null; display_order: number; manager_name?: string | null; operators_total?: number; operators_active?: number; customers_total?: number; active_subscriptions?: number; plans_total?: number; plans_active?: number; revenue_30d_irr?: number; redemptions_30d?: number; created_at?: string };
type CafeAnalytics = { from: string; to: string; revenue_irr: number; payments_count: number; average_payment_irr: number; new_customers: number; active_subscriptions: number; redemptions_total: number; customer_days: number; usage_rate: number | null; new_vs_renewal: { new: number; renewal: number }; by_plan: { plan: string; plan_name: string; sales: number; revenue_irr: number }[]; by_coffee: { coffee: string; redemptions: number }[]; daily: { day: string; revenue_irr: number; payments: number }[] };
const tehranDateRange = (days: number) => { const to = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); const d = new Date(`${to}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - days + 1); return { from: d.toISOString().slice(0, 10), to }; };
const faToEn = (s: string) =>
  s
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[,٬\s]/g, "");
export default function AdminDashboard() {
  const { profile, signOut } = useAuth();
  const [summary, setSummary] = useState<Summary | null>(null),
    [customers, setCustomers] = useState<Customer[]>([]),
    [plans, setPlans] = useState<Plan[]>([]),
    [menuItems, setMenuItems] = useState<MenuItem[]>([]),
    [planMenu, setPlanMenu] = useState<PlanMenu[]>([]),
    [newCoffee, setNewCoffee] = useState({ name: "", description: "", price: "" }),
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
  const [cafes, setCafes] = useState<CafeRow[]>([]);
  const [businessOverview, setBusinessOverview] = useState<CafeRow[]>([]);
  const [selectedCafeId, setSelectedCafeId] = useState("");
  const [analyticsDays, setAnalyticsDays] = useState(30);
  const [analytics, setAnalytics] = useState<CafeAnalytics | null>(null);
  const [newCafe, setNewCafe] = useState({ name: "", slug: "", managerName: "", email: "", password: "" });
  const [editingCafe, setEditingCafe] = useState<CafeRow | null>(null);
  const [cafeForm, setCafeForm] = useState({ address: "", description: "", display_order: "0", is_active: true });
  const [cafePhoto, setCafePhoto] = useState<File | null>(null);
  const [editing, setEditing] = useState<Customer | null>(null),
    [editForm, setEditForm] = useState({ first: "", last: "", phone: "" }),
    [editPhoto, setEditPhoto] = useState<File | null>(null),
    [editBusy, setEditBusy] = useState(false);
  const load = useCallback(async () => {
    setError("");
    const overviewResult = await supabase.rpc("admin_business_overview");
    if (overviewResult.error) {
      setError(errorMessage(overviewResult.error, "دریافت نمای کلی کسب‌وکار انجام نشد."));
      return;
    }
    const overviewRows = (overviewResult.data ?? []) as CafeRow[];
    setBusinessOverview(overviewRows);
    setCafes(overviewRows);
    const targetCafeId = selectedCafeId || overviewRows[0]?.id || "";
    if (!targetCafeId) {
      setSummary(null); setCustomers([]); setPlans([]); setMenuItems([]); setPlanMenu([]); setAnalytics(null);
      return;
    }
    if (!selectedCafeId) setSelectedCafeId(targetCafeId);
    const range = tehranDateRange(analyticsDays);
    const [s, customersResult, p, m, pm, analyticsResult] = await Promise.all([
      supabase.rpc("admin_cafe_summary", { p_cafe_id: targetCafeId }),
      supabase.rpc("admin_cafe_customers", { p_cafe_id: targetCafeId, p_q: query.trim() }),
      supabase.from("subscription_plans").select("id,code,name,price_irr,duration_months,is_active").eq("cafe_id", targetCafeId).order("price_irr"),
      supabase.from("coffee_menu").select("id,name,description,image_path,is_available,display_order,price_irr").eq("cafe_id", targetCafeId).order("display_order"),
      supabase.from("plan_menu_items").select("plan_id,coffee_id").eq("cafe_id", targetCafeId),
      supabase.rpc("admin_cafe_analytics", { p_cafe_id: targetCafeId, p_from: range.from, p_to: range.to }),
    ]);
    if (s.error || customersResult.error || p.error || m.error || pm.error || analyticsResult.error) {
      const firstError = s.error || customersResult.error || p.error || m.error || pm.error || analyticsResult.error;
      setError(errorMessage(firstError, "بخشی از اطلاعات کافه انتخاب‌شده دریافت نشد."));
      return;
    }
    setSummary(s.data as Summary);
    setCustomers((customersResult.data ?? []) as Customer[]);
    const availablePlans = (p.data ?? []) as Plan[];
    setPlans(availablePlans);
    const activePlans = availablePlans.filter((item) => item.is_active);
    if (activePlans.length) setPlan((current) => activePlans.some((item) => item.code === current) ? current : activePlans[0].code);
    setMenuItems((m.data ?? []) as MenuItem[]);
    setPlanMenu((pm.data ?? []) as PlanMenu[]);
    setAnalytics(analyticsResult.data as CafeAnalytics);
  }, [query, selectedCafeId, analyticsDays]);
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
      if (!selectedCafeId) throw new Error("ابتدا یک کافه را انتخاب کن.");
      const { error: provisionError } = await supabase.rpc("admin_create_customer", {
        p_cafe_id: selectedCafeId,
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
      if (!selectedCafeId) throw new Error("ابتدا یک کافه را انتخاب کن.");
      const { data: created, error } = await supabase.from("coffee_menu").insert({
        cafe_id: selectedCafeId, name, description: newCoffee.description.trim() || null, display_order: menuItems.length,
        price_irr: Number.isFinite(toman) && toman > 0 ? Math.round(toman) * 10 : 0,
      }).select("id").single();
      if (error) throw error;
      if (newCoffeeImage && created) {
        if (newCoffeeImage.size > 3 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(newCoffeeImage.type)) throw new Error("عکس باید JPG/PNG/WebP و حداکثر ۳ مگابایت باشد.");
        const ext = newCoffeeImage.type === "image/png" ? "png" : newCoffeeImage.type === "image/webp" ? "webp" : "jpg";
        const path = `${created.id}/${crypto.randomUUID()}.${ext}`;
        const uploaded = await supabase.storage.from("coffee-menu").upload(path, newCoffeeImage, { contentType: newCoffeeImage.type });
        if (uploaded.error) throw uploaded.error;
        const saved = await supabase.from("coffee_menu").update({ image_path: path }).eq("id", created.id).eq("cafe_id", selectedCafeId);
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
    const update = await supabase.from("coffee_menu").update({ image_path: path }).eq("id", item.id).eq("cafe_id", selectedCafeId);
    if (update.error) { await supabase.storage.from("coffee-menu").remove([path]); setError(errorMessage(update.error, "ثبت عکس انجام نشد.")); }
    else { if (item.image_path) await supabase.storage.from("coffee-menu").remove([item.image_path]); setMessage(`عکس «${item.name}» به‌روزرسانی شد.`); await load(); }
    setBusy(false);
  }
  async function removeCoffee(item: MenuItem) {
    if (!window.confirm(`«${item.name}» از منوی قابل ارائه حذف شود؟`)) return;
    setBusy(true); setError(""); setMessage("");
    const { error } = await supabase.from("coffee_menu").update({ is_available: false }).eq("id", item.id).eq("cafe_id", selectedCafeId);
    if (error) setError(errorMessage(error, "حذف از منو انجام نشد."));
    else { setMessage(`«${item.name}» از منوی قابل ارائه خارج شد.`); await load(); }
    setBusy(false);
  }
  async function togglePlan(planItem: Plan) {
    if (planItem.is_active && plans.filter((x) => x.is_active).length <= 1) { setError("حداقل یک پلن باید فعال بماند."); return; }
    setBusy(true); setError(""); setMessage("");
    const { error } = await supabase.from("subscription_plans").update({ is_active: !planItem.is_active }).eq("id", planItem.id).eq("cafe_id", selectedCafeId);
    if (error) setError(errorMessage(error, "تغییر وضعیت پلن انجام نشد."));
    else { setMessage(`وضعیت پلن «${planItem.name}» تغییر کرد.`); await load(); }
    setBusy(false);
  }
  async function toggleCoffee(item: MenuItem) {
    setBusy(true);
    const { error } = await supabase.from("coffee_menu").update({ is_available: !item.is_available }).eq("id", item.id).eq("cafe_id", selectedCafeId);
    if (error) setError(errorMessage(error, "تغییر وضعیت نوشیدنی انجام نشد."));
    else await load();
    setBusy(false);
  }
  async function togglePlanCoffee(planId: string, coffeeId: string) {
    setBusy(true);
    setError("");
    const exists = planMenu.some((x) => x.plan_id === planId && x.coffee_id === coffeeId);
    const result = exists ? await supabase.from("plan_menu_items").delete().eq("cafe_id", selectedCafeId).eq("plan_id", planId).eq("coffee_id", coffeeId) : await supabase.from("plan_menu_items").insert({ cafe_id: selectedCafeId, plan_id: planId, coffee_id: coffeeId });
    if (result.error) setError(errorMessage(result.error, "تغییر منوی مجاز پلن انجام نشد."));
    else {
      const drink = menuItems.find((item) => item.id === coffeeId);
      const selectedPlan = plans.find((item) => item.id === planId);
      setMessage(`${drink?.name ?? "نوشیدنی"} ${exists ? "از" : "به"} پلن ${selectedPlan?.name ?? ""} ${exists ? "حذف شد" : "اضافه شد"}.`);
      await load();
    }
    setBusy(false);
  }
  async function createCafe(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const { error } = await supabase.rpc("admin_create_cafe", {
        p_cafe_name: newCafe.name.trim(), p_slug: newCafe.slug.trim().toLowerCase(),
        p_email: newCafe.email.trim().toLowerCase(), p_password: newCafe.password,
        p_manager_name: newCafe.managerName.trim(),
      });
      if (error) throw error;
      setMessage("کافه و حساب مدیر آن ساخته شد.");
      setNewCafe({ name: "", slug: "", managerName: "", email: "", password: "" });
      await load();
    } catch (caught) {
      const failure = caught as { message?: string; code?: string; details?: string; hint?: string };
      const raw = [failure?.message, failure?.details].filter(Boolean).join(" | ");
      const code = failure?.code ?? "";
      let diagnostic = errorMessage(caught, "");
      if (!diagnostic && (raw.includes("cafes_slug_key") || raw.includes("duplicate key") && raw.toLowerCase().includes("slug"))) {
        diagnostic = "این آدرس اختصاصی (Slug) قبلاً برای یک کافه ثبت شده است؛ یک آدرس متفاوت وارد کن.";
      } else if (!diagnostic && (raw.includes("EMAIL_EXISTS") || raw.includes("users_email") || raw.toLowerCase().includes("email") && (raw.includes("duplicate") || code === "23505"))) {
        diagnostic = "این ایمیل قبلاً در سیستم حساب کاربری دارد؛ برای مدیر کافه یک ایمیل متفاوت وارد کن.";
      } else if (!diagnostic && raw.includes("cafes_name_nonempty")) {
        diagnostic = "نام کافه را وارد کن.";
      } else if (!diagnostic && (raw.includes("INVALID_SLUG") || raw.includes("cafes_slug_format"))) {
        diagnostic = "آدرس کافه نامعتبر است؛ فقط حروف انگلیسی کوچک، عدد و خط تیره مجاز است و نباید با خط تیره شروع یا تمام شود.";
      } else if (!diagnostic && raw.includes("WEAK_PASSWORD")) {
        diagnostic = "رمز عبور مدیر باید حداقل ۸ کاراکتر باشد.";
      } else if (!diagnostic && (raw.includes("FORBIDDEN") || code === "42501")) {
        diagnostic = "حساب فعلی مجوز ساخت کافه ندارد. با حساب ادمین اصلی وارد شو.";
      } else if (!diagnostic && raw) {
        diagnostic = `خطای ثبت کافه: ${raw.slice(0, 260)}`;
      }
      console.error("admin_create_cafe failed", { code, message: failure?.message, details: failure?.details, hint: failure?.hint });
      setError(diagnostic || "ساخت کافه انجام نشد؛ جزئیات خطا در کنسول مرورگر ثبت شد.");
    }
    finally { setBusy(false); }
  }

  function startCafeEdit(cafe: CafeRow) {
    setEditingCafe(cafe);
    setCafeForm({ address: cafe.address ?? "", description: cafe.description ?? "", display_order: String(cafe.display_order ?? 0), is_active: cafe.is_active });
    setCafePhoto(null);
  }

  async function saveCafeDetails(e: FormEvent) {
    e.preventDefault();
    if (!editingCafe) return;
    setBusy(true); setError(""); setMessage("");
    let uploadedPath: string | null = null;
    try {
      if (cafePhoto) {
        if (cafePhoto.size > 5 * 1024 * 1024) throw new Error("حجم تصویر کافه باید کمتر از ۵ مگابایت باشد.");
        if (!["image/jpeg", "image/png", "image/webp"].includes(cafePhoto.type)) throw new Error("فرمت تصویر باید JPG، PNG یا WebP باشد.");
        const extension = cafePhoto.type === "image/png" ? "png" : cafePhoto.type === "image/webp" ? "webp" : "jpg";
        uploadedPath = `${editingCafe.id}/cover-${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from("cafe-photos").upload(uploadedPath, cafePhoto, { contentType: cafePhoto.type, upsert: false });
        if (uploadError) throw uploadError;
      }
      const update = await supabase.from("cafes").update({
        address: cafeForm.address.trim() || null,
        description: cafeForm.description.trim() || null,
        display_order: Math.max(0, Number.parseInt(cafeForm.display_order, 10) || 0),
        is_active: cafeForm.is_active,
        ...(uploadedPath ? { image_path: uploadedPath } : {}),
        updated_at: new Date().toISOString(),
      }).eq("id", editingCafe.id);
      if (update.error) throw update.error;
      if (uploadedPath && editingCafe.image_path) {
        await supabase.storage.from("cafe-photos").remove([editingCafe.image_path]);
      }
      setMessage("اطلاعات کافه با موفقیت به‌روزرسانی شد.");
      setEditingCafe(null); setCafePhoto(null);
      await load();
    } catch (caught) {
      if (uploadedPath) await supabase.storage.from("cafe-photos").remove([uploadedPath]);
      setError(errorMessage(caught, "ذخیره اطلاعات کافه انجام نشد."));
    } finally { setBusy(false); }
  }

  return (
    <main dir="rtl" className="min-h-screen bg-cream-50">
      <header className="sticky top-0 z-10 border-b border-brown-100 bg-brown-800 text-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-2 font-black">
            <Coffee /> مدیریت کافی کلاب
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
            <h1 className="mt-1 text-3xl font-black">داشبورد مدیریت</h1>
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
        <section className="rounded-3xl border border-brown-100 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-lg font-black">پرتفوی کافه‌ها</h2><p className="mt-1 text-xs text-brown-400">نمای کلی قراردادها و عملکرد هر کافه در ۳۰ روز اخیر</p></div>
            <div className="rounded-xl bg-cream-50 px-4 py-2 text-sm font-bold">{businessOverview.length.toLocaleString("fa-IR")} کافه ثبت‌شده</div>
          </div>
          <p className="mt-2 text-xs leading-6 text-brown-400">وضعیت فعال/غیرفعال در حال حاضر وضعیت نمایش کافه در سامانه است؛ اطلاعات حقوقی قرارداد، تاریخ شروع/پایان و مبلغ قرارداد هنوز در دیتابیس ثبت نمی‌شود.</p>
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: "مشتریان کل", value: businessOverview.reduce((sum, cafe) => sum + Number(cafe.customers_total || 0), 0) },
              { label: "اپراتور فعال", value: businessOverview.reduce((sum, cafe) => sum + Number(cafe.operators_active || 0), 0) },
              { label: "اشتراک فعال", value: businessOverview.reduce((sum, cafe) => sum + Number(cafe.active_subscriptions || 0), 0) },
              { label: "پلن فعال", value: businessOverview.reduce((sum, cafe) => sum + Number(cafe.plans_active || 0), 0) },
              { label: "فروش کل ۳۰ روز", value: formatMoney(businessOverview.reduce((sum, cafe) => sum + Number(cafe.revenue_30d_irr || 0), 0) / 10) },
              { label: "تحویل کل ۳۰ روز", value: businessOverview.reduce((sum, cafe) => sum + Number(cafe.redemptions_30d || 0), 0) },
            ].map(metric => <div key={metric.label} className="rounded-2xl bg-cream-50 p-3"><p className="text-xs text-brown-400">{metric.label}</p><b className="mt-1 block text-lg">{typeof metric.value === "number" ? metric.value.toLocaleString("fa-IR") : metric.value}</b></div>)}
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {businessOverview.map((cafe) => <button type="button" key={cafe.id} onClick={() => setSelectedCafeId(cafe.id)} className={`rounded-2xl border p-4 text-right transition ${selectedCafeId === cafe.id ? "border-brown-700 bg-cream-100 ring-2 ring-brown-200" : "border-brown-100 bg-cream-50 hover:border-brown-300"}`}>
              <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate font-black">{cafe.name}</p><p className="mt-1 text-xs text-brown-400">{cafe.manager_name || "مدیر تعیین نشده"} · {cafe.slug}</p></div><span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${cafe.is_active ? "bg-success-500/10 text-success-600" : "bg-brown-200 text-brown-500"}`}>{cafe.is_active ? "نمایش فعال" : "نمایش غیرفعال"}</span></div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-white p-2"><span className="text-brown-400">مشتری</span><b className="mt-1 block text-base">{Number(cafe.customers_total || 0).toLocaleString("fa-IR")}</b></div>
                <div className="rounded-xl bg-white p-2"><span className="text-brown-400">اپراتور فعال / کل</span><b className="mt-1 block text-base">{Number(cafe.operators_active || 0).toLocaleString("fa-IR")} / {Number(cafe.operators_total || 0).toLocaleString("fa-IR")}</b></div>
                <div className="rounded-xl bg-white p-2"><span className="text-brown-400">اشتراک فعال</span><b className="mt-1 block text-base">{Number(cafe.active_subscriptions || 0).toLocaleString("fa-IR")}</b></div>
                <div className="rounded-xl bg-white p-2"><span className="text-brown-400">پلن فعال / کل</span><b className="mt-1 block text-base">{Number(cafe.plans_active || 0).toLocaleString("fa-IR")} / {Number(cafe.plans_total || 0).toLocaleString("fa-IR")}</b></div>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-brown-100 pt-3 text-xs"><span className="text-brown-400">فروش ۳۰ روز</span><b>{formatMoney(Number(cafe.revenue_30d_irr || 0) / 10)}</b></div>
              <div className="mt-2 text-left text-xs font-bold text-brown-600">{selectedCafeId === cafe.id ? "در حال مشاهده این کافه" : "ورود به داشبورد کافه ←"}</div>
            </button>)}
          </div>
        </section>
        {selectedCafeId && <section className="rounded-3xl border border-brown-100 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs text-brown-400">کافه انتخاب‌شده</p><h2 className="text-xl font-black">{cafes.find(x => x.id === selectedCafeId)?.name || "کافه"}</h2></div>
            <label className="text-sm font-bold">تغییر کافه<select value={selectedCafeId} onChange={e => setSelectedCafeId(e.target.value)} className="mr-2 rounded-xl border border-brown-200 bg-cream-50 p-2"><option value="">انتخاب کافه</option>{cafes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: "کل مشتریان", value: summary?.customers ?? "—", icon: Users },
              { label: "اشتراک فعال", value: summary?.active_subscriptions ?? "—", icon: CheckCircle2 },
              { label: "تحویل امروز", value: summary?.redeemed_today ?? "—", icon: Coffee },
              { label: "فروش امروز", value: summary ? formatMoney(summary.revenue_today_irr / 10) : "—", icon: Wallet },
            ].map((x) => <div key={x.label} className="rounded-2xl border border-brown-100 bg-cream-50 p-4"><x.icon className="mb-3 text-brown-500"/><p className="text-xs text-brown-400">{x.label}</p><p className="mt-1 text-xl font-black">{typeof x.value === "number" ? x.value.toLocaleString("fa-IR") : x.value}</p></div>)}
          </div>
        </section>}
        {selectedCafeId && analytics && <section className="rounded-3xl border border-brown-100 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-black">تحلیل عملکرد کافه</h2><p className="mt-1 text-xs text-brown-400">بر اساس تاریخ کاری تهران، از {analytics.from} تا {analytics.to}</p></div>
            <div className="flex gap-1 rounded-xl bg-cream-50 p-1">{[7,30,90].map(days => <button type="button" key={days} onClick={() => setAnalyticsDays(days)} className={`rounded-lg px-3 py-2 text-xs font-bold ${analyticsDays === days ? "bg-brown-700 text-white" : "text-brown-500"}`}>{days} روز</button>)}</div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl bg-cream-50 p-3"><p className="text-xs text-brown-400">درآمد دوره</p><b className="mt-1 block text-lg">{formatMoney(analytics.revenue_irr / 10)}</b></div>
            <div className="rounded-2xl bg-cream-50 p-3"><p className="text-xs text-brown-400">تعداد پرداخت</p><b className="mt-1 block text-lg">{analytics.payments_count.toLocaleString("fa-IR")}</b></div>
            <div className="rounded-2xl bg-cream-50 p-3"><p className="text-xs text-brown-400">میانگین هر پرداخت</p><b className="mt-1 block text-lg">{formatMoney(analytics.average_payment_irr / 10)}</b></div>
            <div className="rounded-2xl bg-cream-50 p-3"><p className="text-xs text-brown-400">مشتری جدید</p><b className="mt-1 block text-lg">{analytics.new_customers.toLocaleString("fa-IR")}</b></div>
            <div className="rounded-2xl bg-cream-50 p-3"><p className="text-xs text-brown-400">تحویل نوشیدنی</p><b className="mt-1 block text-lg">{analytics.redemptions_total.toLocaleString("fa-IR")}</b></div>
            <div className="rounded-2xl bg-cream-50 p-3"><p className="text-xs text-brown-400">نرخ استفاده از سهمیه</p><b className="mt-1 block text-lg">{analytics.usage_rate == null ? "—" : `${(analytics.usage_rate * 100).toLocaleString("fa-IR", { maximumFractionDigits: 1 })}٪`}</b><span className="text-[10px] text-brown-400">تحویل تقسیم بر روزهای اشتراک فعال</span></div>
            <div className="rounded-2xl bg-cream-50 p-3"><p className="text-xs text-brown-400">تمدید اشتراک</p><b className="mt-1 block text-lg">{analytics.new_vs_renewal.renewal.toLocaleString("fa-IR")}</b><span className="text-[10px] text-brown-400">اشتراک‌های تمدیدی</span></div>
            <div className="rounded-2xl bg-cream-50 p-3"><p className="text-xs text-brown-400">اشتراک فعال فعلی</p><b className="mt-1 block text-lg">{analytics.active_subscriptions.toLocaleString("fa-IR")}</b></div>
          </div>
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <div><h3 className="mb-3 font-bold">روند فروش روزانه</h3><div className="space-y-2">{analytics.daily.filter((_,i) => analyticsDays <= 7 ? true : i % Math.max(1,Math.ceil(analytics.daily.length/15)) === 0 || i === analytics.daily.length-1).map(d => { const max = Math.max(1,...analytics.daily.map(x => x.revenue_irr)); return <div key={d.day} className="grid grid-cols-[82px_1fr_100px] items-center gap-2 text-[11px]"><span dir="ltr" className="text-brown-400">{d.day.slice(5)}</span><div className="h-2 overflow-hidden rounded-full bg-cream-100"><div className="h-full rounded-full bg-brown-600" style={{width:`${Math.max(0,d.revenue_irr/max*100)}%`}}/></div><b className="text-left">{formatMoney(d.revenue_irr/10)}</b></div>})}</div></div>
            <div><h3 className="mb-3 font-bold">عملکرد پلن‌ها</h3>{analytics.by_plan.length ? <div className="space-y-3">{analytics.by_plan.map(p => <div key={p.plan}><div className="flex justify-between gap-2 text-sm"><b>{p.plan_name || p.plan}</b><span>{p.sales.toLocaleString("fa-IR")} فروش</span></div><p className="mt-1 text-xs text-brown-500">{formatMoney(p.revenue_irr/10)}</p></div>)}</div> : <p className="text-sm text-brown-400">در این بازه فروشی ثبت نشده است.</p>}
              <h3 className="mb-3 mt-5 font-bold">محبوب‌ترین نوشیدنی‌ها</h3>{analytics.by_coffee.length ? <div className="space-y-2">{analytics.by_coffee.slice(0,5).map(x => <div key={x.coffee} className="flex justify-between text-sm"><span>{x.coffee}</span><b>{x.redemptions.toLocaleString("fa-IR")} تحویل</b></div>)}</div> : <p className="text-sm text-brown-400">تحویلی در این بازه ثبت نشده است.</p>}
            </div>
          </div>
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
          {profile?.kind === "staff" && profile.role === "admin" && <div className="rounded-3xl border border-brown-100 bg-white p-5">
            <h2 className="mb-4 text-lg font-black">ایجاد کافه و حساب مدیر</h2>
            <form onSubmit={createCafe} className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">نام کافه<input required value={newCafe.name} onChange={(e) => setNewCafe({ ...newCafe, name: e.target.value })} className="mt-1 w-full rounded-xl border border-brown-200 bg-cream-50 p-3" /></label>
              <label className="text-sm font-semibold">شناسه کافه (slug)<input required pattern="[a-z0-9]+(-[a-z0-9]+)*" dir="ltr" value={newCafe.slug} onChange={(e) => setNewCafe({ ...newCafe, slug: e.target.value })} placeholder="my-cafe" className="mt-1 w-full rounded-xl border border-brown-200 bg-cream-50 p-3 text-left" /></label>
              <label className="text-sm font-semibold">نام مدیر کافه<input required value={newCafe.managerName} onChange={(e) => setNewCafe({ ...newCafe, managerName: e.target.value })} className="mt-1 w-full rounded-xl border border-brown-200 bg-cream-50 p-3" /></label>
              <label className="text-sm font-semibold">ایمیل ورود مدیر<input required type="email" dir="ltr" value={newCafe.email} onChange={(e) => setNewCafe({ ...newCafe, email: e.target.value })} className="mt-1 w-full rounded-xl border border-brown-200 bg-cream-50 p-3 text-left" /></label>
              <label className="text-sm font-semibold sm:col-span-2">رمز اولیه مدیر<input required minLength={8} type="password" value={newCafe.password} onChange={(e) => setNewCafe({ ...newCafe, password: e.target.value })} className="mt-1 w-full rounded-xl border border-brown-200 bg-cream-50 p-3" /></label>
              <button disabled={busy} className="rounded-xl bg-brown-700 p-3 font-bold text-white disabled:opacity-50 sm:col-span-2">ایجاد کافه و مدیر</button>
            </form>
            <div className="mt-5 border-t border-brown-100 pt-4">
              <h3 className="mb-2 font-bold">اطلاعات نمایشی کافه‌ها در صفحه اصلی</h3>
              <p className="mb-4 text-xs leading-6 text-brown-400">عکس، نشانی، توضیحات، ترتیب نمایش و وضعیت انتشار هر کافه را از اینجا مدیریت کن. فقط کافه‌های فعال به مشتری نمایش داده می‌شوند.</p>
              <div className="space-y-3">
                {cafes.map((cafe) => <div key={cafe.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-cream-50 p-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {cafe.image_path ? <img src={supabase.storage.from("cafe-photos").getPublicUrl(cafe.image_path).data.publicUrl} alt={cafe.name} className="h-14 w-16 rounded-xl object-cover"/> : <div className="grid h-14 w-16 place-items-center rounded-xl bg-brown-100 text-brown-500"><Coffee size={22}/></div>}
                    <div className="min-w-0"><p className="font-bold">{cafe.name}</p><p className="text-xs text-brown-400">{cafe.address || "نشانی ثبت نشده"} · {cafe.owner_manager_id ? "مدیر دارد" : "بدون مدیر"}</p><p dir="ltr" className="text-[11px] text-brown-400">{cafe.slug}</p></div>
                  </div>
                  <div className="flex items-center gap-2"><span className={`text-xs ${cafe.is_active ? "text-success-600" : "text-brown-400"}`}>{cafe.is_active ? "نمایش فعال" : "پنهان"}</span><button type="button" onClick={() => startCafeEdit(cafe)} className="rounded-xl border border-brown-200 bg-white px-3 py-2 text-xs font-bold"><Pencil size={14} className="ml-1 inline"/>ویرایش اطلاعات</button></div>
                </div>)}
                {cafes.length === 0 && <p className="py-3 text-sm text-brown-400">هنوز کافه‌ای ثبت نشده است.</p>}
              </div>
              {editingCafe && <form onSubmit={saveCafeDetails} className="mt-4 grid gap-3 rounded-2xl border border-brown-200 p-4">
                <div className="flex items-center justify-between"><h4 className="font-black">ویرایش {editingCafe.name}</h4><button type="button" onClick={() => setEditingCafe(null)} className="text-xs text-brown-400">بستن</button></div>
                <label className="text-sm font-semibold">آدرس کامل کافه<textarea rows={2} value={cafeForm.address} onChange={e => setCafeForm({ ...cafeForm, address: e.target.value })} className="mt-1 w-full rounded-xl border border-brown-200 bg-cream-50 p-3"/></label>
                <label className="text-sm font-semibold">معرفی کوتاه کافه<textarea rows={3} value={cafeForm.description} onChange={e => setCafeForm({ ...cafeForm, description: e.target.value })} className="mt-1 w-full rounded-xl border border-brown-200 bg-cream-50 p-3"/></label>
                <label className="text-sm font-semibold">عکس کاور (JPG/PNG/WebP، حداکثر ۵ مگابایت)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setCafePhoto(e.target.files?.[0] ?? null)} className="mt-1 block w-full text-sm"/></label>
                <label className="text-sm font-semibold">ترتیب نمایش<input type="number" min="0" value={cafeForm.display_order} onChange={e => setCafeForm({ ...cafeForm, display_order: e.target.value })} className="mt-1 w-full rounded-xl border border-brown-200 bg-cream-50 p-3"/></label>
                <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={cafeForm.is_active} onChange={e => setCafeForm({ ...cafeForm, is_active: e.target.checked })}/> نمایش کافه در صفحه اصلی</label>
                <button disabled={busy} className="rounded-xl bg-brown-700 p-3 font-bold text-white disabled:opacity-50">{busy ? "در حال ذخیره…" : "ذخیره اطلاعات کافه"}</button>
              </form>}
            </div>
          </div>}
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