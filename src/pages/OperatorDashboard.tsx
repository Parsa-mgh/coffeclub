import { useEffect, useState, useCallback } from "react";
import { Coffee, LogOut, Loader2, RefreshCw, UserRound } from "lucide-react";

import { supabase, type StaffOrder } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";

const STATUS_LABEL: Record<StaffOrder["status"], string> = {
  pending: "در انتظار",
  preparing: "در حال آماده‌سازی",
  ready: "آماده تحویل",
  completed: "تحویل شد",
  cancelled: "لغو شد",
};

const NEXT_STATUS: Partial<Record<StaffOrder["status"], StaffOrder["status"]>> = {
  pending: "preparing",
  preparing: "ready",
  ready: "completed",
};

export default function OperatorDashboard() {
  const { profile, signOut } = useAuth();
  const [orders, setOrders] = useState<StaffOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updating, setUpdating] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setError(null);
    const { data, error } = await supabase.rpc("staff_list_orders");
    if (error) {
      setError("دریافت سفارش‌ها ممکن نشد.");
      setOrders([]);
      return;
    }
    setOrders(data ?? []);
  }, []);

  useEffect(() => {
    document.title = "پنل اپراتور | کافی کلاب";
    loadOrders();
  }, [loadOrders]);

  async function advance(order: StaffOrder) {
    const next = NEXT_STATUS[order.status];
    if (!next) return;
    setUpdating(order.id);
    const { error } = await supabase.rpc("staff_update_order_status", {
      p_order_id: order.id,
      p_status: next,
    });
    if (error) setError("تغییر وضعیت سفارش انجام نشد.");
    await loadOrders();
    setUpdating(null);
  }

  return (
    <div className="min-h-screen bg-cream-50 text-brown-800">
      <header className="bg-white border-b border-brown-100 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Coffee className="w-6 h-6 text-brown-600" />
            <span className="font-bold">پنل اپراتور</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 text-sm text-brown-600">
              <UserRound className="w-4 h-4" />
              {profile?.full_name ?? ""}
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

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-extrabold">مدیریت سفارش‌ها</h1>
          <button
            onClick={loadOrders}
            className="flex items-center gap-1.5 rounded-full border border-brown-200 bg-white px-3 py-1.5 text-sm text-brown-600 hover:bg-brown-50 active:scale-95 transition"
          >
            <RefreshCw className="w-4 h-4" />
            به‌روزرسانی
          </button>
        </div>

        {error && (
          <p className="text-sm text-error-500 bg-error-500/10 rounded-lg px-3 py-2">{error}</p>
        )}

        {orders === null ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-8 h-8 animate-spin text-brown-300" />
          </div>
        ) : orders.length === 0 ? (
          <p className="text-sm text-brown-400 bg-white rounded-2xl border border-brown-100 p-6">
            سفارشی موجود نیست.
          </p>
        ) : (
          <ul className="space-y-3">
            {orders.map((o) => (
              <li
                key={o.id}
                className="bg-white rounded-2xl border border-brown-100 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold">
                    {/* real customer name from their profile; shown only when it exists */}
                    {o.full_name ?? "نام وارد نشده"}
                    <span className="font-normal text-brown-400 text-sm"> — شعبه {o.branch_name ?? "مرکزی"}</span>
                  </p>
                  <p className="text-sm text-brown-500 mt-1">
                    {o.total_price.toLocaleString("fa-IR")} تومان
                  </p>
                  {o.note && <p className="text-xs text-brown-400 mt-0.5">یادداشت: {o.note}</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="rounded-full px-3 py-1 text-xs font-semibold bg-warning-500/10 text-warning-500">
                    {STATUS_LABEL[o.status]}
                  </span>
                  {NEXT_STATUS[o.status] && (
                    <button
                      onClick={() => advance(o)}
                      disabled={updating === o.id}
                      className="flex items-center gap-1.5 rounded-xl bg-brown-600 px-4 py-2 text-xs font-semibold text-cream-50 hover:bg-brown-700 active:scale-95 transition disabled:opacity-60"
                    >
                      {updating === o.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      مرحله بعد
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
