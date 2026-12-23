import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Coffee, ShieldCheck, Clock3, QrCode, Sparkles, ArrowLeft, Check } from "lucide-react";
import { supabase, formatMoney } from "../lib/supabase";

interface PublicPlan { code: string; name: string; description: string; duration_months: number; price_toman: number; per_coffee_toman: number; menu: {name:string;description:string|null;image_path?:string|null}[]; }
export default function HomePage() {
  const [plans,setPlans]=useState<PublicPlan[]>([]);
  const [loading,setLoading]=useState(true);
  useEffect(()=>{ document.title="کافی کلاب | قهوه‌ی هر روز"; let alive=true;
    supabase.rpc("public_catalog").then(({data,error})=>{ if(alive&&!error) setPlans((data?.plans??[]) as PublicPlan[]); if(alive) setLoading(false); });
    return ()=>{alive=false;};
  },[]);
  return <div dir="rtl" className="min-h-screen bg-cream-50 text-brown-900">
    <header className="sticky top-0 z-20 border-b border-brown-100 bg-cream-50/90 backdrop-blur"><div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
      <Link to="/" className="flex items-center gap-2 font-black text-xl"><span className="grid h-10 w-10 place-items-center rounded-xl bg-brown-700 text-cream-50"><Coffee/></span> کافی کلاب</Link>
      <Link to="/login" className="rounded-full bg-brown-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-brown-800">ورود اعضا</Link>
    </div></header>
    <main>
      <section className="relative overflow-hidden"><div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-[1.1fr_.9fr] md:py-24">
        <div><span className="inline-flex items-center gap-2 rounded-full bg-brown-100 px-3 py-1.5 text-xs font-bold text-brown-700"><Sparkles size={14}/> تجربه‌ی روزانه‌ی قهوه</span>
          <h1 className="mt-6 text-4xl font-black leading-[1.35] tracking-tight sm:text-6xl">قهوه‌ی خوب،<br/><span className="text-brown-500">قرار هر روز تو.</span></h1>
          <p className="mt-5 max-w-xl text-base leading-8 text-brown-500">با عضویت در کافی کلاب، هر روز یک نوشیدنی از منوی پلن خودت دریافت کن. ساده، شفاف و بدون سهمیه‌ی ذخیره‌شونده.</p>
          <div className="mt-8 flex flex-wrap gap-3"><a href="#plans" className="inline-flex items-center gap-2 rounded-xl bg-brown-700 px-6 py-3.5 font-bold text-white hover:bg-brown-800">مشاهده پلن‌ها <ArrowLeft size={17}/></a><Link to="/login" className="rounded-xl border border-brown-200 bg-white px-6 py-3.5 font-bold text-brown-700">ورود اعضا</Link></div>
          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm text-brown-500"><span className="flex items-center gap-2"><Check size={16}/> روزی یک نوشیدنی</span><span className="flex items-center gap-2"><Check size={16}/> فعال‌سازی حضوری</span><span className="flex items-center gap-2"><Check size={16}/> QR امن و زمان‌دار</span></div>
        </div>
        <div className="relative mx-auto w-full max-w-md"><div className="absolute -inset-5 rounded-[3rem] bg-brown-100 blur-2xl"/><div className="relative overflow-hidden rounded-[2rem] border border-brown-100 bg-white p-7 shadow-xl">
          <div className="flex items-center justify-between"><div className="text-sm font-bold text-brown-500">کافی کلاب</div><Coffee className="text-brown-500" size={24}/></div>
          <div className="my-9 flex justify-center"><div className="grid h-48 w-48 place-items-center rounded-full bg-cream-100"><div className="grid h-36 w-36 place-items-center rounded-full bg-brown-700 text-cream-50 shadow-inner"><Coffee size={68}/></div></div></div>
          <div className="text-center"><div className="text-2xl font-black">هر روز، یک مکث خوش‌طعم</div><p className="mt-2 text-sm text-brown-400">عضویت هوشمند برای عاشقان قهوه</p></div>
          <div className="mt-7 grid grid-cols-3 gap-2 text-center text-xs"><div className="rounded-xl bg-cream-50 p-3"><QrCode className="mx-auto mb-1 text-brown-500"/><b>تحویل QR</b></div><div className="rounded-xl bg-cream-50 p-3"><Clock3 className="mx-auto mb-1 text-brown-500"/><b>روزانه</b></div><div className="rounded-xl bg-cream-50 p-3"><ShieldCheck className="mx-auto mb-1 text-brown-500"/><b>امن</b></div></div>
        </div></div>
      </div></section>
      <section id="plans" className="mx-auto max-w-6xl px-4 py-16"><div className="mx-auto mb-10 max-w-2xl text-center"><p className="text-sm font-bold text-brown-500">انتخاب عضویت</p><h2 className="mt-2 text-3xl font-black">پلن مناسب خودت را پیدا کن</h2><p className="mt-3 text-sm leading-7 text-brown-500">هر دو پلن سهمیه‌ی روزانه دارند؛ تفاوت اصلی در تنوع منوی قابل انتخاب است.</p></div>
        {loading?<div className="py-12 text-center text-brown-400">در حال دریافت پلن‌ها…</div>:plans.length===0?<div className="rounded-2xl border border-brown-100 bg-white p-8 text-center text-brown-500">اطلاعات پلن‌ها موقتاً در دسترس نیست.</div>:<div className="grid gap-5 md:grid-cols-2">{plans.map((p,i)=><article key={p.code} className={`rounded-3xl border bg-white p-7 shadow-sm ${i===1?"border-brown-400 ring-2 ring-brown-100":"border-brown-100"}`}>
          <div className="flex items-start justify-between"><div><span className="text-xs font-black tracking-widest text-brown-400">{p.code}</span><h3 className="mt-2 text-2xl font-black">{p.name}</h3></div><span className="rounded-full bg-cream-100 px-3 py-1 text-xs font-bold text-brown-600">{p.duration_months} ماه</span></div>
          <p className="mt-3 min-h-12 text-sm leading-7 text-brown-500">{p.description}</p><div className="mt-5"><strong className="text-3xl font-black">{formatMoney(p.price_toman)}</strong><span className="mr-2 text-xs text-brown-400">برای کل دوره</span></div>
          <p className="mt-1 text-xs text-brown-400">هزینه‌ی مؤثر هر نوشیدنی در صورت استفاده‌ی ۳۰ روزه: {formatMoney(p.per_coffee_toman)}</p>
          <div className="my-6 h-px bg-brown-100"/><p className="mb-3 text-sm font-bold">منوی مجاز این پلن</p><ul className="space-y-2">{p.menu.map(m=><li key={m.name} className="flex items-center gap-3 rounded-xl bg-cream-50 p-2 text-sm text-brown-600">{m.image_path?<img src={supabase.storage.from("coffee-menu").getPublicUrl(m.image_path).data.publicUrl} alt={m.name} className="h-14 w-14 rounded-lg object-cover"/>:<span className="grid h-14 w-14 place-items-center rounded-lg bg-brown-100"><Coffee size={20}/></span>}<span className="flex items-center gap-2"><Check size={16} className="text-success-500"/>{m.name}</span></li>)}</ul>
          <Link to="/login" className="mt-7 block rounded-xl bg-brown-700 py-3 text-center text-sm font-bold text-white hover:bg-brown-800">عضویت از طریق کافه</Link>
        </article>)}</div>}
        <p className="mt-7 text-center text-xs leading-6 text-brown-400">سهمیه‌ی استفاده‌نشده به روز بعد منتقل نمی‌شود. قیمت‌ها از اطلاعات فعال پلن در سامانه دریافت می‌شوند.</p>
      </section>
      <section className="bg-brown-800 text-cream-50"><div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-5 px-4 py-10 text-center sm:flex-row sm:text-right"><div><h2 className="text-2xl font-black">عضو کافی کلاب شو</h2><p className="mt-2 text-sm text-cream-200">برای ثبت‌نام و فعال‌سازی اشتراک به کافه مراجعه کن.</p></div><Link to="/login" className="rounded-xl bg-cream-100 px-6 py-3 font-bold text-brown-800">ورود اعضا</Link></div></section>
    </main>
    <footer className="py-6 text-center text-xs text-brown-400">کافی کلاب © {new Date().getFullYear()}</footer>
  </div>;
}
