import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Coffee, Clock, MapPin, Sparkles, LogIn } from "lucide-react";
import { supabase, type Branch, type MenuItem } from "../lib/supabase";

export default function HomePage() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [featured, setFeatured] = useState<MenuItem[]>([]);

  useEffect(() => {
    document.title = "کافی کلاب";
    supabase
      .from("branches")
      .select("*")
      .eq("is_open", true)
      .limit(3)
      .then(({ data }) => setBranches(data ?? []));
    supabase
      .from("menu_items")
      .select("*")
      .eq("is_available", true)
      .limit(4)
      .then(({ data }) => setFeatured(data ?? []));
  }, []);

  return (
    <div className="min-h-screen bg-cream-50 text-brown-800">
      {/* Header — public only, no management links */}
      <header className="sticky top-0 z-10 bg-cream-50/90 backdrop-blur border-b border-brown-100">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Coffee className="w-6 h-6 text-brown-600" />
            <span className="text-lg font-bold">کافی کلاب</span>
          </div>
          <Link
            to="/login"
            className="flex items-center gap-1.5 rounded-full bg-brown-600 px-4 py-2 text-sm font-semibold text-cream-50 hover:bg-brown-700 active:scale-95 transition"
          >
            <LogIn className="w-4 h-4" />
            ورود
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-5xl mx-auto px-4 pt-12 pb-16 text-center">
        <h1 className="text-3xl sm:text-5xl font-extrabold leading-[1.2] text-brown-800">
          قهوه‌ی تازه، هر روز، در <span className="text-brown-500">کافی کلاب</span>
        </h1>
        <p className="mt-4 text-brown-500 leading-[1.7] max-w-xl mx-auto">
          منوی متنوع قهوه و دسر، سفارش آنلاین و باشگاه مشتریان با امتیاز ویژه — همه در یک‌جا.
        </p>
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            to="/register"
            className="w-full sm:w-auto rounded-xl bg-brown-600 px-8 py-3.5 text-sm font-semibold text-cream-50 shadow-md shadow-brown-200 hover:bg-brown-700 active:scale-[0.98] transition"
          >
            عضو کافی کلاب شوید
          </Link>
          <a
            href="#menu"
            className="w-full sm:w-auto rounded-xl border border-brown-200 bg-white px-8 py-3.5 text-sm font-semibold text-brown-700 hover:border-brown-400 active:scale-[0.98] transition"
          >
            مشاهده منو
          </a>
        </div>
      </section>

      {/* Features */}
      <section className="max-w-5xl mx-auto px-4 pb-16">
        <div className="grid sm:grid-cols-3 gap-4">
          {[
            { icon: Coffee, title: "قهوه تخصصی", desc: "دانه‌های تازه‌برشت، هر هفته" },
            { icon: Clock, title: "سفارش سریع", desc: "آنلاین سفارش دهید، آماده تحویل بگیرید" },
            { icon: Sparkles, title: "باشگاه مشتریان", desc: "با هر خرید، امتیاز جمع کنید" },
          ].map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="bg-white rounded-2xl border border-brown-100 p-6 text-center hover:shadow-md hover:-translate-y-0.5 transition"
            >
              <div className="w-12 h-12 mx-auto rounded-xl bg-brown-50 flex items-center justify-center mb-3">
                <Icon className="w-6 h-6 text-brown-500" />
              </div>
              <h3 className="font-bold text-brown-800">{title}</h3>
              <p className="text-sm text-brown-500 mt-1.5 leading-[1.7]">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Menu preview */}
      {featured.length > 0 && (
        <section id="menu" className="max-w-5xl mx-auto px-4 pb-16">
          <h2 className="text-2xl font-bold mb-6">از منوی ما</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {featured.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-brown-100 overflow-hidden hover:shadow-md transition"
              >
                {item.image_url ? (
                  <img
                    src={item.image_url}
                    alt={item.name}
                    className="h-32 w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="h-32 w-full bg-brown-50 flex items-center justify-center">
                    <Coffee className="w-8 h-8 text-brown-200" />
                  </div>
                )}
                <div className="p-3">
                  <h3 className="text-sm font-bold text-brown-800">{item.name}</h3>
                  <p className="text-sm font-semibold text-brown-500 mt-1">
                    {item.price.toLocaleString("fa-IR")} تومان
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Branches */}
      {branches.length > 0 && (
        <section className="max-w-5xl mx-auto px-4 pb-16">
          <h2 className="text-2xl font-bold mb-6">شعبه‌های ما</h2>
          <div className="grid sm:grid-cols-3 gap-4">
            {branches.map((b) => (
              <div key={b.id} className="bg-white rounded-2xl border border-brown-100 p-5">
                <h3 className="font-bold text-brown-800">{b.name}</h3>
                <p className="flex items-start gap-1.5 text-sm text-brown-500 mt-2 leading-[1.7]">
                  <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-brown-300" />
                  {b.address ?? "—"}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      <footer className="border-t border-brown-100 py-8 text-center text-sm text-brown-400">
        کافی کلاب © {new Date().getFullYear()}
      </footer>
    </div>
  );
}
