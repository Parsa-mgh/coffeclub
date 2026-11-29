import { useEffect, useState, useCallback, type FormEvent } from "react";
import {
  Coffee,
  LogOut,
  Loader2,
  Plus,
  Users,
  ClipboardList,
  Store,
  UserPlus,
  Trash2,
} from "lucide-react";
import { supabase, type Profile, type MenuItem, type StaffOrder, type Branch } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";

type StaffRow = Pick<Profile, "id" | "full_name" | "role">;

export default function AdminDashboard() {
  const { profile, signOut } = useAuth();
  const [orders, setOrders] = useState<StaffOrder[]>([]);
  const [customers, setCustomers] = useState<StaffRow[]>([]);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newItem, setNewItem] = useState({ name: "", price: "", description: "" });
  const [newBranch, setNewBranch] = useState({ name: "", address: "" });
  const [staffEmail, setStaffEmail] = useState("");
  const [staffRole, setStaffRole] = useState<"operator" | "admin">("operator");
  const [staffMsg, setStaffMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const [ordersRes, profilesRes, menuRes, branchRes] = await Promise.all([
      supabase.rpc("staff_list_orders"),
      supabase.from("profiles").select("id, full_name, role").order("created_at", { ascending: false }),
      supabase.from("menu_items").select("*").order("created_at", { ascending: false }),
      supabase.from("branches").select("*").order("created_at", { ascending: false }),
    ]);
    if (ordersRes.error || profilesRes.error || menuRes.error || branchRes.error) {
      setError("دریافت داده‌ها ممکن نشد.");
    }
    const rows = profilesRes.data ?? [];
    setOrders(ordersRes.data ?? []);
    setCustomers(rows.filter((r) => r.role === "customer"));
    setStaff(rows.filter((r) => r.role !== "customer"));
    setMenu(menuRes.data ?? []);
    setBranches(branchRes.data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    document.title = "پنل مدیریت | کافی کلاب";
    load();
  }, [load]);

  async function addMenuItem(e: FormEvent) {
    e.preventDefault();
    const price = parseInt(newItem.price, 10);
    if (!newItem.name.trim() || !Number.isFinite(price) || price <= 0) return;
    // Ensure a general category exists
    let categoryId: string | undefined;
    const existing = await supabase.from("menu_categories").select("id").limit(1).maybeSingle();
    if (existing.data) categoryId = existing.data.id;
    else {
      const created = await supabase
        .from("menu_categories")
        .insert({ name: "نوشیدنی", sort_order: 0 })
        .select("id")
        .maybeSingle();
      categoryId = created.data?.id;
    }
    const { error } = await supabase.from("menu_items").insert({
      name: newItem.name.trim(),
      price,
      description: newItem.description.trim() || null,
      category_id: categoryId ?? null,
    });
    if (error) setError("افزودن آیتم منو انجام نشد.");
    setNewItem({ name: "", price: "", description: "" });
    load();
  }

  async function removeMenuItem(id: string) {
    await supabase.from("menu_items").delete().eq("id", id);
    load();
  }

  async function addBranch(e: FormEvent) {
    e.preventDefault();
    if (!newBranch.name.trim()) return;
    const { error } = await supabase
      .from("branches")
      .insert({ name: newBranch.name.trim(), address: newBranch.address.trim() || null });
    if (error) setError("افزودن شعبه انجام نشد.");
    setNewBranch({ name: "", address: "" });
    load();
  }

  async function toggleBranchOpen(b: Branch) {
    const { error } = await supabase.rpc("admin_update_branch_open", {
      p_branch_id: b.id,
      p_is_open: !b.is_open,
    });
    if (error) setError("تغییر وضعیت شعبه انجام نشد.");
    load();
  }

  async function grantStaffRole(e: FormEvent) {
    e.preventDefault();
    setStaffMsg(null);
    const email = staffEmail.trim();
    if (!email) return;
    const { error } = await supabase.rpc("admin_set_role_by_email", {
      p_email: email,
      p_role: staffRole,
    });
    if (error) {
      setStaffMsg({
        ok: false,
        text: error.message.includes("user not found")
          ? "کاربری با این ایمیل پیدا نشد."
          : "اعمال نقش انجام نشد.",
      });
      return;
    }
    setStaffMsg({ ok: true, text: "نقش کاربر با موفقیت تغییر کرد." });
    setStaffEmail("");
    load();
  }

  async function revokeStaffRole(userId: string) {
    setStaffMsg(null);
    const target = staff.find((s) => s.id === userId);
    if (!target) return;
    const { data: emailData } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", userId)
      .maybeSingle();
    if (!emailData) return;
    // Look up the email from auth via the admin RPC requires email; we store
    // emails only in auth. The revoke RPC accepts the profile id instead.
    const { error } = await supabase.rpc("admin_revoke_staff_role", { p_user_id: userId });
    if (error) {
      setStaffMsg({ ok: false, text: "لغو نقش انجام نشد." });
      return;
    }
    setStaffMsg({ ok: true, text: "نقش کاربر لغو شد." });
    void target;
    load();
  }

  return (
    <div className="min-h-screen bg-cream-50 text-brown-800">
      <header className="bg-brown-800 text-cream-50 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Coffee className="w-6 h-6 text-cream-50" />
            <span className="font-bold">پنل مدیریت</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-cream-200">{profile?.full_name ?? ""}</span>
            <button
              onClick={() => signOut()}
              className="flex items-center gap-1.5 rounded-full border border-cream-200/30 px-3 py-1.5 text-sm hover:bg-brown-700 active:scale-95 transition"
            >
              <LogOut className="w-4 h-4" />
              خروج
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-8">
        <h1 className="text-2xl font-extrabold">داشبورد مدیریت</h1>

        {error && (
          <p className="text-sm text-error-500 bg-error-500/10 rounded-lg px-3 py-2">{error}</p>
        )}

        {/* Stats */}
        <section className="grid grid-cols-3 gap-4">
          {[
            { icon: Users, label: "مشتریان", value: customers.length },
            { icon: ClipboardList, label: "سفارش‌ها", value: orders.length },
            { icon: Store, label: "شعبه‌ها", value: branches.length },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="bg-white rounded-2xl border border-brown-100 p-5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-brown-50 flex items-center justify-center">
                <Icon className="w-5 h-5 text-brown-500" />
              </div>
              <div>
                <p className="text-xs text-brown-400">{label}</p>
                <p className="text-xl font-bold">{value.toLocaleString("fa-IR")}</p>
              </div>
            </div>
          ))}
        </section>

        {/* Orders */}
        <section className="bg-white rounded-2xl border border-brown-100 p-6">
          <h2 className="font-bold text-lg mb-4">سفارش‌های اخیر</h2>
          {loading ? (
            <Loader2 className="w-6 h-6 animate-spin text-brown-300" />
          ) : orders.length === 0 ? (
            <p className="text-sm text-brown-400">سفارشی ثبت نشده است.</p>
          ) : (
            <ul className="divide-y divide-brown-50">
              {orders.slice(0, 8).map((o) => (
                <li key={o.id} className="py-3 flex items-center justify-between gap-3">
                  <p className="text-sm">
                    <span className="font-semibold">{o.full_name ?? "نام وارد نشده"}</span>
                    <span className="text-brown-400"> — {o.total_price.toLocaleString("fa-IR")} تومان</span>
                  </p>
                  <span className="rounded-full px-3 py-1 text-xs font-semibold bg-brown-50 text-brown-600">
                    {o.status === "pending"
                      ? "در انتظار"
                      : o.status === "preparing"
                      ? "آماده‌سازی"
                      : o.status === "ready"
                      ? "آماده تحویل"
                      : o.status === "completed"
                      ? "تحویل شد"
                      : "لغو شد"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Menu management */}
        <section className="bg-white rounded-2xl border border-brown-100 p-6">
          <h2 className="font-bold text-lg mb-4">مدیریت منو</h2>
          <form onSubmit={addMenuItem} className="grid sm:grid-cols-4 gap-3 mb-5">
            <input
              type="text"
              required
              value={newItem.name}
              onChange={(e) => setNewItem((v) => ({ ...v, name: e.target.value }))}
              placeholder="نام آیتم"
              className="rounded-xl border border-brown-200 bg-cream-50 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brown-300 transition"
            />
            <input
              type="number"
              dir="ltr"
              required
              min={1}
              value={newItem.price}
              onChange={(e) => setNewItem((v) => ({ ...v, price: e.target.value }))}
              placeholder="قیمت (تومان)"
              className="rounded-xl border border-brown-200 bg-cream-50 px-3 py-2.5 text-sm text-left focus:outline-none focus:ring-2 focus:ring-brown-300 transition"
            />
            <input
              type="text"
              value={newItem.description}
              onChange={(e) => setNewItem((v) => ({ ...v, description: e.target.value }))}
              placeholder="توضیح (اختیاری)"
              className="rounded-xl border border-brown-200 bg-cream-50 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brown-300 transition"
            />
            <button
              type="submit"
              className="flex items-center justify-center gap-1.5 rounded-xl bg-brown-600 px-4 py-2.5 text-sm font-semibold text-cream-50 hover:bg-brown-700 active:scale-95 transition"
            >
              <Plus className="w-4 h-4" />
              افزودن
            </button>
          </form>
          <ul className="divide-y divide-brown-50">
            {menu.map((m) => (
              <li key={m.id} className="py-2.5 flex items-center justify-between gap-3">
                <p className="text-sm">
                  <span className="font-semibold">{m.name}</span>
                  <span className="text-brown-400"> — {m.price.toLocaleString("fa-IR")} تومان</span>
                </p>
                <button
                  onClick={() => removeMenuItem(m.id)}
                  className="flex items-center gap-1 rounded-lg border border-error-500/30 px-2.5 py-1.5 text-xs text-error-500 hover:bg-error-500/10 active:scale-95 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  حذف
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Branch management */}
        <section className="bg-white rounded-2xl border border-brown-100 p-6">
          <h2 className="font-bold text-lg mb-4">مدیریت شعبه‌ها</h2>
          <form onSubmit={addBranch} className="flex flex-col sm:flex-row gap-3 mb-5">
            <input
              type="text"
              required
              value={newBranch.name}
              onChange={(e) => setNewBranch((v) => ({ ...v, name: e.target.value }))}
              placeholder="نام شعبه"
              className="flex-1 rounded-xl border border-brown-200 bg-cream-50 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brown-300 transition"
            />
            <input
              type="text"
              value={newBranch.address}
              onChange={(e) => setNewBranch((v) => ({ ...v, address: e.target.value }))}
              placeholder="آدرس"
              className="flex-1 rounded-xl border border-brown-200 bg-cream-50 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brown-300 transition"
            />
            <button
              type="submit"
              className="flex items-center justify-center gap-1.5 rounded-xl bg-brown-600 px-4 py-2.5 text-sm font-semibold text-cream-50 hover:bg-brown-700 active:scale-95 transition"
            >
              <Plus className="w-4 h-4" />
              افزودن
            </button>
          </form>
          <ul className="divide-y divide-brown-50">
            {branches.map((b) => (
              <li key={b.id} className="py-2.5 flex items-center justify-between gap-3">
                <p className="text-sm">
                  <span className="font-semibold">{b.name}</span>
                  {b.address && <span className="text-brown-400"> — {b.address}</span>}
                </p>
                <button
                  onClick={() => toggleBranchOpen(b)}
                  className={
                    "rounded-full px-3 py-1 text-xs font-semibold transition " +
                    (b.is_open
                      ? "bg-success-500/10 text-success-500"
                      : "bg-error-500/10 text-error-500")
                  }
                >
                  {b.is_open ? "باز" : "بسته"}
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Staff list (read-only view; role changes are done in the Supabase dashboard by the owner) */}
        <section className="bg-white rounded-2xl border border-brown-100 p-6">
          <h2 className="font-bold text-lg mb-4">کارکنان</h2>
          {staff.length === 0 ? (
            <p className="text-sm text-brown-400">کارکنی ثبت نشده است.</p>
          ) : (
            <ul className="divide-y divide-brown-50">
              {staff.map((s) => (
                <li key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold">{s.full_name ?? "نام وارد نشده"}</p>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-brown-50 px-3 py-1 text-xs font-semibold text-brown-600">
                      {s.role === "admin" ? "مدیر" : "اپراتور"}
                    </span>
                    <button
                      onClick={() => revokeStaffRole(s.id)}
                      className="flex items-center gap-1 rounded-lg border border-error-500/30 px-2.5 py-1.5 text-xs text-error-500 hover:bg-error-500/10 active:scale-95 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      لغو نقش
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
