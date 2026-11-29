import { useEffect, useState } from "react";
import {
  Coffee,
  ClipboardList,
  Star,
  LogOut,
  Loader2,
  UserRound,
} from "lucide-react";
import { supabase, type Order, type MenuItem } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import { NamePromptModal } from "../components/NamePromptModal";

interface CartLine {
  item: MenuItem;
  qty: number;
}

export default function CustomerDashboard() {
  const { profile, signOut, updateName } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [points, setPoints] = useState(0);
  const [placing, setPlacing] = useState(false);
  const [orderMsg, setOrderMsg] = useState<string | null>(null);

  useEffect(() => {
    document.title = "پنل کاربری | کافی کلاب";
    supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false })
      .then(({ data }) => setOrders(data ?? []));
    supabase
      .from("menu_items")
      .select("*")
      .eq("is_available", true)
      .then(({ data }) => setMenu(data ?? []));
    supabase
      .from("loyalty_points")
      .select("points")
      .maybeSingle()
      .then(({ data }) => setPoints(data?.points ?? 0));
  }, []);

  async function placeOrder() {
    if (cart.length === 0) return;
    setPlacing(true);
    setOrderMsg(null);
    const total = cart.reduce((s, l) => s + l.item.price * l.qty, 0);
    const { data: order, error } = await supabase
      .from("orders")
      .insert({ total_price: total, status: "pending" })
      .select()
      .maybeSingle();
    if (error || !order) {
      setOrderMsg("ثبت سفارش انجام نشد. دوباره تلاش کنید.");
      setPlacing(false);
      return;
    }
    const { error: itemsError } = await supabase.from("order_items").insert(
      cart.map((l) => ({
        order_id: order.id,
        menu_item_id: l.item.id,
        quantity: l.qty,
        unit_price: l.item.price,
      }))
    );
    setPlacing(false);
    if (itemsError) {
      setOrderMsg("ثبت اقساط سفارش انجام نشد.");
      return;
    }
    setCart([]);
    setOrderMsg("سفارش شما ثبت شد و در حال بررسی است.");
    const { data } = await supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false });
    setOrders(data ?? []);
  }

  if (!profile?.full_name) {
    return (
      <NamePromptModal
        onSave={(name, phone) => updateName(name, phone)}
        title="نام خود را وارد کنید"
        description="برای نمایش صحیح پروفایل شما، لطفاً نام واقعی خود را وارد کنید."
      />
    );
  }

  return (
    <div className="min-h-screen bg-cream-50 text-brown-800">
      <header className="bg-white border-b border-brown-100 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Coffee className="w-6 h-6 text-brown-600" />
            <span className="font-bold">پنل کاربری</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 text-sm text-brown-600">
              <UserRound className="w-4 h-4" />
              {profile.full_name}
            </span>
            <button
              onClick={() => signOut()}
              className="flex items-center gap-1.5 rounded-full border border-brown-200 px-3 py-1.5 text-sm text-brown-600 hover:bg-brown-50 active:scale-95 transition"
            >
              <LogOut className="w-4 h-4" />
              خروج
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-8">
        {/* Greeting with the user's own real name */}
        <section>
          <h1 className="text-2xl font-extrabold">سلام، {profile.full_name}!</h1>
          <p className="text-brown-500 text-sm mt-1">به پنل کاربری خود خوش آمدید.</p>
        </section>

        {/* Stats */}
        <section className="grid grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-brown-100 p-5 flex items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-brown-50 flex items-center justify-center">
              <ClipboardList className="w-5 h-5 text-brown-500" />
            </div>
            <div>
              <p className="text-xs text-brown-400">سفارش‌های من</p>
              <p className="text-xl font-bold">{orders.length.toLocaleString("fa-IR")}</p>
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-brown-100 p-5 flex items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-brown-50 flex items-center justify-center">
              <Star className="w-5 h-5 text-accent-500" />
            </div>
            <div>
              <p className="text-xs text-brown-400">امتیاز باشگاه</p>
              <p className="text-xl font-bold">{points.toLocaleString("fa-IR")}</p>
            </div>
          </div>
        </section>

        {/* Order ahead */}
        <section className="bg-white rounded-2xl border border-brown-100 p-6">
          <h2 className="font-bold text-lg mb-4">سفارش جدید</h2>
          {menu.length === 0 ? (
            <p className="text-sm text-brown-400">در حال حاضر آیتمی در منو نیست.</p>
          ) : (
            <>
              <div className="grid sm:grid-cols-2 gap-3">
                {menu.map((item) => {
                  const line = cart.find((l) => l.item.id === item.id);
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-brown-100 bg-cream-50 p-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{item.name}</p>
                        <p className="text-xs text-brown-500 mt-0.5">
                          {item.price.toLocaleString("fa-IR")} تومان
                        </p>
                      </div>
                      {line ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() =>
                              setCart((c) =>
                                c
                                  .map((l) =>
                                    l.item.id === item.id
                                      ? { ...l, qty: l.qty - 1 }
                                      : l
                                  )
                                  .filter((l) => l.qty > 0)
                              )
                            }
                            className="w-7 h-7 rounded-lg border border-brown-200 text-brown-600 hover:bg-brown-100 transition"
                          >
                            −
                          </button>
                          <span className="text-sm font-bold w-5 text-center">
                            {line.qty.toLocaleString("fa-IR")}
                          </span>
                          <button
                            onClick={() =>
                              setCart((c) =>
                                c.some((l) => l.item.id === item.id)
                                  ? c.map((l) =>
                                      l.item.id === item.id ? { ...l, qty: l.qty + 1 } : l
                                    )
                                  : [...c, { item, qty: 1 }]
                              )
                            }
                            className="w-7 h-7 rounded-lg bg-brown-600 text-cream-50 hover:bg-brown-700 transition"
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setCart((c) => [...c, { item, qty: 1 }])}
                          className="shrink-0 rounded-lg bg-brown-600 px-3 py-1.5 text-xs font-semibold text-cream-50 hover:bg-brown-700 active:scale-95 transition"
                        >
                          افزودن
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {cart.length > 0 && (
                <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-brown-50 border border-brown-100 p-4">
                  <p className="text-sm text-brown-700">
                    جمع سفارش:{" "}
                    <span className="font-bold">
                      {cart
                        .reduce((s, l) => s + l.item.price * l.qty, 0)
                        .toLocaleString("fa-IR")}{" "}
                      تومان
                    </span>
                  </p>
                  <button
                    onClick={placeOrder}
                    disabled={placing}
                    className="flex items-center justify-center gap-2 rounded-xl bg-brown-600 px-6 py-2.5 text-sm font-semibold text-cream-50 hover:bg-brown-700 active:scale-95 transition disabled:opacity-60"
                  >
                    {placing && <Loader2 className="w-4 h-4 animate-spin" />}
                    ثبت سفارش
                  </button>
                </div>
              )}
              {orderMsg && <p className="mt-3 text-sm text-success-500">{orderMsg}</p>}
            </>
          )}
        </section>

        {/* Order history */}
        <section className="bg-white rounded-2xl border border-brown-100 p-6">
          <h2 className="font-bold text-lg mb-4">تاریخچه سفارش‌ها</h2>
          {orders.length === 0 ? (
            <p className="text-sm text-brown-400">هنوز سفارشی ثبت نکرده‌اید.</p>
          ) : (
            <ul className="divide-y divide-brown-50">
              {orders.map((o) => (
                <li key={o.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">
                      {o.total_price.toLocaleString("fa-IR")} تومان
                    </p>
                    <p className="text-xs text-brown-400 mt-0.5" dir="ltr">
                      {new Date(o.created_at).toLocaleDateString("fa-IR")}
                    </p>
                  </div>
                  <span
                    className={
                      "rounded-full px-3 py-1 text-xs font-semibold " +
                      (o.status === "completed"
                        ? "bg-success-500/10 text-success-500"
                        : o.status === "cancelled"
                        ? "bg-error-500/10 text-error-500"
                        : "bg-warning-500/10 text-warning-500")
                    }
                  >
                    {o.status === "pending"
                      ? "در انتظار"
                      : o.status === "preparing"
                      ? "در حال آماده‌سازی"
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
      </main>
    </div>
  );
}
