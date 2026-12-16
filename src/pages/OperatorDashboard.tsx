import {useCallback,useState,type FormEvent} from "react";
import {Coffee,LogOut,Search,QrCode,CheckCircle2,History,RefreshCw} from "lucide-react";
import {useAuth} from "../context/AuthContext";
import {supabase,formatDate,errorMessage,normalizePhone} from "../lib/supabase";
type MenuCoffee={id:string;name:string};
type Card={customer:{id:string;first_name:string;last_name:string;photo_path:string|null};plan:string;expires_at:string;already_redeemed_today:boolean;allowed_coffees:MenuCoffee[]};
type HistoryRow={redemption_id:string;coffee_name:string;business_date:string;redeemed_at_tehran:string;operator_name:string};
export default function OperatorDashboard(){
 const {profile,signOut}=useAuth();
 const [token,setToken]=useState(""),[phone,setPhone]=useState(""),[card,setCard]=useState<Card|null>(null),[photoUrl,setPhotoUrl]=useState<string|null>(null),[history,setHistory]=useState<HistoryRow[]>([]),[coffeeId,setCoffeeId]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
 const loadHistory=useCallback(async(p:string)=>{if(!p){setHistory([]);return;}const {data,error}=await supabase.rpc("staff_customer_history",{p_phone:p,p_limit:20});if(error){setHistory([]);return;}setHistory((data??[]) as HistoryRow[]);},[]);
 async function showPhoto(path:string|null){setPhotoUrl(null);if(!path)return;const {data}=await supabase.storage.from("customer-photos").createSignedUrl(path,600);if(data?.signedUrl)setPhotoUrl(data.signedUrl);}
 async function afterLookup(data:Card,p:string){setCard(data);setCoffeeId(data.allowed_coffees?.[0]?.id??"");await showPhoto(data.customer.photo_path);await loadHistory(p);}
 async function findByToken(e:FormEvent){e.preventDefault();const t=token.trim();if(!t)return;setBusy(true);setError("");setMessage("");setCard(null);const {data,error}=await supabase.rpc("lookup_qr",{p_token:t});if(error){setError(errorMessage(error,"کد QR معتبر نیست."));setBusy(false);return;}await afterLookup(data as Card,"");setBusy(false);}
 async function findByPhone(e:FormEvent){e.preventDefault();const p=normalizePhone(phone);if(!p)return;setBusy(true);setError("");setMessage("");setCard(null);const {data,error}=await supabase.rpc("lookup_customer",{p_phone:p});if(error){setError(errorMessage(error,"مشتری پیدا نشد."));setBusy(false);return;}await afterLookup(data as Card,p);setBusy(false);}
 async function redeem(){if(!card||!coffeeId)return;setBusy(true);setError("");setMessage("");const viaToken=token.trim().length>0&&phone.trim().length===0;const {data,error}=viaToken?await supabase.rpc("redeem_coffee",{p_token:token.trim(),p_coffee_id:coffeeId}):await supabase.rpc("redeem_for_customer",{p_customer_id:card.customer.id,p_coffee_id:coffeeId});if(error){setError(errorMessage(error,"ثبت مصرف انجام نشد."));setBusy(false);return;}setMessage(`قهوه «${(data as {coffee?:string})?.coffee??""}» برای ${card.customer.first_name} ${card.customer.last_name} ثبت شد.`);setCard({...card,already_redeemed_today:true});const p=phone.trim()?normalizePhone(phone):"";if(p)await loadHistory(p);setBusy(false);}
 const name=profile?.kind==="staff"?profile.full_name:"اپراتور";
 return <main dir="rtl" className="min-h-screen bg-cream-50 text-brown-900">
  <header className="sticky top-0 z-10 border-b border-brown-100 bg-brown-800 text-white"><div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4"><div className="flex items-center gap-2 font-black"><Coffee/> پنل اپراتور</div><div className="flex items-center gap-3"><span className="hidden text-sm text-cream-200 sm:block">{name}</span><button onClick={()=>void signOut()} className="flex items-center gap-2 rounded-full border border-white/30 px-3 py-2 text-sm"><LogOut size={16}/> خروج</button></div></div></header>
  <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
   <section><p className="text-sm text-brown-500">ثبت دریافت قهوه</p><h1 className="mt-1 text-3xl font-black">اسکن کد یا جست‌وجوی مشتری</h1></section>
   {error&&<p role="alert" className="rounded-xl bg-error-500/10 p-3 text-sm text-error-500">{error}</p>}
   {message&&<p role="status" className="rounded-xl bg-success-500/10 p-3 text-sm text-success-500">{message}</p>}
   <section className="grid gap-4 sm:grid-cols-2">
    <form onSubmit={findByToken} className="rounded-3xl border border-brown-100 bg-white p-5"><h2 className="mb-3 flex items-center gap-2 font-black"><QrCode size={18}/> کد QR مشتری</h2><p className="mb-3 text-xs text-brown-400">کدی که مشتری در گوشی‌اش نشان می‌دهد را اینجا بچسبان.</p><input value={token} onChange={e=>{setToken(e.target.value);setPhone("");}} dir="ltr" placeholder="کد دو دقیقه‌ای" className="w-full rounded-xl border border-brown-200 bg-cream-50 p-3 text-sm"/><button disabled={busy||!token.trim()} className="mt-3 w-full rounded-xl bg-brown-700 p-3 font-bold text-white disabled:opacity-50">بررسی کد</button></form>
    <form onSubmit={findByPhone} className="rounded-3xl border border-brown-100 bg-white p-5"><h2 className="mb-3 flex items-center gap-2 font-black"><Search size={18}/> شماره موبایل مشتری</h2><p className="mb-3 text-xs text-brown-400">وقتی مشتری QR ندارد، با شماره پیدا کن.</p><input value={phone} onChange={e=>{setPhone(e.target.value);setToken("");}} dir="ltr" inputMode="tel" placeholder="09xxxxxxxxx" className="w-full rounded-xl border border-brown-200 bg-cream-50 p-3 text-sm"/><button disabled={busy||!phone.trim()} className="mt-3 w-full rounded-xl bg-brown-700 p-3 font-bold text-white disabled:opacity-50">جست‌وجو</button></form>
   </section>
   {card&&<section className="rounded-3xl border border-brown-100 bg-white p-6">
    <div className="flex flex-wrap items-center gap-4">
     {photoUrl&&<img src={photoUrl} alt="" className="h-16 w-16 rounded-full object-cover"/>}
     <div className="flex-1"><p className="text-xl font-black">{card.customer.first_name} {card.customer.last_name}</p><p className="mt-1 text-sm text-brown-500">{card.plan} · اعتبار تا {formatDate(card.expires_at)}</p></div>
     {card.already_redeemed_today?<span className="rounded-full bg-error-500/10 px-3 py-1 text-xs font-bold text-error-500">امروز مصرف کرده</span>:<span className="rounded-full bg-success-500/10 px-3 py-1 text-xs font-bold text-success-500">سهمیه امروز آزاد</span>}
    </div>
    <div className="mt-5"><label className="block text-sm font-bold">نوشیدنی</label><select value={coffeeId} onChange={e=>setCoffeeId(e.target.value)} disabled={card.already_redeemed_today} className="mt-2 w-full rounded-xl border border-brown-200 bg-cream-50 p-3">{card.allowed_coffees.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
    <button onClick={()=>void redeem()} disabled={busy||card.already_redeemed_today||!coffeeId} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brown-700 p-3 font-bold text-white disabled:opacity-50">{busy?"در حال ثبت…":<><CheckCircle2 size={18}/> ثبت دریافت قهوه</>}</button>
   </section>}
   {card&&<section className="rounded-3xl border border-brown-100 bg-white p-6"><div className="mb-4 flex items-center justify-between"><h2 className="flex items-center gap-2 text-lg font-black"><History size={19}/> تاریخچه مصرف</h2><button onClick={()=>void loadHistory(phone.trim()?normalizePhone(phone):"")} className="rounded-lg border border-brown-200 p-2" aria-label="تازه‌سازی"><RefreshCw size={16}/></button></div>{history.length?history.map(h=><div key={h.redemption_id} className="flex flex-wrap justify-between gap-2 border-b border-brown-50 py-2 text-sm"><span className="font-bold">{h.coffee_name}</span><span className="text-brown-400">{h.redeemed_at_tehran} · {h.operator_name}</span></div>):<p className="text-sm text-brown-400">هنوز مصرفی ثبت نشده.</p>}</section>}
  </div>
 </main>;
}
