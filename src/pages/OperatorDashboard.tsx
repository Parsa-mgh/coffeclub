import {useEffect,useState} from "react";
import {Coffee,LogOut,Search,CheckCircle2,RefreshCw} from "lucide-react";
import {useAuth} from "../context/AuthContext";
import {supabase,errorMessage,normalizePhone,formatDate} from "../lib/supabase";
type Lookup={customer:{id:string;first_name:string;last_name:string;photo_path:string|null};plan:string;expires_at:string;already_redeemed_today:boolean;allowed_coffees:{id:string;name:string}[]};
export default function OperatorDashboard(){
 const {profile,signOut}=useAuth();const [phone,setPhone]=useState(""),[token,setToken]=useState(""),[data,setData]=useState<Lookup|null>(null),[coffee,setCoffee]=useState(""),[error,setError]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>{document.title="تحویل قهوه | کافی کلاب";},[]);
 async function lookup(e?:React.FormEvent){e?.preventDefault();setError("");setMessage("");setData(null);setBusy(true);
  const normalized=normalizePhone(phone);
  const result=token.trim()?await supabase.rpc("lookup_qr",{p_token:token.trim()}):await supabase.rpc("lookup_customer",{p_phone:normalized});
  if(result.error){setError(errorMessage(result.error,"مشتری یا کد QR معتبر نیست."));setBusy(false);return;}
  setData(result.data as Lookup);setCoffee((result.data as Lookup).allowed_coffees?.[0]?.id??"");setBusy(false);
 }
 async function redeem(){if(!data||!coffee)return;setBusy(true);setError("");setMessage("");
  const result=token.trim()?await supabase.rpc("redeem_coffee",{p_token:token.trim(),p_coffee_id:coffee}):await supabase.rpc("redeem_for_customer",{p_customer_id:data.customer.id,p_coffee_id:coffee});const error=result.error;
  if(error)setError(errorMessage(error,"ثبت تحویل انجام نشد."));else{setMessage("تحویل قهوه با موفقیت ثبت شد.");setData({...data,already_redeemed_today:true});}
  setBusy(false);
 }
 return <main dir="rtl" className="min-h-screen bg-cream-50"><header className="border-b border-brown-100 bg-white"><div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4"><div className="flex items-center gap-2 font-black"><Coffee className="text-brown-600"/> میز تحویل کافی کلاب</div><button onClick={()=>void signOut()} className="flex items-center gap-2 rounded-full border border-brown-200 px-3 py-2 text-sm"><LogOut size={16}/> خروج</button></div></header>
 <div className="mx-auto max-w-4xl space-y-6 px-4 py-8"><div><p className="text-sm text-brown-500">اپراتور · {profile?.kind==="staff"?profile.full_name:""}</p><h1 className="mt-1 text-3xl font-black">ثبت تحویل نوشیدنی</h1><p className="mt-2 text-sm text-brown-500">کد یک‌بارمصرف مشتری یا شماره موبایل او را وارد کن.</p></div>
 <section className="rounded-3xl border border-brown-100 bg-white p-6"><form onSubmit={lookup} className="space-y-4"><label className="block text-sm font-bold">کد QR / توکن موقت<input value={token} onChange={e=>{setToken(e.target.value);if(e.target.value)setPhone("");}} dir="ltr" className="mt-2 w-full rounded-xl border border-brown-200 bg-cream-50 px-4 py-3 text-left" placeholder="کد مشتری را وارد یا اسکن کن"/></label><div className="text-center text-xs text-brown-400">یا</div><label className="block text-sm font-bold">شماره موبایل مشتری<input value={phone} onChange={e=>{setPhone(e.target.value);if(e.target.value)setToken("");}} inputMode="tel" dir="ltr" className="mt-2 w-full rounded-xl border border-brown-200 bg-cream-50 px-4 py-3 text-left" placeholder="0912xxxxxxx"/></label><button disabled={busy||(!phone.trim()&&!token.trim())} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brown-700 py-3 font-bold text-white disabled:opacity-50">{busy?"در حال بررسی…":<><Search size={17}/> بررسی اعتبار</>}</button></form></section>
 {error&&<p role="alert" className="rounded-xl bg-error-500/10 p-3 text-sm text-error-500">{error}</p>}{message&&<p role="status" className="rounded-xl bg-success-500/10 p-3 text-sm text-success-500">{message}</p>}
 {data&&<section className="rounded-3xl border border-brown-100 bg-white p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs text-brown-400">مشتری</p><h2 className="mt-1 text-2xl font-black">{data.customer.first_name} {data.customer.last_name}</h2><p className="mt-1 text-sm text-brown-500">پلن {data.plan} · اعتبار تا {formatDate(data.expires_at)}</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${data.already_redeemed_today?"bg-error-500/10 text-error-500":"bg-success-500/10 text-success-500"}`}>{data.already_redeemed_today?"سهمیه مصرف شده":"مجاز به دریافت"}</span></div>
 <label className="mt-6 block text-sm font-bold">نوشیدنی انتخابی<select value={coffee} onChange={e=>setCoffee(e.target.value)} className="mt-2 w-full rounded-xl border border-brown-200 bg-cream-50 px-4 py-3">{data.allowed_coffees.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
 <button onClick={()=>void redeem()} disabled={busy||data.already_redeemed_today||!coffee} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brown-700 py-3 font-bold text-white disabled:opacity-50">{busy?"در حال ثبت…":<><CheckCircle2 size={18}/> ثبت تحویل نهایی</>}</button>
 <button onClick={()=>{setData(null);setToken("");setPhone("");setMessage("");setError("");}} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-brown-200 py-3 text-sm font-bold"><RefreshCw size={16}/> مشتری بعدی</button>
 </section>}
 </div></main>;
}
