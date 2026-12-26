import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Coffee, ShieldCheck, Clock3, QrCode, Sparkles, ArrowLeft, ArrowRight, Check, MapPin } from "lucide-react";
import { supabase, formatMoney } from "../lib/supabase";

type Cafe = { id: string; name: string; slug: string; address: string | null; description: string | null; image_path: string | null; display_order: number };
type PublicPlan = { id: string; code: string; name: string; description: string | null; duration_months: number; price_toman: number; per_coffee_toman: number; menu: { name: string; description: string | null; image_path?: string | null; price_toman?: number }[] };
type CafeCatalog = { cafe: Cafe | null; plans: PublicPlan[] };

const cafeImage = (path: string | null) => path
  ? supabase.storage.from("cafe-photos").getPublicUrl(path).data.publicUrl
  : null;
const coffeeImage = (path?: string | null) => path
  ? supabase.storage.from("coffee-menu").getPublicUrl(path).data.publicUrl
  : null;

export default function HomePage() {
  const [cafes, setCafes] = useState<Cafe[]>([]);
  const [selectedCafe, setSelectedCafe] = useState<Cafe | null>(null);
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    document.title = "کافی کلاب | کافه‌های طرف قرارداد";
    let alive = true;
    void supabase.rpc("public_cafe_directory").then(({ data, error: fetchError }) => {
      if (!alive) return;
      if (fetchError) setError("دریافت فهرست کافه‌ها انجام نشد. کمی بعد دوباره تلاش کن.");
      else setCafes((data ?? []) as Cafe[]);
      setLoading(false);
    });
    return () => { alive = false; };
  }, []);

  async function openCafe(cafe: Cafe) {
    setSelectedCafe(cafe);
    setPlans([]);
    setError("");
    setCatalogLoading(true);
    const { data, error: fetchError } = await supabase.rpc("public_cafe_catalog", { p_cafe_id: cafe.id });
    if (fetchError) setError("دریافت پلن‌های این کافه انجام نشد.");
    else {
      const catalog = data as CafeCatalog;
      if (catalog?.cafe) setSelectedCafe(catalog.cafe);
      setPlans(catalog?.plans ?? []);
    }
    setCatalogLoading(false);
    document.title = `${cafe.name} | کافی کلاب`;
    window.history.replaceState({}, "", `/#cafe-${cafe.slug}`);
  }

  function backToCafes() {
    setSelectedCafe(null);
    setPlans([]);
    setError("");
    document.title = "کافی کلاب | کافه‌های طرف قرارداد";
    window.history.replaceState({}, "", "/");
  }

  return <div dir="rtl" className="min-h-screen bg-cream-50 text-brown-900">
    <header className="sticky top-0 z-20 border-b border-brown-100 bg-cream-50/90 backdrop-blur"><div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
      <Link to="/" onClick={backToCafes} className="flex items-center gap-2 font-black text-xl"><span className="grid h-10 w-10 place-items-center rounded-xl bg-brown-700 text-cream-50"><Coffee /></span> کافی کلاب</Link>
      <Link to="/login" className="rounded-full bg-brown-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-brown-800">ورود اعضا</Link>
    </div></header>
    <main>
      <section className="relative overflow-hidden bg-gradient-to-l from-cream-100 to-cream-50"><div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 md:grid-cols-[1.1fr_.9fr] md:py-20">
        <div><span className="inline-flex items-center gap-2 rounded-full bg-brown-100 px-3 py-1.5 text-xs font-bold text-brown-700"><Sparkles size={14}/> تجربه‌ی روزانه‌ی قهوه</span>
          <h1 className="mt-6 text-4xl font-black leading-[1.35] tracking-tight sm:text-6xl">قهوه‌ی خوب،<br/><span className="text-brown-500">قرار هر روز تو.</span></h1>
          <p className="mt-5 max-w-xl text-base leading-8 text-brown-500">کافه‌ی موردعلاقه‌ات را از میان کافه‌های طرف قرارداد انتخاب کن، منو و پلن‌های عضویت آن را ببین و هر روز از نوشیدنی دلخواهت لذت ببر.</p>
          <div className="mt-8 flex flex-wrap gap-3"><a href="#cafes" className="inline-flex items-center gap-2 rounded-xl bg-brown-700 px-6 py-3.5 font-bold text-white hover:bg-brown-800">مشاهده کافه‌ها <ArrowLeft size={17}/></a><Link to="/login" className="rounded-xl border border-brown-200 bg-white px-6 py-3.5 font-bold text-brown-700">ورود اعضا</Link></div>
          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm text-brown-500"><span className="flex items-center gap-2"><Check size={16}/> انتخاب کافه دلخواه</span><span className="flex items-center gap-2"><Check size={16}/> پلن‌های اختصاصی</span><span className="flex items-center gap-2"><Check size={16}/> QR امن و زمان‌دار</span></div>
        </div>
        <div className="relative mx-auto w-full max-w-md"><div className="absolute -inset-5 rounded-[3rem] bg-brown-100 blur-2xl"/><div className="relative overflow-hidden rounded-[2rem] border border-brown-100 bg-white p-7 shadow-xl">
          <div className="flex items-center justify-between"><div className="text-sm font-bold text-brown-500">کافی کلاب</div><Coffee className="text-brown-500" size={24}/></div>
          <div className="my-9 flex justify-center"><div className="grid h-48 w-48 place-items-center rounded-full bg-cream-100"><div className="grid h-36 w-36 place-items-center rounded-full bg-brown-700 text-cream-50 shadow-inner"><Coffee size={68}/></div></div></div>
          <div className="text-center"><div className="text-2xl font-black">هر روز، یک مکث خوش‌طعم</div><p className="mt-2 text-sm text-brown-400">یک عضویت، چندین کافه‌ی دوست‌داشتنی</p></div>
          <div className="mt-7 grid grid-cols-3 gap-2 text-center text-xs"><div className="rounded-xl bg-cream-50 p-3"><QrCode className="mx-auto mb-1 text-brown-500"/><b>تحویل QR</b></div><div className="rounded-xl bg-cream-50 p-3"><Clock3 className="mx-auto mb-1 text-brown-500"/><b>روزانه</b></div><div className="rounded-xl bg-cream-50 p-3"><ShieldCheck className="mx-auto mb-1 text-brown-500"/><b>امن</b></div></div>
        </div></div>
      </div></section>

      <section id="cafes" className="mx-auto max-w-6xl px-4 py-16">
        {selectedCafe ? <>
          <button onClick={backToCafes} className="mb-6 inline-flex items-center gap-2 text-sm font-bold text-brown-600 hover:text-brown-900"><ArrowRight size={17}/> بازگشت به کافه‌ها</button>
          <div className="overflow-hidden rounded-3xl border border-brown-100 bg-white shadow-sm md:grid md:grid-cols-[.9fr_1.1fr]">
            {selectedCafe.image_path && <img src={cafeImage(selectedCafe.image_path) ?? ""} alt={selectedCafe.name} className="h-56 w-full object-cover md:h-full"/>}
            <div className="p-6 md:p-8"><p className="text-sm font-bold text-brown-500">کافه‌ی انتخاب‌شده</p><h2 className="mt-2 text-3xl font-black">{selectedCafe.name}</h2>
              {selectedCafe.address && <p className="mt-3 flex items-start gap-2 text-sm leading-7 text-brown-500"><MapPin size={17} className="mt-1 shrink-0"/>{selectedCafe.address}</p>}
              {selectedCafe.description && <p className="mt-3 text-sm leading-8 text-brown-500">{selectedCafe.description}</p>}
            </div>
          </div>
          <div className="mb-8 mt-12 text-center"><p className="text-sm font-bold text-brown-500">عضویت در {selectedCafe.name}</p><h2 className="mt-2 text-3xl font-black">پلن‌ها و منوی این کافه</h2><p className="mt-3 text-sm text-brown-500">هر پلن، منوی مجاز و قیمت اختصاصی خودش را دارد.</p></div>
          {catalogLoading ? <div className="py-12 text-center text-brown-400">در حال دریافت پلن‌ها و منو…</div> : plans.length === 0 ? <div className="rounded-2xl border border-brown-100 bg-white p-8 text-center text-brown-500">در حال حاضر پلن فعالی برای این کافه ثبت نشده است.</div> : <div className="grid gap-5 md:grid-cols-2">{plans.map((p, i) => <article key={p.id} className={`rounded-3xl border bg-white p-7 shadow-sm ${i === 1 ? "border-brown-400 ring-2 ring-brown-100" : "border-brown-100"}`}>
            <div className="flex items-start justify-between"><div><span className="text-xs font-black tracking-widest text-brown-400">{p.code}</span><h3 className="mt-2 text-2xl font-black">{p.name}</h3></div><span className="rounded-full bg-cream-100 px-3 py-1 text-xs font-bold text-brown-600">{p.duration_months} ماه</span></div>
            <p className="mt-3 min-h-12 text-sm leading-7 text-brown-500">{p.description}</p><div className="mt-5"><strong className="text-3xl font-black">{formatMoney(p.price_toman)}</strong><span className="mr-2 text-xs text-brown-400">برای کل دوره</span></div>
            <p className="mt-1 text-xs text-brown-400">هزینه‌ی مؤثر هر نوشیدنی در صورت استفاده‌ی ۳۰ روزه: {formatMoney(p.per_coffee_toman)}</p>
            <div className="my-6 h-px bg-brown-100"/><p className="mb-3 text-sm font-bold">منوی مجاز این پلن</p>
            {p.menu.length ? <ul className="space-y-2">{p.menu.map((m, index) => <li key={m.name + index} className="flex items-center gap-3 rounded-xl bg-cream-50 p-2 text-sm text-brown-600">{m.image_path && coffeeImage(m.image_path) ? <img src={coffeeImage(m.image_path)!} alt={m.name} className="h-14 w-14 rounded-lg object-cover"/> : <span className="grid h-14 w-14 place-items-center rounded-lg bg-brown-100"><Coffee size={20}/></span>}<span className="flex items-center gap-2"><Check size={16} className="text-success-500"/>{m.name}</span></li>)}</ul> : <p className="rounded-xl bg-cream-50 p-4 text-sm text-brown-400">منویی برای این پلن تعریف نشده است.</p>}
            <Link to="/login" className="mt-7 block rounded-xl bg-brown-700 py-3 text-center text-sm font-bold text-white hover:bg-brown-800">عضویت از طریق کافه</Link>
          </article>)}</div>}
        </> : <>
          <div className="mx-auto mb-10 max-w-2xl text-center"><p className="text-sm font-bold text-brown-500">انتخاب محل عضویت</p><h2 className="mt-2 text-3xl font-black">کافه‌ی موردعلاقه‌ات را انتخاب کن</h2><p className="mt-3 text-sm leading-7 text-brown-500">با انتخاب هر کافه، پلن‌های فعال، قیمت‌ها و منوی اختصاصی آن را می‌بینی.</p></div>
          {loading ? <div className="py-12 text-center text-brown-400">در حال دریافت کافه‌ها…</div> : error ? <div role="alert" className="rounded-2xl bg-red-50 p-6 text-center text-sm text-red-700">{error}</div> : cafes.length === 0 ? <div className="rounded-2xl border border-brown-100 bg-white p-8 text-center text-brown-500">هنوز کافه‌ی فعالی ثبت نشده است.</div> : <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{cafes.map(cafe => <button key={cafe.id} onClick={() => void openCafe(cafe)} className="group overflow-hidden rounded-3xl border border-brown-100 bg-white text-right shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
            {cafe.image_path && cafeImage(cafe.image_path) ? <img src={cafeImage(cafe.image_path)!} alt={cafe.name} className="h-52 w-full object-cover transition duration-500 group-hover:scale-[1.02]"/> : <div className="grid h-52 place-items-center bg-gradient-to-br from-brown-100 to-cream-100 text-brown-500"><Coffee size={54}/></div>}
            <div className="p-5"><h3 className="text-xl font-black">{cafe.name}</h3>{cafe.address && <p className="mt-2 flex items-start gap-2 text-sm leading-6 text-brown-500"><MapPin size={16} className="mt-1 shrink-0"/>{cafe.address}</p>}{cafe.description && <p className="mt-2 line-clamp-2 text-sm leading-7 text-brown-400">{cafe.description}</p>}<span className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-brown-700">مشاهده پلن‌ها و منو <ArrowLeft size={16}/></span></div>
          </button>)}</div>}
        </>}
      </section>
      <section className="bg-brown-800 text-cream-50"><div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-5 px-4 py-10 text-center sm:flex-row sm:text-right"><div><h2 className="text-2xl font-black">عضو کافی کلاب شو</h2><p className="mt-2 text-sm text-cream-200">برای ثبت‌نام و فعال‌سازی اشتراک به کافه مراجعه کن.</p></div><Link to="/login" className="rounded-xl bg-cream-100 px-6 py-3 font-bold text-brown-800">ورود اعضا</Link></div></section>
    </main>
    <footer className="py-6 text-center text-xs text-brown-400">کافی کلاب © {new Date().getFullYear()}</footer>
  </div>;
}
